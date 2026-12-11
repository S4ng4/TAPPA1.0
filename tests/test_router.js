#!/usr/bin/env node
'use strict';

const assert = require('assert');
const R = require('../src/router.js');
const graph = require('../data/museum_graph.json');

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log('  PASS:', name);
}

console.log('Running TAPPA router unit tests...');

/* 1. docs/NAVIGATION.md §6 baseline contract */
test('Baseline G100 -> G364 returns valid multi-floor route', () => {
  const r = R.findRoute(graph, 'G100', 'G364', {});
  assert.ok(r, 'route must exist');
  assert.strictEqual(r.path[0], 'G100');
  assert.strictEqual(r.path[r.path.length - 1], 'G364');
  assert.ok(r.distance_m > 0);
  assert.ok(r.minutes >= 1);
});

test('Baseline G100 -> G364 stepFree excludes all stairs edges', () => {
  const r = R.findRoute(graph, 'G100', 'G364', { stepFree: true });
  assert.ok(r);
  assert.strictEqual(r.edges.some(e => e.via === 'stairs'), false);
  assert.ok(r.edges.some(e => e.via === 'elevator'));
});

test('Baseline Highlights Line total distance = 972 m normal, 995 m step-free', () => {
  const stops = graph.lines.highlights.stops;
  const normal = R.lineRoute(graph, stops, {});
  const sf = R.lineRoute(graph, stops, { stepFree: true });
  assert.strictEqual(normal.distance_m, 972);
  assert.strictEqual(normal.minutes, 13.5);
  assert.strictEqual(sf.distance_m, 995);
  assert.strictEqual(sf.minutes, 14);
  assert.strictEqual(sf.edges.some(e => e.via === 'stairs'), false);
});

/* 2. Single-floor step-free switching (stairs vs elevator) */
test('1-floor route G104 -> G211 switches stairs (86 m) to elevator (94 m)', () => {
  const normal = R.findRoute(graph, 'G104', 'G211', {});
  const sf = R.findRoute(graph, 'G104', 'G211', { stepFree: true });
  assert.strictEqual(normal.distance_m, 86);
  assert.strictEqual(normal.edges.some(e => e.via === 'stairs'), true);
  assert.strictEqual(sf.distance_m, 94);
  assert.strictEqual(sf.edges.some(e => e.via === 'stairs'), false);
  assert.strictEqual(sf.edges.some(e => e.via === 'elevator'), true);
});

test('1-floor route G282 -> G306 switches stairs (231 m) to elevator (246 m)', () => {
  const normal = R.findRoute(graph, 'G282', 'G306', {});
  const sf = R.findRoute(graph, 'G282', 'G306', { stepFree: true });
  assert.strictEqual(normal.distance_m, 231);
  assert.strictEqual(sf.distance_m, 246);
  assert.strictEqual(sf.edges.some(e => e.via === 'stairs'), false);
});

/* 3. stepsFor & vertical collapse */
test('stepsFor collapses 2-floor elevator traversal into one 2-floor elevator step', () => {
  const r = R.findRoute(graph, 'G100', 'G364', { stepFree: true });
  const steps = R.stepsFor(graph, r);
  const elevSteps = steps.filter(s => s.kind === 'elevator');
  assert.strictEqual(elevSteps.length, 1, 'should collapse consecutive elevator edges into 1 step');
  assert.strictEqual(elevSteps[0].fromFloor, 1);
  assert.strictEqual(elevSteps[0].toFloor, 3);
  assert.strictEqual(elevSteps[0].floorsPassed, 2);
  assert.strictEqual(elevSteps[0].edgeIndices.length, 2);
  assert.strictEqual(elevSteps[0].text, 'Take the elevator up 2 floors to Floor 3.');
  assert.strictEqual(steps[0].kind, 'start');
  assert.strictEqual(steps[steps.length - 1].kind, 'arrive');
});

test('stepsFor formats Floor 0 as Floor G in directions', () => {
  const r = R.findRoute(graph, 'ENT-N', 'G100', { stepFree: true });
  const steps = R.stepsFor(graph, r);
  assert.ok(steps[0].text.includes('(Floor G)'), 'start step prints Floor G');
  assert.strictEqual(r.edges.some(e => e.via === 'stairs'), false);
});

test('stepsFor collapses consecutive stairs edges when traversing 2 floors via stairs', () => {
  const mini = {
    nodes: [
      { id: 'A1', name: 'Hall 1', floor: 1, x: 10, y: 10 },
      { id: 'A2', name: 'Hall 2', floor: 2, x: 10, y: 10 },
      { id: 'A3', name: 'Hall 3', floor: 3, x: 10, y: 10 }
    ],
    edges: [
      { a: 'A1', b: 'A2', m: 15, step_free: false, via: 'stairs' },
      { a: 'A2', b: 'A3', m: 15, step_free: false, via: 'stairs' }
    ]
  };
  const r = R.findRoute(mini, 'A1', 'A3', {});
  const steps = R.stepsFor(mini, r);
  const stairSteps = steps.filter(s => s.kind === 'stairs');
  assert.strictEqual(stairSteps.length, 1);
  assert.strictEqual(stairSteps[0].floorsPassed, 2);
  assert.strictEqual(stairSteps[0].distance_m, 30);
  assert.strictEqual(stairSteps[0].text, 'Take the stairs up 2 floors to Floor 3 — Hall 3.');
});

test('directionsFor strictly equals stepsFor(g, r).map(s => s.text)', () => {
  const r = R.findRoute(graph, 'ENT-E', 'G273', {});
  const steps = R.stepsFor(graph, r);
  const dirs = R.directionsFor(graph, r);
  assert.deepStrictEqual(dirs, steps.map(s => s.text));
  assert.ok(steps.every(s => typeof s.text === 'string' && Array.isArray(s.edgeIndices)));
});

/* 4. Edge-case guards */
test('lineRoute guards empty and single-stop arrays cleanly', () => {
  assert.strictEqual(R.lineRoute(graph, [], {}), null);
  assert.deepStrictEqual(R.lineRoute(graph, ['G100'], {}), {
    path: ['G100'], edges: [], distance_m: 0, minutes: 0
  });
  assert.strictEqual(R.lineRoute(graph, ['UNKNOWN'], {}), null);
});

test('buildIndex ignores edges referencing missing node IDs without throwing', () => {
  const badGraph = {
    nodes: [{ id: 'A', name: 'A', floor: 1, x: 0, y: 0 }],
    edges: [{ a: 'A', b: 'GHOST', m: 10, step_free: true }]
  };
  const idx = R.buildIndex(badGraph);
  assert.deepStrictEqual(idx.adj.A, []);
});

test('Same-node, unknown-node, and unreachable step-free routes behave cleanly', () => {
  const same = R.findRoute(graph, 'G100', 'G100', {});
  assert.deepStrictEqual(same, { path: ['G100'], edges: [], distance_m: 0, minutes: 1 });
  assert.strictEqual(R.findRoute(graph, 'G100', 'NOPE', {}), null);

  const stairsOnly = {
    nodes: [
      { id: 'F1', name: 'F1', floor: 1, x: 0, y: 0 },
      { id: 'F2', name: 'F2', floor: 2, x: 0, y: 0 }
    ],
    edges: [{ a: 'F1', b: 'F2', m: 15, step_free: false, via: 'stairs' }]
  };
  assert.ok(R.findRoute(stairsOnly, 'F1', 'F2', {}));
  assert.strictEqual(R.findRoute(stairsOnly, 'F1', 'F2', { stepFree: true }), null);
});

test('All 50x50 pairs in museum_graph.json are connected in both normal and step-free modes', () => {
  const ids = graph.nodes.map(n => n.id);
  for (const a of ids) {
    for (const b of ids) {
      assert.ok(R.findRoute(graph, a, b, {}), `normal route missing ${a}->${b}`);
      assert.ok(R.findRoute(graph, a, b, { stepFree: true }), `stepFree route missing ${a}->${b}`);
    }
  }
});

test('Prototype-key node IDs (constructor, toString, __proto__) do not corrupt lookup or routing', () => {
  assert.strictEqual(R.findRoute(graph, 'G100', 'toString', {}), null);
  assert.strictEqual(R.findRoute(graph, 'constructor', 'G100', {}), null);
  assert.strictEqual(R.findRoute(graph, '__proto__', 'G100', {}), null);
  assert.strictEqual(R.lineRoute(graph, ['toString'], {}), null);
});

test('Same-floor elevator edge does not emit misleading up/down direction text', () => {
  const sameFl = {
    nodes: [
      { id: 'E1', name: 'Elev A', floor: 1, x: 0, y: 0 },
      { id: 'E2', name: 'Elev B', floor: 1, x: 10, y: 0 }
    ],
    edges: [{ a: 'E1', b: 'E2', m: 5, step_free: true, via: 'elevator' }]
  };
  const steps = R.stepsFor(sameFl, R.findRoute(sameFl, 'E1', 'E2', {}));
  assert.strictEqual(steps[1].floorsPassed, 0);
  assert.strictEqual(steps[1].text, 'Take the elevator to Floor 1.');
});

console.log(`All ${passed} router tests passed!`);

