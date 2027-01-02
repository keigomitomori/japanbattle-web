// 画面なしで大量に対戦させ、決着までの戦闘数や不整合を調べる。使い方: node tools/check.mjs
import fs from 'node:fs'; import vm from 'node:vm'; import { Worker, isMainThread, workerData } from 'node:worker_threads';
const dir = new URL('..', import.meta.url), g = { window: {}, Math, JSON }; g.self = g.window; vm.createContext(g);
for (const f of ['map-data.js', 'events.js', 'sim.js', 'quiz-data.js', 'quiz-more.js', 'quiz-prod.js', 'quiz-stat.js']) vm.runInContext(fs.readFileSync(new URL(f, dir), 'utf8'), g);
const { MAP, BattleEvents: EV, QUIZ, BattleSim: { Sim, DEFAULT_RULES, ZONES, EVENT } } = g.window;
const med = a => [...a].sort((x, y) => x - y)[a.length >> 1];
const test = (label, patch, unit = 'pref', N = 40, from = 0) => {      // unit 'league' は地方別決戦
  const rules = JSON.parse(JSON.stringify(DEFAULT_RULES)); for (const k in patch) Object.assign(rules[k], patch[k]);
  const league = unit === 'league', mark = { 40: [], 30: [], 20: [], 10: [], 4: [], 2: [], 1: [] }, wins = {}, final = []; let stuck = 0, judged = 0; const t = Date.now();
  for (let s = from + 1; s <= from + N; s++) {
    const S = new Sim(MAP, { seed: s * 7919, unit: league ? 'pref' : unit, rules, league }); let last = S.alive;
    while (S.winner < 0 && S.battles < 3e6) { const st = S.stage, ev = S.step();
      if (league && st === 1 && ev.changes.some(c => S.zoneOf[c[2]] !== S.zone[c[0]])) throw new Error('地方決戦で、地方の外を取った');
      if (ev.stage === 2) { final.push(S.battles); if (S.alive !== ZONES.length || ZONES.some((_, z) => S.champ(z) < 0)) throw new Error('勝者が決まっていないのに全国決戦になった'); }
      if (league && S.stage === 2 && ev.revive !== undefined) throw new Error('全国決戦で、負けた県が戻った'); if (S.alive !== last) { last = S.alive; if (mark[last]) mark[last].push(S.battles); } }
    if (S.winner < 0) { stuck++; continue; } if (S.judged) judged++; if (league && final.length !== s - from) throw new Error('全国決戦にならなかった');
    const c = new Int32Array(S.teams.length); for (const o of S.owner) c[o]++;
    if (c.some((v, i) => v !== S.count[i])) throw new Error('領土数の不整合');
    const rk = S.out.map(o => o.rank).join(), ex = S.out.map((_, i) => i + 2).join();
    if (rk !== ex || S.out.length !== S.teams.length - 1 || new Set(S.out.map(o => o.team)).size !== S.out.length) throw new Error('順位の不整合 ' + rk);
    const w = S.teams[S.winner].short; wins[w] = (wins[w] || 0) + 1;
  }
  console.log(`【${label}】 ${((Date.now() - t) / N).toFixed(0)}ms/回 未決着${stuck} 判定${judged}${league ? ` 全国決戦は${med(final)}から` : ''}\n  残り→戦闘数(中央値): ` + Object.entries(mark).filter(e => e[1].length).sort((a, b) => b[0] - a[0]).map(([k, v]) => `${k}:${med(v)}`).join(' ') + '\n  優勝: ' + Object.entries(wins).sort((a, b) => b[1] - a[1]).slice(0, 12).map(e => e.join('')).join(' '));
};
const CASES = [
  ['標準', {}, 'pref', 200], ['領土の強さOFF', { size: { on: false } }], ['士気OFF', { morale: { on: false } }], ['囲みOFF', { surround: { on: false } }], ['イベントOFF', { event: { on: false } }],
  ['航路OFF', { sea: { on: false } }], ['底力ON', { comeback: { on: true } }], ['県庁ON', { capital: { on: true } }], ['反乱ON', { revolt: { on: true } }],
  ['全部ON', { comeback: { on: true }, capital: { on: true }, revolt: { on: true } }],
  ...[0, 10, 20, 30].map(f => [`全部OFF(${f + 1}〜)`, { size: { on: false }, morale: { on: false }, surround: { on: false }, sea: { on: false }, event: { on: false } }, 'pref', 10, f]),
  ['効き目最大', { size: { v: 1 }, morale: { v: 1 }, surround: { v: 1 }, comeback: { on: true, v: 1 }, revolt: { on: true, v: 1 }, event: { v: 2 } }],
  ['地方別決戦', {}, 'league', 100], ['地方別決戦・航路OFF', { sea: { on: false } }, 'league'], ['地方別決戦・全部ON', { comeback: { on: true }, capital: { on: true }, revolt: { on: true } }, 'league', 100],
  ['地方別決戦・効き目最大', { size: { v: .7 }, morale: { v: .8 }, surround: { v: .7 }, comeback: { on: true, v: .8 }, revolt: { on: true, v: .5 }, event: { v: 2 } }, 'league'],
  ['地方対抗', {}, 'region', 100], ['地方・全部ON', { comeback: { on: true }, capital: { on: true }, revolt: { on: true } }, 'region', 100],
];
if (!isMainThread) { for (const i of workerData) test(...CASES[i]); }
else {
  const A = new Sim(MAP, { seed: 5 }), B = new Sim(MAP, { seed: 5 }); A.run(); B.run();
  if (A.winner !== B.winner || A.battles !== B.battles) throw new Error('同じ番号で結果が変わる');
  // 地元の強さ: もともとの自分の土地が取られる戦いを、開始直後は約6割、そのあとは最後まで約3割(広い県と8地方は少なめ)はね返す。取り返す戦いは勝ちやすい。長引いた対戦では、どちらもなくなる
  const held = (S, to) => { let h = 0, l = 0; while (S.winner < 0 && S.battles < to) { const ev = S.step(); if (ev.guard !== undefined) h++; else if (ev.from !== undefined && S.home[ev.to] === ev.changes[0]?.[1]) l++; } return h / (h + l); };
  for (const [unit, league, lo, hi] of [['pref', false, .2, .32], ['pref', true, .2, .32], ['region', false, .08, .17]]) { let a = 0, z = 0;
    for (let s = 1; s <= 10; s++) { const S = new Sim(MAP, { seed: s, unit, league }); a += held(S, 500) / 10; held(S, 12000); z += held(S, 14000) / 10; }
    if (!(a > .54 && a < .64 && z > lo && z < hi)) throw new Error(`地元の守りがおかしい(${unit} ${league}): 開始直後${a.toFixed(2)} そのあと${z.toFixed(2)}`); }
  { const S = new Sim(MAP, { seed: 3, rules: { ...DEFAULT_RULES, ...Object.fromEntries(['size', 'morale', 'surround', 'event'].map(k => [k, { ...DEFAULT_RULES[k], on: false }])) } }), T = [...S.root.keys()];
    if (T.some(t => S.root[t] > 1 || S.root[t] < .1) || S.root[0] > .25 || T.filter(t => S.root[t] < 1).length > 8 || T.some(t => Math.abs(S._regain(t) - 1 - .5 * S.root[t]) > 1e-9)) throw new Error('取り返しやすさの割合がおかしい');
    held(S, 72000); if (S.winner >= 0 || held(S, 75000) !== 0 || T.some(t => S._regain(t) !== 1)) throw new Error('長引いた対戦で地元の強さがなくなっていない'); }
  console.log('地元の守り 3通り OK');
  // イベント: 値がクイズの統計と同じか。順位はいつも全国の1〜5位で、脱落した県がいてもくり上がらないか。順位どおりの強さか。終わったら元に戻るか
  const plain = s => s.replace(/\{([^|}]*)\|[^}]*\}/g, '$1'), same = (a, b) => JSON.stringify(a) === JSON.stringify(b), ids = new Set();
  for (const e of EV) { if (ids.has(e.id)) throw new Error('イベントの id が重なっている ' + e.id); ids.add(e.id); const q = e.item && QUIZ.prod.find(x => plain(x.name) === e.item), ps = e.v ? e.v.map((v, i) => [v, i]).filter(x => x[0] > 0).sort((a, b) => b[0] - a[0]).map(x => x[1]) : e.top.map(x => x[0]);
    if (e.item && !(q && same([...q.top], ps.slice(0, q.top.length))) || e.v && (e.v.length !== 47 || !e.v.every(Number.isFinite)) || new Set(ps).size !== ps.length || ps.some(p => !MAP.prefs[p]) || e.top && e.top.some((x, i) => !(x[1] > 0) || i && x[1] > e.top[i - 1][1])) throw new Error('イベントのデータがおかしい ' + e.id); }
  if (!same(EV.find(e => e.id === 'wide').v, QUIZ.area) || !same(EV.find(e => e.id === 'many').v, QUIZ.pop)) throw new Error('面積か人口が quiz-stat.js とちがう');
  const rank = (L, low) => L.filter(x => x[1] > 0).map(x => [x[0], 1 + L.filter(y => y[1] > 0 && (low ? y[1] < x[1] : y[1] > x[1])).length, x[1]]).filter(x => x[1] <= 5).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  let gone = 0, rows = 0, all = 0, early = 0; for (const [unit, league] of [['pref', false], ['pref', true], ['region', false]]) for (let s = 1; s <= 40; s++) { const S = new Sim(MAP, { seed: s * 31, unit, league }); let since = 0, tops = [];
    while (S.winner < 0) { const was = [...S.count], b0 = S.battles, ev = S.step(); if (ev.event === 'start') { const e = EV.find(x => x.id === S.event.id), T = S.event.tops; all++; rows += T.length; gone += T.filter(t => !was[t[0]]).length; since = S.battles; tops = T;
        if (unit === 'pref' && !same(T, rank(e.v ? e.v.map((v, i) => [i, v]) : e.top, e.low))) throw new Error('全国の順位とちがう ' + e.id);
        if (!T.some(t => was[t[0]]) || S.used.length !== new Set(S.used).size) throw new Error('イベントの選び方がおかしい'); if ([...S.lift].some((v, t) => v !== (T.some(x => x[0] === t) ? EVENT.power[T.find(x => x[0] === t)[1] - 1] : 0))) throw new Error('強さが順位どおりでない'); }
      if (ev.event === 'end') { if (S.battles - since !== EVENT.last && tops.some(t => was[t[0]]) || S.lift.some(v => v)) throw new Error('イベントの終わり方がおかしい'); if (S.battles - since !== EVENT.last) early++; }
      else if (S.event && S.battles > b0 && !tops.some(t => was[t[0]])) throw new Error('1〜5位が全部脱落したのに続いている'); } }
  console.log(`イベント ${EV.length}種類 ${all}回 OK(順位の中で脱落していた県は${Math.round(gone / rows * 100)}%、全部脱落して途中で終わったのは${early}回)`);
  // 途中保存: どこで保存しても、保存しなかったときと同じ展開で終わる。こわれた記録は受けつけない
  const full = JSON.parse(JSON.stringify(DEFAULT_RULES)); for (const k in full) full[k].on = true; let saves = 0;
  for (const league of [false, true]) for (const rules of [DEFAULT_RULES, full]) for (const at of [0, 1, 137, 5000, 12000, 18000]) for (const seed of [5, 7919]) {
    const S = new Sim(MAP, { seed, rules, league }); for (let i = 0; i < at; i++) S.step(); if (S.winner < 0 && at > 200) { if (S.edgesOf(12).length) S.boost(12, S.edgesOf(12)[0][1], 9, .3); if (!S.count[12]) S.revive(12, S.reviveSize(12), .45, 800); }
    const d = JSON.parse(JSON.stringify(S.dump())), R = new Sim(MAP, { seed: 1, rules, league }); if (!R.load(d)) throw new Error('保存した対戦を読めない'); S.run(); R.run(); saves++;
    if (S.winner !== R.winner || S.battles !== R.battles || JSON.stringify(S.out) !== JSON.stringify(R.out) || S.owner.join() !== R.owner.join()) throw new Error('続きの展開がちがう');
    const old = { ...d }; delete old.ev; if (!new Sim(MAP, { seed: 9, rules, league }).load(old)) throw new Error('イベントができる前の記録を読めない');
    if (new Sim(MAP, { seed: 9, rules, league: !league }).load(d)) throw new Error('ちがう進め方の記録を読んだ');
    const E = new Sim(MAP, { seed: 9, rules, league }); for (const bad of [null, {}, { ...d, owner: d.owner.slice(1) }, { ...d, owner: d.owner.map(() => 99) }, { ...d, morale: [NaN] }, { ...d, out: [{ team: 3, by: 0, rank: 9 }] }, { ...d, winner: 60 }, { ...d, ev: { ...d.ev, used: 3 } }, { ...d, ev: { ...d.ev, now: { id: 'x', end: 9, tops: [[0, 1, 1]] } } }, { ...d, ev: { ...d.ev, now: { id: 'rice', end: -1 } } }]) if (E.load(bad) || E.battles) throw new Error('こわれた記録を読んだ');
  }
  console.log(`途中保存 ${saves}通り 一致`);
  const N = 8; for (let k = 0; k < N; k++) new Worker(new URL(import.meta.url), { workerData: CASES.map((_, i) => i).filter(i => i % N === k) }).on('error', e => { console.error(e); process.exitCode = 1; });
}
