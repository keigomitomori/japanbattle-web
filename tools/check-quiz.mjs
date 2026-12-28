// クイズの検査: 全問題を何度も組み立て、選択肢の重複・よみがなの抜け・復習の間隔を調べる。使い方: node tools/check-quiz.mjs
import fs from 'node:fs'; import vm from 'node:vm';
const dir = new URL('..', import.meta.url), store = {}, g = { window: {}, Math, JSON, Date, localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; } } }; g.self = g.window; g.window.localStorage = g.localStorage; vm.createContext(g);
for (const f of ['map-data.js', 'sim.js', 'quiz-data.js', 'quiz-more.js', 'quiz-prod.js', 'quiz-clim.js', 'quiz-plus.js', 'quiz-stat.js', 'quiz.js']) vm.runInContext(fs.readFileSync(new URL(f, dir), 'utf8'), g);
const Z = g.window.BattleQuiz, M = g.window.MAP, bare = s => s.replace(/\{[^|{}]+\|[ぁ-んァ-ヶー]+\}/g, ''), bad = []; let n = 0;
for (const it of Z.items.flat()) for (let k = 0; k < 60; k++) {
  const q = Z.make(it), T = q.opts.map(o => o.t); n++;
  if (q.mode === 'choice' && (T.length !== 4 || new Set(T).size !== 4 || T.some(t => !t) || q.opts.filter(o => o.ok).length !== 1)) bad.push(it.key + ' 選択肢 ' + T);
  for (const s of [q.q, q.exp, ...T, ...q.opts.map(o => o.note || ''), ...(q.table || []), ...(q.hints || [])]) if (s === undefined || /[{}|一-龠々]|undefined/.test(bare(s))) bad.push(it.key + ' よみがな ' + s);
  if (q.hide && Z.plain(q.q).includes(M.prefs[it.p]) && q.mode !== 'map') bad.push(it.key + ' 答えが問題文に出ている');
}
const D = 864e5, t0 = new Date(2027, 0, 10, 20).getTime(), days = t => Math.round((new Date(Z.rec('1:cap').due) - new Date(t).setHours(0, 0, 0, 0)) / D), eq = (a, b, w) => { if (a !== b) bad.push(`${w}: ${a} (期待 ${b})`); };
Z.answer('1:cap', false, t0); eq(Z.isDue('1:cap', t0), true, '誤答直後は復習対象'); Z.answer('1:cap', true, t0 + 1); eq(days(t0), 1, '翌日'); Z.answer('1:cap', true, t0 + 2); eq(days(t0), 1, '同じ日の再正解では延びない');
Z.answer('1:cap', true, t0 + D); eq(days(t0 + D), 3, '3日後'); Z.answer('1:cap', true, t0 + 4 * D); eq(days(t0 + 4 * D), 7, '7日後'); Z.answer('1:cap', false, t0 + 5 * D); eq(Z.rec('1:cap').box, 0, '誤答で最初に戻る'); eq(Z.state(1), 3, '苦手');
Z.clear(); const seen = {}; for (const hard of [1, 2, 3]) { const c = [0, 0, 0, 0]; for (let p = 0; p < 47; p++) { const A = []; for (let k = 0; k < 40; k++) { const it = Z.choose(p, { hard, avoid: A.slice(-6) }); if (A.length && it.key === A.at(-1)) bad.push('同じ問題が続いた ' + it.key); A.push(it.key); c[it.lv - 1]++; seen[it.kind] = (seen[it.kind] || 0) + 1; } } console.log(['', 'ふつう', 'むずかしい', '最難関'][hard], '★1〜4の割合', c.map(x => Math.round(x / 18.8) + '%').join(' ')); const want = [, [80, 20, 0], [20, 60, 20], [10, 45, 45]][hard], got = [c[0] + c[1], c[2], c[3]].map(x => x / 18.8); if (hard > 1 && c[0] || want.some((x, i) => x ? Math.abs(got[i] - x) > 6 : got[i])) bad.push(`難しさ${hard}の割合が決めた値とちがう ${got.map(Math.round)} (期待 ${want})`); }
// 答えがヒントに出ていないか、正解がいつも一番長くないか
for (const it of Z.items.flat()) if (it.kind === 'hint') for (let k = 0; k < 40; k++) { const q = Z.make(it); if (q.hints.length < 3 || q.hints.some(h => Z.plain(h).includes(M.prefs[it.p].slice(0, -1)))) bad.push('ヒント ' + it.key + q.hints); }
const W = g.window.QUIZ.why, long = W.filter(w => w[3].every(x => Z.plain(x).length < Z.plain(w[2]).length)).length; console.log(`理由の問題で正解が一番長いもの ${long}/${W.length}`);
const kinds = {}; for (const it of Z.items.flat()) kinds[it.kind] = (kinds[it.kind] || 0) + 1; console.log(kinds, '県ごとの最少', Math.min(...Z.items.map(i => i.length)), '★3以上の最少', Math.min(...Z.items.map(i => i.filter(x => x.lv > 2).length)));
console.log(`${Z.items.flat().length}問 × 60回 = ${n}回 問題${bad.length}件`); if (bad.length) { console.log([...new Set(bad)].slice(0, 30).join('\n')); process.exitCode = 1; }
