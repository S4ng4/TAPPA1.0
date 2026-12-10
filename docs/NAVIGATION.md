# TAPPA — Autonomous Navigation Algorithm

The demo's navigation is **computed, not scripted**: no route is written by
hand. Given any start node and any destination node, the router finds the
path through the building by itself. This is what turns the original
sequential prototype (fixed next-stop instructions) into a navigation
system with error recovery: wherever the visitor taps a tag, that tap is
their position, and every route is recomputed from there.

## 1. Model — the venue as a graph

Source of truth: `data/museum_graph.json`.

- **Nodes** — places a visitor can be: galleries, halls, junctions,
  entrances, café, store, restrooms, stairs hall, elevator landings.
  Each node: `id`, `name`, `type`, `floor`, schematic `x/y` on a 400×230
  plate per floor, optional `gallery` number.
- **Edges** — walkable connections (corridors, stairs, elevator rides).
  Each edge: `a`, `b`, `m` (weight in metres), `step_free` (false only for
  stairs), optional `via` (`stairs` | `elevator` | corridor default).
- **Lines** — curated sequences of stop nodes (e.g. `highlights`). A line
  is a *playlist of destinations*, not a stored path: the walked route
  between two stops is always the router's output.

## 2. Routing — Dijkstra (`src/router.js`)

`findRoute(graph, fromId, toId, { stepFree })`:

- Classic Dijkstra over edge weights (metres). Graph is tiny (<100 nodes),
  so the simple O(V²) implementation is deliberate — no heap needed.
- **Step-free mode** skips edges with `step_free:false` (the stairs), which
  forces elevator routing between floors. Verified by test: the step-free
  route G100→G364 uses ELEV1→ELEV2→ELEV3 and no stairs edge.
- Returns `{ path, edges, distance_m, minutes }`; minutes assume 1.2 m/s,
  rounded to the nearest 0.5. Returns `null` when unreachable — the UI must
  say so plainly instead of failing silently.
- `lineRoute(graph, stopIds, opts)` concatenates per-leg shortest paths
  into the full line route (demo line total: 763 m of walking).

## 3. Turn-by-turn generation

`directionsFor(graph, route)` converts a node path into sentences:

- Vertical edges become explicit instructions ("Take the elevator up to
  Floor 3." / "Take the stairs down to Floor 1 — …").
- For corridor edges, a **bearing** is computed from node coordinates
  (screen plate: x east, y south → compass bearing). The turn between
  consecutive bearings is classified:
  ≤30° "Continue straight", ≤75° "Bear left/right", ≤165° "Turn
  left/right", above "Turn back".
- Each step names the next node and its edge length ("Head toward Gallery
  104 — about 24 m."). Arrival line names the destination (+ gallery no.).
- Bearings reset after any floor change (a new floor starts with
  "Head toward …").

## 4. Position & re-routing

- The visitor's position is **the last tapped node**. Every tag in the
  building carries its node's deep link, so any tap anywhere re-localises
  the visitor exactly — no GPS, no beacons, no drift.
- Getting lost is therefore a solved state: tap the nearest tag, and the
  Navigator recomputes from there. This is the core product claim and must
  survive every refactor.
- There is deliberately **no continuous tracking**: TAPPA knows where you
  are only when you tap. Say this in the UI copy where relevant; it is a
  privacy feature, not a limitation to hide.

## 5. Calibration — the honest part

- Node coordinates and edge weights in the demo data are **estimates from
  the published floor plan** (plate ≈ 0.5 m/unit). They are good enough to
  prove the algorithm, not to guide a real visitor.
- Production calibration procedure (on site, ~half a day):
  1. Walk every edge with a measuring wheel or laser; replace `m`.
  2. Re-place node x/y on the architect's plan; regenerate bearings.
  3. Verify each of the 10 line stops is on view in its stated gallery.
  4. Walk each generated route end-to-end and fix instruction wording
     where the geometry misleads (e.g. bearings inside open halls).
- Keep the "schematic — to be verified on site" disclaimer in the UI until
  calibration is done for that venue.

## 6. Tests (run before any demo)

```bash
node -e "const R=require('./src/router.js');const g=require('./data/museum_graph.json');
console.log(R.findRoute(g,'G100','G364',{}).path.join('>'));
console.log(R.findRoute(g,'G100','G364',{stepFree:true}).edges.some(e=>e.via==='stairs')); // must print false
console.log(R.lineRoute(g,g.lines.highlights.stops,{}).distance_m);"
```

Expected: a path via elevator or stairs nodes; `false`; a positive total.
