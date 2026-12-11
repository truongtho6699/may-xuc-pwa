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
    const aa = await db(`app_accounts?id=eq.${ss[0].account_id}&is_active=eq.true&select=id,organization_id,profile_id,phone,role_code,profiles(full_name,phone,email)`);
    if (!aa?.length) return null;
    return { ...aa[0], session_id: ss[0].id };
  }
  function roleType(role) {
    return role === "DRIVER" ? "TRUCK" : role === "OPERATOR" ? "CONSTRUCTION" : "ALL";
  }
  async function selectedAsset(a) {
    const c = await db(`operating_context?organization_id=eq.${a.organization_id}&profile_id=eq.${a.profile_id}&select=current_asset_id&limit=1`);
    const id = c?.[0]?.current_asset_id;
    if (!id) return null;
    const x = await db(`assets?id=eq.${id}&organization_id=eq.${a.organization_id}&select=id,code,name,plate_number,asset_type,status,current_meter,meter_unit`);
    return x?.[0] || null;
  }
  async function roleAssets(a) {
    const rt = roleType(a.role_code);
    if (rt === "TRUCK") return await db(`assets?organization_id=eq.${a.organization_id}&asset_type=eq.TRUCK&status=eq.ACTIVE&select=id,code,name,plate_number,asset_type,current_meter,meter_unit&order=code`);
    if (rt === "CONSTRUCTION") return await db(`assets?organization_id=eq.${a.organization_id}&asset_type=in.(MACHINE,EQUIPMENT)&status=eq.ACTIVE&select=id,code,name,plate_number,asset_type,current_meter,meter_unit&order=code`);
    return [];
  }
  async function hasActive(a) {
    if (a.role_code === "DRIVER") {
      const x = await db(`transport_trips?organization_id=eq.${a.organization_id}&driver_profile_id=eq.${a.profile_id}&status=eq.IN_PROGRESS&select=id&limit=1`);
      return !!x?.length;
    }
    if (a.role_code === "OPERATOR") {
      const x = await db(`operation_sessions?organization_id=eq.${a.organization_id}&operator_profile_id=eq.${a.profile_id}&status=eq.OPEN&select=id&limit=1`);
      return !!x?.length;
    }
    return false;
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
      if (action === "account") {
        return ok({ user: { profileId: a.profile_id, fullName: a.profiles?.full_name || "", phone: a.phone, email: a.profiles?.email || "", role: a.role_code }, selectedAsset: await selectedAsset(a), assets: await roleAssets(a) });
      }
      if (action === "select-vehicle") {
        if (!["DRIVER", "OPERATOR"].includes(a.role_code)) return fail("Vai tr\xF2 n\xE0y kh\xF4ng s\u1EED d\u1EE5ng ch\u1EE9c n\u0103ng ch\u1ECDn xe.", "FORBIDDEN", 403);
        if (await hasActive(a)) return fail(a.role_code === "DRIVER" ? "H\xE3y k\u1EBFt th\xFAc chuy\u1EBFn hi\u1EC7n t\u1EA1i tr\u01B0\u1EDBc khi \u0111\u1ED5i xe." : "H\xE3y k\u1EBFt th\xFAc ca hi\u1EC7n t\u1EA1i tr\u01B0\u1EDBc khi \u0111\u1ED5i xe c\xF4ng tr\xECnh.", "ACTIVE_WORK");
        const id = String(body.assetId || "");
        if (!id) return fail("Vui l\xF2ng ch\u1ECDn xe.");
        const assets = await roleAssets(a);
        const chosen = (assets || []).find((x) => x.id === id);
        if (!chosen) return fail("Xe kh\xF4ng ph\xF9 h\u1EE3p v\u1EDBi vai tr\xF2 t\xE0i kho\u1EA3n.", "INVALID_ASSET");
        const c = await db(`operating_context?organization_id=eq.${a.organization_id}&profile_id=eq.${a.profile_id}&select=id`);
        if (c?.length) await db(`operating_context?id=eq.${c[0].id}`, { method: "PATCH", body: JSON.stringify({ current_asset_id: id, updated_at: (/* @__PURE__ */ new Date()).toISOString() }) });
        else await db("operating_context", { method: "POST", body: JSON.stringify({ organization_id: a.organization_id, profile_id: a.profile_id, current_asset_id: id }) });
        return ok(chosen);
      }
      if (action === "change-password") {
        const oldPassword = String(body.oldPassword || ""), newPassword = String(body.newPassword || "");
        if (!oldPassword) return fail("Vui l\xF2ng nh\u1EADp m\u1EADt kh\u1EA9u c\u0169.");
        if (newPassword.length < 4 || newPassword.length > 30) return fail("M\u1EADt kh\u1EA9u m\u1EDBi ph\u1EA3i t\u1EEB 4 \u0111\u1EBFn 30 k\xFD t\u1EF1.");
        const good = await db("rpc/verify_app_password", { method: "POST", body: JSON.stringify({ p_phone: a.phone, p_password: oldPassword }) });
        if (!good) return fail("M\u1EADt kh\u1EA9u c\u0169 kh\xF4ng \u0111\xFAng.", "INVALID_PASSWORD");
        const hash = await db("rpc/hash_app_password", { method: "POST", body: JSON.stringify({ p_password: newPassword }) });
        await db(`app_accounts?id=eq.${a.id}`, { method: "PATCH", body: JSON.stringify({ password_hash: hash, updated_at: (/* @__PURE__ */ new Date()).toISOString() }) });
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
