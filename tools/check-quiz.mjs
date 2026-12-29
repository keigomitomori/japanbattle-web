// クイズの検査: 全問題を何度も組み立て、選択肢の重複・よみがなの抜け・復習の間隔を調べる。使い方: node tools/check-quiz.mjs
import fs from 'node:fs'; import vm from 'node:vm';
const dir = new URL('..', import.meta.url), store = {}, g = { window: {}, Math, JSON, Date, localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; } } }; g.self = g.window; g.window.localStorage = g.localStorage; vm.createContext(g);
for (const f of ['map-data.js', 'sim.js', 'quiz-data.js', 'quiz-more.js', 'quiz-prod.js', 'quiz-clim.js', 'quiz-plus.js', 'quiz-stat.js', 'quiz.js']) vm.runInContext(fs.readFileSync(new URL(f, dir), 'utf8'), g);
const Z = g.window.BattleQuiz, M = g.window.MAP, bare = s => s.replace(/\{[^|{}]+\|[ぁ-んァ-ヶー]+\}/g, ''), bad = []; let n = 0;
const ALL = [...Z.items.flat(), ...Z.more];
for (const it of ALL) for (let k = 0; k < 60; k++) {
  const q = Z.make(it), T = q.opts.map(o => o.t); n++;
  if (q.mode === 'choice' && (T.length !== 4 || new Set(T).size !== 4 || T.some(t => !t) || q.opts.filter(o => o.ok).length !== 1)) bad.push(it.key + ' 選択肢 ' + T);
  for (const s of [q.q, q.exp, ...T, ...q.opts.map(o => o.note || ''), ...(q.table || []), ...(q.hints || [])]) if (s === undefined || /[{}|一-龠々]|undefined/.test(bare(s))) bad.push(it.key + ' よみがな ' + s);
  if (it.p >= 0 && q.hide && Z.plain(q.q).includes(M.prefs[it.p]) && q.mode !== 'map') bad.push(it.key + ' 答えが問題文に出ている');
}
const D = 864e5, t0 = new Date(2027, 0, 10, 20).getTime(), days = t => Math.round((new Date(Z.rec('1:cap').due) - new Date(t).setHours(0, 0, 0, 0)) / D), eq = (a, b, w) => { if (a !== b) bad.push(`${w}: ${a} (期待 ${b})`); };
Z.answer('1:cap', false, t0); eq(Z.isDue('1:cap', t0), true, '誤答直後は復習対象'); Z.answer('1:cap', true, t0 + 1); eq(days(t0), 1, '翌日'); Z.answer('1:cap', true, t0 + 2); eq(days(t0), 1, '同じ日の再正解では延びない');
Z.answer('1:cap', true, t0 + D); eq(days(t0 + D), 3, '3日後'); Z.answer('1:cap', true, t0 + 4 * D); eq(days(t0 + 4 * D), 7, '7日後'); Z.answer('1:cap', false, t0 + 5 * D); eq(Z.rec('1:cap').box, 0, '誤答で最初に戻る'); eq(Z.state(1), 3, '苦手');
// 学年と難しさの組み合わせごとに、★と学年の割合が決めた値になっているか
Z.clear(); const near = (got, want, w) => want.forEach((x, i) => { if (x ? Math.abs(got[i] - x) > 6 : got[i]) bad.push(`${w}の割合がちがう ${got.map(Math.round)} (期待 ${want})`); });
for (const grade of [4, 5, 6]) for (const hard of [1, 2, 3]) {
  const c = [0, 0, 0, 0], G = { 4: 0, 5: 0, 6: 0 }, K = {}; let N = 0;
  for (let p = 0; p < 47; p++) { const A = []; for (let k = 0; k < 60; k++) { const it = Z.choose(p, { hard, grade, avoid: A.slice(-6) }); if (A.length && it.key === A.at(-1)) bad.push('同じ問題が続いた ' + it.key); if (it.p >= 0 && it.p !== p) bad.push('ほかの県の問題 ' + it.key); A.push(it.key); c[it.lv - 1]++; G[it.g]++; K[it.kind] = (K[it.kind] || 0) + 1; N++; } }
  const pc = x => x / N * 100; near([c[0] + c[1], c[2], c[3]].map(pc), [, [80, 20, 0], [20, 60, 20], [10, 45, 45]][hard], `${grade}年・難しさ${hard}の★`); near([4, 5, 6].map(g => pc(G[g])), [4, 5, 6].map(g => Z.GRADES[grade][g] || 0), `${grade}年・難しさ${hard}の学年`); if ((hard > 1 || grade > 4) && c[0]) bad.push(`${grade}年・難しさ${hard}で★1が出た`);
  console.log(`${grade}年 ${['', 'ふつう', 'むずかしい', '最難関'][hard]}  ★${c.map(x => Math.round(pc(x)) + '%').join(' ')}  ` + Object.entries(K).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, n]) => `${Z.KINDS[k][0]}${Math.round(pc(n))}`).join(' '));
}
// 問題の県は全国から出るか。1試合17問ほどを200試合。最初の試合だけの場合と、記録がたまっていく場合を見る
for (const keep of [false, true]) { Z.clear(); const n = Array(47).fill(0); let twice = 0; for (let g = 0; g < 1000; g++) { if (!keep) Z.clear(); const K = [], S = new Set(); for (let k = 0; k < 17; k++) { const it = Z.choose(Z.where(K), { hard: 1, grade: 4, avoid: K }); K.push(it.key); Z.answer(it.key, true); if (it.p >= 0) { n[it.p]++; if (S.has(it.p)) twice++; S.add(it.p); } } }
  const all = n.reduce((a, b) => a + b), av = all / 47; console.log(`${keep ? '記録がたまる' : '毎回はじめて'}: 県の問題 ${all}問 いちばん少ない県 ${(Math.min(...n) / av).toFixed(2)}倍 多い県 ${(Math.max(...n) / av).toFixed(2)}倍 同じ試合でまた出た ${twice}`); if (Math.min(...n) < av * .6 || Math.max(...n) > av * 1.5) bad.push('県がかたよる ' + n); } Z.clear();
// 1回の対戦で同じ問題が出ないか。長い対戦(120問)で、全部まちがえて復習の対象がたまる場合と、全部正解する場合を見る。画面に出る文・答えのならびでくらべる
{ let N = 0; for (const grade of [4, 5, 6]) for (const hard of [1, 2, 3]) for (const ok of [false, true]) for (let g = 0; g < 4; g++) { Z.clear(); const K = [], S = new Set(); for (let k = 0; k < 120; k++) { const it = Z.choose(Z.where(K), { hard, grade, avoid: K }), q = Z.make(it), t = it.kind === 'name' ? it.key : Z.plain(q.q) + (q.fig || '') + (q.table || '') + (q.hints ? it.key : ''); if (S.has(t)) bad.push(`同じ対戦で同じ問題 ${grade}年・難しさ${hard} ${k + 1}問目 ${it.key} ${t}`); S.add(t); K.push(it.key); Z.answer(it.key, ok); N++; } } Z.clear(); console.log(`1回の対戦で同じ問題が出ないか: 120問の対戦を72回(${N}問)`); }
// 学年別の問題: 同じ問題文がないか、正解がいつも一番長くないか、答えが問題文に出ていないか
{ const Q = g.window.QUIZ.more, P = Z.plain, seen = new Map(); for (const [i, q] of Q.entries()) { const t = P(q[4]) + (q[8] || ''); if (seen.has(t)) bad.push('同じ問題文 ' + t); seen.set(t, i); if (P(q[4]).includes(P(q[5]))) bad.push('答えが問題文にある ' + t); if (q[3].some(p => !M.prefs[p])) bad.push('県番号 ' + t); if (q[8] && !Z.sign(q[8]).includes('<path') && !Z.sign(q[8]).includes('<circle')) bad.push('図がない ' + q[8]); }
  console.log(`学年別の問題で正解が一番長いもの ${Q.filter(q => q[6].every(x => P(x).length < P(q[5]).length)).length}/${Q.length}`); console.log(Object.fromEntries([4, 5, 6].map(g => [g + '年', [1, 2, 3, 4].map(l => '★' + l + ' ' + ALL.filter(i => i.g === g && i.lv === l).length).join(' ')]))); }
// 答えがヒントに出ていないか、正解がいつも一番長くないか
for (const it of Z.items.flat()) if (it.kind === 'hint') for (let k = 0; k < 40; k++) { const q = Z.make(it); if (q.hints.length < 3 || q.hints.some(h => Z.plain(h).includes(M.prefs[it.p].slice(0, -1)))) bad.push('ヒント ' + it.key + q.hints); }
const W = g.window.QUIZ.why, long = W.filter(w => w[3].every(x => Z.plain(x).length < Z.plain(w[2]).length)).length; console.log(`理由の問題で正解が一番長いもの ${long}/${W.length}`);
const kinds = {}; for (const it of Z.items.flat()) kinds[it.kind] = (kinds[it.kind] || 0) + 1; console.log(kinds, '県ごとの最少', Math.min(...Z.items.map(i => i.length)), '★3以上の最少', Math.min(...Z.items.map(i => i.filter(x => x.lv > 2).length)));
console.log(`${ALL.length}問 × 60回 = ${n}回 問題${bad.length}件`); if (bad.length) { console.log([...new Set(bad)].slice(0, 30).join('\n')); process.exitCode = 1; }
