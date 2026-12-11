function createReader(db) {
  const fetch = () => {
    throw new Error("NETWORK_DISABLED");
  };
  const SB = "", SERVICE = "";
  const H = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type,authorization", "Access-Control-Allow-Methods": "GET,OPTIONS", "Content-Type": "application/json" };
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
    const aa = await db(`app_accounts?id=eq.${ss[0].account_id}&is_active=eq.true&select=id,organization_id,profile_id,role_code,profiles(full_name,phone)`);
    return aa?.[0] || null;
  }
  function startFor(range) {
    if (range === "all") return null;
    const d = new Date(Date.now() + 7 * 36e5);
    d.setUTCHours(0, 0, 0, 0);
    if (range === "month") d.setUTCDate(1);
    if (range === "week") d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7);
    return new Date(d.getTime() - 7 * 36e5);
  }
  function scope(role, profileId, col) {
    return ["ADMIN", "MANAGER"].includes(role) ? "" : `&${col}=eq.${profileId}`;
  }
  function assetName(r) {
    return r?.assets?.plate_number || r?.assets?.name || r?.assets?.code || "";
  }
  async function detail(a, type, id) {
    if (type === "trip") {
      const x = await db(`transport_trips?id=eq.${encodeURIComponent(id)}&organization_id=eq.${a.organization_id}${scope(a.role_code, a.profile_id, "driver_profile_id")}&select=id,trip_date,started_at,ended_at,origin,destination,status,cargo_type,quantity,quantity_unit,distance_km,odometer_start,odometer_end,note,assets(code,name,plate_number),routes(name)&limit=1`);
      const r = x?.[0];
      if (!r) return null;
      const ev = await db(`trip_events?trip_id=eq.${r.id}&organization_id=eq.${a.organization_id}&select=event_type,event_at,latitude,longitude,note&order=event_at.asc`);
      const st = (ev || []).find((e) => e.event_type === "START") || null;
      const en = [...ev || []].reverse().find((e) => e.event_type === "COMPLETE") || null;
      return { id: r.id, type: "trip", title: `Chuy\u1EBFn ${assetName(r)}`, asset: assetName(r), route: r.routes?.name || "", origin: r.origin || "", destination: r.destination || "", startedAt: r.started_at, endedAt: r.ended_at, status: r.status, cargoType: r.cargo_type || "", quantity: r.quantity, quantityUnit: r.quantity_unit || "", distanceKm: r.distance_km, odometerStart: r.odometer_start, odometerEnd: r.odometer_end, note: r.note || "", startLocation: st ? { time: st.event_at, latitude: st.latitude, longitude: st.longitude, note: st.note || "" } : null, endLocation: en ? { time: en.event_at, latitude: en.latitude, longitude: en.longitude, note: en.note || "" } : null };
    }
    if (type === "fuel") {
      const x = await db(`fuel_logs?id=eq.${encodeURIComponent(id)}&organization_id=eq.${a.organization_id}${scope(a.role_code, a.profile_id, "operator_profile_id")}&select=id,fueled_at,quantity_liters,meter_value,supplier,unit_price,total_amount,note,latitude,longitude,gps_status,assets(code,name,plate_number)&limit=1`);
      const r = x?.[0];
      if (!r) return null;
      return { id: r.id, type: "fuel", title: `\u0110\u1ED5 d\u1EA7u ${assetName(r)}`, asset: assetName(r), time: r.fueled_at, quantityLiters: r.quantity_liters, meterValue: r.meter_value, supplier: r.supplier || "", unitPrice: r.unit_price, totalAmount: r.total_amount, note: r.note || "", location: { latitude: r.latitude, longitude: r.longitude, gpsStatus: r.gps_status || "" } };
    }
    if (type === "issue" || type === "repair") {
      const mt = type === "repair" ? "REPAIR" : "INCIDENT";
      const x = await db(`maintenance_logs?id=eq.${encodeURIComponent(id)}&organization_id=eq.${a.organization_id}${scope(a.role_code, a.profile_id, "reported_by")}&maintenance_type=eq.${mt}&select=id,reported_at,description,severity,status,quotation_amount,actual_amount,vendor,started_at,completed_at,note,metadata,assets(code,name,plate_number)&limit=1`);
      const r = x?.[0];
      if (!r) return null;
      const m = r.metadata || {};
      return { id: r.id, type, title: `${type === "repair" ? "S\u1EEDa ch\u1EEFa" : "S\u1EF1 c\u1ED1"} ${assetName(r)}`, asset: assetName(r), time: r.reported_at, description: r.description || "", issueType: m.issue_type || "", severity: r.severity || "", status: r.status || "", vendor: r.vendor || "", quotationAmount: r.quotation_amount, actualAmount: r.actual_amount, startedAt: r.started_at, completedAt: r.completed_at, note: r.note || "", location: { latitude: m.latitude ?? null, longitude: m.longitude ?? null, gpsStatus: m.gps_status || "" } };
    }
    if (type === "shift") {
      const x = await db(`operation_sessions?id=eq.${encodeURIComponent(id)}&organization_id=eq.${a.organization_id}${scope(a.role_code, a.profile_id, "operator_profile_id")}&select=id,started_at,ended_at,start_meter,end_meter,working_hours,work_content,location_note,start_latitude,start_longitude,end_latitude,end_longitude,status,notes,assets(code,name,plate_number),work_types(name)&limit=1`);
      const r = x?.[0];
      if (!r) return null;
      return { id: r.id, type: "shift", title: `Ca ${assetName(r)}`, asset: assetName(r), workType: r.work_types?.name || "", startedAt: r.started_at, endedAt: r.ended_at, startMeter: r.start_meter, endMeter: r.end_meter, workingHours: r.working_hours, status: r.status, workContent: r.work_content || "", locationNote: r.location_note || "", note: r.notes || "", startLocation: { latitude: r.start_latitude, longitude: r.start_longitude }, endLocation: { latitude: r.end_latitude, longitude: r.end_longitude } };
    }
    return null;
  }
  return (async (req) => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: H });
    try {
      const u = new URL(req.url);
      const a = await auth(u.searchParams.get("token") || "");
      if (!a) return fail("Phi\xEAn \u0111\u0103ng nh\u1EADp kh\xF4ng h\u1EE3p l\u1EC7.", 401);
      const action = u.searchParams.get("action") || "history";
      if (action === "detail") {
        const type2 = u.searchParams.get("type") || "", id = u.searchParams.get("id") || "";
        if (!type2 || !id) return fail("Thi\u1EBFu th\xF4ng tin chi ti\u1EBFt.", 400);
        const d = await detail(a, type2, id);
        return d ? ok(d) : fail("Kh\xF4ng t\xECm th\u1EA5y d\u1EEF li\u1EC7u.", 404);
      }
      const range = u.searchParams.get("range") || "today";
      const type = u.searchParams.get("type") || "all";
      let start = startFor(range);
      if (range === "shift") {
        const active = await db(`operation_sessions?organization_id=eq.${a.organization_id}${scope(a.role_code, a.profile_id, "operator_profile_id")}&status=eq.OPEN&select=started_at&order=started_at.desc&limit=1`);
        const trip = await db(`transport_trips?organization_id=eq.${a.organization_id}${scope(a.role_code, a.profile_id, "driver_profile_id")}&status=eq.IN_PROGRESS&select=started_at&order=started_at.desc&limit=1`);
        const candidates = [active?.[0]?.started_at, trip?.[0]?.started_at].filter(Boolean).map((x) => new Date(x));
        if (candidates.length) start = new Date(Math.min(...candidates.map((x) => x.getTime())));
      }
      const tf = start ? `&started_at=gte.${encodeURIComponent(start.toISOString())}` : "";
      const ff = start ? `&fueled_at=gte.${encodeURIComponent(start.toISOString())}` : "";
      const mf = start ? `&reported_at=gte.${encodeURIComponent(start.toISOString())}` : "";
      const sf = start ? `&started_at=gte.${encodeURIComponent(start.toISOString())}` : "";
      let events = [];
      let tripCount = 0, fuelLiters = 0, operationalEventCount = 0;
      if (type === "all" || type === "trip") {
        const x = await db(`transport_trips?organization_id=eq.${a.organization_id}${scope(a.role_code, a.profile_id, "driver_profile_id")}${tf}&select=id,trip_date,started_at,ended_at,origin,destination,status,cargo_type,assets(code,name,plate_number),routes(name)&order=started_at.desc.nullslast&limit=200`);
        tripCount = (x || []).length;
        events.push(...(x || []).map((r) => ({ id: r.id, type: "trip", time: r.started_at || r.trip_date, title: `Chuy\u1EBFn ${assetName(r)}`, subtitle: `${r.origin || ""} \u2192 ${r.destination || ""}`, status: r.status, route: r.routes?.name || "", clickable: true })));
      }
      if (type === "all" || type === "operation" || type === "fuel") {
        const x = await db(`fuel_logs?organization_id=eq.${a.organization_id}${scope(a.role_code, a.profile_id, "operator_profile_id")}${ff}&select=id,fueled_at,quantity_liters,meter_value,note,assets(code,name,plate_number)&order=fueled_at.desc&limit=200`);
        fuelLiters = (x || []).reduce((s, r) => s + Number(r.quantity_liters || 0), 0);
        operationalEventCount += (x || []).length;
        events.push(...(x || []).map((r) => ({ id: r.id, type: "fuel", time: r.fueled_at, title: `\u0110\u1ED5 d\u1EA7u ${assetName(r)}`, subtitle: `${Number(r.quantity_liters || 0).toLocaleString("vi-VN")} l\xEDt`, note: r.note || "", clickable: true })));
      }
      if (type === "all" || type === "operation" || type === "issue") {
        const x = await db(`maintenance_logs?organization_id=eq.${a.organization_id}${scope(a.role_code, a.profile_id, "reported_by")}${mf}&maintenance_type=eq.INCIDENT&select=id,reported_at,description,severity,status,assets(code,name,plate_number)&order=reported_at.desc&limit=200`);
        operationalEventCount += (x || []).length;
        events.push(...(x || []).map((r) => ({ id: r.id, type: "issue", time: r.reported_at, title: `S\u1EF1 c\u1ED1 ${assetName(r)}`, subtitle: r.description || "", status: r.status, severity: r.severity || "", clickable: true })));
      }
      if (type === "all" || type === "operation" || type === "repair") {
        const x = await db(`maintenance_logs?organization_id=eq.${a.organization_id}${scope(a.role_code, a.profile_id, "reported_by")}${mf}&maintenance_type=eq.REPAIR&select=id,reported_at,description,status,assets(code,name,plate_number)&order=reported_at.desc&limit=200`);
        operationalEventCount += (x || []).length;
        events.push(...(x || []).map((r) => ({ id: r.id, type: "repair", time: r.reported_at, title: `S\u1EEDa ch\u1EEFa ${assetName(r)}`, subtitle: r.description || "", status: r.status, clickable: true })));
      }
      if (type === "all" || type === "shift") {
        const x = await db(`operation_sessions?organization_id=eq.${a.organization_id}${scope(a.role_code, a.profile_id, "operator_profile_id")}${sf}&select=id,started_at,ended_at,status,working_hours,assets(code,name,plate_number),work_types(name)&order=started_at.desc&limit=200`);
        events.push(...(x || []).map((r) => ({ id: r.id, type: "shift", time: r.started_at, title: `Ca ${assetName(r)}`, subtitle: r.work_types?.name || "", status: r.status, hours: r.working_hours || null, clickable: true })));
      }
      events.sort((a2, b) => new Date(b.time || 0).getTime() - new Date(a2.time || 0).getTime());
      return ok({ range, type, stats: { tripCount, fuelLiters: Number(fuelLiters.toFixed(2)), operationalEventCount, eventCount: operationalEventCount }, events: events.slice(0, 200) });
    } catch (e) {
      return fail("Kh\xF4ng t\u1EA3i \u0111\u01B0\u1EE3c nh\u1EADt k\xFD.", 500);
    }
  });
}
export {
  createReader as default
};
