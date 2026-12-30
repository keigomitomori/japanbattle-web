// クイズの検査: 全問題を何度も組み立て、選択肢の重複・よみがなの抜け・復習の間隔を調べる。使い方: node tools/check-quiz.mjs [--comma 読点で正解がわかる問題を出す]
import fs from 'node:fs'; import vm from 'node:vm'; import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';
// 3つに分けて同時に調べる(1 問題の形と間隔、2 学年と★の割合・県のかたより・重なり、3 対戦の出題)。--part=番号 なら、その分だけを調べる
const PART = +(process.argv.find(a => a.startsWith('--part=')) || '').slice(7);
if (!PART) { const R = await Promise.all([1, 2, 3].map(k => new Promise(ok => { let t = ''; const c = spawn(process.execPath, [fileURLToPath(import.meta.url), '--part=' + k, ...process.argv.slice(2)]); for (const o of [c.stdout, c.stderr]) o.on('data', d => t += d); c.on('close', code => ok([t, code])); }))); for (const [t] of R) process.stdout.write(t); process.exit(R.some(x => x[1]) ? 1 : 0); }
const dir = new URL('..', import.meta.url), store = {}, g = { window: {}, Math, JSON, Date, localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; } } }; g.self = g.window; g.window.localStorage = g.localStorage; vm.createContext(g);
for (const f of ['map-data.js', 'sim.js', 'quiz-data.js', 'quiz-more.js', 'quiz-prod.js', 'quiz-clim.js', 'quiz-plus.js', 'quiz-stat.js', 'quiz.js']) vm.runInContext(fs.readFileSync(new URL(f, dir), 'utf8'), g);
const Z = g.window.BattleQuiz, M = g.window.MAP, bare = s => s.replace(/\{[^|{}]+\|[ぁ-んァ-ヶー]+\}/g, ''), bad = []; let n = 0;
const ALL = [...Z.items.flat(), ...Z.more];
if (PART === 1) for (const it of ALL) for (let k = 0; k < 60; k++) {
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
if (PART === 2) for (const grade of [4, 5, 6]) for (const hard of [1, 2, 3]) {
  const c = [0, 0, 0, 0], G = { 4: 0, 5: 0, 6: 0 }, K = {}; let N = 0;
  for (let p = 0; p < 47; p++) { const A = []; for (let k = 0; k < 60; k++) { const it = Z.choose(p, { hard, grade, avoid: A.slice(-6) }); if (A.length && it.key === A.at(-1)) bad.push('同じ問題が続いた ' + it.key); if (it.p >= 0 && it.p !== p) bad.push('ほかの県の問題 ' + it.key); A.push(it.key); c[it.lv - 1]++; G[it.g]++; K[it.kind] = (K[it.kind] || 0) + 1; N++; } }
  const pc = x => x / N * 100; near([c[0] + c[1], c[2], c[3]].map(pc), [, [80, 20, 0], [20, 60, 20], [10, 45, 45]][hard], `${grade}年・難しさ${hard}の★`); near([4, 5, 6].map(g => pc(G[g])), [4, 5, 6].map(g => Z.GRADES[grade][g] || 0), `${grade}年・難しさ${hard}の学年`); if ((hard > 1 || grade > 4) && c[0]) bad.push(`${grade}年・難しさ${hard}で★1が出た`);
  console.log(`${grade}年 ${['', 'ふつう', 'むずかしい', '最難関'][hard]}  ★${c.map(x => Math.round(pc(x)) + '%').join(' ')}  ` + Object.entries(K).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, n]) => `${Z.KINDS[k][0]}${Math.round(pc(n))}`).join(' '));
}
// 問題の県は全国から出るか。1試合17問ほどを200試合。最初の試合だけの場合と、記録がたまっていく場合を見る
if (PART === 2) for (const keep of [false, true]) { Z.clear(); const n = Array(47).fill(0); let twice = 0; for (let g = 0; g < 1000; g++) { if (!keep) Z.clear(); const K = [], S = new Set(); for (let k = 0; k < 17; k++) { const it = Z.choose(Z.where(K), { hard: 1, grade: 4, avoid: K }); K.push(it.key); Z.answer(it.key, true); if (it.p >= 0) { n[it.p]++; if (S.has(it.p)) twice++; S.add(it.p); } } }
  const all = n.reduce((a, b) => a + b), av = all / 47; console.log(`${keep ? '記録がたまる' : '毎回はじめて'}: 県の問題 ${all}問 いちばん少ない県 ${(Math.min(...n) / av).toFixed(2)}倍 多い県 ${(Math.max(...n) / av).toFixed(2)}倍 同じ試合でまた出た ${twice}`); if (Math.min(...n) < av * .6 || Math.max(...n) > av * 1.5) bad.push('県がかたよる ' + n); } Z.clear();
// 1回の対戦で同じ問題が出ないか。長い対戦(120問)で、全部まちがえて復習の対象がたまる場合と、全部正解する場合を見る。画面に出る文・答えのならびでくらべる
if (PART === 2) { let N = 0; for (const grade of [4, 5, 6]) for (const hard of [1, 2, 3]) for (const ok of [false, true]) for (let g = 0; g < 4; g++) { Z.clear(); const K = [], S = new Set(); for (let k = 0; k < 120; k++) { const it = Z.choose(Z.where(K), { hard, grade, avoid: K }), q = Z.make(it), t = it.kind === 'name' ? it.key : Z.plain(q.q) + (q.fig || '') + (q.table || '') + (q.hints ? it.key : ''); if (S.has(t)) bad.push(`同じ対戦で同じ問題 ${grade}年・難しさ${hard} ${k + 1}問目 ${it.key} ${t}`); S.add(t); K.push(it.key); Z.answer(it.key, ok); N++; } } Z.clear(); console.log(`1回の対戦で同じ問題が出ないか: 120問の対戦を72回(${N}問)`); }
// 別の聞き方(1 逆から・2 地図で・3 説明から)を全部組み立てる。答えが問題文に出ていないか、まちがいの選択肢に正しい県がまじっていないか、同じ説明で答えが2つにならないか
if (PART === 1) { const c = {}, tell = new Map(), key = s => Z.plain(s).replace(/[「」『』（）]/g, ''); for (const it of Z.items.flat()) { const F = Z.forms(it), x = Z.subject(it); if (F[0] || new Set(F).size !== F.length) bad.push('聞き方 ' + it.key + F);
    for (const f of F.slice(1)) { c[f] = (c[f] || 0) + 1; for (let k = 0; k < 30; k++) { const q = Z.make(it, f), T = q.opts.map(o => Z.plain(o.t)), ans = Z.plain(x.n), Q = Z.plain(q.q); n++;
      if (q.key !== it.key || q.form !== f || q.fig || q.table || q.hints) bad.push('聞き方の形 ' + it.key);
      if (f === 2 ? T.length || !q.ans.includes(it.p) || q.mode !== 'map' : T.length !== 4 || new Set(T).size !== 4 || q.opts.filter(o => o.ok).length !== 1 || q.mode !== 'choice') bad.push(`${it.key} 選択肢(${f}) ${T}`);
      for (const s of [q.q, q.exp, ...q.opts.flatMap(o => [o.t, o.note || ''])]) if (s === undefined || /[{}|一-龠々]|undefined|。。/.test(bare(s))) bad.push(`${it.key} よみがな(${f}) ${s}`);
      if (f !== 3 && [it.p, ...x.ok].some(p => Q.includes(M.prefs[p].slice(0, p ? -1 : 9)))) bad.push(`${it.key} 答えが問題文に出ている ${Q}`);
      if (f === 1 && q.opts.some(o => !o.ok && [...x.ok, ...x.no].includes(o.p))) bad.push(`${it.key} 正しい県がまちがいの選択肢にある ${T}`);
      if (f === 3) { const d = key(x.d); if (Q.includes(ans)) bad.push(`${it.key} 答えが説明に出ている ${Q}`); if (tell.has(d) && tell.get(d) !== ans) bad.push(`同じ説明で答えが2つ ${d} ${ans} ${tell.get(d)}`); tell.set(d, ans); if (q.opts.some(o => !o.ok && o.note && key(o.note).includes(d))) bad.push(`${it.key} 同じ説明の選択肢 ${T}`); } } } }
  console.log(`別の聞き方: 逆から${c[1]}問 地図で${c[2]}問 説明から${c[3]}問`); }
// 県に結びつかない問題の、別の聞き方(quiz-src-alt.txt)。全問にあるか、選択肢・よみがな・図、答えが問題文に出ていないか、ほかの問題と同じ文でないか、正解が形でわからないか
if (PART === 1) { const Q = g.window.QUIZ, P = Z.plain, seen = new Map(Q.more.map(q => [P(q[4]) + (q[8] || ''), 1])), st = { 長い: 0, 短い: 0, 読点だけ: 0 }; if (Q.alt?.length !== Q.more.length) bad.push('別の聞き方の数');
  for (const it of Z.more) { const F = Z.forms(it), O = Q.more[it.i]; if (String(F) !== '0,1') { bad.push('別の聞き方がない ' + it.key); continue; }
    for (let k = 0; k < 20; k++) { const q = Z.make(it, 1), T = q.opts.map(o => P(o.t)), t = P(q.q), ok = q.opts.find(o => o.ok), no = q.opts.filter(o => !o.ok).map(o => P(o.t)); n++;
      if (q.key !== it.key || q.form !== 1 || q.mode !== 'choice' || q.fig || q.veil || T.length !== 4 || new Set(T).size !== 4 || q.opts.filter(o => o.ok).length !== 1 || T.some(x => !x)) bad.push(`${it.key} 別の聞き方の選択肢 ${T}`);
      for (const s of [q.q, q.exp, ...q.opts.map(o => o.t)]) if (!s || /[{}|一-龠々@；\/]|undefined|。。/.test(bare(s))) bad.push(`${it.key} 別の聞き方のよみがな ${s}`);
      if (q.signs !== !!O[8] || q.signs && (new Set(q.opts.map(o => o.sign)).size !== 4 || ok.sign !== O[8] || q.opts.some(o => !/<(path|circle|g)/.test(Z.sign(o.sign))))) bad.push(`${it.key} 地図記号の図 ${T}`);
      if (!q.signs && t.includes(P(ok.t))) bad.push(`${it.key} 答えが問題文に出ている ${t}`);
      if (k) continue; if (seen.has(t)) bad.push('同じ問題文 ' + t); seen.set(t, 1); const L = P(ok.t).length, c = x => x.includes('、'); if (no.every(x => x.length < L)) st.長い++; if (no.every(x => x.length > L)) st.短い++; if (no.every(x => c(x) !== c(P(ok.t)))) { st.読点だけ++; if (process.argv.includes('--comma')) console.log(it.key, P(ok.t), '×', no.join('；')); } } }
  console.log(`県に結びつかない問題の別の聞き方 ${Q.alt.filter(Boolean).length}/${Q.more.length}問。正解だけが`, st); }
// 聞き方は、出るたびに変わるか。まちがえた直後は、ほかに聞き方があれば「地図で」にしない
if (PART === 1) { Z.clear(); for (const it of ALL) { const F = Z.forms(it); let was = -1; const S = new Set(); for (let k = 0; k < 8; k++) { const f = Z.formOf(it), r = Z.rec(it.key); if (!k && f) bad.push('はじめての聞き方 ' + it.key); if (F.length > 1 && f === was) bad.push('同じ聞き方が続いた ' + it.key); if (f === 2 && r && !r.last && F.some(x => x !== 2 && x !== was)) bad.push('まちがえた直後に地図 ' + it.key); if (k < F.length && S.has(f)) bad.push('まだの聞き方がある ' + it.key); S.add(f); Z.answer(it.key, true, t0 + k, f); was = f; } Z.answer(it.key, false, t0 + 9, 0); if (F.length > 2 && Z.formOf(it) === 2) bad.push('まちがえた直後に地図 ' + it.key); } Z.clear();
  Z.answer('2:cap', true, t0); const r = Z.rec('2:cap'); delete r.f; delete r.m; eq(Z.formOf(Z.byKey.get('2:cap')) !== 0, true, '前の版の記録でも、別の聞き方になる'); Z.clear(); }
// 対戦の出題(復習を優先)。学年と★の割合、県のかたより、同じ対戦での重なり、復習の割合。1日1試合17問・3割まちがえる場合を60日
if (PART === 3) for (const grade of [4, 5, 6]) for (const hard of [1, 2, 3]) { Z.clear(); const c = [0, 0, 0, 0], G = { 4: 0, 5: 0, 6: 0 }, n = Array(47).fill(0); let N = 0, rev = 0; const real = Date.now; let now = t0; g.Date.now = () => now;
  for (let r = 0; r < 12; r++) { Z.clear(); for (let d = 0; d < 60; d++) { now = t0 + (r * 90 + d) * D; const K = [], S = new Set(); for (let k = 0; k < 17; k++) { const it = Z.next({ hard, grade, avoid: K }), id = Z.subject(it) ? Z.plain(Z.subject(it).id) : it.key; if (S.has(id)) bad.push(`同じ対戦で同じ内容 ${it.key} ${id}`); S.add(id); if (Z.isDue(it.key, now)) rev++; K.push(it.key); c[it.lv - 1]++; G[it.g]++; if (it.p >= 0) n[it.p]++; N++; Z.answer(it.key, Math.random() > .3, now += 3e4, Z.formOf(it)); } } }
  g.Date.now = real; const pc = x => x / N * 100, av = n.reduce((a, b) => a + b) / 47; near([c[0] + c[1], c[2], c[3]].map(pc), [, [80, 20, 0], [20, 60, 20], [10, 45, 45]][hard], `対戦 ${grade}年・難しさ${hard}の★`); near([4, 5, 6].map(g => pc(G[g])), [4, 5, 6].map(g => Z.GRADES[grade][g] || 0), `対戦 ${grade}年・難しさ${hard}の学年`);
  const far = av * .4 + 3.2 * Math.sqrt(av * 2.5);   // 60人の平均では0.7〜1.4倍。まちがえた問題がくり返し出るぶん、ばらつきは2.5倍ほど大きい
  if (Math.min(...n) < av - far || Math.max(...n) > av + far) bad.push(`対戦 県がかたよる ${grade}年・難しさ${hard} ${n}`); console.log(`対戦 ${grade}年・難しさ${hard}: 復習 ${Math.round(pc(rev))}% いちばん少ない県 ${(Math.min(...n) / av).toFixed(2)}倍 多い県 ${(Math.max(...n) / av).toFixed(2)}倍`); } Z.clear();
// 「間違った問題を出やすくする」がON・OFFのとき。前の日にまちがえた60問が、次の対戦(17問)で出る割合。ONは先に出る、OFFは初めての問題より先に出ない。どちらも学年と★の割合は同じ
if (PART === 2) { const real = Date.now; let now = t0; g.Date.now = () => now; const share = {}; for (const review of [true, false]) { let hit = 0, N = 0; const c = [0, 0, 0, 0], G = { 4: 0, 5: 0, 6: 0 };
    for (let r = 0; r < 150; r++) { Z.clear(); now = t0; const miss = new Set(), K0 = []; for (let k = 0; k < 60; k++) { const it = Z.next({ hard: 1, grade: 4, avoid: K0, review }); K0.push(it.key); miss.add(it.key); Z.answer(it.key, false, now); } now += D; const K = []; for (let k = 0; k < 17; k++) { const it = Z.next({ hard: 1, grade: 4, avoid: K, review }); K.push(it.key); N++; if (miss.has(it.key)) hit++; c[it.lv - 1]++; G[it.g]++; } }
    share[review] = hit / N; near([c[0] + c[1], c[2], c[3]].map(x => x / N * 100), [80, 20, 0], `間違った問題を出やすくする ${review ? 'ON' : 'OFF'}の★`); near([4, 5, 6].map(x => G[x] / N * 100), [4, 5, 6].map(x => Z.GRADES[4][x] || 0), `間違った問題を出やすくする ${review ? 'ON' : 'OFF'}の学年`); }
  g.Date.now = real; Z.clear(); console.log(`前の日にまちがえた60問が次の対戦で出る割合: ON ${Math.round(share.true * 100)}% OFF ${Math.round(share.false * 100)}%`); if (share.true < .5 || share.false > .22 || share.false < .01) bad.push('間違った問題の出方 ' + JSON.stringify(share)); }
// 学年別の問題: 同じ問題文がないか、正解がいつも一番長くないか、答えが問題文に出ていないか
if (PART === 1) { const Q = g.window.QUIZ.more, P = Z.plain, seen = new Map(); for (const [i, q] of Q.entries()) { const t = P(q[4]) + (q[8] || ''); if (seen.has(t)) bad.push('同じ問題文 ' + t); seen.set(t, i); if (P(q[4]).includes(P(q[5]))) bad.push('答えが問題文にある ' + t); if (q[3].some(p => !M.prefs[p])) bad.push('県番号 ' + t); if (q[8] && !Z.sign(q[8]).includes('<path') && !Z.sign(q[8]).includes('<circle')) bad.push('図がない ' + q[8]); }
  console.log(`学年別の問題で正解が一番長いもの ${Q.filter(q => q[6].every(x => P(x).length < P(q[5]).length)).length}/${Q.length}`); console.log(Object.fromEntries([4, 5, 6].map(g => [g + '年', [1, 2, 3, 4].map(l => '★' + l + ' ' + ALL.filter(i => i.g === g && i.lv === l).length).join(' ')]))); }
// 答えがヒントに出ていないか、正解がいつも一番長くないか
if (PART === 1) for (const it of Z.items.flat()) if (it.kind === 'hint') for (let k = 0; k < 40; k++) { const q = Z.make(it); if (q.hints.length < 3 || q.hints.some(h => Z.plain(h).includes(M.prefs[it.p].slice(0, -1)))) bad.push('ヒント ' + it.key + q.hints); }
if (PART === 1) { const W = g.window.QUIZ.why, long = W.filter(w => w[3].every(x => Z.plain(x).length < Z.plain(w[2]).length)).length; console.log(`理由の問題で正解が一番長いもの ${long}/${W.length}`);
const kinds = {}; for (const it of Z.items.flat()) kinds[it.kind] = (kinds[it.kind] || 0) + 1; console.log(kinds, '県ごとの最少', Math.min(...Z.items.map(i => i.length)), '★3以上の最少', Math.min(...Z.items.map(i => i.filter(x => x.lv > 2).length))); }
console.log(PART === 1 ? `${ALL.length}問 × 60回と別の聞き方 = ${n}回 問題${bad.length}件` : `${['', '', '割合とかたより', '対戦の出題'][PART]} 問題${bad.length}件`); if (bad.length) { console.log([...new Set(bad)].slice(0, 30).join('\n')); process.exitCode = 1; }
