/* TAPPA router — pure indoor navigation over the venue graph (browser + Node). */
(g => {
  'use strict';
  const N = () => Object.create(null);

  function buildIndex(gr) {
    const nodes = N(), adj = N();
    gr.nodes.forEach(n => { nodes[n.id] = n; adj[n.id] = []; });
    gr.edges.forEach(e => {
      if (!adj[e.a] || !adj[e.b]) return;
      const sf = e.step_free !== false, v = e.via || 'corridor';
      adj[e.a].push({ to: e.b, m: e.m, step_free: sf, via: v });
      adj[e.b].push({ to: e.a, m: e.m, step_free: sf, via: v });
    });
    return { nodes, adj };
  }

  function findRoute(gr, fromId, toId, o) {
    o = o || {};
    const { nodes, adj } = buildIndex(gr);
    if (!nodes[fromId] || !nodes[toId]) return null;
    const dist = N(), prev = N(), vis = N();
    dist[fromId] = 0;
    for (;;) {
      let cur = null, best = Infinity;
      for (const id in dist) if (!vis[id] && dist[id] < best) { best = dist[id]; cur = id; }
      if (cur === null || cur === toId) break;
      vis[cur] = 1;
      adj[cur].forEach(e => {
        if (o.stepFree && !e.step_free) return;
        const nd = dist[cur] + e.m;
        if (dist[e.to] === undefined || nd < dist[e.to]) { dist[e.to] = nd; prev[e.to] = { f: cur, e }; }
      });
    }
    if (dist[toId] === undefined) return null;
    const path = [], edges = [];
    for (let u = toId; u !== fromId;) {
      path.unshift(u);
      const p = prev[u];
      edges.unshift(p.e);
      u = p.f;
    }
    path.unshift(fromId);
    return { path, edges, distance_m: Math.round(dist[toId]), minutes: Math.max(1, Math.round(dist[toId] / 36) / 2) };
  }

  const bearing = (a, b) => (Math.atan2(b.x - a.x, a.y - b.y) * 180 / Math.PI + 360) % 360;

  function turn(p, d) {
    const x = ((d - p + 540) % 360) - 180, a = Math.abs(x);
    if (a <= 30) return ['straight', 'Continue straight'];
    if (a >= 165) return ['back', 'Turn back'];
    if (a <= 75) return x > 0 ? ['bear-right', 'Bear right'] : ['bear-left', 'Bear left'];
    return x > 0 ? ['right', 'Turn right'] : ['left', 'Turn left'];
  }

  const mk = (kind, tr, a, b, floorsPassed, dm, edgeIndices, text) => ({
    kind, turn: tr, fromId: a.id, toId: b.id, fromFloor: a.floor, toFloor: b.floor,
    floorsPassed, distance_m: Math.round(dm), edgeIndices, text
  });

  const fN = f => f === 0 ? 'G' : f;

  function stepsFor(gr, rt) {
    if (!rt?.path?.length) return [];
    const { nodes } = buildIndex(gr), path = rt.path, edges = rt.edges || [], out = [], f0 = nodes[path[0]];
    if (!f0) return [];
    out.push(mk('start', null, f0, f0, 0, 0, [], `Start at ${f0.name} (Floor ${fN(f0.floor)}).`));
    let pd = null;
    for (let i = 0; i < edges.length; i++) {
      const a = nodes[path[i]], b = nodes[path[i + 1]], e = edges[i];
      if (!a || !b) continue;
      if (e.via === 'stairs' || e.via === 'elevator') {
        const md = e.via, idxs = [i];
        let tm = e.m, end = b;
        while (i + 1 < edges.length && edges[i + 1].via === md) {
          const na = nodes[path[i + 1]], nb = nodes[path[i + 2]];
          if (!na || !nb || (end.floor - a.floor) * (nb.floor - na.floor) < 0) break;
          i++; tm += edges[i].m; idxs.push(i); end = nb;
        }
        const fp = Math.abs(end.floor - a.floor), dir = fp ? (end.floor > a.floor ? ' up' : ' down') : '';
        const span = fp > 1 ? ` ${fp} floors` : '';
        const txt = md === 'stairs'
          ? `Take the stairs${dir}${span} to Floor ${fN(end.floor)} — ${end.name}.`
          : `Take the elevator${dir}${span} to Floor ${fN(end.floor)}.`;
        out.push(mk(md, null, a, end, fp, tm, idxs, txt));
        pd = null;
        continue;
      }
      if (a.floor !== b.floor) {
        out.push(mk('corridor', null, a, b, Math.abs(b.floor - a.floor), e.m, [i], `Go to Floor ${fN(b.floor)} — ${b.name}.`));
        pd = null;
        continue;
      }
      const deg = bearing(a, b), t = pd === null ? ['head', 'Head'] : turn(pd, deg);
      out.push(mk('corridor', t[0], a, b, 0, e.m, [i], `${pd === null ? 'Head toward' : t[1] + ' toward'} ${b.name} — about ${e.m} m.`));
      pd = deg;
    }
    const last = nodes[path[path.length - 1]];
    if (last) {
      const suf = last.gallery && !last.name.includes(last.gallery) ? ` (Gallery ${last.gallery})` : '';
      out.push(mk('arrive', null, last, last, 0, 0, [], `You have arrived: ${last.name}${suf}.`));
    }
    return out;
  }

  const directionsFor = (gr, rt) => stepsFor(gr, rt).map(s => s.text);

  function lineRoute(gr, ids, o) {
    if (!ids?.length) return null;
    if (ids.length === 1) return buildIndex(gr).nodes[ids[0]] ? { path: [ids[0]], edges: [], distance_m: 0, minutes: 0 } : null;
    let full = null;
    for (let i = 0; i < ids.length - 1; i++) {
      const leg = findRoute(gr, ids[i], ids[i + 1], o);
      if (!leg) return null;
      if (!full) full = { path: leg.path.slice(), edges: leg.edges.slice(), distance_m: leg.distance_m };
      else { full.path = full.path.concat(leg.path.slice(1)); full.edges = full.edges.concat(leg.edges); full.distance_m += leg.distance_m; }
    }
    full.minutes = Math.max(1, Math.round(full.distance_m / 36) / 2);
    return full;
  }

  const api = { buildIndex, findRoute, stepsFor, directionsFor, lineRoute };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  g.TappaRouter = api;
})(typeof window !== 'undefined' ? window : globalThis);

