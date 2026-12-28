// 画面なしで大量に対戦させ、決着までの戦闘数や不整合を調べる。使い方: node tools/check.mjs
import fs from 'node:fs'; import vm from 'node:vm'; import { Worker, isMainThread, workerData } from 'node:worker_threads';
const dir = new URL('..', import.meta.url), g = { window: {}, Math, JSON }; g.self = g.window; vm.createContext(g);
for (const f of ['map-data.js', 'sim.js']) vm.runInContext(fs.readFileSync(new URL(f, dir), 'utf8'), g);
const { MAP, BattleSim: { Sim, DEFAULT_RULES } } = g.window;
const med = a => [...a].sort((x, y) => x - y)[a.length >> 1];
const test = (label, patch, unit = 'pref', N = 40, from = 0) => {
  const rules = JSON.parse(JSON.stringify(DEFAULT_RULES)); for (const k in patch) Object.assign(rules[k], patch[k]);
  const mark = { 40: [], 30: [], 20: [], 10: [], 4: [], 2: [], 1: [] }, wins = {}; let stuck = 0, judged = 0; const t = Date.now();
  for (let s = from + 1; s <= from + N; s++) {
    const S = new Sim(MAP, { seed: s * 7919, unit, rules }); let last = S.alive;
    while (S.winner < 0 && S.battles < 3e6) { S.step(); if (S.alive !== last) { last = S.alive; if (mark[last]) mark[last].push(S.battles); } }
    if (S.winner < 0) { stuck++; continue; } if (S.judged) judged++;
    const c = new Int32Array(S.teams.length); for (const o of S.owner) c[o]++;
    if (c.some((v, i) => v !== S.count[i])) throw new Error('領土数の不整合');
    const rk = S.out.map(o => o.rank).join(), ex = S.out.map((_, i) => i + 2).join();
    if (rk !== ex || S.out.length !== S.teams.length - 1 || new Set(S.out.map(o => o.team)).size !== S.out.length) throw new Error('順位の不整合 ' + rk);
    const w = S.teams[S.winner].short; wins[w] = (wins[w] || 0) + 1;
  }
  console.log(`【${label}】 ${((Date.now() - t) / N).toFixed(0)}ms/回 未決着${stuck} 判定${judged}\n  残り→戦闘数(中央値): ` + Object.entries(mark).filter(e => e[1].length).sort((a, b) => b[0] - a[0]).map(([k, v]) => `${k}:${med(v)}`).join(' ') + '\n  優勝: ' + Object.entries(wins).sort((a, b) => b[1] - a[1]).slice(0, 12).map(e => e.join('')).join(' '));
};
const CASES = [
  ['標準', {}, 'pref', 200], ['領土の強さOFF', { size: { on: false } }], ['士気OFF', { morale: { on: false } }], ['囲みOFF', { surround: { on: false } }],
  ['航路OFF', { sea: { on: false } }], ['底力ON', { comeback: { on: true } }], ['県庁ON', { capital: { on: true } }], ['反乱ON', { revolt: { on: true } }],
  ['全部ON', { comeback: { on: true }, capital: { on: true }, revolt: { on: true } }],
  ...[0, 10, 20, 30].map(f => [`全部OFF(${f + 1}〜)`, { size: { on: false }, morale: { on: false }, surround: { on: false }, sea: { on: false } }, 'pref', 10, f]),
  ['効き目最大', { size: { v: 1 }, morale: { v: 1 }, surround: { v: 1 }, comeback: { on: true, v: 1 }, revolt: { on: true, v: 1 } }],
  ['地方対抗', {}, 'region', 100], ['地方・全部ON', { comeback: { on: true }, capital: { on: true }, revolt: { on: true } }, 'region', 100],
];
if (!isMainThread) { for (const i of workerData) test(...CASES[i]); }
else {
  const A = new Sim(MAP, { seed: 5 }), B = new Sim(MAP, { seed: 5 }); A.run(); B.run();
  if (A.winner !== B.winner || A.battles !== B.battles) throw new Error('同じ番号で結果が変わる');
  const N = 8; for (let k = 0; k < N; k++) new Worker(new URL(import.meta.url), { workerData: CASES.map((_, i) => i).filter(i => i % N === k) }).on('error', e => { console.error(e); process.exitCode = 1; });
}
