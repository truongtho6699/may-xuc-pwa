// Builds deploy/public from the production UI in the repo root.
// The UI files are kept unchanged in git; only the built copy is adapted:
// Supabase function URLs -> same-origin /api/, history pagination + session
// wrappers (same as the tested staging server), and a new PWA cache name.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {pagedHistoryFetch} from './src/history-client.mjs';
import {sessionAwareFetch} from './src/session-client.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const out = path.join(here, 'public');
const SUPABASE = 'https://dnqhikwqihfxvezqzqzn.supabase.co/functions/v1/';
const BUILD = process.env.WORKERS_CI_COMMIT_SHA?.slice(0, 7) || new Date().toISOString().replace(/\D/g, '').slice(0, 12);

fs.rmSync(out, {recursive: true, force: true});
fs.mkdirSync(out, {recursive: true});
const allowed = /^(index\.html|manifest\.json|service-worker\.js|(?:js|css|icons)\/[a-zA-Z0-9_.-]+)$/;
const files = ['index.html', 'manifest.json', 'service-worker.js',
  ...['js', 'css', 'icons'].flatMap(d => fs.readdirSync(path.join(root, d)).map(f => `${d}/${f}`))];

let replaced = 0;
for (const rel of files) {
  if (!allowed.test(rel)) continue;
  let data = fs.readFileSync(path.join(root, rel));
  if (rel.endsWith('.js') && rel !== 'service-worker.js') {
    const text = data.toString();
    if (text.includes(SUPABASE)) replaced++;
    let t = text.replaceAll(SUPABASE, '/api/');
    if (rel === 'js/ux-phase3-6-stabilizer.js') {
      const from = 'if(!r||!body||!r.dataset.uxReady)return;';
      if (!t.includes(from)) throw new Error('stabilizer patch target missing');
      t = t.replace(from, "if(!r||!body||!r.dataset.uxReady||body.querySelector('.ns-h-card'))return;");
    }
    data = Buffer.from(t);
  }
  if (rel === 'index.html') {
    const wrap = `<script>window.fetch=(${pagedHistoryFetch.toString()})((${sessionAwareFetch.toString()})(window.fetch.bind(window),location.href,localStorage,()=>location.reload()),location.href);</script>`;
    data = Buffer.from(data.toString().replace('<head>', '<head>' + wrap));
  }
  if (rel === 'service-worker.js') {
    let t = data.toString();
    t = t.replace(/const CACHE_NAME='[^']+';/, `const CACHE_NAME='nhatky-d1-${BUILD}';`);
    // Never serve API calls from the PWA cache.
    t = t.replace("self.addEventListener('fetch',e=>{const u=new URL(e.request.url);", "self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(u.origin===self.location.origin&&u.pathname.startsWith('/api/'))return;");
    if (!t.includes("startsWith('/api/')")) throw new Error('service worker patch failed');
    data = Buffer.from(t);
  }
  fs.mkdirSync(path.dirname(path.join(out, rel)), {recursive: true});
  fs.writeFileSync(path.join(out, rel), data);
}

const leftover = files.filter(f => f.endsWith('.js')).filter(f => fs.existsSync(path.join(out, f)) && fs.readFileSync(path.join(out, f), 'utf8').includes('supabase.co/functions'));
if (leftover.length) throw new Error('Supabase URLs left in: ' + leftover.join(', '));

fs.writeFileSync(path.join(out, '_headers'), `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  Content-Security-Policy: connect-src 'self'; object-src 'none'; base-uri 'self'
/index.html
  Cache-Control: no-cache
/
  Cache-Control: no-cache
/service-worker.js
  Cache-Control: no-cache
`);
console.log(`Built ${files.length} files into public/ (API URLs rewritten in ${replaced} files, build ${BUILD})`);
