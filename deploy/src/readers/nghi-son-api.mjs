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
  function newToken() {
    return crypto.randomUUID() + crypto.randomUUID().replaceAll("-", "");
  }
  async function auth(token) {
    if (!token) return null;
    const th = await sha(token);
    const ss = await db(`app_sessions?token_hash=eq.${th}&expires_at=gt.${encodeURIComponent((/* @__PURE__ */ new Date()).toISOString())}&select=id,account_id`);
    if (!ss?.length) return null;
    const aa = await db(`app_accounts?id=eq.${ss[0].account_id}&is_active=eq.true&select=id,organization_id,profile_id,phone,role_code,profiles(full_name,phone)`);
    if (!aa?.length) return null;
    await db(`app_sessions?id=eq.${ss[0].id}`, { method: "PATCH", body: JSON.stringify({ last_seen_at: (/* @__PURE__ */ new Date()).toISOString() }) });
    return aa[0];
  }
  function role(a, ...r) {
    return r.includes(a?.role_code);
  }
  function isDriver(a) {
    return role(a, "DRIVER", "ADMIN", "OWNER");
  }
  function isOperator(a) {
    return role(a, "OPERATOR", "ADMIN", "OWNER");
  }
  async function asset(a, id) {
    if (!id) return null;
    const q = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id) ? `id=eq.${id}` : `code=eq.${encodeURIComponent(id)}`;
    const x = await db(`assets?organization_id=eq.${a.organization_id}&${q}&select=*`);
    return x?.[0] || null;
  }
  async function duplicate(table, a, cid) {
    if (!cid) return null;
    const x = await db(`${table}?organization_id=eq.${a.organization_id}&client_transaction_id=eq.${encodeURIComponent(String(cid))}&select=id&limit=1`);
    return x?.[0] || null;
  }
  async function currentShift(a) {
    const x = await db(`operation_sessions?organization_id=eq.${a.organization_id}&operator_profile_id=eq.${a.profile_id}&status=eq.OPEN&select=*,assets(code,name),work_types(name)&order=started_at.desc&limit=1`);
    if (!x?.length) return null;
    const s = x[0];
    return { SHIFT_ID: s.id, MACHINE_ID: s.assets?.code || s.asset_id, MACHINE_NAME: s.assets?.name || "", WORK_TYPE_ID: s.work_type_id, WORK_TYPE_NAME: s.work_types?.name || "", START_AT: s.started_at, START_HOUR_METER: s.start_meter, STATUS: "ACTIVE" };
  }
  async function currentTrip(a) {
    const x = await db(`transport_trips?organization_id=eq.${a.organization_id}&driver_profile_id=eq.${a.profile_id}&status=eq.IN_PROGRESS&select=*,assets(code,name,plate_number),routes(name)&order=started_at.desc&limit=1`);
    if (!x?.length) return null;
    const t = x[0];
    return { TRIP_ID: t.id, VEHICLE_ID: t.assets?.code || t.vehicle_id, PLATE_NUMBER: t.assets?.plate_number || "", ROUTE_ID: t.route_id, ROUTE_NAME: t.routes?.name || "", ORIGIN: t.origin, DESTINATION: t.destination, START_AT: t.started_at, STATUS: t.status };
  }
  async function context(a, patch) {
    const ex = await db(`operating_context?organization_id=eq.${a.organization_id}&profile_id=eq.${a.profile_id}&select=id`);
    if (ex?.length) await db(`operating_context?id=eq.${ex[0].id}`, { method: "PATCH", body: JSON.stringify({ ...patch, updated_at: (/* @__PURE__ */ new Date()).toISOString() }) });
    else await db("operating_context", { method: "POST", body: JSON.stringify({ organization_id: a.organization_id, profile_id: a.profile_id, ...patch }) });
  }
  async function uploadImage(a, entityType, entityId, label, b64) {
    if (!b64) return;
    const clean = b64.includes(",") ? b64.split(",").pop() : b64;
    const bytes = Uint8Array.from(atob(clean), (c) => c.charCodeAt(0));
    const path = `${a.organization_id}/${entityType}/${entityId}/${Date.now()}-${label}.jpg`;
    const r = await fetch(`${SB}/storage/v1/object/nghi-son-files/${path}`, { method: "POST", headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "Content-Type": "image/jpeg", "x-upsert": "true" }, body: bytes });
    if (!r.ok) throw new Error(await r.text());
    await db("attachments", { method: "POST", body: JSON.stringify({ organization_id: a.organization_id, module_code: "OPERATIONS", entity_type: entityType, entity_id: entityId, storage_provider: "SUPABASE", storage_bucket: "nghi-son-files", storage_path: path, file_name: `${label}.jpg`, mime_type: "image/jpeg", file_size: bytes.length, uploaded_by: a.profile_id, upload_status: "UPLOADED" }) });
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
      if (action === "login") {
        const phone = String(b.phone || "").trim(), pw = String(b.password || "");
        if (!phone || !pw) return fail("Vui l\xF2ng nh\u1EADp s\u1ED1 \u0111i\u1EC7n tho\u1EA1i v\xE0 PIN.");
        const x = await db(`app_accounts?phone=eq.${encodeURIComponent(phone)}&is_active=eq.true&select=id,organization_id,profile_id,phone,role_code,profiles(full_name,phone)`);
        if (!x?.length) return fail("T\xE0i kho\u1EA3n kh\xF4ng t\u1ED3n t\u1EA1i.", "INVALID_LOGIN", 401);
        const good = await db("rpc/verify_app_password", { method: "POST", body: JSON.stringify({ p_phone: phone, p_password: pw }) });
        if (!good) return fail("PIN kh\xF4ng \u0111\xFAng.", "INVALID_LOGIN", 401);
        const raw = newToken();
        await db("app_sessions", { method: "POST", body: JSON.stringify({ account_id: x[0].id, token_hash: await sha(raw), expires_at: new Date(Date.now() + 30 * 864e5).toISOString() }) });
        return ok({ token: raw, user: { PROFILE_ID: x[0].profile_id, PHONE: x[0].phone, FULL_NAME: x[0].profiles?.full_name || "", ROLE: x[0].role_code } });
      }
      const a = await auth(token);
      if (!a) return fail("Phi\xEAn \u0111\u0103ng nh\u1EADp kh\xF4ng h\u1EE3p l\u1EC7 ho\u1EB7c \u0111\xE3 h\u1EBFt h\u1EA1n.", "UNAUTHORIZED", 401);
      if (action === "logout") {
        await db(`app_sessions?token_hash=eq.${await sha(token)}`, { method: "DELETE" });
        return ok(true);
      }
      if (action === "machines") {
        const x = await db(`assets?organization_id=eq.${a.organization_id}&asset_type=in.(MACHINE,EQUIPMENT)&status=eq.ACTIVE&select=id,code,name,current_meter,meter_unit&order=code`);
        return ok((x || []).map((v) => ({ MACHINE_ID: v.code, MACHINE_UUID: v.id, MACHINE_NAME: v.name, HOUR_METER: v.current_meter || 0 })));
      }
      if (action === "vehicles") {
        const x = await db(`assets?organization_id=eq.${a.organization_id}&asset_type=in.(TRUCK,CAR)&status=eq.ACTIVE&select=id,code,name,plate_number,current_meter,meter_unit&order=code`);
        return ok(x || []);
      }
      if (action === "routes") {
        const x = await db(`routes?organization_id=eq.${a.organization_id}&is_active=eq.true&select=id,code,name,origin,destination,distance_km,default_cargo_type&order=name`);
        return ok(x || []);
      }
      if (action === "work-types") {
        const x = await db(`work_types?organization_id=eq.${a.organization_id}&is_active=eq.true&select=id,code,name,description&order=sort_order,name`);
        return ok(x || []);
      }
      if (action === "current-shift") return ok(await currentShift(a));
      if (action === "current-trip") return ok(await currentTrip(a));
      if (action === "shift/start") {
        if (!isOperator(a)) return fail("T\xE0i kho\u1EA3n kh\xF4ng c\xF3 quy\u1EC1n l\xE1i m\xE1y.", "FORBIDDEN", 403);
        if (await currentShift(a)) return fail("B\u1EA1n \u0111ang c\xF3 ca ch\u01B0a k\u1EBFt th\xFAc.", "ACTIVE_SHIFT");
        const du = await duplicate("operation_sessions", a, b.clientTransactionId);
        if (du) return ok({ SHIFT_ID: du.id, DUPLICATE: true });
        const m = await asset(a, String(b.machineId || ""));
        if (!m || !["MACHINE", "EQUIPMENT"].includes(m.asset_type)) return fail("Kh\xF4ng t\xECm th\u1EA5y m\xE1y h\u1EE3p l\u1EC7.", "NOT_FOUND", 404);
        const rows = await db("operation_sessions", { method: "POST", body: JSON.stringify({ organization_id: a.organization_id, site_id: m.site_id, asset_id: m.id, operator_profile_id: a.profile_id, work_type_id: b.workTypeId || null, started_at: (/* @__PURE__ */ new Date()).toISOString(), start_meter: b.startHourMeter ?? null, start_latitude: b.lat || null, start_longitude: b.lng || null, status: "OPEN", created_by: a.profile_id, client_transaction_id: b.clientTransactionId || null }) });
        const s = rows[0];
        await context(a, { current_asset_id: m.id, current_work_type_id: b.workTypeId || null, current_shift_id: s.id });
        await uploadImage(a, "operation_session", s.id, "start", b.startImage);
        return ok({ SHIFT_ID: s.id, MACHINE_ID: m.code, STATUS: "ACTIVE" });
      }
      if (action === "shift/end") {
        const du = await duplicate("operation_sessions", a, b.clientTransactionId);
        const cur = await db(`operation_sessions?organization_id=eq.${a.organization_id}&operator_profile_id=eq.${a.profile_id}&status=eq.OPEN&select=*&order=started_at.desc&limit=1`);
        if (!cur?.length) return du ? ok({ SHIFT_ID: du.id, DUPLICATE: true }) : fail("Kh\xF4ng c\xF3 ca \u0111ang ho\u1EA1t \u0111\u1ED9ng.", "NO_ACTIVE_SHIFT");
        const s = cur[0], end = /* @__PURE__ */ new Date(), hrs = (end.getTime() - new Date(s.started_at).getTime()) / 36e5;
        await db(`operation_sessions?id=eq.${s.id}`, { method: "PATCH", body: JSON.stringify({ ended_at: end.toISOString(), end_meter: b.endHourMeter ?? null, working_hours: Number(hrs.toFixed(2)), end_latitude: b.lat || null, end_longitude: b.lng || null, status: "COMPLETED" }) });
        if (b.endHourMeter != null) await db(`assets?id=eq.${s.asset_id}`, { method: "PATCH", body: JSON.stringify({ current_meter: b.endHourMeter }) });
        await context(a, { current_shift_id: null, current_work_type_id: null });
        await uploadImage(a, "operation_session", s.id, "end", b.endImage);
        return ok({ SHIFT_ID: s.id, STATUS: "COMPLETED" });
      }
      if (action === "trip/start") {
        if (!isDriver(a)) return fail("T\xE0i kho\u1EA3n kh\xF4ng c\xF3 quy\u1EC1n l\xE1i xe.", "FORBIDDEN", 403);
        const du = await duplicate("transport_trips", a, b.clientTransactionId);
        if (du) return ok({ TRIP_ID: du.id, DUPLICATE: true });
        if (await currentTrip(a)) return fail("B\u1EA1n \u0111ang c\xF3 chuy\u1EBFn ch\u01B0a ho\xE0n th\xE0nh.", "ACTIVE_TRIP");
        const v = await asset(a, String(b.vehicleId || ""));
        if (!v || !["TRUCK", "CAR"].includes(v.asset_type)) return fail("Kh\xF4ng t\xECm th\u1EA5y xe h\u1EE3p l\u1EC7.", "NOT_FOUND", 404);
        const rr = await db(`routes?organization_id=eq.${a.organization_id}&id=eq.${String(b.routeId || "")}&is_active=eq.true&select=*`);
        if (!rr?.length) return fail("Vui l\xF2ng ch\u1ECDn tuy\u1EBFn.", "NOT_FOUND", 404);
        const r = rr[0], now = (/* @__PURE__ */ new Date()).toISOString();
        const rows = await db("transport_trips", { method: "POST", body: JSON.stringify({ organization_id: a.organization_id, vehicle_id: v.id, driver_profile_id: a.profile_id, route_id: r.id, trip_date: now.slice(0, 10), started_at: now, origin: r.origin, destination: r.destination, cargo_type: b.cargoType || r.default_cargo_type || null, distance_km: r.distance_km, status: "IN_PROGRESS", created_by: a.profile_id, client_transaction_id: b.clientTransactionId || null }) });
        const t = rows[0];
        await db("trip_events", { method: "POST", body: JSON.stringify({ organization_id: a.organization_id, trip_id: t.id, profile_id: a.profile_id, event_type: "START", event_at: now, latitude: b.lat || null, longitude: b.lng || null, client_transaction_id: b.clientTransactionId ? b.clientTransactionId + "-start" : null }) });
        await context(a, { current_asset_id: v.id, current_route_id: r.id, current_trip_id: t.id });
        return ok({ TRIP_ID: t.id, VEHICLE_ID: v.code, ROUTE_NAME: r.name, STATUS: "IN_PROGRESS" });
      }
      if (action === "trip/pause" || action === "trip/resume") {
        const t = await currentTrip(a);
        if (!t) return fail("Kh\xF4ng c\xF3 chuy\u1EBFn \u0111ang ch\u1EA1y.", "NO_ACTIVE_TRIP");
        const evt = action === "trip/pause" ? "PAUSE" : "RESUME";
        const cid = b.clientTransactionId ? String(b.clientTransactionId) + "-" + evt : null;
        const ex = cid ? await db(`trip_events?organization_id=eq.${a.organization_id}&client_transaction_id=eq.${encodeURIComponent(cid)}&select=id`) : null;
        if (ex?.length) return ok({ TRIP_ID: t.TRIP_ID, DUPLICATE: true });
        await db("trip_events", { method: "POST", body: JSON.stringify({ organization_id: a.organization_id, trip_id: t.TRIP_ID, profile_id: a.profile_id, event_type: evt, event_at: (/* @__PURE__ */ new Date()).toISOString(), latitude: b.lat || null, longitude: b.lng || null, note: b.note || null, client_transaction_id: cid }) });
        return ok({ TRIP_ID: t.TRIP_ID, STATUS: evt });
      }
      if (action === "trip/complete") {
        const t = await currentTrip(a);
        if (!t) {
          const cid = b.clientTransactionId;
          const ex = cid ? await db(`trip_events?organization_id=eq.${a.organization_id}&client_transaction_id=eq.${encodeURIComponent(String(cid) + "-complete")}&select=id,trip_id`) : null;
          return ex?.length ? ok({ TRIP_ID: ex[0].trip_id, DUPLICATE: true }) : fail("Kh\xF4ng c\xF3 chuy\u1EBFn \u0111ang ch\u1EA1y.", "NO_ACTIVE_TRIP");
        }
        const now = (/* @__PURE__ */ new Date()).toISOString();
        await db(`transport_trips?id=eq.${t.TRIP_ID}`, { method: "PATCH", body: JSON.stringify({ ended_at: now, status: "COMPLETED", quantity: b.quantity ?? null, quantity_unit: b.quantityUnit || null, odometer_end: b.odometerEnd ?? null, note: b.note || null }) });
        await db("trip_events", { method: "POST", body: JSON.stringify({ organization_id: a.organization_id, trip_id: t.TRIP_ID, profile_id: a.profile_id, event_type: "COMPLETE", event_at: now, latitude: b.lat || null, longitude: b.lng || null, client_transaction_id: b.clientTransactionId ? String(b.clientTransactionId) + "-complete" : null }) });
        await context(a, { current_trip_id: null, current_route_id: null });
        return ok({ TRIP_ID: t.TRIP_ID, STATUS: "COMPLETED" });
      }
      if (action === "fuel") {
        const du = await duplicate("fuel_logs", a, b.clientTransactionId);
        if (du) return ok({ FUEL_ID: du.id, DUPLICATE: true });
        let aid = null, sid = null;
        const sh = await currentShift(a);
        const tr = await currentTrip(a);
        if (sh) {
          const m = await asset(a, sh.MACHINE_ID);
          aid = m?.id;
          sid = sh.SHIFT_ID;
        } else if (tr) {
          const v = await asset(a, tr.VEHICLE_ID);
          aid = v?.id;
        } else {
          const v = await asset(a, String(b.machineId || b.vehicleId || ""));
          aid = v?.id;
        }
        if (!aid) return fail("Kh\xF4ng x\xE1c \u0111\u1ECBnh \u0111\u01B0\u1EE3c xe/m\xE1y.", "NOT_FOUND");
        const rows = await db("fuel_logs", { method: "POST", body: JSON.stringify({ organization_id: a.organization_id, asset_id: aid, operation_session_id: sid, operator_profile_id: a.profile_id, fueled_at: (/* @__PURE__ */ new Date()).toISOString(), quantity_liters: Number(b.quantity || 0), meter_value: b.hourMeter ?? b.odometer ?? null, note: b.note || null, created_by: a.profile_id, client_transaction_id: b.clientTransactionId || null }) });
        return ok({ FUEL_ID: rows[0].id });
      }
      if (action === "issue" || action === "grease") {
        const du = await duplicate("maintenance_logs", a, b.clientTransactionId);
        if (du) return ok({ ISSUE_ID: du.id, DUPLICATE: true });
        const sh = await currentShift(a), tr = await currentTrip(a);
        const x = await asset(a, String(b.machineId || b.vehicleId || sh?.MACHINE_ID || tr?.VEHICLE_ID || ""));
        if (!x) return fail("Kh\xF4ng x\xE1c \u0111\u1ECBnh \u0111\u01B0\u1EE3c xe/m\xE1y.", "NOT_FOUND");
        const grease = action === "grease";
        const rows = await db("maintenance_logs", { method: "POST", body: JSON.stringify({ organization_id: a.organization_id, asset_id: x.id, reported_by: a.profile_id, maintenance_type: grease ? "GREASING" : "INCIDENT", description: grease ? `B\u01A1m m\u1EE1 - ${b.type || ""} - ${b.reason || ""}` : b.description || "S\u1EF1 c\u1ED1", severity: b.severity || null, status: grease ? "COMPLETED" : "REPORTED", metadata: grease ? { quantity: b.quantity || null, grease_type: b.type || null, reason: b.reason || null, hour_meter: b.hourMeter || null } : { issue_type: b.issueType || null, trip_id: tr?.TRIP_ID || null, shift_id: sh?.SHIFT_ID || null }, note: b.note || null, client_transaction_id: b.clientTransactionId || null }) });
        return ok({ ISSUE_ID: rows[0].id });
      }
      if (action === "issues") {
        const own = role(a, "DRIVER", "OPERATOR") ? `&reported_by=eq.${a.profile_id}` : "";
        const x = await db(`maintenance_logs?organization_id=eq.${a.organization_id}&maintenance_type=eq.INCIDENT${own}&select=*,assets(code,name,plate_number)&order=reported_at.desc&limit=100`);
        return ok((x || []).map((z) => ({ ISSUE_ID: z.id, MACHINE_ID: z.assets?.code, MACHINE_NAME: z.assets?.name || z.assets?.plate_number, ISSUE_TYPE: z.metadata?.issue_type || "S\u1EF1 c\u1ED1", SEVERITY: z.severity, DESCRIPTION: z.description, STATUS: z.status, CREATED_AT: z.reported_at, DATE_TIME: z.reported_at })));
      }
      if (action === "issue/update") {
        if (!role(a, "ADMIN", "OWNER", "MANAGER")) return fail("B\u1EA1n kh\xF4ng c\xF3 quy\u1EC1n c\u1EADp nh\u1EADt s\u1EF1 c\u1ED1.", "FORBIDDEN", 403);
        await db(`maintenance_logs?id=eq.${b.issueId}&organization_id=eq.${a.organization_id}`, { method: "PATCH", body: JSON.stringify({ status: b.status, approver_profile_id: a.profile_id, approved_at: (/* @__PURE__ */ new Date()).toISOString() }) });
        return ok(true);
      }
      if (action === "history") {
        const limit = Math.min(Number(u.searchParams.get("limit") || 50), 100);
        let out = [];
        const own = role(a, "DRIVER", "OPERATOR");
        const sh = await db(`operation_sessions?organization_id=eq.${a.organization_id}${own ? `&operator_profile_id=eq.${a.profile_id}` : ""}&select=*,assets(code,name),work_types(name)&order=started_at.desc&limit=${limit}`);
        out.push(...(sh || []).map((x) => ({ kind: "SHIFT", title: `Ca m\xE1y ${x.assets?.code || ""}`, subtitle: x.work_types?.name || x.work_content || "", time: x.started_at, status: x.status, KIND: "SHIFT", ID: x.id, CREATED_AT: x.started_at })));
        const tr = await db(`transport_trips?organization_id=eq.${a.organization_id}${own ? `&driver_profile_id=eq.${a.profile_id}` : ""}&select=*,assets(code,plate_number),routes(name)&order=created_at.desc&limit=${limit}`);
        out.push(...(tr || []).map((x) => ({ kind: "TRIP", title: `Chuy\u1EBFn ${x.assets?.plate_number || x.assets?.code || ""}`, subtitle: x.routes?.name || `${x.origin || ""} \u2192 ${x.destination || ""}`, time: x.started_at || x.created_at, status: x.status, KIND: "TRIP", ID: x.id, CREATED_AT: x.started_at || x.created_at })));
        const fu = await db(`fuel_logs?organization_id=eq.${a.organization_id}${own ? `&operator_profile_id=eq.${a.profile_id}` : ""}&select=*,assets(code,name,plate_number)&order=fueled_at.desc&limit=${limit}`);
        out.push(...(fu || []).map((x) => ({ kind: "FUEL", title: `\u0110\u1ED5 d\u1EA7u ${x.assets?.plate_number || x.assets?.code || ""}`, subtitle: `${x.quantity_liters} l\xEDt`, time: x.fueled_at, status: "COMPLETED", KIND: "FUEL", ID: x.id, CREATED_AT: x.fueled_at })));
        const mi = await db(`maintenance_logs?organization_id=eq.${a.organization_id}${own ? `&reported_by=eq.${a.profile_id}` : ""}&select=*,assets(code,name,plate_number)&order=reported_at.desc&limit=${limit}`);
        out.push(...(mi || []).map((x) => ({ kind: x.maintenance_type === "GREASING" ? "GREASE" : "ISSUE", title: `${x.maintenance_type === "GREASING" ? "B\u01A1m m\u1EE1" : "S\u1EF1 c\u1ED1"} ${x.assets?.plate_number || x.assets?.code || ""}`, subtitle: x.description, time: x.reported_at, status: x.status, KIND: x.maintenance_type === "GREASING" ? "GREASE" : "ISSUE", ID: x.id, CREATED_AT: x.reported_at })));
        out.sort((x, y) => +new Date(y.time) - +new Date(x.time));
        return ok(out.slice(0, limit));
      }
      if (action === "home") {
        if (role(a, "DRIVER")) return ok({ role: "DRIVER", vehicles: await db(`assets?organization_id=eq.${a.organization_id}&asset_type=in.(TRUCK,CAR)&status=eq.ACTIVE&select=id,code,name,plate_number,current_meter&order=code`), routes: await db(`routes?organization_id=eq.${a.organization_id}&is_active=eq.true&select=id,name,origin,destination,distance_km,default_cargo_type&order=name`), currentTrip: await currentTrip(a) });
        if (role(a, "OPERATOR")) return ok({ role: "OPERATOR", machines: await db(`assets?organization_id=eq.${a.organization_id}&asset_type=in.(MACHINE,EQUIPMENT)&status=eq.ACTIVE&select=id,code,name,current_meter&order=code`), workTypes: await db(`work_types?organization_id=eq.${a.organization_id}&is_active=eq.true&select=id,name&order=sort_order,name`), currentShift: await currentShift(a) });
        return ok({ role: a.role_code });
      }
      if (action === "report/summary") {
        const from = String(u.searchParams.get("from") || (/* @__PURE__ */ new Date()).toISOString().slice(0, 10)), to = String(u.searchParams.get("to") || from);
        const own = role(a, "DRIVER", "OPERATOR");
        const trips = await db(`transport_trips?organization_id=eq.${a.organization_id}&trip_date=gte.${from}&trip_date=lte.${to}${own ? `&driver_profile_id=eq.${a.profile_id}` : ""}&select=id,status`);
        const fuel = await db(`fuel_logs?organization_id=eq.${a.organization_id}&fueled_at=gte.${encodeURIComponent(from + "T00:00:00+07:00")}&fueled_at=lte.${encodeURIComponent(to + "T23:59:59+07:00")}${own ? `&operator_profile_id=eq.${a.profile_id}` : ""}&select=quantity_liters`);
        const issues = await db(`maintenance_logs?organization_id=eq.${a.organization_id}&reported_at=gte.${encodeURIComponent(from + "T00:00:00+07:00")}&reported_at=lte.${encodeURIComponent(to + "T23:59:59+07:00")}${own ? `&reported_by=eq.${a.profile_id}` : ""}&maintenance_type=eq.INCIDENT&select=id,status`);
        return ok({ from, to, trips: (trips || []).length, completedTrips: (trips || []).filter((x) => x.status === "COMPLETED").length, fuelLiters: (fuel || []).reduce((s, x) => s + Number(x.quantity_liters || 0), 0), issues: (issues || []).length, openIssues: (issues || []).filter((x) => !["COMPLETED", "CANCELLED", "REJECTED"].includes(x.status)).length });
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
