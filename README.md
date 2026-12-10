# TAPPA — tap-based indoor navigation for venues

**Every stop is a tap.** TAPPA turns a building into a line of stops:
NFC tags / QR codes at each point of interest open a web page — no app to
install — that shows the stop's content, places the visitor on the building
map, and **computes the route** to the next stop, or to anywhere else in
the venue (café, restrooms, exit), including step-free routing.

Position is the last tag tapped: no GPS, no beacons, no tracking. If a
visitor gets lost, the nearest tag re-localises them and every route is
recomputed from there.

> Renamed from "MediPath" (Dec 2026): TAP + *tappa* (Italian: a stage/stop
> of a journey). Venue-agnostic — museums first, also exhibitions, campuses,
> hospitals.

## This kit

Prepared for development in **Google Antigravity** (or any coding agent):
open this folder as the workspace; `AGENTS.md` is the standing brief.

```
AGENTS.md                  agent brief — read first
docs/DESIGN.md             mobile-first layout & design spec
docs/NAVIGATION.md         the autonomous routing algorithm, specified
data/museum_graph.json     venue graph: nodes, edges, lines (PMA demo)
data/stops.json            Line 1 content: the museum's 10 must-see works
src/router.js              Dijkstra routing + turn-by-turn generation (pure JS)
build.py                   assembles the single-file demo from data/ + src/
index.html                 the generated demo (open it on a phone)
```

## Run the demo

```bash
python3 build.py     # writes index.html
```
Open `index.html` in a mobile browser (or serve the folder, e.g.
`python3 -m http.server`). Try: tap a stop → "Navigate" to the next stop,
the café, or the exit; toggle step-free and watch the route switch from
the stairs to the elevator; use *Print test tags* for a QR dry run.

## The demo venue

Philadelphia Museum of Art, Main Building — data drawn from the museum's
published Visitor Map & Gallery Guide (gallery numbering, entrances,
amenities) and philamuseum.org. **Map geometry and distances are schematic
estimates for proving the algorithm — calibrate on site before real use**
(see `docs/NAVIGATION.md` §5).

Demo only — not affiliated with the Philadelphia Museum of Art.
