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

## Files

- `index.html`, `style.css` — the page
- `config.js` — every color, size, preset and icon definition in one place
- `lib.js` — label text rules, filenames, and the ZIP writer
- `app.js` — canvas rendering and UI
- `fonts/` — the bundled label font (SIL Open Font License 1.1)
