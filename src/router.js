/* TAPPA router — autonomous indoor navigation over the venue graph.
   Pure functions, no DOM: runs in the browser demo and in Node tests.
   Model: nodes (places) + weighted edges (walkable connections).
   Position = the node whose tag the visitor last tapped (NFC/QR).
   Routing = Dijkstra shortest path by metres; step-free mode excludes
   edges with step_free:false (stairs) so routes use the elevator.
*/
(function (global) {
  'use strict';

  function buildIndex(graph) {
    var nodes = {};
    graph.nodes.forEach(function (n) { nodes[n.id] = n; });
    var adj = {};
    graph.nodes.forEach(function (n) { adj[n.id] = []; });
    graph.edges.forEach(function (e) {
      adj[e.a].push({ to: e.b, m: e.m, step_free: e.step_free !== false, via: e.via || 'corridor' });
      adj[e.b].push({ to: e.a, m: e.m, step_free: e.step_free !== false, via: e.via || 'corridor' });
    });
    return { nodes: nodes, adj: adj };
  }

  /* Dijkstra. opts: { stepFree: boolean }
     Returns { path:[ids], edges:[edge,...], distance_m, minutes } or null. */
  function findRoute(graph, fromId, toId, opts) {
    opts = opts || {};
    var idx = buildIndex(graph);
    if (!idx.nodes[fromId] || !idx.nodes[toId]) return null;
    var dist = {}, prev = {}, visited = {};
    dist[fromId] = 0;
    while (true) {
      var cur = null, best = Infinity;
      for (var id in dist) {
        if (!visited[id] && dist[id] < best) { best = dist[id]; cur = id; }
      }
      if (cur === null) break;
      if (cur === toId) break;
      visited[cur] = true;
      idx.adj[cur].forEach(function (e) {
        if (opts.stepFree && !e.step_free) return;
        var nd = dist[cur] + e.m;
        if (dist[e.to] === undefined || nd < dist[e.to]) {
          dist[e.to] = nd;
          prev[e.to] = { from: cur, edge: e };
        }
      });
    }
    if (dist[toId] === undefined) return null;
    var path = [], edges = [], node = toId;
    while (node !== fromId) {
      path.unshift(node);
      var p = prev[node];
      edges.unshift(p.edge);
      node = p.from;
    }
    path.unshift(fromId);
    var minutes = Math.max(1, Math.round(dist[toId] / 72 * 2) / 2); /* ~1.2 m/s, 0.5 steps */
    return { path: path, edges: edges, distance_m: Math.round(dist[toId]), minutes: minutes };
  }

  function bearing(a, b) {
    /* screen coords: x right, y down. Returns degrees 0=N,90=E. */
    var dx = b.x - a.x, dy = a.y - b.y;
    var deg = Math.atan2(dx, dy) * 180 / Math.PI;
    return (deg + 360) % 360;
  }

  function turnWord(prevDeg, deg) {
    var d = ((deg - prevDeg + 540) % 360) - 180;
    var ad = Math.abs(d);
    if (ad <= 30) return 'Continue straight';
    if (ad >= 165) return 'Turn back';
    if (ad <= 75) return d > 0 ? 'Bear right' : 'Bear left';
    return d > 0 ? 'Turn right' : 'Turn left';
  }

  /* Human turn-by-turn directions for a computed route. */
  function directionsFor(graph, route) {
    var idx = buildIndex(graph);
    var nodes = idx.nodes, path = route.path, edges = route.edges;
    var out = [];
    out.push('Start at ' + nodes[path[0]].name + ' (Floor ' + nodes[path[0]].floor + ').');
    var prevDeg = null;
    for (var i = 0; i < edges.length; i++) {
      var a = nodes[path[i]], b = nodes[path[i + 1]], e = edges[i];
      if (e.via === 'stairs') {
        out.push('Take the stairs ' + (b.floor > a.floor ? 'up' : 'down') + ' to Floor ' + b.floor + ' — ' + b.name + '.');
        prevDeg = null;
        continue;
      }
      if (e.via === 'elevator') {
        out.push('Take the elevator ' + (b.floor > a.floor ? 'up' : 'down') + ' to Floor ' + b.floor + '.');
        prevDeg = null;
        continue;
      }
      if (a.floor !== b.floor) { /* safety net for unmarked vertical edges */
        out.push('Go to Floor ' + b.floor + ' — ' + b.name + '.');
        prevDeg = null;
        continue;
      }
      var deg = bearing(a, b);
      var verb = prevDeg === null ? 'Head toward' : turnWord(prevDeg, deg) + ' toward';
      out.push(verb + ' ' + b.name + ' — about ' + e.m + ' m.');
      prevDeg = deg;
    }
    var last = nodes[path[path.length - 1]];
    var suffix = last.gallery && last.name.indexOf(last.gallery) === -1 ? ' (Gallery ' + last.gallery + ')' : '';
    out.push('You have arrived: ' + last.name + suffix + '.');
    return out;
  }

  /* Full line route: concatenate shortest paths between consecutive stops. */
  function lineRoute(graph, stopNodeIds, opts) {
    var full = null;
    for (var i = 0; i < stopNodeIds.length - 1; i++) {
      var leg = findRoute(graph, stopNodeIds[i], stopNodeIds[i + 1], opts);
      if (!leg) return null;
      if (!full) { full = { path: leg.path.slice(), edges: leg.edges.slice(), distance_m: leg.distance_m }; }
      else {
        full.path = full.path.concat(leg.path.slice(1));
        full.edges = full.edges.concat(leg.edges);
        full.distance_m += leg.distance_m;
      }
    }
    full.minutes = Math.max(1, Math.round(full.distance_m / 72 * 2) / 2);
    return full;
  }

  var api = { buildIndex: buildIndex, findRoute: findRoute, directionsFor: directionsFor, lineRoute: lineRoute };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.TappaRouter = api;
})(typeof window !== 'undefined' ? window : globalThis);
