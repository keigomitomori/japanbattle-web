// クイズのふりがなを、Mac に入っている日本語の辞書の読みとつき合わせる(Mac だけで動く)。使い方: node tools/check-yomi.mjs [--ok 出たちがいを、確かめずみとして覚える]
// 辞書は地名や人名をよくまちがえるので、目で確かめた読みは tools/quiz-yomi-ok.txt に入れ、新しいちがいだけを出す
import fs from 'node:fs'; import vm from 'node:vm'; import os from 'node:os'; import path from 'node:path'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const dir = fileURLToPath(new URL('..', import.meta.url)), g = { window: {} }, out = [], n = {}; vm.createContext(g);
for (const f of ['quiz-data.js', 'quiz-more.js', 'quiz-prod.js', 'quiz-clim.js', 'quiz-plus.js', 'events.js']) vm.runInContext(fs.readFileSync(dir + f, 'utf8'), g);
const Q = g.window.QUIZ, walk = (v, k) => { if (typeof v === 'string') { if (/\{[^|}]+\|/.test(v)) out.push(k + '\t' + v.replace(/\s/g, ' ')); } else if (v && typeof v === 'object') for (const x of Object.values(v)) walk(x, k); };
Q.more.forEach((q, i) => { const s = q[0] + q[1], k = s + '-' + (n[s] = (n[s] ?? -1) + 1); walk(q, k); walk(Q.alt[i], k + 'の別の聞き方'); }); for (const k in Q) if (k !== 'more' && k !== 'alt') walk(Q[k], k);
(g.window.BattleEvents || g.BattleEvents).forEach(e => walk([e.t, e.d], 'イベント' + e.id));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'yomi-')), okFile = dir + 'tools/quiz-yomi-ok.txt'; fs.writeFileSync(tmp + '/t.tsv', out.join('\n'));
execFileSync('swiftc', ['-O', dir + 'tools/check-yomi.swift', '-o', tmp + '/yomi']); const R = execFileSync(tmp + '/yomi', [tmp + '/t.tsv'], { encoding: 'utf8', maxBuffer: 1 << 26 }).split('\n').filter(Boolean).map(l => l.split('\t')); fs.rmSync(tmp, { recursive: true });
const ok = new Set(fs.existsSync(okFile) ? fs.readFileSync(okFile, 'utf8').split('\n') : []), bad = new Map(); for (const [w, mine, dic, k, c] of R) if (!ok.has(w + '|' + mine)) { const id = w + '|' + mine; if (!bad.has(id)) bad.set(id, `${id}(辞書は${dic}) ${k}「${c}」`); }
if (process.argv.includes('--ok')) { fs.writeFileSync(okFile, [...new Set([...ok, ...bad.keys()])].filter(Boolean).sort().join('\n') + '\n'); console.log(`${bad.size}語を確かめずみにした`); } else { for (const l of bad.values()) console.log(l); console.log(`${out.length}文 新しいちがい${bad.size}件`); process.exitCode = bad.size ? 1 : 0; }
