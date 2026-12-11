function createReader(db) {
  const fetch = () => {
    throw new Error("NETWORK_DISABLED");
  };
  const SB = "", SERVICE = "";
  const H = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type,authorization", "Access-Control-Allow-Methods": "GET,POST,OPTIONS", "Content-Type": "application/json" };
  function ok(data) {
    return new Response(JSON.stringify({ success: true, data }), { headers: H });
  }
  function fail(message, code = "BAD_REQUEST", status = 400) {
    return new Response(JSON.stringify({ success: false, message, errorCode: code }), { status, headers: H });
  }
  async function sha(s) {
    const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
    return Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, "0")).join("");
  }
  async function auth(token) {
    if (!token) return null;
    const th = await sha(token);
    const ss = await db(`app_sessions?token_hash=eq.${th}&expires_at=gt.${encodeURIComponent((/* @__PURE__ */ new Date()).toISOString())}&select=id,account_id`);
    if (!ss?.length) return null;
    const aa = await db(`app_accounts?id=eq.${ss[0].account_id}&is_active=eq.true&select=id,organization_id,profile_id,role_code`);
    return aa?.[0] || null;
  }
  function isAdmin(a) {
    return a?.role_code === "ADMIN" || a?.role_code === "OWNER";
  }
  function normPhone(v) {
    let p = String(v || "").trim().replace(/[\s.\-()]/g, "");
    if (p.startsWith("+84")) p = "0" + p.slice(3);
    else if (p.startsWith("84") && p.length === 11) p = "0" + p.slice(2);
    return p;
  }
  function safeRole(v) {
    const x = String(v || "").toUpperCase();
    return ["ADMIN", "MANAGER", "DRIVER", "OPERATOR"].includes(x) ? x : null;
  }
  return (async (req) => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: H });
    try {
      const u = new URL(req.url);
      let body = {};
      if (req.method === "POST") {
        try {
          body = await req.json();
        } catch {
        }
      }
      const action = u.searchParams.get("action") || body.action || "";
      const token = (req.method === "GET" ? u.searchParams.get("token") : body.token) || "";
      const a = await auth(token);
      if (!a) return fail("Phi\xEAn \u0111\u0103ng nh\u1EADp kh\xF4ng h\u1EE3p l\u1EC7.", "UNAUTHORIZED", 401);
      if (!isAdmin(a)) return fail("B\u1EA1n kh\xF4ng c\xF3 quy\u1EC1n qu\u1EA3n tr\u1ECB.", "FORBIDDEN", 403);
      if (action === "users") {
        const ms = await db(`organization_memberships?organization_id=eq.${a.organization_id}&select=id,profile_id,role_code,is_active,profiles(id,full_name,phone,email,job_title,is_active)&order=created_at.desc`);
        const ac = await db(`app_accounts?organization_id=eq.${a.organization_id}&select=id,profile_id,is_active,role_code,phone`);
        const amap = new Map((ac || []).map((x) => [x.profile_id, x]));
        return ok((ms || []).map((x) => ({ ...x, app_account: amap.get(x.profile_id) || null })));
      }
      if (action === "user/create") {
        const fullName = String(body.fullName || "").trim();
        const phone = normPhone(body.phone);
        const password = String(body.password || body.pin || "");
        const role = safeRole(body.roleCode);
        if (!fullName) return fail("Vui l\xF2ng nh\u1EADp h\u1ECD t\xEAn.");
        if (!/^0\d{9}$/.test(phone)) return fail("S\u1ED1 \u0111i\u1EC7n tho\u1EA1i ph\u1EA3i \u0111\u1EE7 10 s\u1ED1 v\xE0 b\u1EAFt \u0111\u1EA7u b\u1EB1ng 0.");
        if (password.length < 4 || password.length > 30) return fail("M\u1EADt kh\u1EA9u ph\u1EA3i t\u1EEB 4 \u0111\u1EBFn 30 k\xFD t\u1EF1.");
        if (!role) return fail("Vai tr\xF2 kh\xF4ng h\u1EE3p l\u1EC7.");
        const exists = await db(`app_accounts?phone=eq.${encodeURIComponent(phone)}&select=id`);
        if (exists?.length) return fail("S\u1ED1 \u0111i\u1EC7n tho\u1EA1i n\xE0y \u0111\xE3 c\xF3 t\xE0i kho\u1EA3n.", "DUPLICATE");
        const ps = await db("profiles", { method: "POST", body: JSON.stringify({ full_name: fullName, phone, email: body.email || null, job_title: body.jobTitle || null, is_active: true }) });
        const p = ps?.[0];
        if (!p) return fail("Kh\xF4ng t\u1EA1o \u0111\u01B0\u1EE3c h\u1ED3 s\u01A1 ng\u01B0\u1EDDi d\xF9ng.", "CREATE_FAILED", 500);
        try {
          await db("organization_memberships", { method: "POST", body: JSON.stringify({ organization_id: a.organization_id, profile_id: p.id, role_code: role, is_active: true }) });
          const hash = await db("rpc/hash_app_password", { method: "POST", body: JSON.stringify({ p_password: password }) });
          await db("app_accounts", { method: "POST", body: JSON.stringify({ organization_id: a.organization_id, profile_id: p.id, phone, password_hash: hash, role_code: role, is_active: true }) });
          return ok({ id: p.id, fullName, phone, roleCode: role });
        } catch (e) {
          await db(`profiles?id=eq.${p.id}`, { method: "DELETE" }).catch(() => {
          });
          throw e;
        }
      }
      if (action === "user/toggle") {
        const pid = String(body.profileId || "");
        const active = !!body.isActive;
        if (!pid) return fail("Thi\u1EBFu ng\u01B0\u1EDDi d\xF9ng.");
        await db(`profiles?id=eq.${pid}`, { method: "PATCH", body: JSON.stringify({ is_active: active }) });
        await db(`organization_memberships?organization_id=eq.${a.organization_id}&profile_id=eq.${pid}`, { method: "PATCH", body: JSON.stringify({ is_active: active }) });
        const acc = await db(`app_accounts?organization_id=eq.${a.organization_id}&profile_id=eq.${pid}&select=id`);
        await db(`app_accounts?organization_id=eq.${a.organization_id}&profile_id=eq.${pid}`, { method: "PATCH", body: JSON.stringify({ is_active: active }) });
        if (!active && acc?.[0]) await db(`app_sessions?account_id=eq.${acc[0].id}`, { method: "DELETE" });
        return ok(true);
      }
      if (action === "user/reset-password") {
        const pid = String(body.profileId || ""), password = String(body.newPassword || "");
        if (!pid) return fail("Thi\u1EBFu ng\u01B0\u1EDDi d\xF9ng.");
        if (password.length < 4 || password.length > 30) return fail("M\u1EADt kh\u1EA9u m\u1EDBi ph\u1EA3i t\u1EEB 4 \u0111\u1EBFn 30 k\xFD t\u1EF1.");
        const acc = await db(`app_accounts?organization_id=eq.${a.organization_id}&profile_id=eq.${pid}&select=id`);
        if (!acc?.length) return fail("Kh\xF4ng t\xECm th\u1EA5y t\xE0i kho\u1EA3n.", "NOT_FOUND", 404);
        const hash = await db("rpc/hash_app_password", { method: "POST", body: JSON.stringify({ p_password: password }) });
        await db(`app_accounts?id=eq.${acc[0].id}`, { method: "PATCH", body: JSON.stringify({ password_hash: hash, updated_at: (/* @__PURE__ */ new Date()).toISOString() }) });
        await db(`app_sessions?account_id=eq.${acc[0].id}`, { method: "DELETE" });
        return ok(true);
      }
      if (action === "user/update-role") {
        const pid = String(body.profileId || ""), role = safeRole(body.roleCode);
        if (!pid) return fail("Thi\u1EBFu ng\u01B0\u1EDDi d\xF9ng.");
        if (!role) return fail("Vai tr\xF2 kh\xF4ng h\u1EE3p l\u1EC7.");
        if (pid === a.profile_id && role !== "ADMIN") return fail("Kh\xF4ng th\u1EC3 t\u1EF1 h\u1EA1 quy\u1EC1n t\xE0i kho\u1EA3n qu\u1EA3n tr\u1ECB \u0111ang \u0111\u0103ng nh\u1EADp.");
        await db(`organization_memberships?organization_id=eq.${a.organization_id}&profile_id=eq.${pid}`, { method: "PATCH", body: JSON.stringify({ role_code: role }) });
        const acc = await db(`app_accounts?organization_id=eq.${a.organization_id}&profile_id=eq.${pid}&select=id`);
        await db(`app_accounts?organization_id=eq.${a.organization_id}&profile_id=eq.${pid}`, { method: "PATCH", body: JSON.stringify({ role_code: role }) });
        if (acc?.[0]) await db(`app_sessions?account_id=eq.${acc[0].id}`, { method: "DELETE" });
        return ok(true);
      }
      return fail("Ch\u1EE9c n\u0103ng ch\u01B0a \u0111\u01B0\u1EE3c h\u1ED7 tr\u1EE3.", "UNKNOWN_ACTION", 404);
    } catch (e) {
      return fail("C\xF3 l\u1ED7i khi x\u1EED l\xFD d\u1EEF li\u1EC7u.", "SERVER_ERROR", 500);
    }
  });
}
export {
  createReader as default
};
