/* Pure helpers for the MissionChief Label Maker: label text composition,
   filenames, and a store-method ZIP writer (no compression — PNGs are
   already compressed). No DOM access here so the logic is testable. */

/* "Engine" + station 5 + unit 2 -> "Engine 5-2"; no unit -> "Ladder 3".
   A non-empty custom text always wins. */
function composeLabelText({ type, station, unit, customText }) {
  const custom = (customText || "").trim();
  if (custom) return custom;
  const t = (type || "").trim();
  const s = (station || "").trim();
  const u = (unit || "").trim();
  let out = t;
  if (s) out += " " + s;
  if (s && u) out += "-" + u;
  else if (!s && u) out += " " + u;
  return out.trim();
}

/* "Engine 5-2" -> "Engine_5-2.png" */
function fileNameFor(text) {
  const base = (text || "label").trim().replace(/\s+/g, "_").replace(/[^\w\-]+/g, "");
  return (base || "label") + ".png";
}

/* Make filenames unique within one ZIP: Engine_2-3.png, Engine_2-3_2.png ... */
function dedupeNames(names) {
  const seen = new Map();
  return names.map((n) => {
    const count = (seen.get(n) || 0) + 1;
    seen.set(n, count);
    if (count === 1) return n;
    return n.replace(/\.png$/i, `_${count}.png`);
  });
}

/* Unit sequence: station fixed, units from..to inclusive (max 50). */
function sequenceTexts({ type, station, unitFrom, unitTo, customText }) {
  const from = parseInt(unitFrom, 10);
  const to = parseInt(unitTo, 10);
  if (Number.isNaN(from) || Number.isNaN(to)) return [];
  const lo = Math.min(from, to);
  const hi = Math.max(from, to);
  if (hi - lo > 49) return [];
  const out = [];
  for (let u = lo; u <= hi; u++) {
    out.push(composeLabelText({ type, station, unit: String(u), customText: "" }));
  }
  return out;
}

/* ---- ZIP writer (store method) ---- */
const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/* files: [{ name: string, data: Uint8Array }] -> Blob (application/zip) */
function makeZipBlob(files) {
  const encoder = new TextEncoder();
  const chunks = [];
  const central = [];
  let offset = 0;
  const u16 = (v) => new Uint8Array([v & 0xff, (v >>> 8) & 0xff]);
  const u32 = (v) => new Uint8Array([v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff]);
  const push = (arr) => { chunks.push(arr); offset += arr.length; };

  for (const file of files) {
    const nameBytes = encoder.encode(file.name);
    const crc = crc32(file.data);
    const localOffset = offset;
    push(u32(0x04034b50)); push(u16(20)); push(u16(0x0800)); push(u16(0));
    push(u16(0)); push(u16(0x21)); push(u32(crc));
    push(u32(file.data.length)); push(u32(file.data.length));
    push(u16(nameBytes.length)); push(u16(0));
    push(nameBytes); push(file.data);
    central.push({ nameBytes, crc, size: file.data.length, localOffset });
  }
  const centralStart = offset;
  for (const entry of central) {
    push(u32(0x02014b50)); push(u16(20)); push(u16(20)); push(u16(0x0800)); push(u16(0));
    push(u16(0)); push(u16(0x21)); push(u32(entry.crc));
    push(u32(entry.size)); push(u32(entry.size));
    push(u16(entry.nameBytes.length)); push(u16(0)); push(u16(0)); push(u16(0)); push(u16(0));
    push(u32(0)); push(u32(entry.localOffset));
    push(entry.nameBytes);
  }
  const cdSize = offset - centralStart;
  push(u32(0x06054b50)); push(u16(0)); push(u16(0));
  push(u16(central.length)); push(u16(central.length));
  push(u32(cdSize)); push(u32(centralStart)); push(u16(0));
  return new Blob(chunks, { type: "application/zip" });
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { composeLabelText, fileNameFor, dedupeNames, sequenceTexts, crc32, makeZipBlob };
}
