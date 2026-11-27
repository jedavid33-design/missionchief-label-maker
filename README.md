# MissionChief Label Maker

A tiny, free, client-side web app that generates vehicle labels and station
icons for MissionChief, matching Julie's existing label set pixel-for-pixel.

**Live app:** https://jedavid33-design.github.io/missionchief-label-maker/

## Specifications (measured from the existing labels, approved Nov 27, 2026)

- Vehicle labels: exactly **18px tall**; width grows to fit the text —
  the lettering is never shrunk or squeezed.
- Lettering: **12px bold**, Liberation Sans (metric match for Arial),
  bundled with the app so iPad, iPhone and desktop render identically.
- Padding: 6px of background on each side of the lettering; every label
  shares the same baseline.
- Colors: Fire `#C62828`, EMS `#16856B`, Police `#2462AB` — all with white
  lettering. (The Patrol reference label measures blue/white.)
- Station icons: **18×18px**. Border style (white, thick colored border,
  letter): F fire, E EMS, P police. Filled style (solid color, white inset,
  letter): H hospital `#008036`, J jail `#336FB5`.

## Features

- Department tabs, vehicle presets plus a custom type, station + optional
  unit numbers (`Engine 2-3`, or `Ladder 3` with no unit).
- Custom label text override.
- Enlarged + actual-size live previews with exact pixel dimensions.
- Single PNG download, a batch queue with ZIP export, and sequential unit
  generation (e.g. Engine 5-1 → 5-4 in one tap).
- Remembers your last selections on the device. No accounts, no uploads,
  no API keys, no running costs — everything renders in the browser.

## Station Map

A Leaflet + OpenStreetMap planning map, centered on Delray Beach, seeded
with every fire and police station in Palm Beach County from OpenStreetMap
(117 fire, 50 police; fetched Nov 27, 2026). EMS has no standalone stations
in the data — add them by hand or use "Add EMS station here" on any station
to co-locate one.

- Each station is **Available**, **Planned**, or **Built** (✓ badge), shown
  on department-colored markers: fire red, EMS teal, police yellow.
- Station details hold the real-world name and address plus Julie's game
  name/number, vehicle bays, assigned vehicles and notes — all autosaved
  in the browser, keyed by station id so seed refreshes keep her progress.
- "Generate vehicle label" (per station or per assigned vehicle) jumps to
  the label maker with department, station number and vehicle filled in.
- Planning tools: department/status filters, hide-built, nearest-unbuilt
  with distance, a planned construction queue sorted by proximity, a
  searchable checklist view, and per-department dashboard counts.
- **Export / Import backup** (JSON) moves all progress between devices.
- Adding more geography later = adding entries to `stations-data.js`
  (same fields); no code changes needed.

Map data © OpenStreetMap contributors (ODbL). Tiles per the OSM tile usage
policy; Leaflet 1.9.4 via CDN. The map tracks in-game construction only —
no connection to any real emergency dispatch system.

## Files

- `index.html`, `style.css`, `map.css` — the page
- `config.js` — every color, size, preset and icon definition in one place
- `lib.js` — label text rules, filenames, and the ZIP writer
- `app.js` — canvas rendering and UI
- `map.js` — the Station Map module
- `stations-data.js` — station seed geography (OpenStreetMap)
- `fonts/` — the bundled label font (SIL Open Font License 1.1)
