# AGENTS.md — TAPPA development brief

You are developing **TAPPA**, a tap-based indoor navigation product for
venues (museums first). Visitors tap NFC tags or scan QR codes placed in
the building; each tap opens a web page (no app install) that knows where
they are, shows content for that stop, and routes them onward with a
computed path on the building map.

This folder is the project root. Read `README.md`, `docs/DESIGN.md` and
`docs/NAVIGATION.md` before writing code — they are the spec.

## The demo you are extending

- Venue: Philadelphia Museum of Art, Main Building.
- One curated line ("Line 1 — Highlights", 10 stops) + free navigation to
  any node (café, store, restrooms, exits, other galleries).
- `index.html` (built by `build.py`) is a working reference implementation:
  schematic floor maps, station UI, graph routing with turn-by-turn
  directions, step-free mode, printable QR test tags.

## Non-negotiable rules

1. **Mobile first.** The phone layout is the product (see DESIGN.md §1).
   Touch targets ≥48px, safe-area padding, no hover-dependent UI.
2. **Vanilla only.** HTML/CSS/JS, no frameworks, no bundlers, no webfonts.
   The demo ships as ONE generated HTML file ≤60 KB (QR lib via CDN ok).
3. **Data is data.** Venue content lives in `data/*.json`; routing logic in
   `src/router.js` (pure functions, no DOM — it is unit-tested in Node).
   Never hardcode a route, a direction sentence, or a gallery number in UI
   code. If a route looks wrong, fix the graph data or the algorithm.
4. **Navigation is computed.** Any start → any destination must come from
   `findRoute`. Hand-written legs are a regression, not a shortcut.
5. **Honesty in the UI.** Demo data is schematic and uncalibrated — keep
   the "schematic map / verify on site" disclaimers until a venue's data
   file is marked calibrated in its `meta`.
6. **Never invent venue facts.** Gallery numbers, hours, prices come from
   the venue's published documents (see `meta.sources` in the graph file).
   Unknown = placeholder, visibly marked.
7. **Position = last tap.** Do not add continuous tracking, accounts, or
   analytics beacons. Deep links (`#sN`, `#mapF`, `#nav:<nodeId>`) must
   work from a cold start.

## Commands

```bash
python3 build.py        # regenerate index.html from data/ + src/
node -e "const R=require('./src/router.js');const g=require('./data/museum_graph.json');console.log(R.findRoute(g,'G100','G364',{stepFree:true}).path.join('>'))"
```

## Definition of done for any change

- `python3 build.py` succeeds; generated JS passes `node --check`.
- Router tests in `docs/NAVIGATION.md` §6 still pass.
- Every screen in DESIGN.md §3 still works at 390×844 with no horizontal
  scroll, and every deep link cold-starts correctly.
- New venue facts cite their source in the data file's `meta.sources`.

## Roadmap (in order — do not skip ahead)

1. Editor: a small tool so a venue can edit its own graph/stops JSON.
2. Calibration mode: walk-and-measure UI to replace estimated weights.
3. Second venue data file (prove the engine is venue-agnostic).
4. Production tag writing (NFC NDEF URLs) + print templates.
