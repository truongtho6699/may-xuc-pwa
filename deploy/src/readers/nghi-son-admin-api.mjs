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
    const aa = await db(`app_accounts?id=eq.${ss[0].account_id}&is_active=eq.true&select=id,organization_id,profile_id,phone,role_code,profiles(full_name,phone)`);
    return aa?.[0] || null;
  }
  function isAdmin(a) {
    return a?.role_code === "ADMIN" || a?.role_code === "OWNER";
  }
  function normPlate(v) {
    return String(v || "").trim().toUpperCase().replace(/\s+/g, "");
  }
  function codeFromPlate(v) {
    return "XE-" + normPlate(v).replace(/[^A-Z0-9]/g, "");
  }
  function shortCode(prefix) {
    return prefix + "-" + Date.now().toString(36).slice(-5).toUpperCase() + Math.random().toString(36).slice(2, 4).toUpperCase();
  }
  function safeRole(v) {
    const x = String(v || "USER").toUpperCase();
    return ["ADMIN", "MANAGER", "DRIVER", "OPERATOR", "VIEWER", "USER"].includes(x) ? x : "USER";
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
          body = {};
        }
      }
      const action = u.searchParams.get("action") || body.action || "";
      const token = (req.method === "GET" ? u.searchParams.get("token") : body.token) || "";
      const a = await auth(token);
      if (!a) return fail("Phi\xEAn \u0111\u0103ng nh\u1EADp kh\xF4ng h\u1EE3p l\u1EC7.", "UNAUTHORIZED", 401);
      if (!isAdmin(a)) return fail("B\u1EA1n kh\xF4ng c\xF3 quy\u1EC1n qu\u1EA3n tr\u1ECB.", "FORBIDDEN", 403);
      if (action === "dashboard") {
        const assets = await db(`assets?organization_id=eq.${a.organization_id}&select=id,code,name,plate_number,asset_type,status,current_meter,meter_unit&order=code`);
        const open = await db(`operation_sessions?organization_id=eq.${a.organization_id}&status=eq.OPEN&select=id,asset_id`);
        const activeTrips = await db(`transport_trips?organization_id=eq.${a.organization_id}&status=eq.IN_PROGRESS&select=id`);
        const issues = await db(`maintenance_logs?organization_id=eq.${a.organization_id}&maintenance_type=eq.INCIDENT&status=in.(REPORTED,APPROVED,IN_PROGRESS)&select=id`);
        const start = /* @__PURE__ */ new Date();
        start.setHours(0, 0, 0, 0);
        const fuels = await db(`fuel_logs?organization_id=eq.${a.organization_id}&fueled_at=gte.${encodeURIComponent(start.toISOString())}&select=quantity_liters`);
        const tripsToday = await db(`transport_trips?organization_id=eq.${a.organization_id}&trip_date=eq.${start.toISOString().slice(0, 10)}&select=id,status`);
        const sessions = await db(`operation_sessions?organization_id=eq.${a.organization_id}&started_at=gte.${encodeURIComponent(start.toISOString())}&select=working_hours,status,asset_id`);
        const activeIds = new Set((open || []).map((x) => x.asset_id));
        const fuel = (fuels || []).reduce((s, x) => s + Number(x.quantity_liters || 0), 0);
        const hrs = (sessions || []).reduce((s, x) => s + Number(x.working_hours || 0), 0);
        const rows = (assets || []).map((m) => ({ MACHINE_ID: m.code, MACHINE_NAME: m.name, PLATE_NUMBER: m.plate_number, ASSET_TYPE: m.asset_type, STATUS_COLOR: m.status === "MAINTENANCE" ? "RED" : activeIds.has(m.id) ? "GREEN" : "GRAY", STATUS: m.status, HOUR_METER: m.current_meter || 0 }));
        return ok({ summary: { totalMachines: (assets || []).filter((x) => x.asset_type === "MACHINE" || x.asset_type === "EQUIPMENT").length, totalVehicles: (assets || []).filter((x) => x.asset_type === "TRUCK" || x.asset_type === "CAR").length, activeCount: (open || []).length, activeTripCount: (activeTrips || []).length, brokenCount: (assets || []).filter((m) => m.status === "MAINTENANCE").length, openIssueCount: (issues || []).length, todayTripCount: (tripsToday || []).length, todayFuelTotal: Number(fuel.toFixed(2)), todayHoursTotal: Number(hrs.toFixed(2)) }, machines: rows });
      }
      if (action === "vehicles") {
        const x = await db(`assets?organization_id=eq.${a.organization_id}&select=id,code,name,plate_number,asset_type,brand,model,status,current_meter,meter_unit,category_id&order=created_at.desc`);
        return ok(x || []);
      }
      if (action === "vehicle/add") {
        const plate = normPlate(body.plateNumber);
        if (!plate) return fail("Bi\u1EC3n s\u1ED1 xe l\xE0 b\u1EAFt bu\u1ED9c.");
        const exists = await db(`assets?organization_id=eq.${a.organization_id}&plate_number=eq.${encodeURIComponent(plate)}&select=id`);
        if (exists?.length) return fail("Bi\u1EC3n s\u1ED1 n\xE0y \u0111\xE3 t\u1ED3n t\u1EA1i.", "DUPLICATE");
        const code = codeFromPlate(plate);
        const type = String(body.assetType || "TRUCK").toUpperCase();
        const rows = await db("assets", { method: "POST", body: JSON.stringify({ organization_id: a.organization_id, asset_type: ["MACHINE", "TRUCK", "CAR", "EQUIPMENT", "OTHER"].includes(type) ? type : "TRUCK", code, name: body.name || `${type === "MACHINE" ? "M\xE1y" : "Xe"} ${plate}`, plate_number: plate, brand: body.brand || null, model: body.model || null, current_meter: body.currentMeter || null, meter_unit: type === "MACHINE" || type === "EQUIPMENT" ? "HOUR" : "KM", status: "ACTIVE" }) });
        return ok(rows?.[0]);
      }
      if (action === "users") {
        const x = await db(`organization_memberships?organization_id=eq.${a.organization_id}&select=id,role_code,is_active,profiles(id,full_name,phone,email,job_title,is_active),app_accounts(id,is_active)&order=created_at.desc`);
        return ok(x || []);
      }
      if (action === "user/create") {
        const name = String(body.fullName || "").trim();
        const phone = String(body.phone || "").trim();
        const pin = String(body.pin || "");
        const role = safeRole(body.roleCode);
        if (!name || !/^0\d{9}$/.test(phone) || !/^[0-9]{4,6}$/.test(pin)) return fail("C\u1EA7n h\u1ECD t\xEAn, s\u1ED1 \u0111i\u1EC7n tho\u1EA1i 10 s\u1ED1 v\xE0 PIN 4\u20136 s\u1ED1.");
        const ex = await db(`profiles?phone=eq.${encodeURIComponent(phone)}&select=id`);
        if (ex?.length) return fail("S\u1ED1 \u0111i\u1EC7n tho\u1EA1i \u0111\xE3 t\u1ED3n t\u1EA1i.", "DUPLICATE");
        const ps = await db("profiles", { method: "POST", body: JSON.stringify({ full_name: name, phone, email: body.email || null, job_title: body.jobTitle || null, is_active: true }) });
        const p = ps[0];
        const ms = await db("organization_memberships", { method: "POST", body: JSON.stringify({ organization_id: a.organization_id, profile_id: p.id, role_code: role, is_active: true }) });
        const hash = await db("rpc/hash_app_password", { method: "POST", body: JSON.stringify({ p_password: pin }) });
        await db("app_accounts", { method: "POST", body: JSON.stringify({ organization_id: a.organization_id, profile_id: p.id, phone, password_hash: hash, role_code: role, is_active: true }) });
        return ok({ id: p.id, fullName: name, phone, roleCode: role });
      }
      if (action === "user/toggle") {
        const pid = String(body.profileId || "");
        const active = !!body.isActive;
        if (!pid) return fail("Thi\u1EBFu ng\u01B0\u1EDDi d\xF9ng.");
        await db(`profiles?id=eq.${pid}`, { method: "PATCH", body: JSON.stringify({ is_active: active }) });
        await db(`organization_memberships?organization_id=eq.${a.organization_id}&profile_id=eq.${pid}`, { method: "PATCH", body: JSON.stringify({ is_active: active }) });
        await db(`app_accounts?organization_id=eq.${a.organization_id}&profile_id=eq.${pid}`, { method: "PATCH", body: JSON.stringify({ is_active: active }) });
        if (!active) {
          const ac = await db(`app_accounts?organization_id=eq.${a.organization_id}&profile_id=eq.${pid}&select=id`);
          if (ac?.[0]) await db(`app_sessions?account_id=eq.${ac[0].id}`, { method: "DELETE" });
        }
        return ok(true);
      }
      if (action === "routes") {
        const x = await db(`routes?organization_id=eq.${a.organization_id}&select=*&order=name`);
        return ok(x || []);
      }
      if (action === "route/add") {
        const name = String(body.name || "").trim();
        const origin = String(body.origin || "").trim();
        const destination = String(body.destination || "").trim();
        if (!name || !origin || !destination) return fail("C\u1EA7n t\xEAn tuy\u1EBFn, \u0111i\u1EC3m \u0111i v\xE0 \u0111i\u1EC3m \u0111\u1EBFn.");
        const rows = await db("routes", { method: "POST", body: JSON.stringify({ organization_id: a.organization_id, code: shortCode("TUYEN"), name, origin, destination, distance_km: body.distanceKm || null, default_cargo_type: body.defaultCargoType || null, is_active: true }) });
        return ok(rows?.[0]);
      }
      if (action === "work-types") {
        const x = await db(`work_types?organization_id=eq.${a.organization_id}&select=*&order=sort_order,name`);
        return ok(x || []);
      }
      if (action === "work-type/add") {
        const name = String(body.name || "").trim();
        if (!name) return fail("T\xEAn lo\u1EA1i c\xF4ng vi\u1EC7c l\xE0 b\u1EAFt bu\u1ED9c.");
        const rows = await db("work_types", { method: "POST", body: JSON.stringify({ organization_id: a.organization_id, code: shortCode("CV"), name, description: body.description || null, sort_order: Number(body.sortOrder || 0), is_active: true }) });
        return ok(rows?.[0]);
      }
      if (action === "trip/create") {
        const vehicleId = String(body.vehicleId || "");
        if (!vehicleId) return fail("Vui l\xF2ng ch\u1ECDn xe.");
        const veh = await db(`assets?organization_id=eq.${a.organization_id}&id=eq.${vehicleId}&select=id`);
        if (!veh?.length) return fail("Kh\xF4ng t\xECm th\u1EA5y xe.", "NOT_FOUND");
        let origin = body.origin || null, destination = body.destination || null, routeId = body.routeId || null, distanceKm = body.distanceKm || null, cargo = body.cargoType || null;
        if (routeId) {
          const rr = await db(`routes?organization_id=eq.${a.organization_id}&id=eq.${routeId}&select=*`);
          if (rr?.[0]) {
            origin = rr[0].origin;
            destination = rr[0].destination;
            distanceKm = distanceKm || rr[0].distance_km;
            cargo = cargo || rr[0].default_cargo_type;
          }
        }
        const rows = await db("transport_trips", { method: "POST", body: JSON.stringify({ organization_id: a.organization_id, vehicle_id: vehicleId, driver_profile_id: body.driverProfileId || null, route_id: routeId, trip_date: body.tripDate || (/* @__PURE__ */ new Date()).toISOString().slice(0, 10), origin, destination, cargo_type: cargo, quantity: body.quantity || null, quantity_unit: body.quantityUnit || null, distance_km: distanceKm, status: "PLANNED", note: body.note || null, created_by: a.profile_id, client_transaction_id: body.clientTransactionId || null }) });
        return ok(rows?.[0]);
      }
      if (action === "trips") {
        const x = await db(`transport_trips?organization_id=eq.${a.organization_id}&select=id,trip_date,origin,destination,cargo_type,quantity,quantity_unit,status,assets(code,name,plate_number),profiles(full_name,phone),routes(name)&order=created_at.desc&limit=200`);
        return ok(x || []);
      }
      if (action === "report/summary") {
        const from = String(u.searchParams.get("from") || (/* @__PURE__ */ new Date()).toISOString().slice(0, 10));
        const to = String(u.searchParams.get("to") || from);
        const trips = await db(`transport_trips?organization_id=eq.${a.organization_id}&trip_date=gte.${from}&trip_date=lte.${to}&select=id,status,quantity,quantity_unit`);
        const fuel = await db(`fuel_logs?organization_id=eq.${a.organization_id}&fueled_at=gte.${encodeURIComponent(from + "T00:00:00+07:00")}&fueled_at=lte.${encodeURIComponent(to + "T23:59:59+07:00")}&select=quantity_liters,total_amount`);
        const issues = await db(`maintenance_logs?organization_id=eq.${a.organization_id}&reported_at=gte.${encodeURIComponent(from + "T00:00:00+07:00")}&reported_at=lte.${encodeURIComponent(to + "T23:59:59+07:00")}&maintenance_type=eq.INCIDENT&select=id,status`);
        return ok({ from, to, trips: (trips || []).length, completedTrips: (trips || []).filter((x) => x.status === "COMPLETED").length, fuelLiters: (fuel || []).reduce((s, x) => s + Number(x.quantity_liters || 0), 0), fuelAmount: (fuel || []).reduce((s, x) => s + Number(x.total_amount || 0), 0), issues: (issues || []).length, openIssues: (issues || []).filter((x) => !["COMPLETED", "CANCELLED", "REJECTED"].includes(x.status)).length });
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
