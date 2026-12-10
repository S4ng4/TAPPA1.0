#!/usr/bin/env python3
"""TAPPA demo build — assembles the single-file index.html from:
   data/museum_graph.json (venue graph), data/stops.json (line content),
   src/router.js (autonomous routing). Run: python3 build.py
"""
import json, pathlib

ROOT = pathlib.Path(__file__).parent
graph = json.loads((ROOT / "data/museum_graph.json").read_text(encoding="utf-8"))
stops = json.loads((ROOT / "data/stops.json").read_text(encoding="utf-8"))["stops"]
router_js = (ROOT / "src/router.js").read_text(encoding="utf-8")

HTML = r"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
<title>TAPPA — Philadelphia Museum of Art · Highlights Line</title>
<style>
  :root{
    --ink:#111110; --paper:#fdfdfa; --red:#c8102e; --muted:#6d6a63;
    --line:#e4e1d8; --zone:#f1efe8; --card:#fff;
  }
  *{box-sizing:border-box; -webkit-tap-highlight-color:transparent}
  body{margin:0; font-family:'Helvetica Neue',Helvetica,Arial,sans-serif; background:var(--paper); color:var(--ink)}
  header{position:sticky; top:0; z-index:5; background:var(--paper); border-bottom:2px solid var(--ink);
    padding:12px 16px; display:flex; align-items:center; justify-content:space-between}
  .brand{display:flex; align-items:center; gap:9px; font-weight:800; letter-spacing:.22em; font-size:17px}
  .brand .dot{width:13px; height:13px; border-radius:50%; background:var(--red); flex:none}
  header .prog{font-size:12px; color:var(--muted); letter-spacing:.05em; text-transform:uppercase; text-align:right}
  main{max-width:560px; margin:0 auto; padding:20px 16px 44px}
  .kicker{font-size:11px; font-weight:700; letter-spacing:.2em; text-transform:uppercase; color:var(--red)}
  h1{font-size:34px; line-height:1.08; margin:10px 0 6px; font-weight:800; letter-spacing:-.01em}
  h2{font-size:27px; line-height:1.12; margin:8px 0 4px; font-weight:800; letter-spacing:-.01em}
  .artist{font-size:16.5px; color:var(--muted)}
  .meta{font-size:12.5px; margin:14px 0; display:flex; flex-wrap:wrap; gap:6px}
  .meta span{border:1.5px solid var(--ink); border-radius:999px; padding:4px 11px; font-weight:600}
  p.story{font-size:17.5px; line-height:1.55}
  .stopnum{display:flex; align-items:center; gap:12px}
  .stopnum .n{width:44px; height:44px; flex:none; border-radius:50%; background:var(--red); color:#fff;
    font-size:21px; font-weight:800; display:flex; align-items:center; justify-content:center}
  .nextbox{background:var(--card); border:1.5px solid var(--ink); border-radius:10px; padding:14px 16px; margin:20px 0}
  .nextbox p{margin:4px 0 0; font-size:16px; line-height:1.5}
  .warn{font-size:11.5px; color:#9a5a13; margin-top:10px; line-height:1.5}
  .nav{display:flex; gap:10px; margin-top:14px}
  button{flex:1; font-family:inherit; font-size:15.5px; font-weight:700; padding:15px 10px; border-radius:999px;
    border:1.5px solid var(--ink); background:var(--ink); color:#fff; cursor:pointer}
  button.ghost{background:transparent; color:var(--ink); border-color:var(--line)}
  button:active{opacity:.85}
  .linebar{display:flex; align-items:center; margin:20px 2px 6px}
  .linebar .seg{flex:1; height:4px; background:var(--line); border-radius:2px}
  .linebar .seg.done{background:var(--red)}
  .linebar .stn{width:13px; height:13px; flex:none; border-radius:50%; border:3.5px solid var(--red); background:#fff; cursor:pointer; padding:0}
  .linebar .stn.done{background:var(--red)}
  .linebar .stn.cur{background:var(--red); width:19px; height:19px; box-shadow:0 0 0 6px rgba(200,16,46,.16)}
  .stoplist{list-style:none; padding:0; margin:18px 0 18px 9px; border-left:4px solid var(--red)}
  .stoplist li{position:relative; padding:11px 10px 11px 24px; cursor:pointer; border-radius:0 8px 8px 0}
  .stoplist li:active{background:var(--zone)}
  .stoplist li::before{content:''; position:absolute; left:-10.5px; top:20px; width:13px; height:13px;
    border-radius:50%; background:#fff; border:3.5px solid var(--red)}
  .stoplist .n{font-size:11px; font-weight:700; letter-spacing:.14em; color:var(--red)}
  .stoplist .t{font-size:17.5px; font-weight:700}
  .stoplist .g{font-size:12.5px; color:var(--muted); margin-top:1px}
  .small{font-size:13px; color:var(--muted); line-height:1.6}
  .banner{font-size:12.5px; background:#fdeef0; border:1px solid #f0c3cb; border-radius:8px; padding:10px 12px; line-height:1.55; margin-bottom:18px}
  .chips{display:flex; flex-wrap:wrap; gap:8px; margin:10px 0 4px}
  .chips button{flex:none; padding:11px 16px; font-size:14px; background:#fff; color:var(--ink); border-color:var(--ink)}
  .chips button:active{background:var(--zone)}
  .dirlist{margin:8px 0 0; padding-left:22px; font-size:15.5px; line-height:1.65}
  .dirlist li{margin-bottom:5px}
  .toggle{display:flex; align-items:center; gap:10px; margin:16px 0; font-size:14.5px; font-weight:600}
  .toggle button{flex:none; padding:10px 18px; font-size:14px}
  .toggle button.on{background:var(--red); border-color:var(--red); color:#fff}
  .taggrid{display:grid; grid-template-columns:1fr 1fr; gap:12px; margin-top:14px}
  .tag{border:1.5px dashed var(--muted); border-radius:10px; padding:12px; text-align:center; background:#fff}
  .tag .tn{font-size:11px; font-weight:700; letter-spacing:.14em; color:var(--red)}
  .tag .tt{font-size:14.5px; font-weight:700; margin:4px 0 8px}
  .tag svg{width:110px; height:110px}
  .tag .url{font-family:monospace; font-size:9.5px; color:var(--muted); word-break:break-all; margin-top:6px}
  .mapwrap{margin:18px 0}
  .floorplan{width:100%; height:auto; background:#fff; border:1.5px solid var(--ink); border-radius:10px}
  .zone{fill:var(--zone); stroke:var(--line); stroke-width:1}
  .zonelabel{font-family:'Helvetica Neue',Helvetica,Arial,sans-serif; font-size:8.5px; fill:var(--muted); letter-spacing:.03em}
  .routeline{fill:none; stroke:var(--red); stroke-width:3.5; stroke-linecap:round; stroke-linejoin:round}
  .pin{cursor:pointer}
  .pin circle.face{fill:#fff; stroke:var(--ink); stroke-width:2}
  .pin text{font-family:'Helvetica Neue',Helvetica,Arial,sans-serif; font-weight:800; font-size:11px; fill:var(--ink); text-anchor:middle}
  .pin.cur circle.face{fill:var(--red); stroke:var(--red)}
  .pin.cur text{fill:#fff}
  .pin.target circle.face{stroke:var(--red); stroke-width:3.5}
  .pulse{fill:var(--red); opacity:.35; animation:pl 1.6s ease-out infinite}
  @keyframes pl{0%{r:11; opacity:.4} 100%{r:24; opacity:0}}
  @media (prefers-reduced-motion: reduce){ .pulse{animation:none} }
  .stairmark{fill:var(--ink)}
  .stairlabel{font-family:'Helvetica Neue',Helvetica,Arial,sans-serif; font-weight:700; font-size:8px; fill:#fff; text-anchor:middle}
  .floortabs{display:flex; gap:8px; margin:12px 0}
  .floortabs button{padding:11px 6px; font-size:14.5px}
  .floortabs button.on{background:var(--red); border-color:var(--red)}
  .legend{font-size:12px; color:var(--muted); line-height:1.7}
  footer{max-width:560px; margin:0 auto; padding:0 16px 30px; font-size:11.5px; color:var(--muted); line-height:1.6}
  @media print{ header,.nav,.linebar,.noprint{display:none} }
</style>
</head>
<body>
<header>
  <div class="brand"><span class="dot"></span>TAPPA</div>
  <div class="prog" id="prog"></div>
</header>
<main id="app"></main>
<footer>
  TAPPA pilot — Philadelphia Museum of Art, Main Building (2600 Benjamin Franklin Parkway).
  Demonstration only, not affiliated with the museum. Routes are computed live by the router
  over the venue graph (data/museum_graph.json); map geometry and distances are schematic
  estimates from the museum's published guide — to be calibrated on site.
  Museum hours: Thu–Mon 10:00–17:00, Fri until 20:45 · Adults $30.
</footer>
<script src="https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js"></script>
<script>
__ROUTER_JS__
</script>
<script>
const GRAPH = __GRAPH_JSON__;
const STOPS = __STOPS_JSON__;
const R = window.TappaRouter;
const app = document.getElementById('app');
const prog = document.getElementById('prog');
const total = STOPS.length;
const NODE = {}; GRAPH.nodes.forEach(n => NODE[n.id] = n);
const STOPNODES = GRAPH.lines.highlights.stops;
let position = 'ENT-E';       /* the visitor's last tapped node */
let stepFree = false;
let activeRoute = null;       /* last computed route (for the map view) */

const ZONES = {
  1: [ {x:16,y:64,w:128,h:104,label:'American Art 1650–1850 · G. 100–108'},
       {x:152,y:64,w:104,h:104,label:'Modern & Contemporary · G. 150s'},
       {x:262,y:64,w:52,h:104,label:'Great Stair Hall'},
       {x:322,y:64,w:62,h:104,label:'East Entrance'},
       {x:16,y:176,w:368,h:34,label:'Asian · African Art · Prints, Drawings & Photographs'} ],
  2: [ {x:16,y:64,w:110,h:104,label:'Modern & Contemporary · G. 270–288'},
       {x:134,y:64,w:120,h:104,label:'European Art 1850–1900 · G. 250–268'},
       {x:262,y:64,w:52,h:104,label:'Great Stair Hall'},
       {x:322,y:64,w:62,h:104,label:'American Art 1850–1950 · G. 200–224'},
       {x:16,y:176,w:368,h:34,label:'Dorrance Galleries — Special Exhibitions'} ],
  3: [ {x:16,y:64,w:110,h:104,label:'Asian Art · G. 330–344'},
       {x:134,y:64,w:120,h:104,label:'European Art 1500–1850 · G. 350–377'},
       {x:262,y:64,w:52,h:104,label:'Great Stair Hall Balcony'},
       {x:322,y:64,w:62,h:104,label:'European Art 1100–1500 · G. 300–328'},
       {x:16,y:176,w:368,h:34,label:'Arms & Armor · G. 345–349 · American Period Rooms'} ]
};

function segmentsOnFloor(path, f){
  const segs = []; let cur = [];
  path.forEach(id => {
    const n = NODE[id];
    if (n.floor === f) { cur.push([n.x, n.y]); }
    else if (cur.length) { segs.push(cur); cur = []; }
  });
  if (cur.length) segs.push(cur);
  return segs.filter(s => s.length > 1);
}
function floorsInPath(path){
  const seen = []; path.forEach(id => { const f = NODE[id].floor; if (!seen.includes(f)) seen.push(f); }); return seen;
}

function svgMap(f, opts){
  opts = opts || {};
  let s = '<svg class="floorplan" viewBox="0 0 400 230" role="img" aria-label="Floor '+f+' schematic map">';
  ZONES[f].forEach(z => {
    s += '<rect class="zone" x="'+z.x+'" y="'+z.y+'" width="'+z.w+'" height="'+z.h+'" rx="4"/>';
    const words = z.label.split(' '); let lines = [''], li = 0;
    words.forEach(w => { if ((lines[li]+' '+w).length > 26) { lines.push(w); li++; } else { lines[li] = (lines[li]+' '+w).trim(); } });
    lines.forEach((ln, j) => { s += '<text class="zonelabel" x="'+(z.x+6)+'" y="'+(z.y+14+j*10)+'">'+ln+'</text>'; });
  });
  if (opts.path) segmentsOnFloor(opts.path, f).forEach(seg => {
    s += '<polyline class="routeline" points="'+seg.map(p => p[0]+','+p[1]).join(' ')+'"/>';
  });
  const gsh = GRAPH.nodes.find(n => n.floor === f && n.type === 'hall');
  if (gsh) s += '<rect class="stairmark" x="'+(gsh.x-16)+'" y="'+(gsh.y-9)+'" width="32" height="18" rx="3"/>'+
                '<text class="stairlabel" x="'+gsh.x+'" y="'+(gsh.y+3)+'">STAIRS</text>';
  STOPNODES.forEach((id, i) => {
    const n = NODE[id]; if (n.floor !== f) return;
    const cls = 'pin' + (opts.current === id ? ' cur' : '') + (opts.target === id ? ' target' : '');
    if (opts.current === id) s += '<circle class="pulse" cx="'+n.x+'" cy="'+n.y+'" r="11"/>';
    s += '<g class="'+cls+'" onclick="tapStop('+(i+1)+')"><circle class="face" cx="'+n.x+'" cy="'+n.y+'" r="11"/>'+
         '<circle cx="'+n.x+'" cy="'+n.y+'" r="24" fill="transparent"/>'+
         '<text x="'+n.x+'" y="'+(n.y+4)+'">'+(i+1)+'</text></g>';
  });
  return s + '</svg>';
}

function linebarHTML(cur){
  let h = '<div class="linebar">';
  for (let i = 0; i < total; i++) {
    h += '<div class="stn '+(i===cur?'cur':(i<cur?'done':''))+'" onclick="tapStop('+(i+1)+')"></div>';
    if (i < total-1) h += '<div class="seg '+(i<cur?'done':'')+'"></div>';
  }
  return h + '</div>';
}
function go(hash){ location.hash = hash; render(); window.scrollTo(0,0); }
function tapStop(n){ position = STOPNODES[n-1]; go('#s' + n); }
function goHome(){ go(''); }
function goMap(f){ go('#map' + (f || NODE[position].floor)); }
function navigateTo(id){ go('#nav:' + id); }
function setStepFree(v){ stepFree = v; render(); }

function render(){
  const h = location.hash;
  const m = h.match(/^#s(\d+)$/);
  const mm = h.match(/^#map([123])$/);
  const mn = h.match(/^#nav:([A-Za-z0-9-]+)$/);
  if (h === '#tags') { renderTags(); prog.textContent = 'Test tags'; return; }
  if (h === '#done') { renderDone(); prog.textContent = 'Complete'; return; }
  if (mm) { renderMap(parseInt(mm[1], 10)); return; }
  if (mn && NODE[mn[1]]) { renderNav(mn[1]); return; }
  if (m) { const n = parseInt(m[1], 10); if (n >= 1 && n <= total) { renderStop(n-1); return; } }
  renderHome(); prog.textContent = '';
}

function renderHome(){
  let list = '';
  STOPS.forEach((s, i) => {
    list += '<li onclick="tapStop('+(i+1)+')"><div class="n">STOP '+(i+1)+' · GALLERY '+s.gallery+'</div>'+
            '<div class="t">'+s.title+'</div><div class="g">'+s.artist+(s.year?' · '+s.year:'')+' — '+s.area+'</div></li>';
  });
  let chips = '';
  GRAPH.destinations.forEach(id => { chips += '<button onclick="navigateTo(\''+id+'\')">'+NODE[id].name+'</button>'; });
  app.innerHTML =
    '<div class="banner">PILOT — In the museum, each stop opens by tapping an NFC tag or scanning a QR code. '+
    'Here, tapping a stop sets your position there — and every route is computed from that point by the router.</div>'+
    '<div class="kicker">Philadelphia Museum of Art · Line 1</div>'+
    '<h1>The Highlights Line</h1>'+
    '<p class="story">Ten must-see works, one line — and a navigator that can take you anywhere in the building from wherever you are.</p>'+
    '<div class="meta"><span>10 stops</span><span>3 floors</span><span>Computed routes</span><span>Step-free option</span></div>'+
    '<div class="nav"><button onclick="tapStop(1)">Start the tour</button>'+
    '<button class="ghost" onclick="goMap()">Map & route</button></div>'+
    '<ul class="stoplist">'+list+'</ul>'+
    '<div class="kicker">Go anywhere — from '+NODE[position].name+'</div>'+
    '<div class="chips">'+chips+'</div>'+
    '<div class="nav"><button class="ghost" onclick="go(\'#tags\')">Print test tags</button></div>';
}

function renderStop(i){
  const s = STOPS[i], nodeId = STOPNODES[i];
  prog.textContent = 'Stop ' + (i+1) + ' of ' + total;
  const isLast = i === total-1;
  let nextHTML = '';
  if (!isLast) {
    const leg = R.findRoute(GRAPH, nodeId, STOPNODES[i+1], {stepFree});
    activeRoute = leg;
    const fl = floorsInPath(leg.path);
    let maps = '';
    fl.forEach(f => { maps += '<div class="kicker" style="margin-top:12px">Route · Floor '+f+'</div>' + svgMap(f, {path: leg.path, current: nodeId, target: STOPNODES[i+1]}); });
    nextHTML =
      '<div class="mapwrap"><div class="kicker">You are here · the computed route to stop '+(i+2)+'</div>'+maps+
      '<div class="legend">Route computed by the router over the building graph: <b>'+leg.distance_m+' m · ~'+leg.minutes+' min</b>'+(stepFree?' · step-free (elevator)':'')+'. Schematic map, not to scale.</div></div>'+
      '<div class="nextbox"><div class="kicker">Next stop · Gallery '+STOPS[i+1].gallery+'</div>'+
      '<p>'+STOPS[i+1].title+' — '+leg.distance_m+' m away.</p>'+
      '<div class="nav"><button onclick="navigateTo(\''+STOPNODES[i+1]+'\')">Navigate to stop '+(i+2)+' →</button></div></div>';
  } else {
    nextHTML = '<div class="nextbox"><div class="kicker">End of the line</div><p>'+s.story.split('.').pop()+'</p>'+
      '<div class="nav"><button onclick="go(\'#done\')">Finish ✓</button></div></div>';
  }
  app.innerHTML =
    '<div class="stopnum"><div class="n">'+(i+1)+'</div>'+
    '<div><div class="kicker">Line 1 · Gallery '+s.gallery+'</div>'+
    '<div class="artist">'+s.floor_label+'</div></div></div>'+
    '<h2>'+s.title+'</h2>'+
    '<div class="artist">'+s.artist+(s.year?' · '+s.year:'')+'</div>'+
    '<div class="meta"><span>'+s.area+'</span></div>'+
    '<p class="story">'+s.story+'</p>'+
    nextHTML+
    linebarHTML(i)+
    '<div class="nav">'+
    (i>0 ? '<button class="ghost" onclick="tapStop('+i+')">← Previous</button>' : '<button class="ghost" onclick="goHome()">Overview</button>')+
    (isLast ? '<button class="ghost" onclick="goMap()">Full map</button>'
            : '<button onclick="tapStop('+(i+2)+')">I\u2019m at the next stop →</button>')+
    '</div>';
}

function renderNav(destId){
  const dest = NODE[destId];
  prog.textContent = 'Navigate';
  if (position === destId) {
    app.innerHTML = '<div class="kicker">Navigator</div><h2>You are already here</h2>'+
      '<p class="story">'+dest.name+' — this is your current position (your last tap).</p>'+
      '<div class="nav"><button onclick="goHome()">Back to the line</button></div>';
    return;
  }
  const route = R.findRoute(GRAPH, position, destId, {stepFree});
  activeRoute = route;
  if (!route) {
    app.innerHTML = '<div class="kicker">Navigator</div><h2>No route found</h2>'+
      '<p class="story">There is no walkable path from '+NODE[position].name+' to '+dest.name+' in the current graph data.</p>'+
      '<div class="nav"><button onclick="goHome()">Back</button></div>';
    return;
  }
  const fl = floorsInPath(route.path);
  let maps = '';
  fl.forEach(f => { maps += '<div class="kicker" style="margin-top:12px">Floor '+f+'</div>' +
    svgMap(f, {path: route.path, current: position, target: destId}); });
  const dirs = R.directionsFor(GRAPH, route).map(d => '<li>'+d+'</li>').join('');
  app.innerHTML =
    '<div class="kicker">Navigator · from '+NODE[position].name+'</div>'+
    '<h2>To '+dest.name+'</h2>'+
    '<div class="meta"><span>'+route.distance_m+' m</span><span>~'+route.minutes+' min</span><span>'+fl.length+' floor'+(fl.length>1?'s':'')+'</span></div>'+
    '<div class="toggle">Step-free route (elevator, no stairs) '+
    '<button class="'+(stepFree?'on':'ghost')+'" onclick="setStepFree('+(!stepFree)+')">'+(stepFree?'ON':'OFF')+'</button></div>'+
    maps+
    '<div class="kicker" style="margin-top:16px">Turn by turn</div>'+
    '<ol class="dirlist">'+dirs+'</ol>'+
    '<div class="warn">Directions are generated by the router from the venue graph — distances are schematic estimates, to be calibrated on site.</div>'+
    '<div class="nav"><button onclick="arrive(\''+destId+'\')">Arrived — end navigation</button>'+
    '<button class="ghost" onclick="goHome()">Cancel</button></div>';
}
function arrive(id){ position = id; goHome(); }

function renderMap(f){
  prog.textContent = 'Map · you are at ' + NODE[position].name;
  const line = R.lineRoute(GRAPH, STOPNODES, {stepFree});
  activeRoute = line;
  let tabs = '';
  [1,2,3].forEach(n => { tabs += '<button class="'+(n===f?'on':'ghost')+'" onclick="goMap('+n+')">Floor '+n+'</button>'; });
  app.innerHTML =
    '<div class="kicker">Building map · Line 1</div><h2>Follow the red line</h2>'+
    '<p class="small">The whole line, computed leg by leg over the building graph ('+line.distance_m+' m of walking). '+
    'Tap a numbered stop to go there. You are at: <b>'+NODE[position].name+'</b>.</p>'+
    '<div class="floortabs">'+tabs+'</div>'+
    svgMap(f, {path: line.path, current: position})+
    '<div class="legend">Red line: the computed route on this floor · STAIRS: floor changes · Schematic map — not to scale, positions to be verified on site.</div>'+
    '<div class="nav"><button onclick="tapStop(1)">Start the tour</button>'+
    '<button class="ghost" onclick="goHome()">All stops</button></div>';
}

function renderDone(){
  app.innerHTML =
    '<div class="kicker">End of the line</div><h1>You saw the ten.</h1>'+
    '<p class="story">From a Lenape wampum belt to Duchamp\u2019s urinal and Leyster\u2019s skeleton with an hourglass — '+
    'the museum\u2019s greatest hits, in one line, routed by the building itself.</p>'+
    '<div class="nav"><button onclick="goHome()">Back to the start</button>'+
    '<button class="ghost" onclick="goMap()">See the route</button></div>';
}

function renderTags(){
  const base = location.origin + location.pathname;
  let cards = '';
  STOPS.forEach((s, i) => {
    cards += '<div class="tag"><div class="tn">TAPPA · STOP '+(i+1)+' · GALLERY '+s.gallery+'</div>'+
             '<div class="tt">'+s.title+'</div><div id="qr'+i+'"></div>'+
             '<div class="url">'+base+'#s'+(i+1)+'</div></div>';
  });
  app.innerHTML =
    '<div class="kicker">Field test</div><h2>Printable test tags</h2>'+
    '<p class="small">Print this page, cut out the tags and place them at the gallery entrances. '+
    'Scanning one opens its stop and sets the visitor\u2019s position — the same address an NFC tag would carry.</p>'+
    '<div class="taggrid">'+cards+'</div>'+
    '<div class="nav noprint"><button class="ghost" onclick="goHome()">Back</button>'+
    '<button onclick="window.print()">Print</button></div>';
  STOPS.forEach((s, i) => {
    const qr = qrcode(0,'M'); qr.addData(base + '#s' + (i+1)); qr.make();
    document.getElementById('qr'+i).innerHTML = qr.createSvgTag({cellSize:3, margin:4, scalable:true});
  });
}
window.addEventListener('hashchange', render);
render();
</script>
</body>
</html>
"""

html = (HTML
        .replace("__ROUTER_JS__", router_js)
        .replace("__GRAPH_JSON__", json.dumps(graph, ensure_ascii=False))
        .replace("__STOPS_JSON__", json.dumps(stops, ensure_ascii=False)))
(ROOT / "index.html").write_text(html, encoding="utf-8")
print("index.html written:", len(html), "bytes —", len(stops), "stops, graph with",
      len(graph["nodes"]), "nodes /", len(graph["edges"]), "edges")
