// 追加問題の原稿(quiz-src-*.txt)から quiz-plus.js を作る。使い方: node tools/build-quiz.mjs [--list 自動で付けたふりがなの一覧(学年別の問題から後)] [--list --alt 別の聞き方の分だけ]
import fs from 'node:fs'; import vm from 'node:vm';
const dir = new URL('..', import.meta.url), read = f => fs.readFileSync(new URL(f, dir), 'utf8'), g = { window: {} }; vm.createContext(g);
for (const f of ['quiz-data.js', 'quiz-more.js', 'quiz-prod.js', 'quiz-clim.js']) vm.runInContext(read(f), g);
const Q = g.window.QUIZ, src = ['lore', 'base', 'why'].map(k => read(`tools/quiz-src-${k}.txt`)), K = '一-龠々', seen = {}, plain = s => s.replace(/\{([^|}]+)\|[^}]+\}/g, '$1');
const see = (k, y) => { (seen[k] ||= {})[y] = (seen[k][y] || 0) + 1; };
for (const m of ['quiz-data.js', 'quiz-more.js', 'quiz-prod.js', 'quiz-clim.js'].map(read).join('').matchAll(/\{([^|{}]+)\|([^{}]+)\}/g)) see(m[1], m[2]);
for (const m of src.join('').matchAll(/\[([^\]:]+):([^\]]+)\]/g)) see(m[1], m[2]);
const dict = JSON.parse(read('tools/quiz-yomi.json')), miss = {}, auto = {};
let days = false; const best = k => dict[k] || (seen[k] && Object.keys(seen[k]).length === 1 ? Object.keys(seen[k])[0] : null);
function ruby(s) {                                     // [漢字:よみ] を {漢字|よみ} にし、残りの漢字は長い語から順に辞書で読む
  return s.split(/(\[[^\]]+\])/).map(x => x[0] === '[' ? x.replace(/^\[([^\]:]+):([^\]]+)\]$/, '{$1|$2}') : x.replace(new RegExp(`[${K}]+`, 'g'), (run, at) => {
    const DIG = { 月: 'がつ', 日: 'にち', 人: 'にん', 本: 'ほん', 回: 'かい' }; let o = '', i = 0; if (/[0-9]/.test(x[at - 1] || '') && DIG[run[0]]) { o = `{${run[0]}|${DIG[run[0]]}}`; i = 1; } if (days && /[0-9]/.test(x[at - 1] || '') && (run[0] === '日' || run[0] === '時' && run[1] !== '間')) { const n = +/[0-9]+$/.exec(x.slice(0, at))[0]; o = run[0] === '時' ? '{時|じ}' : n === 1 && x[at - 2] === '月' ? '{日|たち}' : [2, 3, 4, 5, 6, 7, 8, 9, 10, 14, 20, 24].includes(n) ? '{日|か}' : '{日|にち}'; i = 1; } while (i < run.length) { let n = run.length - i, y; for (; n > 0; n--) { const k = run.slice(i, i + n), next = i + n === run.length ? x.slice(at + run.length, at + run.length + 3) : ''; if ((y = (next[2] && dict[k + next]) || (next[1] && dict[k + next.slice(0, 2)]) || (next && dict[k + next[0]]) || best(k))) { (auto[k + '→' + y] ||= []).push(x.slice(Math.max(0, at - 4), at + run.length + 5)); break; } } if (!n) { miss[run] = (miss[run] || 0) + 1; o += run[i]; i++; } else { o += `{${run.slice(i, i + n)}|${y}}`; i += n; } } return o;
  })).join('');
}
const out = { lore: {}, fact: [], ind: [], geo: [], old: [], why: [] }, num = s => s.split(',').map(Number), had = { geo: new Set(Q.geo.map(x => plain(x[1]))), old: new Set(Q.old.map(x => plain(x[0]))), ind: new Set(Q.ind.map(x => plain(x[0]))) }; let sec = '', skip = [];
for (const line of (src[0] + src[1]).split('\n')) {
  if (!line || line[0] === '#') continue; if (line.startsWith('== ')) { sec = line.slice(3); continue; } const c = line.split('/').map(ruby), dup = (k, n) => had[k].has(plain(n)) && skip.push(plain(n));
  if (['fest', 'man', 'town'].includes(sec)) (out.lore[sec] ||= []).push([+c[0], c[1], c[2], ...(c[3] ? [num(c[3])] : [])]);
  else if (['craft', 'site', 'land'].includes(sec)) out.fact.push([+c[0], sec, c[1], c[2], ...(c[3] ? [num(c[3])] : [])]);
  else if (sec === 'ind') { if (!dup('ind', c[1])) out.ind.push([c[1], +c[0], c[2], ...(c[3] ? [num(c[3])] : [])]); }
  else if (sec === 'geo') { if (!dup('geo', c[1])) out.geo.push([c[0], c[1], num(c[2]), c[3], ...(c[4] ? [num(c[4])] : [])]); }
  else if (sec === 'old') { if (!dup('old', c[0])) out.old.push([c[0], +c[1], num(c[2]), c[3]]); }
}
for (const line of src[2].split('\n')) { if (!line || line[0] === '#') continue; const c = line.split('/'); out.why.push([num(c[0]), ruby(c[1]), ruby(c[2]), c[3].split('；').map(ruby), ruby(c[4])]); }
// 学年別の問題(quiz-src-grade.txt)。読みは上の原稿を作り終えてから覚えるので、前からある問題のふりがなは変わらない
const grade = read('tools/quiz-src-grade.txt'), more = []; for (const m of grade.matchAll(/\[([^\]:]+):([^\]]+)\]/g)) see(m[1], m[2]); Object.assign(dict, JSON.parse(read('tools/quiz-yomi-grade.json'))); for (const k in auto) delete auto[k]; days = true;
for (const line of grade.split('\n')) { if (!line || line[0] === '#') continue; if (line.startsWith('== ')) { sec = line.slice(3).split(' '); continue; } const c = line.split('/'); more.push([+sec[0], sec[1], +c[0], c[1] === '-' ? [] : num(c[1]), ruby(c[2]), ruby(c[3]), c[4].split('；').map(ruby), ruby(c[5]), ...(c[6] ? [c[6]] : [])]); }
// 学年別の問題の、別の聞き方(quiz-src-alt.txt)。いちばん最後に読むので、前からある問題のふりがなは変わらない
const alts = read('tools/quiz-src-alt.txt'), alt = more.map(() => null), nth = {}, at = new Map(more.map((q, i) => { const s = q[0] + q[1]; return [`${s}-${nth[s] = (nth[s] ?? -1) + 1}`, i]; })), lost = []; Object.assign(dict, JSON.parse(read('tools/quiz-yomi-alt.json'))); if (process.argv.includes('--alt')) for (const k in auto) delete auto[k]; for (const m of alts.matchAll(/\[([^\]:]+):([^\]]+)\]/g)) see(m[1], m[2]);
for (const line of alts.split('\n')) { if (!line || line[0] === '#') continue; const c = line.split('/'), i = at.get(c[0]), pic = t => t[0] === '@' ? t : ruby(t); if (i === undefined || alt[i] || c.length < 4 || c.length > 5) { lost.push(line); continue; } alt[i] = [ruby(c[1]), pic(c[2]), c[3].split('；').map(pic), ...(c[4] ? [ruby(c[4])] : [])]; }
const J = a => '[\n' + a.map(x => '  ' + JSON.stringify(x)).join(',\n') + '\n]';
// 交ぜ書きや送りがなで変わる読みは、1字ずつの辞書では決められないので、最後に表(quiz-yomi-fix.json)で直す
const FIX = JSON.parse(read('tools/quiz-yomi-fix.json')).map(([a, b]) => [new RegExp(a.replace(/[{}|]/g, (c, i) => c === '|' && !a.slice(0, i).match(/\{[^}]*$/) ? c : '\\' + c), 'g'), b, a]), used = FIX.map(() => 0), fix = s => FIX.reduce((s, [r, b], k) => s.replace(r, () => (used[k]++, b)), s);
fs.writeFileSync(new URL('quiz-plus.js', dir), fix(`// tools/build-quiz.mjs が原稿(tools/quiz-src-*.txt)から作るファイル。直すときは原稿を直して作り直す。\n{\nconst Q = window.QUIZ;\nQ.lore = {\n${Object.entries(out.lore).map(([k, a]) => `${k}: ${J(a)}`).join(',\n')}\n};\nfor (const [p, ...f] of ${J(out.fact)}) Q.facts[p].push(f);\nQ.ind.push(...${J(out.ind)});\nQ.geo.push(...${J(out.geo)});\nQ.old.push(...${J(out.old)});\nQ.why.push(...${J(out.why)});\nQ.more = ${J(more)};\nQ.alt = ${J(alt)};\n}\n`));
console.log('読みを直した所', used.reduce((a, b) => a + b), '使われない決まり:', FIX.filter((_, k) => !used[k]).map(x => x[2]).join(' ') || 'なし');
console.log('重なるので省いたもの:', skip.join(' ') || 'なし'); console.log(Object.fromEntries([...Object.entries(out.lore).map(([k, a]) => [k, a.length]), ...['fact', 'ind', 'geo', 'old', 'why'].map(k => [k, out[k].length]), ['学年別', more.length], ['別の聞き方', alt.filter(Boolean).length]]));
if (lost.length) { console.log('元の問題が見つからない、重なる、または形のちがう行:\n' + lost.join('\n')); process.exitCode = 1; }
if (Object.keys(miss).length) { console.log(`読みが決まらない漢字 ${Object.keys(miss).length}語:`, Object.keys(miss).join(' ')); process.exitCode = 1; }
if (process.argv.includes('--list')) for (const [k, a] of Object.entries(auto).sort()) console.log(k, a.length, a.slice(0, 3).join(' ／ '));
