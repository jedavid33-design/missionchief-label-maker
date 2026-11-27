/* Station Map module — MissionChief Label Maker.
   Seed geography comes from stations-data.js (OpenStreetMap). Everything
   Julie decides — construction status, game names/numbers, vehicles, bays,
   notes, and stations she adds herself — lives in a separate localStorage
   overlay keyed by station id, so refreshing the seed data never erases
   her progress. In-game tracking only; no link to any real dispatch. */
"use strict";

const MC_DEPT = {
  fire:   { label: "Fire",   letter: "F", color: "#C62828" },
  ems:    { label: "EMS",    letter: "E", color: "#16856B" },
  police: { label: "Police", letter: "P", color: "#E8A100" },
};
const MC_CENTER = [26.4615, -80.0728]; // Delray Beach
const MC_STORE_KEY = "mclm-stations-v1";

const mcState = {
  view: "map",
  deptFilter: { fire: true, ems: true, police: true },
  statusFilter: "all",
  hideBuilt: false,
  search: "",
  sort: "name",
  selectedId: null,
  adding: false,
};

let mcUser = loadMcUser();
let mcMap = null;
let mcLayer = null;

function loadMcUser() {
  try {
    const raw = localStorage.getItem(MC_STORE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        return { byId: parsed.byId || {}, manual: parsed.manual || [] };
      }
    }
  } catch (e) { /* fresh start */ }
  return { byId: {}, manual: [] };
}
function saveMcUser() {
  try { localStorage.setItem(MC_STORE_KEY, JSON.stringify(mcUser)); } catch (e) { /* private mode */ }
}

/* ---------- merging seed + overlay ---------- */

function parseStationNumber(name) {
  if (!name) return "";
  const patterns = [/station\s*#?\s*(\d+)/i, /district\s*#?\s*(\d+)/i, /#\s*(\d+)/, /\b(\d+)\s*$/];
  for (const re of patterns) {
    const m = name.match(re);
    if (m) return m[1];
  }
  return "";
}

function defaultGameName(dept, num) {
  return num ? `${MC_DEPT[dept].label} ${num}` : "";
}

function mergedStations() {
  const out = [];
  const seed = Array.isArray(window.STATIONS_SEED) ? window.STATIONS_SEED : [];
  for (const s of seed) {
    const o = mcUser.byId[s.id] || {};
    const num = o.gameNumber !== undefined ? o.gameNumber : parseStationNumber(s.name);
    out.push({
      id: s.id, manual: false,
      name: o.name !== undefined ? o.name : s.name,
      address: o.address !== undefined ? o.address : (s.address || ""),
      dept: s.dept, lat: s.lat, lon: s.lon,
      status: o.status || "available",
      gameNumber: num,
      gameName: o.gameName !== undefined ? o.gameName : defaultGameName(s.dept, num),
      vehicles: Array.isArray(o.vehicles) ? o.vehicles : [],
      bays: o.bays !== undefined ? o.bays : "",
      notes: o.notes || "",
    });
  }
  for (const m of mcUser.manual) {
    out.push({
      id: m.id, manual: true,
      name: m.name || "New Station",
      address: m.address || "",
      dept: m.dept || "fire", lat: m.lat, lon: m.lon,
      status: m.status || "available",
      gameNumber: m.gameNumber || "",
      gameName: m.gameName !== undefined ? m.gameName : defaultGameName(m.dept || "fire", m.gameNumber || ""),
      vehicles: Array.isArray(m.vehicles) ? m.vehicles : [],
      bays: m.bays !== undefined ? m.bays : "",
      notes: m.notes || "",
    });
  }
  return out;
}

function stationById(id) {
  return mergedStations().find((s) => s.id === id) || null;
}

function patchStation(id, patch) {
  const manual = mcUser.manual.find((m) => m.id === id);
  if (manual) {
    Object.assign(manual, patch);
  } else {
    mcUser.byId[id] = Object.assign({}, mcUser.byId[id] || {}, patch);
  }
  saveMcUser();
}

/* ---------- geo ---------- */

function haversineMiles(aLat, aLon, bLat, bLon) {
  const R = 3958.8;
  const dLat = (bLat - aLat) * Math.PI / 180;
  const dLon = (bLon - aLon) * Math.PI / 180;
  const s = Math.sin(dLat / 2) ** 2 +
    Math.cos(aLat * Math.PI / 180) * Math.cos(bLat * Math.PI / 180) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

/* ---------- filtering ---------- */

function visibleStations() {
  const q = mcState.search.trim().toLowerCase();
  return mergedStations().filter((s) => {
    if (!mcState.deptFilter[s.dept]) return false;
    if (mcState.statusFilter !== "all" && s.status !== mcState.statusFilter) return false;
    if (mcState.hideBuilt && s.status === "built") return false;
    if (q) {
      const hay = `${s.name} ${s.gameName} ${s.address} ${s.gameNumber}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function anchorPoint() {
  const sel = mcState.selectedId ? stationById(mcState.selectedId) : null;
  if (sel) return { lat: sel.lat, lon: sel.lon, label: sel.name };
  return { lat: MC_CENTER[0], lon: MC_CENTER[1], label: "Delray Beach" };
}

/* ---------- map ---------- */

function ensureMap() {
  if (mcMap) { renderAllMap(); return; }
  if (typeof L === "undefined") {
    $("map").innerHTML = "<p style='padding:16px;font-weight:600'>The map library couldn't load — check your connection, then reopen this tab. Your checklist and stations still work below.</p>";
    renderAllMap();
    return;
  }
  mcMap = L.map("map").setView(MC_CENTER, 11);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: "&copy; <a href='https://www.openstreetmap.org/copyright'>OpenStreetMap</a> contributors",
  }).addTo(mcMap);
  mcLayer = L.layerGroup().addTo(mcMap);
  mcMap.on("click", onMapClick);
  renderAllMap();
}

function markerIcon(station) {
  const check = station.status === "built" ? "<i class='mk-check'>✓</i>" : "";
  const sel = station.id === mcState.selectedId ? " mk-selected" : "";
  return L.divIcon({
    className: "mk-wrap",
    html: `<div class="mk mk-${station.dept} mk-${station.status}${sel}"><span>${MC_DEPT[station.dept].letter}</span>${check}</div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
}

function renderMarkers() {
  if (!mcMap || !mcLayer) return;
  mcLayer.clearLayers();
  for (const s of visibleStations()) {
    const marker = L.marker([s.lat, s.lon], { icon: markerIcon(s) });
    marker.on("click", () => selectStation(s.id, false));
    marker.bindTooltip(s.gameName || s.name, { direction: "top", offset: [0, -16] });
    marker.addTo(mcLayer);
  }
}

function onMapClick(e) {
  if (!mcState.adding) return;
  mcState.adding = false;
  $("addHint").classList.add("hidden");
  const dept = ["fire", "ems", "police"].find((d) => mcState.deptFilter[d]) || "fire";
  const id = "manual:" + Date.now().toString(36);
  mcUser.manual.push({
    id, name: "New Station", dept,
    lat: Math.round(e.latlng.lat * 1e6) / 1e6,
    lon: Math.round(e.latlng.lng * 1e6) / 1e6,
    address: "", status: "available", gameName: "", gameNumber: "",
    vehicles: [], bays: "", notes: "",
  });
  saveMcUser();
  renderAllMap();
  selectStation(id, false);
}

/* ---------- dashboard ---------- */

function renderDashboard() {
  const all = mergedStations();
  const wrap = $("dash");
  wrap.innerHTML = "";
  for (const dept of ["fire", "ems", "police"]) {
    const rows = all.filter((s) => s.dept === dept);
    const built = rows.filter((s) => s.status === "built").length;
    const planned = rows.filter((s) => s.status === "planned").length;
    const avail = rows.filter((s) => s.status === "available").length;
    const card = document.createElement("div");
    card.className = "dash-card dash-" + dept;
    card.innerHTML =
      `<div class="dash-name">${MC_DEPT[dept].label.toUpperCase()}</div>` +
      `<div class="dash-total">${rows.length}</div>` +
      `<div class="dash-sub">✓ ${built} built · ${planned} planned · ${avail} open</div>`;
    wrap.appendChild(card);
  }
}

/* ---------- checklist + queue ---------- */

function sortStations(list) {
  const anchor = anchorPoint();
  const byName = (a, b) => (a.gameName || a.name).localeCompare(b.gameName || b.name);
  if (mcState.sort === "number") {
    return [...list].sort((a, b) => {
      const na = parseInt(a.gameNumber, 10);
      const nb = parseInt(b.gameNumber, 10);
      if (Number.isNaN(na) && Number.isNaN(nb)) return byName(a, b);
      if (Number.isNaN(na)) return 1;
      if (Number.isNaN(nb)) return -1;
      return na - nb || byName(a, b);
    });
  }
  if (mcState.sort === "distance") {
    return [...list].sort((a, b) =>
      haversineMiles(anchor.lat, anchor.lon, a.lat, a.lon) -
      haversineMiles(anchor.lat, anchor.lon, b.lat, b.lon));
  }
  return [...list].sort(byName);
}

function stationRow(station, anchor) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "st-row";
  const dist = anchor ? haversineMiles(anchor.lat, anchor.lon, station.lat, station.lon) : null;
  btn.innerHTML =
    `<span class="st-dot" style="background:${MC_DEPT[station.dept].color}"></span>` +
    `<span class="st-main"><span class="st-name"></span>` +
    `<span class="st-sub"></span></span>` +
    `<span class="st-status st-${station.status}">${station.status === "built" ? "✓ Built" : station.status[0].toUpperCase() + station.status.slice(1)}</span>`;
  btn.querySelector(".st-name").textContent = station.gameName || station.name;
  btn.querySelector(".st-sub").textContent =
    (station.gameName && station.gameName !== station.name ? station.name + " · " : "") +
    (dist !== null ? dist.toFixed(1) + " mi" : station.address || "");
  btn.addEventListener("click", () => selectStation(station.id, true));
  return btn;
}

function renderList() {
  const listWrap = $("checkList");
  listWrap.innerHTML = "";
  const anchor = anchorPoint();
  const visible = sortStations(visibleStations());
  if (!visible.length) {
    listWrap.innerHTML = "<p class='empty-note'>No stations match the current filters.</p>";
  }
  for (const s of visible) listWrap.appendChild(stationRow(s, anchor));

  // Planned construction queue, nearest first from the anchor.
  const queueBox = $("queueBox");
  queueBox.innerHTML = "";
  const planned = mergedStations()
    .filter((s) => s.status === "planned")
    .sort((a, b) => haversineMiles(anchor.lat, anchor.lon, a.lat, a.lon) -
                    haversineMiles(anchor.lat, anchor.lon, b.lat, b.lon));
  if (planned.length) {
    const title = document.createElement("h3");
    title.className = "queue-title";
    title.textContent = `🚧 Construction queue — nearest to ${anchor.label} first`;
    queueBox.appendChild(title);
    for (const s of planned) queueBox.appendChild(stationRow(s, anchor));
  }
}

/* ---------- details drawer ---------- */

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function selectStation(id, pan) {
  mcState.selectedId = id;
  renderMarkers();
  renderDetails();
  const s = stationById(id);
  if (s && mcMap && pan) mcMap.panTo([s.lat, s.lon]);
  if (s && mcState.view === "list") {
    $("stationDetails").scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
}

function renderDetails() {
  const box = $("stationDetails");
  const s = mcState.selectedId ? stationById(mcState.selectedId) : null;
  if (!s) { box.classList.add("hidden"); box.innerHTML = ""; return; }
  box.classList.remove("hidden");
  const dept = MC_DEPT[s.dept];
  const vehicleOptions = (CONFIG.departments[s.dept] ? CONFIG.departments[s.dept].vehicles : [])
    .map((v) => `<option value="${esc(v)}">${esc(v)}</option>`).join("");
  box.innerHTML = `
    <h3>${esc(s.name)}</h3>
    <p class="addr">${esc(s.address || "No street address on file — add it below.")}</p>
    <p class="coords">${dept.label} · ${s.lat.toFixed(5)}, ${s.lon.toFixed(5)}${s.manual ? " · added by you" : ""}</p>

    <div class="status-btns" role="group" aria-label="Construction status">
      ${["available", "planned", "built"].map((st) =>
        `<button type="button" class="status-btn ${s.status === st ? "on-" + st : ""}" data-status="${st}">${st === "built" ? "✓ Built" : st[0].toUpperCase() + st.slice(1)}</button>`).join("")}
    </div>

    <div class="row">
      <label class="field grow">Game station name
        <input type="text" id="dGameName" value="${esc(s.gameName)}" autocomplete="off">
      </label>
      <label class="field grow">Game number
        <input type="text" id="dGameNumber" inputmode="numeric" value="${esc(s.gameNumber)}" autocomplete="off">
      </label>
      <label class="field grow">Vehicle bays
        <input type="text" id="dBays" inputmode="numeric" value="${esc(s.bays)}" autocomplete="off">
      </label>
    </div>
    <label class="field">Real-world name
      <input type="text" id="dName" value="${esc(s.name)}" autocomplete="off">
    </label>
    <label class="field">Street address
      <input type="text" id="dAddress" value="${esc(s.address)}" autocomplete="off">
    </label>

    <div class="field">Assigned vehicles
      <div id="dVehicles" style="margin-top:6px"></div>
      <div class="row" style="margin-top:6px">
        <select id="dVehicleType" class="grow" style="min-height:52px;font-size:16px;border:2px solid #c4c9cd;border-radius:10px;padding:8px">${vehicleOptions}<option value="__custom">Custom…</option></select>
        <input type="text" id="dVehicleCustom" placeholder="Custom type" class="hidden grow" style="min-height:52px;font-size:16px;border:2px solid #c4c9cd;border-radius:10px;padding:8px" autocomplete="off">
        <input type="text" id="dVehicleUnit" placeholder="Unit #" style="width:92px;min-height:52px;font-size:16px;border:2px solid #c4c9cd;border-radius:10px;padding:8px" inputmode="numeric" autocomplete="off">
        <button type="button" id="dVehicleAdd" style="min-height:52px;padding:0 16px;font-weight:700;border-radius:10px;border:2px solid #90a4ae;background:#fff;cursor:pointer">Add</button>
      </div>
    </div>

    <label class="field">Notes
      <textarea id="dNotes" placeholder="Anything to remember about this station…">${esc(s.notes)}</textarea>
    </label>

    <div class="btn-row">
      <button type="button" id="dLabelBtn" class="primary">🏷 Generate vehicle label</button>
      <button type="button" id="dNearestBtn">Nearest unbuilt</button>
    </div>
    <p id="dNearestOut" class="addr" style="margin-top:8px"></p>
    <div class="btn-row" style="margin-top:8px">
      <button type="button" id="dEmsBtn">Add EMS station here</button>
      ${s.manual ? '<button type="button" id="dDeleteBtn">Delete station</button>' : ""}
      <button type="button" id="dCloseBtn">Close</button>
    </div>`;

  box.querySelectorAll(".status-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      patchStation(s.id, { status: btn.dataset.status });
      renderAllMap();
      renderDetails();
    });
  });
  const bind = (id, key, transform) => {
    const el = $(id);
    el.addEventListener("change", () => {
      patchStation(s.id, { [key]: transform ? transform(el.value) : el.value });
      renderDashboard();
      renderMarkers();
      renderList();
    });
  };
  bind("dGameName", "gameName");
  bind("dGameNumber", "gameNumber", (v) => v.trim());
  bind("dBays", "bays", (v) => v.trim());
  bind("dName", "name");
  bind("dAddress", "address");
  bind("dNotes", "notes");

  const vWrap = $("dVehicles");
  const drawVehicles = () => {
    const fresh = stationById(s.id);
    vWrap.innerHTML = "";
    if (!fresh.vehicles.length) {
      vWrap.innerHTML = "<p class='empty-note'>No vehicles assigned yet.</p>";
    }
    fresh.vehicles.forEach((v, i) => {
      const row = document.createElement("div");
      row.className = "vehicle-row";
      const labelText = composeLabelText({ type: v.type, station: fresh.gameNumber, unit: v.unit, customText: "" });
      row.innerHTML = `<span class="vname"></span>
        <button type="button" class="v-label">🏷 Label</button>
        <button type="button" class="v-del" aria-label="Remove vehicle">✕</button>`;
      row.querySelector(".vname").textContent = labelText || v.type;
      row.querySelector(".v-label").addEventListener("click", () => {
        window.mclmGoToLabel({ dept: fresh.dept, station: fresh.gameNumber, type: v.type, unit: v.unit });
      });
      row.querySelector(".v-del").addEventListener("click", () => {
        const cur = stationById(s.id);
        const vehicles = cur.vehicles.slice();
        vehicles.splice(i, 1);
        patchStation(s.id, { vehicles });
        drawVehicles();
      });
      vWrap.appendChild(row);
    });
  };
  drawVehicles();

  $("dVehicleType").addEventListener("change", (e) => {
    $("dVehicleCustom").classList.toggle("hidden", e.target.value !== "__custom");
  });
  $("dVehicleAdd").addEventListener("click", () => {
    const sel = $("dVehicleType").value;
    const type = sel === "__custom" ? $("dVehicleCustom").value.trim() : sel;
    if (!type) return;
    const cur = stationById(s.id);
    const vehicles = cur.vehicles.concat([{ type, unit: $("dVehicleUnit").value.trim() }]);
    patchStation(s.id, { vehicles });
    $("dVehicleUnit").value = "";
    $("dVehicleCustom").value = "";
    drawVehicles();
  });

  $("dLabelBtn").addEventListener("click", () => {
    const fresh = stationById(s.id);
    const first = fresh.vehicles[0];
    window.mclmGoToLabel({
      dept: fresh.dept,
      station: fresh.gameNumber,
      type: first ? first.type : (CONFIG.departments[fresh.dept].vehicles[0] || ""),
      unit: first ? first.unit : "",
    });
  });

  $("dNearestBtn").addEventListener("click", () => {
    const fresh = stationById(s.id);
    const candidates = mergedStations().filter((x) => x.id !== fresh.id && x.status !== "built");
    if (!candidates.length) {
      $("dNearestOut").textContent = "Every other station is built — nothing unbuilt left. 🎉";
      return;
    }
    candidates.sort((a, b) =>
      haversineMiles(fresh.lat, fresh.lon, a.lat, a.lon) - haversineMiles(fresh.lat, fresh.lon, b.lat, b.lon));
    const n = candidates[0];
    const d = haversineMiles(fresh.lat, fresh.lon, n.lat, n.lon);
    $("dNearestOut").innerHTML = "";
    const span = document.createElement("span");
    span.textContent = `Nearest unbuilt: ${n.gameName || n.name} (${MC_DEPT[n.dept].label}, ${n.status}) — about ${d.toFixed(1)} mi away. `;
    const go = document.createElement("button");
    go.type = "button";
    go.textContent = "Show it";
    go.style.cssText = "min-height:44px;padding:0 14px;font-weight:700;border-radius:10px;border:2px solid #90a4ae;background:#fff;cursor:pointer";
    go.addEventListener("click", () => {
      if (mcState.view !== "map") setMcView("map");
      selectStation(n.id, true);
    });
    $("dNearestOut").appendChild(span);
    $("dNearestOut").appendChild(go);
  });

  $("dEmsBtn").addEventListener("click", () => {
    const fresh = stationById(s.id);
    const id = "manual:" + Date.now().toString(36);
    mcUser.manual.push({
      id, name: fresh.name + " (EMS)", dept: "ems",
      lat: Math.round((fresh.lat + 0.0004) * 1e6) / 1e6,
      lon: Math.round((fresh.lon + 0.0004) * 1e6) / 1e6,
      address: fresh.address, status: "available",
      gameName: "", gameNumber: fresh.gameNumber,
      vehicles: [], bays: "", notes: "EMS co-located with " + fresh.name,
    });
    saveMcUser();
    if (!mcState.deptFilter.ems) {
      mcState.deptFilter.ems = true;
      document.querySelector('.chip[data-dept="ems"]').classList.add("active");
    }
    renderAllMap();
    selectStation(id, false);
  });

  const del = $("dDeleteBtn");
  if (del) {
    del.addEventListener("click", () => {
      mcUser.manual = mcUser.manual.filter((m) => m.id !== s.id);
      saveMcUser();
      mcState.selectedId = null;
      renderAllMap();
      renderDetails();
    });
  }
  $("dCloseBtn").addEventListener("click", () => {
    mcState.selectedId = null;
    renderMarkers();
    renderDetails();
  });
}

/* ---------- view + wiring ---------- */

function setMcView(view) {
  mcState.view = view;
  $("viewMapBtn").classList.toggle("active", view === "map");
  $("viewListBtn").classList.toggle("active", view === "list");
  $("mapWrap").classList.toggle("hidden", view !== "map");
  $("listWrap").classList.toggle("hidden", view !== "list");
  if (view === "map" && mcMap) setTimeout(() => mcMap.invalidateSize(), 60);
  if (view === "list") renderList();
}

function renderAllMap() {
  renderDashboard();
  renderMarkers();
  renderList();
}

window.mclmOnModeChange = function (mode) {
  if (mode === "map") {
    ensureMap();
    if (mcMap) setTimeout(() => mcMap.invalidateSize(), 80);
  }
};

document.addEventListener("DOMContentLoaded", () => {
  if (!$("mapPanel")) return;
  $("viewMapBtn").addEventListener("click", () => setMcView("map"));
  $("viewListBtn").addEventListener("click", () => setMcView("list"));
  $("mapSearch").addEventListener("input", (e) => {
    mcState.search = e.target.value;
    renderMarkers();
    renderList();
  });
  document.querySelectorAll("#deptChips .chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      const d = chip.dataset.dept;
      mcState.deptFilter[d] = !mcState.deptFilter[d];
      chip.classList.toggle("active", mcState.deptFilter[d]);
      renderMarkers();
      renderList();
    });
  });
  document.querySelectorAll("#statusChips .chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      mcState.statusFilter = chip.dataset.status;
      document.querySelectorAll("#statusChips .chip").forEach((c) =>
        c.classList.toggle("active", c === chip));
      renderMarkers();
      renderList();
    });
  });
  $("hideBuilt").addEventListener("change", (e) => {
    mcState.hideBuilt = e.target.checked;
    renderMarkers();
    renderList();
  });
  $("sortSelect").addEventListener("change", (e) => {
    mcState.sort = e.target.value;
    renderList();
  });
  $("addStationBtn").addEventListener("click", () => {
    if (mcState.view !== "map") setMcView("map");
    ensureMap();
    mcState.adding = true;
    $("addHint").classList.remove("hidden");
    $("addHint").scrollIntoView({ behavior: "smooth", block: "nearest" });
  });
  $("exportBtn").addEventListener("click", () => {
    const payload = {
      app: "missionchief-label-maker",
      kind: "station-map-backup",
      version: 1,
      exportedAt: new Date().toISOString(),
      userData: mcUser,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "station-map-backup.json";
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  });
  $("importFile").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const ud = parsed.userData || parsed;
      if (!ud || typeof ud !== "object" || !("byId" in ud) || !("manual" in ud)) {
        throw new Error("not a station backup");
      }
      mcUser = { byId: ud.byId || {}, manual: ud.manual || [] };
      saveMcUser();
      mcState.selectedId = null;
      renderAllMap();
      renderDetails();
      alert("Backup restored — your stations and progress are back.");
    } catch (err) {
      alert("That file doesn't look like a station map backup — nothing was changed.");
    }
    e.target.value = "";
  });
  renderDashboard();
});
