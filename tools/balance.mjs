// 県を選んで遊ぶモードの手ごたえを調べる(正答率ごとの優勝率と出題数)。使い方: node tools/balance.mjs [ゲージ1問分の戦闘数] [取る数 ★1,2,3,4] [勢い] [劣勢のときのゲージの最大倍率] [復活後に守られる戦闘数]。LEAGUE=1 を付けると地方別決戦
import fs from 'node:fs'; import vm from 'node:vm'; import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';
const LEAGUE = !!process.env.LEAGUE, G = +(process.argv[2] || 1700), GAIN = (process.argv[3] || '4,8,12,18').split(',').map(Number), HELP = +(process.argv[4] || .3), MAX = +(process.argv[5] || 3), GUARD = +(process.argv[6] ?? 800);
if (isMainThread) {
  const P = [0, .5, .8, 1], res = {}; let left = 8;
  for (let k = 0; k < 8; k++) new Worker(new URL(import.meta.url), { argv: process.argv.slice(2), workerData: k }).on('message', m => { for (const p in m) { const r = res[p] ||= { n: 0, win: 0, q: 0, rev: 0, rank: 0, b: 0 }; for (const x in r) r[x] += m[p][x]; } }).on('error', e => { console.error(e); process.exitCode = 1; }).on('exit', () => { if (!--left) { console.log(`${LEAGUE ? '地方別決戦 ' : ''}ゲージ${G} 取る数${GAIN} 勢い${HELP}`); for (const p of P) { const r = res[p]; console.log(`正答率${p * 100}%: 優勝${(r.win / r.n * 100).toFixed(0)}% 平均${(r.rank / r.n).toFixed(1)}位 出題${(r.q / r.n).toFixed(1)} 復活${(r.rev / r.n).toFixed(2)} 戦闘${Math.round(r.b / r.n)}`); } } });
} else {
  const dir = new URL('..', import.meta.url), g = { window: {}, Math, JSON }; g.self = g.window; vm.createContext(g);
  for (const f of ['map-data.js', 'events.js', 'sim.js']) vm.runInContext(fs.readFileSync(new URL(f, dir), 'utf8'), g);
  const { MAP, BattleSim: { Sim } } = g.window, out = {};
  for (const p of [0, .5, .8, 1]) { const r = out[p] = { n: 0, win: 0, q: 0, rev: 0, rank: 0, b: 0 };
    for (let me = workerData; me < 47; me += 8) for (let s = 1; s <= 4; s++) {
      const S = new Sim(MAP, { seed: me * 100 + s, league: LEAGUE }); let ga = 1, rev = 0;
      while (S.winner < 0 && S.battles < 3e6) {
        S.step(); if (S.winner >= 0) break;
        if (!S.count[me]) { if (rev < 3) { r.q++; if (Math.random() < p) { const ev = S.revive(me, S.reviveSize(me), HELP * 1.5, GUARD); if (ev.revive !== me) throw new Error('復活できない'); r.rev++; ga = 3; } rev++; } continue; }
        ga = Math.min(3, ga + S.pinch(me, MAX) / G);
        if (ga >= 1) { ga--; r.q++; if (Math.random() < p) { const E = S.edgesOf(me); if (E.length) S.boost(me, E[Math.floor(Math.random() * E.length)][1], S.gain(me, GAIN[(r => r < .2 ? 1 : r < .8 ? 2 : 3)(Math.random())]), HELP); } }
      }
      const c = new Int32Array(47); for (const o of S.owner) c[o]++; if (c.some((v, i) => v !== S.count[i])) throw new Error('領土数の不整合');
      if (S.out.map(o => o.rank).join() !== S.out.map((_, i) => i + 2).join() || S.out.length !== 46 || new Set(S.out.map(o => o.team)).size !== 46) throw new Error('順位の不整合');
      r.n++; r.b += S.battles; if (S.winner === me) { r.win++; r.rank++; } else r.rank += S.out.find(o => o.team === me).rank;
    } }
  parentPort.postMessage(out);
}
