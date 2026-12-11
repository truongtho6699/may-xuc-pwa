// One-time / cutover import: Supabase export JSON (migration/source-export.sql) -> D1.
// Enabled only while IMPORT_TOKEN_SHA256 is configured. Runs in a single D1 batch
// (one transaction): schema if missing, wipe, insert, rebuild plate keys, triggers.
import schema from '../migration/source-schema.json' with {type: 'json'};
import ddl from '../schema/0001_schema.sql';

const tables = [...new Set(schema.columns.map(c => c.table_name))];
const AUX = ['asset_plate_keys', 'request_receipts', 'completion_claims', 'login_attempts', 'pending_media'];
const quote = s => '"' + s.replaceAll('"', '""') + '"';
const literal = v => v === null ? 'NULL' : typeof v === 'number' ? String(v) : "'" + String(v).replaceAll("'", "''") + "'";
const hex = buf => Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, '0')).join('');
const sha256 = async s => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const json = (data, status = 200) => new Response(JSON.stringify(data, null, 1), {status, headers: {'Content-Type': 'application/json', 'Cache-Control': 'no-store'}});

function canonical(v) { if (Array.isArray(v)) return v.map(canonical); if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map(k => [k, canonical(v[k])])); return v; }

// Same rules as migration/convert.mjs (tested on the approved export).
function normalize(table, row) {
  const out = {}, cols = schema.columns.filter(c => c.table_name === table);
  const expected = new Set(cols.map(c => c.column_name));
  for (const key of Object.keys(row)) if (!expected.has(key)) throw Error(`Unexpected column ${table}.${key}`);
  for (const c of cols) {
    if (!(c.column_name in row)) throw Error(`Missing column ${table}.${c.column_name}`);
    let value = row[c.column_name];
    if (value === null) { if (c.is_nullable === 'NO') throw Error(`Required value ${table}.${c.column_name}`); out[c.column_name] = null; continue; }
    if (c.column_name === 'auth_user_id') throw Error('auth_user_id must be null');
    if (c.data_type === 'boolean') { if (![true, false, 0, 1].includes(value)) throw Error('Invalid boolean'); value = Number(value); }
    else if (c.data_type === 'jsonb') value = JSON.stringify(canonical(typeof value === 'string' ? JSON.parse(value) : value));
    else if (c.data_type === 'numeric') { if (typeof value !== 'string' || !/^-?\d+(?:\.\d+)?$/.test(value)) throw Error(`Exact decimal string required: ${table}.${c.column_name}`); }
    else if (c.data_type === 'bigint') { if (typeof value === 'string') value = Number(value); if (!Number.isSafeInteger(value)) throw Error('Unsafe bigint'); }
    out[c.column_name] = value;
  }
  return out;
}

async function authorized(req, env) {
  const token = req.headers.get('X-Import-Token') || '';
  return env.IMPORT_TOKEN_SHA256 && token.length >= 32 && await sha256(token) === env.IMPORT_TOKEN_SHA256;
}

async function counts(db) {
  const res = await db.batch(tables.map(t => db.prepare(`SELECT COUNT(*) AS n FROM ${quote(t)}`)));
  return Object.fromEntries(tables.map((t, i) => [t, res[i].results[0].n]));
}

export async function adminImport(req, env) {
  if (!await authorized(req, env)) return json({success: false, message: 'Not found'}, 404);
  const db = env.DB;
  const hasSchema = await db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='app_accounts'").first();
  if (req.method === 'GET') return json({success: true, schema: !!hasSchema, counts: hasSchema ? await counts(db) : null});

  let data = await req.json();
  if (data && data.data && !Array.isArray(data.data) && typeof data.data === 'object' && !data.app_accounts) data = data.data;
  if (Object.keys(data).sort().join() !== [...tables].sort().join()) throw Error('Export must include exactly the 23 source tables');

  const statements = [], manifest = {};
  const ddlStatements = (ddl.replace(/^--.*$/mg, '').match(/\s*CREATE TRIGGER[\s\S]*?END;|\s*[^;]+;/g) || []).map(s => s.trim()).filter(s => s && !s.startsWith('PRAGMA'));
  const triggerSql = ddlStatements.filter(s => s.startsWith('CREATE TRIGGER'));
  const triggerNames = triggerSql.map(s => s.match(/CREATE TRIGGER\s+(\w+)/)[1]);
  statements.push('PRAGMA defer_foreign_keys = ON');
  if (!hasSchema) statements.push(...ddlStatements.filter(s => !s.startsWith('CREATE TRIGGER')));
  else statements.push(...triggerNames.map(n => `DROP TRIGGER IF EXISTS ${n}`));
  for (const t of AUX) statements.push(`DELETE FROM ${t}`);
  for (const t of tables) statements.push(`DELETE FROM ${quote(t)}`);

  const plates = [];
  for (const t of tables) {
    if (!Array.isArray(data[t])) throw Error('Invalid table ' + t);
    const rows = data[t].map(r => normalize(t, r));
    manifest[t] = {count: rows.length, sha256: await sha256(JSON.stringify(canonical([...rows].sort((a, b) => String(a.id).localeCompare(String(b.id))))))};
    for (const row of rows) {
      const keys = Object.keys(row);
      statements.push(`INSERT INTO ${quote(t)} (${keys.map(quote).join(',')}) VALUES (${keys.map(k => literal(row[k])).join(',')})`);
      if (t === 'assets' && row.plate_number && row.plate_number.trim()) plates.push([row.id, row.organization_id, row.plate_number.replace(/[^0-9A-Za-z]/g, '').toUpperCase()]);
    }
  }
  for (const p of plates) statements.push(`INSERT INTO asset_plate_keys VALUES (${p.map(literal).join(',')})`);
  statements.push(...triggerSql);
  statements.push("UPDATE migration_control SET data_kind='approved-export' WHERE id=1");

  await db.batch(statements.map(s => db.prepare(s)));
  const fk = await db.prepare('PRAGMA foreign_key_check').all();
  const after = await counts(db);
  const mismatched = tables.filter(t => after[t] !== manifest[t].count);
  return json({success: mismatched.length === 0 && fk.results.length === 0, statements: statements.length, foreignKeyViolations: fk.results.length, mismatched, manifest, counts: after});
}
