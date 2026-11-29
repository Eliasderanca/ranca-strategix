// Markt-Struktur: Trend, Swing-Level, Value Area, Setups aus dem eigenen Playbook
const test = require('node:test');
const assert = require('node:assert/strict');
const RS = require('../logic.js');
const M = require('./fixtures/market-2026-11-27.json');
const PB = [{ name: 'Volumen Profil', description: 'Wir profitieren von den Reaktionen am VAL und VAH', minRR: 1 }, { name: '3 Level Support und Resistanz', description: 'Support und Resistenz Level auf Tages, Stunden und Minuten Chart', minRR: 2 }];
const series = (fn, n = 80) => Array.from({ length: n }, (_, i) => { const c = fn(i); return [i, c, c + 2, c - 2, c]; });

test('trendState: steigend = long, fallend = short, flach = seitwärts', () => {
  assert.equal(RS.trendState(series((i) => 100 + i)).dir, 'long');
  assert.equal(RS.trendState(series((i) => 200 - i)).dir, 'short');
  assert.equal(RS.trendState(series((i) => 100 + (i % 2))).dir, 'seitwärts');
  assert.equal(RS.trendState(series((i) => 100, 30)).dir, null); // zu wenige Kerzen
});

test('swingLevels: nächste Level über und unter dem Kurs, nahe Level zusammengefasst', () => {
  const b = [[0, 0, 100, 90, 95], [1, 0, 101, 91, 96], [2, 0, 102, 92, 97], [3, 0, 110, 93, 98], [4, 0, 103, 92, 97], [5, 0, 102, 91, 96], [6, 0, 101, 80, 95], [7, 0, 100, 85, 96], [8, 0, 99, 86, 95], [9, 0, 98, 87, 96]];
  const L = RS.swingLevels(b, 96, 3);
  assert.deepEqual(L.above, [110]); assert.deepEqual(L.below, [80]);
});

test('volumeProfile: POC beim meisten Volumen, Value Area 70 %, TPO ohne Volumen', () => {
  const m5 = [[0, 101, 99, 100, 1000], [1, 101, 99, 100, 1000], [2, 101, 99, 100, 1000], [3, 110, 108, 109, 10], [4, 92, 90, 91, 10]];
  const p = RS.volumeProfile(m5, 20);
  assert.ok(p.poc > 99 && p.poc < 101); assert.ok(p.val >= 98 && p.vah <= 102); assert.equal(p.tpo, false);
  assert.equal(RS.volumeProfile(m5.map((b) => [...b.slice(0, 4), 0]), 20).tpo, true);
});

test('playbookKind erkennt deine beiden Setups', () => {
  assert.equal(RS.playbookKind(PB[0]), 'profile'); assert.equal(RS.playbookKind(PB[1]), 'levels');
});

test('setupPlan: Gleichlauf, seitwärts und gegenläufig', () => {
  const base = { price: 100, profile: { poc: 98, vah: 102, val: 95 }, levels: { above: [104, 108], below: [97, 93] } };
  const up = RS.setupPlan({ ...base, daily: { dir: 'long' }, h1: { dir: 'long' } }, PB);
  assert.equal(up[0].grade, 'A'); assert.equal(up.find((x) => x.kind === 'levels').dir, 'Long'); assert.equal(up.find((x) => x.kind === 'levels').zone, 97);
  assert.equal(up.find((x) => x.kind === 'levels').rr, 1.8); // Einstieg 97, Stopp 93, Ziel 104
  const side = RS.setupPlan({ ...base, daily: { dir: 'short' }, h1: { dir: 'seitwärts' } }, PB);
  assert.equal(side.find((x) => x.kind === 'profile').grade, 'A'); assert.equal(side.find((x) => x.kind === 'levels').grade, 'B');
  const conf = RS.setupPlan({ ...base, daily: { dir: 'short' }, h1: { dir: 'long' } }, PB);
  assert.ok(conf.every((x) => x.grade === 'B'));
  assert.deepEqual(RS.setupPlan({ ...base, daily: { dir: 'long' }, h1: { dir: 'long' } }, []), []);
});

test('Echte Daten 27.11.2026: Struktur für DAX, Nasdaq, Gold', () => {
  const ms = RS.marketStructure(M.instruments.nasdaq);
  assert.equal(ms.daily.dir, 'short'); assert.equal(ms.h1.dir, 'long');
  assert.ok(ms.profile.val < ms.profile.poc && ms.profile.poc < ms.profile.vah);
  assert.equal(RS.marketStructure(M.instruments.dax).profile.tpo, true); // Index ohne Intraday-Volumen
  assert.ok(ms.levels.above.length && ms.levels.below.length);
});
