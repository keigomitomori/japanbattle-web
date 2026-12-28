// 漢字の採点の検査: お手本を少しくずした字が正解になり、1画足りない字・似た字が×になるかを、県名の全部の字で調べる。使い方: node tools/check-kaku.mjs
import fs from 'node:fs'; import vm from 'node:vm'; import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';
const W = 8;
const dir = new URL('..', import.meta.url), g = { window: {}, Math }; g.self = g.window; vm.createContext(g); for (const f of ['map-data.js', 'kaku-data.js', 'kaku.js']) vm.runInContext(fs.readFileSync(new URL(f, dir), 'utf8'), g);
const { Kaku, KAKU, MAP } = g.window, all = [...new Set(MAP.prefs.join(''))], bad = []; let a = 0; const r = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }, n = w => (r() + r() - 1) * w;
const mess = S => { const k = [n(.1), n(.1), 1 + n(.2), 1 + n(.2)], T = S.map(s => { const dx = n(.04), dy = n(.04), o = []; for (let i = 0; i < s.length; i += 2) o.push((s[i] + dx) * k[2] + s[i + 1] * k[0], (s[i + 1] + dy) * k[3] + s[i] * k[1]); if (r() < .3) { const f = []; for (let i = o.length - 2; i >= 0; i -= 2) f.push(o[i], o[i + 1]); return f; } return o; }); return T.sort(() => r() - .5); };      // 傾き・大きさ・線ごとのずれ・順番と向きの入れかえ
const c = { 正: [0, 0], 足: [0, 0], 似: [0, 0] }, t = (k, ok, name) => { c[k][1]++; if (ok) c[k][0]++; else bad.push(name); };
if (!isMainThread) { all.forEach((ch, k) => { if (k % W !== workerData) return; a = ch.codePointAt(0); if (!KAKU.line[ch] || !KAKU.like[ch]) { bad.push('お手本がない ' + ch); return; } const L = Kaku.line(ch); if (!Kaku.judge(ch, L).ok) bad.push('お手本そのものが× ' + ch);
  for (let i = 0; i < 6; i++) t('正', Kaku.judge(ch, mess(L)).ok, '正しいのに× ' + ch); L.forEach((_, i) => t('足', !Kaku.judge(ch, mess(L.filter((_, j) => j !== i))).ok, `${i + 1}画目がなくても○ ` + ch)); for (const o of KAKU.like[ch]) t('似', !Kaku.judge(ch, mess(Kaku.line(o))).ok, `「${o}」でも○ ` + ch); }); parentPort.postMessage({ c, bad }); }
else { let left = W; for (let k = 0; k < W; k++) new Worker(new URL(import.meta.url), { workerData: k }).on('message', m => { for (const x in c) { c[x][0] += m.c[x][0]; c[x][1] += m.c[x][1]; } bad.push(...m.bad); }).on('error', e => { console.error(e); process.exitCode = 1; }).on('exit', () => { if (!--left) report(); }); }
function report() {
for (const k in c) console.log({ 正: '正しい字が○', 足: '1画足りない字が×', 似: '似た字が×' }[k], c[k].join(' / '), (c[k][0] / c[k][1] * 100).toFixed(1) + '%');
if (bad.length) console.log(bad.slice(0, 30).join('、')); if (bad.some(b => /お手本/.test(b)) || c.正[0] / c.正[1] < .95 || c.足[0] / c.足[1] < .98 || c.似[0] / c.似[1] < .99) process.exitCode = 1;
}
