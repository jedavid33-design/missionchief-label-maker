/* MissionChief Label Maker — rendering and UI.
   Rendering rule (from the approved samples): draw the lettering once at the
   fixed 12px size, find the exact ink edges, then give the label 6px of
   background on each side. The letters are never scaled or squeezed. */
"use strict";

const $ = (id) => document.getElementById(id);
const state = {
  mode: "labels",
  dept: "fire",
  vehicle: "Engine",
  customType: "",
  station: "5",
  unit: "2",
  customText: "",
  building: "fireStation",
};
const batch = []; // { name, blob, url }
let currentLabel = null; // { canvas, blob, name }
let currentIcon = null;

/* ---------- canvas helpers ---------- */

function inkBounds(canvas) {
  const ctx = canvas.getContext("2d");
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  let left = Infinity, right = -1, top = Infinity, bottom = -1;
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      if (data[(y * canvas.width + x) * 4 + 3] >= 32) {
        if (x < left) left = x;
        if (x > right) right = x;
        if (y < top) top = y;
        if (y > bottom) bottom = y;
      }
    }
  }
  return right < 0 ? null : { left, right, top, bottom };
}

function renderLabelCanvas(text, deptKey) {
  const spec = CONFIG.label;
  const dept = CONFIG.departments[deptKey];
  let width = Math.max(48, text.length * 10 + 32);
  let tmp = null, bounds = null;
  for (let attempt = 0; attempt < 4; attempt++) {
    tmp = document.createElement("canvas");
    tmp.width = width;
    tmp.height = spec.height;
    const ctx = tmp.getContext("2d");
    ctx.font = `${spec.fontWeight} ${spec.fontPx}px ${spec.fontFamily}`;
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = dept.fg;
    ctx.fillText(text, 0, spec.baselineY);
    bounds = inkBounds(tmp);
    if (!bounds) return null;
    if (bounds.right < width - 1) break;
    width *= 2;
  }
  const inkW = bounds.right - bounds.left + 1;
  const out = document.createElement("canvas");
  out.width = inkW + spec.padX * 2;
  out.height = spec.height;
  const octx = out.getContext("2d");
  octx.fillStyle = dept.bg;
  octx.fillRect(0, 0, out.width, out.height);
  octx.drawImage(tmp, bounds.left, 0, inkW, spec.height, spec.padX, 0, inkW, spec.height);
  return out;
}

function renderIconCanvas(buildingKey) {
  const spec = CONFIG.icon;
  const b = CONFIG.buildings[buildingKey];
  const size = spec.size;
  const out = document.createElement("canvas");
  out.width = size;
  out.height = size;
  const ctx = out.getContext("2d");
  if (b.style === "filled") {
    ctx.fillStyle = b.color;
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(spec.inset, spec.inset, size - spec.inset * 2, size - spec.inset * 2);
  } else {
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = b.color;
    const w = spec.borderWidth;
    ctx.fillRect(0, 0, size, w);
    ctx.fillRect(0, size - w, size, w);
    ctx.fillRect(0, 0, w, size);
    ctx.fillRect(size - w, 0, w, size);
  }
  // Letter, centered by its ink.
  const tmp = document.createElement("canvas");
  tmp.width = 36;
  tmp.height = 36;
  const tctx = tmp.getContext("2d");
  tctx.font = `${spec.fontWeight} ${spec.fontPx}px ${spec.fontFamily}`;
  tctx.textBaseline = "alphabetic";
  tctx.fillStyle = b.color;
  tctx.fillText(b.letter, 10, 25);
  const bounds = inkBounds(tmp);
  if (bounds) {
    const inkW = bounds.right - bounds.left + 1;
    const inkH = bounds.bottom - bounds.top + 1;
    const dx = Math.round((size - inkW) / 2) - bounds.left;
    const dy = Math.round((size - inkH) / 2) - bounds.top;
    ctx.drawImage(tmp, dx, dy);
  }
  return out;
}

function canvasBlob(canvas) {
  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}

function saveBlob(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
}

/* ---------- preferences ---------- */

function savePrefs() {
  try { localStorage.setItem("mclm-prefs-v1", JSON.stringify(state)); } catch (e) { /* private mode */ }
}
function loadPrefs() {
  try {
    const raw = localStorage.getItem("mclm-prefs-v1");
    if (raw) Object.assign(state, JSON.parse(raw));
  } catch (e) { /* keep defaults */ }
}

/* ---------- label panel ---------- */

function currentType() {
  return state.vehicle === "__custom" ? state.customType : state.vehicle;
}
function currentText() {
  return composeLabelText({
    type: currentType(),
    station: state.station,
    unit: state.unit,
    customText: state.customText,
  });
}

async function refreshLabelPreview() {
  const text = currentText();
  const canvas = text ? renderLabelCanvas(text, state.dept) : null;
  if (!canvas) {
    currentLabel = null;
    $("previewBig").removeAttribute("src");
    $("previewActual").removeAttribute("src");
    $("dims").textContent = "Type something to make a label";
    $("downloadBtn").disabled = true;
    $("addBtn").disabled = true;
    $("nextBtn").disabled = true;
    return;
  }
  const blob = await canvasBlob(canvas);
  const url = URL.createObjectURL(blob);
  const big = $("previewBig");
  big.src = url;
  big.style.width = Math.min(canvas.width * 6, 520) + "px";
  $("previewActual").src = url;
  $("dims").textContent = `${canvas.width} × ${canvas.height} px — ${fileNameFor(text)}`;
  $("downloadBtn").disabled = false;
  $("addBtn").disabled = false;
  $("nextBtn").disabled = false;
  currentLabel = { canvas, blob, name: fileNameFor(text) };
}

function buildDeptTabs() {
  const wrap = $("deptTabs");
  wrap.innerHTML = "";
  for (const [key, dept] of Object.entries(CONFIG.departments)) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "dept-tab" + (key === state.dept ? " active" : "");
    btn.textContent = dept.name;
    btn.style.background = dept.bg;
    btn.addEventListener("click", () => {
      state.dept = key;
      if (!CONFIG.departments[key].vehicles.includes(state.vehicle) && state.vehicle !== "__custom") {
        state.vehicle = CONFIG.departments[key].vehicles[0];
      }
      buildDeptTabs();
      buildVehicleSelect();
      savePrefs();
      refreshLabelPreview();
    });
    wrap.appendChild(btn);
  }
}

function buildVehicleSelect() {
  const sel = $("vehicleSelect");
  sel.innerHTML = "";
  for (const v of CONFIG.departments[state.dept].vehicles) {
    const opt = document.createElement("option");
    opt.value = v;
    opt.textContent = v;
    sel.appendChild(opt);
  }
  const custom = document.createElement("option");
  custom.value = "__custom";
  custom.textContent = "Custom…";
  sel.appendChild(custom);
  sel.value = state.vehicle;
  $("customTypeWrap").classList.toggle("hidden", state.vehicle !== "__custom");
}

/* ---------- icon panel ---------- */

async function refreshIconPreview() {
  const canvas = renderIconCanvas(state.building);
  const blob = await canvasBlob(canvas);
  const url = URL.createObjectURL(blob);
  const big = $("iconPreviewBig");
  big.src = url;
  big.style.width = "144px";
  $("iconPreviewActual").src = url;
  currentIcon = { canvas, blob, name: fileNameFor(CONFIG.buildings[state.building].name) };
}

function buildBuildingGrid() {
  const wrap = $("buildingGrid");
  wrap.innerHTML = "";
  for (const [key, b] of Object.entries(CONFIG.buildings)) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "building-btn" + (key === state.building ? " active" : "");
    const img = document.createElement("img");
    img.alt = "";
    const canvas = renderIconCanvas(key);
    canvas.toBlob((blob) => { if (blob) img.src = URL.createObjectURL(blob); }, "image/png");
    const span = document.createElement("span");
    span.textContent = b.name;
    btn.appendChild(img);
    btn.appendChild(span);
    btn.addEventListener("click", () => {
      state.building = key;
      buildBuildingGrid();
      savePrefs();
      refreshIconPreview();
    });
    wrap.appendChild(btn);
  }
}

/* ---------- batch ---------- */

function renderBatch() {
  const list = $("batchList");
  list.innerHTML = "";
  if (!batch.length) {
    const p = document.createElement("p");
    p.className = "empty-note";
    p.textContent = "Nothing queued yet. Make a label and tap “Add to batch”.";
    list.appendChild(p);
  }
  batch.forEach((item, i) => {
    const row = document.createElement("div");
    row.className = "batch-item";
    const img = document.createElement("img");
    img.src = item.url;
    img.alt = "";
    img.style.height = "36px";
    const name = document.createElement("span");
    name.className = "bname";
    name.textContent = item.name;
    const rm = document.createElement("button");
    rm.type = "button";
    rm.className = "bremove";
    rm.textContent = "✕";
    rm.setAttribute("aria-label", "Remove " + item.name);
    rm.addEventListener("click", () => {
      URL.revokeObjectURL(item.url);
      batch.splice(i, 1);
      renderBatch();
    });
    row.appendChild(img);
    row.appendChild(name);
    row.appendChild(rm);
    list.appendChild(row);
  });
  $("batchCount").textContent = batch.length ? `(${batch.length})` : "";
  $("zipBtn").disabled = !batch.length;
  $("clearBtn").disabled = !batch.length;
}

async function addCanvasToBatch(canvas, name) {
  const blob = await canvasBlob(canvas);
  if (!blob) return;
  batch.push({ name, blob, url: URL.createObjectURL(blob) });
  renderBatch();
}

async function downloadZip() {
  if (!batch.length) return;
  const names = dedupeNames(batch.map((i) => i.name));
  const files = [];
  for (let i = 0; i < batch.length; i++) {
    const buf = new Uint8Array(await batch[i].blob.arrayBuffer());
    files.push({ name: names[i], data: buf });
  }
  saveBlob(makeZipBlob(files), "missionchief-labels.zip");
}

/* ---------- wiring ---------- */

function setMode(mode) {
  state.mode = mode;
  $("modeLabels").classList.toggle("active", mode === "labels");
  $("modeIcons").classList.toggle("active", mode === "icons");
  $("modeMap").classList.toggle("active", mode === "map");
  $("labelPanel").classList.toggle("hidden", mode !== "labels");
  $("iconPanel").classList.toggle("hidden", mode !== "icons");
  $("mapPanel").classList.toggle("hidden", mode !== "map");
  $("batchCard").classList.toggle("hidden", mode === "map");
  savePrefs();
  if (typeof window.mclmOnModeChange === "function") window.mclmOnModeChange(mode);
}

/* Called by the Station Map: jump to the label generator with the station's
   department, game number and (optionally) a vehicle pre-filled. */
window.mclmGoToLabel = function ({ dept, station, type, unit }) {
  if (dept && CONFIG.departments[dept]) {
    state.dept = dept;
    buildDeptTabs();
  }
  if (type) {
    if (CONFIG.departments[state.dept].vehicles.includes(type)) {
      state.vehicle = type;
    } else {
      state.vehicle = "__custom";
      state.customType = type;
      $("customType").value = type;
    }
    buildVehicleSelect();
  }
  if (station !== undefined && station !== null && station !== "") {
    state.station = String(station);
    $("station").value = state.station;
  }
  if (unit !== undefined && unit !== null) {
    state.unit = String(unit);
    $("unit").value = state.unit;
  }
  state.customText = "";
  $("customText").value = "";
  setMode("labels");
  savePrefs();
  refreshLabelPreview();
  window.scrollTo({ top: 0, behavior: "smooth" });
};

function bump(field, dir) {
  const n = parseInt(state[field], 10);
  const next = Number.isNaN(n) ? (dir > 0 ? 1 : 0) : Math.max(0, n + dir);
  state[field] = String(next);
  $(field).value = state[field];
  savePrefs();
  refreshLabelPreview();
}

async function init() {
  loadPrefs();
  if (!CONFIG.departments[state.dept]) state.dept = "fire";
  if (!CONFIG.buildings[state.building]) state.building = "fireStation";

  $("customType").value = state.customType;
  $("station").value = state.station;
  $("unit").value = state.unit;
  $("customText").value = state.customText;

  buildDeptTabs();
  buildVehicleSelect();
  setMode(["icons", "map"].includes(state.mode) ? state.mode : "labels");
  renderBatch();

  $("modeLabels").addEventListener("click", () => setMode("labels"));
  $("modeIcons").addEventListener("click", () => setMode("icons"));
  $("modeMap").addEventListener("click", () => setMode("map"));

  $("vehicleSelect").addEventListener("change", (e) => {
    state.vehicle = e.target.value;
    $("customTypeWrap").classList.toggle("hidden", state.vehicle !== "__custom");
    savePrefs();
    refreshLabelPreview();
  });
  $("customType").addEventListener("input", (e) => { state.customType = e.target.value; savePrefs(); refreshLabelPreview(); });
  $("station").addEventListener("input", (e) => { state.station = e.target.value; savePrefs(); refreshLabelPreview(); });
  $("unit").addEventListener("input", (e) => { state.unit = e.target.value; savePrefs(); refreshLabelPreview(); });
  $("customText").addEventListener("input", (e) => { state.customText = e.target.value; savePrefs(); refreshLabelPreview(); });
  document.querySelectorAll(".step").forEach((btn) => {
    btn.addEventListener("click", () => bump(btn.dataset.target, parseInt(btn.dataset.dir, 10)));
  });

  $("downloadBtn").addEventListener("click", () => { if (currentLabel) saveBlob(currentLabel.blob, currentLabel.name); });
  $("addBtn").addEventListener("click", async () => { if (currentLabel) await addCanvasToBatch(currentLabel.canvas, currentLabel.name); });
  $("nextBtn").addEventListener("click", async () => {
    if (!currentLabel) return;
    await addCanvasToBatch(currentLabel.canvas, currentLabel.name);
    if (state.unit.trim() !== "" && !Number.isNaN(parseInt(state.unit, 10))) bump("unit", 1);
    else bump("station", 1);
  });
  $("seqBtn").addEventListener("click", async () => {
    const texts = sequenceTexts({
      type: currentType(),
      station: state.station,
      unitFrom: $("seqFrom").value,
      unitTo: $("seqTo").value,
    });
    for (const t of texts) {
      const canvas = renderLabelCanvas(t, state.dept);
      if (canvas) await addCanvasToBatch(canvas, fileNameFor(t));
    }
  });

  $("iconDownloadBtn").addEventListener("click", () => { if (currentIcon) saveBlob(currentIcon.blob, currentIcon.name); });
  $("iconAddBtn").addEventListener("click", async () => { if (currentIcon) await addCanvasToBatch(currentIcon.canvas, currentIcon.name); });

  $("zipBtn").addEventListener("click", downloadZip);
  $("clearBtn").addEventListener("click", () => {
    batch.forEach((i) => URL.revokeObjectURL(i.url));
    batch.length = 0;
    renderBatch();
  });

  // The bundled font must be in before anything is measured or drawn,
  // otherwise the first render would use a fallback font.
  try {
    await Promise.race([
      Promise.all([
        document.fonts.load(`${CONFIG.label.fontWeight} ${CONFIG.label.fontPx}px ${CONFIG.label.fontFamily}`),
        document.fonts.load(`${CONFIG.icon.fontWeight} ${CONFIG.icon.fontPx}px ${CONFIG.icon.fontFamily}`),
      ]),
      new Promise((r) => setTimeout(r, 3000)),
    ]);
  } catch (e) { /* fall through and render anyway */ }
  buildBuildingGrid();
  refreshLabelPreview();
  refreshIconPreview();
}

document.addEventListener("DOMContentLoaded", init);
