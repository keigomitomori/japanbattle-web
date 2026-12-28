// 漢字のお手本の線 kaku-data.js を作る。使い方: node tools/build-kaku.mjs <KanjiVG の kanjivg-日付.xml>(https://github.com/KanjiVG/kanjivg/releases)
// 似た字の一覧(like)は今の kaku-data.js から引きつぐ。県名の75字それぞれについて、常用漢字の中から kaku.js の判定で形が近い順に12字を選んだもの。
import fs from 'node:fs'; import vm from 'node:vm';
const dir = new URL('..', import.meta.url), g = { window: {} }; vm.runInNewContext(fs.readFileSync(new URL('kaku-data.js', dir), 'utf8'), g);
const like = g.window.KAKU.like, xml = fs.readFileSync(process.argv[2], 'utf8'), need = [...new Set([...Object.keys(like), ...Object.values(like).join('')])], line = {};
function flat(d) {                           // SVG のパス(M L C S)を点の列にする
  const t = d.match(/[A-Za-z]|-?\d*\.?\d+(?:e-?\d+)?/g), P = []; let i = 0, x = 0, y = 0, cmd = '', last = null; const n = () => +t[i++];
  while (i < t.length) { if (/[A-Za-z]/.test(t[i])) cmd = t[i++]; const r = cmd === cmd.toLowerCase(), c = cmd.toUpperCase(), ox = r ? x : 0, oy = r ? y : 0, p = () => [n() + ox, n() + oy];
    if (c === 'M' || c === 'L') { [x, y] = p(); P.push([x, y]); if (c === 'M') cmd = r ? 'l' : 'L'; last = null; }
    else if (c === 'C' || c === 'S') { const a = c === 'C' ? p() : last ? [2 * x - last[0], 2 * y - last[1]] : [x, y], b = p(), e = p(); for (let k = 1; k <= 8; k++) { const s = k / 8, q = 1 - s; P.push([0, 1].map(j => q ** 3 * [x, y][j] + 3 * q * q * s * a[j] + 3 * q * s * s * b[j] + s ** 3 * e[j])); } [x, y] = e; last = b; }
    else throw new Error('知らないパス ' + d); }
  return P.map(p => p.map(v => Math.round(v / 109 * 1e4) / 1e4));
}
function simp(P) { const go = (a, b) => { let m = 0, k = -1; const [x, y] = P[a], [u, v] = P[b], l = Math.hypot(u - x, v - y) || 1e-9; for (let i = a + 1; i < b; i++) { const d = Math.abs((u - x) * (y - P[i][1]) - (x - P[i][0]) * (v - y)) / l; if (d > m) { m = d; k = i; } } return m > .006 ? [...go(a, k), ...go(k, b).slice(1)] : [P[a], P[b]]; }; return go(0, P.length - 1).flat().map(v => Math.round(v * 200)).join(' '); }
for (const c of need) { const m = xml.match(new RegExp(`<kanji id="kvg:kanji_${c.codePointAt(0).toString(16).padStart(5, '0')}">([\\s\\S]*?)</kanji>`)); if (!m) throw new Error('お手本がない ' + c); line[c] = [...m[1].matchAll(/<path[^>]* d="([^"]+)"/g)].map(x => simp(flat(x[1]))).join(','); }
fs.writeFileSync(new URL('kaku-data.js', dir), `// 漢字のお手本の線(県名の75字と、まちがえやすい似た字)。1画ごとの点を 0〜200 の座標で並べたもの。\n// KanjiVG (https://kanjivg.tagaini.net/ © Ulrich Apel) を加工。ライセンスは CC BY-SA 3.0 (https://creativecommons.org/licenses/by-sa/3.0/)。このファイルも同じ条件で使える。\nwindow.KAKU = { like: ${JSON.stringify(like)},\nline: ${JSON.stringify(line)} };\n`);
console.log(`${Object.keys(like).length}字 + 似た字 ${need.length - Object.keys(like).length}字`);
