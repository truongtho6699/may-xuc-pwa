function createReader(db) {
  const fetch = () => {
    throw new Error("NETWORK_DISABLED");
  };
  const SB = "", SERVICE = "";
  const H = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization,x-client-info,apikey,content-type", "Access-Control-Allow-Methods": "GET,POST,OPTIONS", "Content-Type": "application/json" };
  function ok(data) {
    return new Response(JSON.stringify({ success: true, data }), { headers: H });
  }
  function fail(message, code = "BAD_REQUEST", status = 400) {
    return new Response(JSON.stringify({ success: false, errorCode: code, message }), { status, headers: H });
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
    const aa = await db(`app_accounts?id=eq.${ss[0].account_id}&is_active=eq.true&select=id,organization_id,profile_id,phone,role_code,profiles(full_name)`);
    return aa?.[0] || null;
  }
  const ADMIN_ROLES = ["ADMIN", "MANAGER", "OWNER"];
  const VALID = ["REPORTED", "COMPLETED", "CANCELLED"];
  function labelStatus(s) {
    return s === "COMPLETED" ? "Ho\xE0n th\xE0nh" : s === "CANCELLED" ? "\u0110\xE3 h\u1EE7y" : "T\u1EA1o m\u1EDBi";
  }
  return (async (req) => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: H });
    try {
      const u = new URL(req.url);
      let b = {};
      if (req.method === "POST") {
        try {
          b = await req.json();
        } catch {
          b = {};
        }
      }
      const action = u.searchParams.get("action") || b.action || "";
      const token = (req.method === "GET" ? u.searchParams.get("token") : b.token) || "";
      const a = await auth(token);
      if (!a) return fail("Phi\xEAn \u0111\u0103ng nh\u1EADp kh\xF4ng h\u1EE3p l\u1EC7 ho\u1EB7c \u0111\xE3 h\u1EBFt h\u1EA1n.", "UNAUTHORIZED", 401);
      if (action === "list") {
        const own = ["DRIVER", "OPERATOR"].includes(a.role_code) ? `&reported_by=eq.${a.profile_id}` : "";
        const x = await db(`maintenance_logs?organization_id=eq.${a.organization_id}&maintenance_type=in.(INCIDENT,REPAIR)${own}&select=*,assets(id,code,name,plate_number)&order=reported_at.desc&limit=100`);
        return ok((x || []).map((z) => ({ id: z.id, type: z.maintenance_type, assetId: z.asset_id, asset: z.assets?.plate_number || z.assets?.name || z.assets?.code || "", description: z.description, status: z.status, statusLabel: labelStatus(z.status), severity: z.severity, reportedAt: z.reported_at, completedAt: z.completed_at, vendor: z.vendor, actualAmount: z.actual_amount, note: z.note, issueId: z.metadata?.issue_id || null })));
      }
      if (action === "update-status") {
        if (!ADMIN_ROLES.includes(a.role_code)) return fail("B\u1EA1n kh\xF4ng c\xF3 quy\u1EC1n c\u1EADp nh\u1EADt tr\u1EA1ng th\xE1i.", "FORBIDDEN", 403);
        const status = String(b.status || ""), id = String(b.id || ""), note = String(b.note || "").trim();
        if (!VALID.includes(status)) return fail("Tr\u1EA1ng th\xE1i kh\xF4ng h\u1EE3p l\u1EC7.");
        if (!id) return fail("Thi\u1EBFu m\xE3 b\u1EA3n ghi.");
        if (status === "CANCELLED" && !note) return fail("Vui l\xF2ng nh\u1EADp l\xFD do h\u1EE7y.");
        const patch = { status, completed_at: status === "COMPLETED" ? (/* @__PURE__ */ new Date()).toISOString() : null, approver_profile_id: a.profile_id, approved_at: (/* @__PURE__ */ new Date()).toISOString(), updated_at: (/* @__PURE__ */ new Date()).toISOString() };
        if (note) patch.note = note;
        const rows = await db(`maintenance_logs?id=eq.${id}&organization_id=eq.${a.organization_id}&maintenance_type=in.(INCIDENT,REPAIR)`, { method: "PATCH", body: JSON.stringify(patch) });
        if (!rows?.length) return fail("Kh\xF4ng t\xECm th\u1EA5y b\u1EA3n ghi.", "NOT_FOUND", 404);
        return ok({ id, status, statusLabel: labelStatus(status) });
      }
      if (action === "repair/create") {
        if (!ADMIN_ROLES.includes(a.role_code)) return fail("B\u1EA1n kh\xF4ng c\xF3 quy\u1EC1n ghi s\u1EEDa ch\u1EEFa.", "FORBIDDEN", 403);
        const assetId = String(b.assetId || ""), description = String(b.description || "").trim();
        if (!assetId || !description) return fail("Vui l\xF2ng ch\u1ECDn xe/m\xE1y v\xE0 nh\u1EADp n\u1ED9i dung s\u1EEDa ch\u1EEFa.");
        const asset = await db(`assets?id=eq.${assetId}&organization_id=eq.${a.organization_id}&status=eq.ACTIVE&select=id`);
        if (!asset?.length) return fail("Kh\xF4ng t\xECm th\u1EA5y xe/m\xE1y \u0111ang ho\u1EA1t \u0111\u1ED9ng.", "NOT_FOUND", 404);
        const rows = await db("maintenance_logs", { method: "POST", body: JSON.stringify({ organization_id: a.organization_id, asset_id: assetId, reported_by: a.profile_id, reported_at: (/* @__PURE__ */ new Date()).toISOString(), maintenance_type: "REPAIR", description, status: "REPORTED", vendor: b.vendor || null, actual_amount: b.actualAmount ?? null, note: b.note || null, metadata: { issue_id: b.issueId || null } }) });
        return ok({ id: rows[0].id, status: "REPORTED", statusLabel: "T\u1EA1o m\u1EDBi" });
      }
      return fail("Nghi\u1EC7p v\u1EE5 ch\u01B0a \u0111\u01B0\u1EE3c h\u1ED7 tr\u1EE3.", "UNKNOWN_ACTION", 404);
    } catch (e) {
      return fail("C\xF3 l\u1ED7i khi x\u1EED l\xFD d\u1EEF li\u1EC7u.", "SERVER_ERROR", 500);
    }
  });
}
export {
  createReader as default
};
