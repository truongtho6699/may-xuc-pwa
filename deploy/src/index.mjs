// Entry for nhatky.locphat.my: API under /api/<function-slug>, UI from static assets.
import api from './worker.mjs';
import {adminImport} from './import.mjs';

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY'
};

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (url.pathname === '/api/_admin/import') {
      try { return await adminImport(req, env); }
      catch (e) { return new Response(JSON.stringify({success: false, message: String(e?.message || e)}), {status: 500, headers: {'Content-Type': 'application/json'}}); }
    }
    if (url.pathname.startsWith('/api/')) {
      const res = await api.fetch(req, env, ctx);
      const out = new Response(res.body, res);
      for (const [k, v] of Object.entries(SECURITY_HEADERS)) out.headers.set(k, v);
      return out;
    }
    return env.ASSETS.fetch(req);
  }
};
