function createReader(db) {
  const fetch = () => {
    throw new Error("NETWORK_DISABLED");
  };
  const SB = "", SERVICE = "";
  const H = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization,content-type", "Access-Control-Allow-Methods": "GET,POST,OPTIONS", "Content-Type": "application/json" };
  function ok(data) {
    return new Response(JSON.stringify({ success: true, data }), { headers: H });
  }
  function fail(message, status = 400) {
    return new Response(JSON.stringify({ success: false, message }), { status, headers: H });
  }
  async function sha(s) {
    const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
    return Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, "0")).join("");
  }
  async function auth(token) {
    if (!token) return null;
    const ss = await db(`app_sessions?token_hash=eq.${await sha(token)}&expires_at=gt.${encodeURIComponent((/* @__PURE__ */ new Date()).toISOString())}&select=account_id`);
    if (!ss?.length) return null;
    const aa = await db(`app_accounts?id=eq.${ss[0].account_id}&is_active=eq.true&select=id,organization_id,profile_id,role_code`);
    return aa?.[0] || null;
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
        }
      }
      const token = (req.method === "GET" ? u.searchParams.get("token") : b.token) || "";
      const a = await auth(token);
      if (!a) return fail("Phi\xEAn \u0111\u0103ng nh\u1EADp kh\xF4ng h\u1EE3p l\u1EC7.", 401);
      if (a.role_code === "DRIVER") {
        const vehicles = await db(`assets?organization_id=eq.${a.organization_id}&asset_type=eq.TRUCK&status=eq.ACTIVE&select=id,code,name,plate_number,current_meter&order=code`);
        const routes = await db(`routes?organization_id=eq.${a.organization_id}&is_active=eq.true&select=id,name,origin,destination,distance_km,default_cargo_type&order=name`);
        const currentTrip = await db(`transport_trips?organization_id=eq.${a.organization_id}&driver_profile_id=eq.${a.profile_id}&status=eq.IN_PROGRESS&select=id,vehicle_id,route_id,origin,destination,started_at,assets(code,name,plate_number),routes(name)&order=started_at.desc&limit=1`);
        const t = currentTrip?.[0];
        return ok({ role: "DRIVER", vehicles: vehicles || [], routes: routes || [], currentTrip: t ? { TRIP_ID: t.id, VEHICLE_ID: t.assets?.code || t.vehicle_id, PLATE_NUMBER: t.assets?.plate_number || "", ROUTE_ID: t.route_id, ROUTE_NAME: t.routes?.name || "", ORIGIN: t.origin, DESTINATION: t.destination, START_AT: t.started_at, STATUS: "IN_PROGRESS" } : null });
      }
      if (a.role_code === "OPERATOR") {
        const machines = await db(`assets?organization_id=eq.${a.organization_id}&asset_type=in.(MACHINE,EQUIPMENT)&status=eq.ACTIVE&select=id,code,name,current_meter&order=code`);
        const works = await db(`work_types?organization_id=eq.${a.organization_id}&is_active=eq.true&select=id,name&order=sort_order,name`);
        const current = await db(`operation_sessions?organization_id=eq.${a.organization_id}&operator_profile_id=eq.${a.profile_id}&status=eq.OPEN&select=id,asset_id,work_type_id,started_at,start_meter,assets(code,name),work_types(name)&order=started_at.desc&limit=1`);
        const s = current?.[0];
        return ok({ role: "OPERATOR", machines: machines || [], workTypes: works || [], currentShift: s ? { SHIFT_ID: s.id, MACHINE_ID: s.assets?.code || s.asset_id, MACHINE_NAME: s.assets?.name || "", WORK_TYPE_ID: s.work_type_id, WORK_TYPE_NAME: s.work_types?.name || "", START_AT: s.started_at, START_HOUR_METER: s.start_meter, STATUS: "ACTIVE" } : null });
      }
      return ok({ role: a.role_code, vehicles: [], machines: [] });
    } catch (e) {
      return fail("C\xF3 l\u1ED7i khi t\u1EA3i danh s\xE1ch xe.", 500);
    }
  });
}
export {
  createReader as default
};
