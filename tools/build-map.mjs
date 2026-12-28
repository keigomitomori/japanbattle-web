// 国土数値情報 N03(令和6年)から mapshaper で作った TopoJSON を、シミュレーター用の map-data.js に変換する
// 事前処理:
//   mapshaper-xl 32gb N03-20240101.shp encoding=utf8 name=m \
//     -filter 'N03_007 && N03_004 && N03_004!="所属未定地"' -filter 'N03_004!="小笠原村"' \
//     -dissolve N03_007 copy-fields=N03_001,N03_004,N03_005 \
//     -proj '+proj=lcc +lat_1=33 +lat_2=43 +lat_0=37 +lon_0=136.5 +datum=WGS84' \
//     -simplify interval=350 keep-shapes -filter-islands min-area=0.4km2 -clean \
//     -o topo.json format=topojson quantization=60000
// 使い方: node build-map.mjs topo.json map-data.js
import fs from 'node:fs';
const [,, src, dst] = process.argv;
const T = JSON.parse(fs.readFileSync(src, 'utf8'));
const { scale: [sx, sy], translate: [tx, ty] } = T.transform;
const geoms = Object.values(T.objects)[0].geometries;
const PREFS = '北海道 青森県 岩手県 宮城県 秋田県 山形県 福島県 茨城県 栃木県 群馬県 埼玉県 千葉県 東京都 神奈川県 新潟県 富山県 石川県 福井県 山梨県 長野県 岐阜県 静岡県 愛知県 三重県 滋賀県 京都府 大阪府 兵庫県 奈良県 和歌山県 鳥取県 島根県 岡山県 広島県 山口県 徳島県 香川県 愛媛県 高知県 福岡県 佐賀県 長崎県 熊本県 大分県 宮崎県 鹿児島県 沖縄県'.split(' ');
const AMAMI = new Set('奄美市 大和村 宇検村 瀬戸内町 龍郷町 喜界町 徳之島町 天城町 伊仙町 和泊町 知名町 与論町 十島村'.split(' '));
const CAPITALS = '札幌市中央区 青森市 盛岡市 仙台市青葉区 秋田市 山形市 福島市 水戸市 宇都宮市 前橋市 さいたま市浦和区 千葉市中央区 新宿区 横浜市中区 新潟市中央区 富山市 金沢市 福井市 甲府市 長野市 岐阜市 静岡市葵区 名古屋市中区 津市 大津市 京都市上京区 大阪市中央区 神戸市中央区 奈良市 和歌山市 鳥取市 松江市 岡山市北区 広島市中区 山口市 徳島市 高松市 松山市 高知市 福岡市博多区 佐賀市 長崎市 熊本市中央区 大分市 宮崎市 鹿児島市 那覇市'.split(' ');

// 実座標(m)のアーク
const real = T.arcs.map(a => { let x = 0, y = 0; return a.map(([dx, dy]) => { x += dx; y += dy; return [x * sx + tx, y * sy + ty]; }); });
const cells = geoms.map(g => {
  const p = g.properties, name = p.N03_004 + (p.N03_005 || '');
  const pref = PREFS.indexOf(p.N03_001);
  if (pref < 0) throw new Error('県名不明 ' + JSON.stringify(p));
  const polys = g.type === 'Polygon' ? [g.arcs] : g.type === 'MultiPolygon' ? g.arcs : [];
  if (!polys.length) throw new Error('形なし ' + name);
  return { name, pref, code: p.N03_007, polys, inset: p.N03_001 === '沖縄県' || (p.N03_001 === '鹿児島県' && AMAMI.has(p.N03_004)) };
});
cells.sort((a, b) => a.code.localeCompare(b.code));
const ringPts = r => { const o = []; for (const i of r) { const a = i < 0 ? [...real[~i]].reverse() : real[i]; o.push(...(o.length ? a.slice(1) : a)); } return o; };
const area = r => { let s = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return Math.abs(s / 2); };

// 隣接(共有アーク)
const own = T.arcs.map(() => []);
cells.forEach((c, i) => c.polys.forEach(p => p.forEach(r => r.forEach(a => { const k = a < 0 ? ~a : a; if (!own[k].includes(i)) own[k].push(i); }))));
const land = new Set(), key = (a, b) => a < b ? a + ',' + b : b + ',' + a;
own.forEach(o => { if (o.length === 2) land.add(key(o[0], o[1])); if (o.length > 2) throw new Error('3重共有'); });

// 海の航路: まず橋・主要航路、次に残った島を最短距離でつなぐ(最小全域木)
const pts = cells.map(c => c.polys.flatMap(p => ringPts(p[0])));
const box = pts.map(p => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const [x, y] of p) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); } return [a, b, c, d]; });
const near = (i, j, lim = Infinity) => {
  const A = box[i], B = box[j], gx = Math.max(0, A[0] - B[2], B[0] - A[2]), gy = Math.max(0, A[1] - B[3], B[1] - A[3]);
  if (Math.hypot(gx, gy) >= lim) return null;
  let best = lim, r = null;
  for (const p of pts[i]) for (const q of pts[j]) { const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < best) { best = d; r = [d, p, q]; } }
  return r;
};
const find = n => { const l = cells.findIndex(c => PREFS[c.pref] + c.name === n); if (l < 0) throw new Error('見つからない ' + n); return l; };
const uf = cells.map((_, i) => i), root = i => { while (uf[i] !== i) i = uf[i] = uf[uf[i]]; return i; };
for (const k of land) { const [a, b] = k.split(',').map(Number); uf[root(a)] = root(b); }
const sea = [];
const addSea = (i, j, r) => { if (land.has(key(i, j)) || sea.some(s => key(s[0], s[1]) === key(i, j))) return; sea.push([i, j, r[1], r[2]]); uf[root(i)] = root(j); };
for (const [a, b] of [
  ['北海道福島町', '青森県外ヶ浜町'], ['北海道函館市', '青森県大間町'],
  ['山口県下関市', '福岡県北九州市門司区'], ['山口県下関市', '福岡県北九州市小倉北区'],
  ['広島県尾道市', '愛媛県今治市'], ['広島県呉市', '愛媛県今治市'], ['岡山県倉敷市', '香川県坂出市'], ['岡山県玉野市', '香川県直島町'], ['香川県高松市', '香川県直島町'],
  ['兵庫県神戸市垂水区', '兵庫県淡路市'], ['兵庫県明石市', '兵庫県淡路市'], ['兵庫県南あわじ市', '徳島県鳴門市'],
  ['和歌山県和歌山市', '兵庫県洲本市'], ['愛媛県伊方町', '大分県大分市'], ['三重県鳥羽市', '愛知県田原市'],
  ['千葉県富津市', '神奈川県横須賀市'], ['長崎県島原市', '熊本県熊本市西区'], ['熊本県上天草市', '熊本県宇城市'],
  ['沖縄県国頭村', '鹿児島県与論町'], ['新潟県佐渡市', '新潟県新潟市西蒲区'], ['新潟県佐渡市', '新潟県上越市'],
]) { const i = find(a), j = find(b); addSea(i, j, near(i, j)); }
for (;;) {                                   // Borůvka 風に1本ずつ
  const comp = new Map(); cells.forEach((_, i) => { const r = root(i); if (!comp.has(r)) comp.set(r, []); comp.get(r).push(i); });
  if (comp.size === 1) break;
  const small = [...comp.values()].sort((a, b) => a.length - b.length)[0], set = new Set(small);
  let best = null;
  for (const i of small) for (let j = 0; j < cells.length; j++) if (!set.has(j)) { const r = near(i, j, best ? best[2][0] : Infinity); if (r) best = [i, j, r]; }
  addSea(...best);
}

// 配置: 沖縄・奄美・トカラ列島は左上の枠へ(トカラを外に置くと縦に長くなり、日本全体が小さく見える)。単位は100m、y下向き
const mainB = [1e9, 1e9, -1e9, -1e9], insB = [1e9, 1e9, -1e9, -1e9];
cells.forEach((c, i) => { const B = c.inset ? insB : mainB, b = box[i]; B[0] = Math.min(B[0], b[0]); B[1] = Math.min(B[1], b[1]); B[2] = Math.max(B[2], b[2]); B[3] = Math.max(B[3], b[3]); });
const PAD = 12e3, FR = 6e3, IP = 20e3, off = [mainB[0] - PAD + FR + IP - insB[0], mainB[3] + PAD - FR - IP - insB[3]];      // 外の余白・枠の外の余白・枠の中の余白
const put = (p, ins) => [Math.round((p[0] + (ins ? off[0] : 0) - mainB[0] + PAD) / 100), Math.round((mainB[3] + PAD - p[1] - (ins ? off[1] : 0)) / 100)];
const arcs = real.map((a, k) => { const ins = cells[own[k][0]]?.inset; let px = 0, py = 0; const o = []; a.forEach((p, i) => { const [x, y] = put(p, ins); if (i && x === px && y === py && i < a.length - 1) return; o.push(x - px, y - py); px = x; py = y; }); return o; });

// ラベル位置(いちばん内側の点)
const inside = (r, x, y) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
const segd = (r, x, y) => { let m = 1e18; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [ax, ay] = r[j], dx = r[i][0] - ax, dy = r[i][1] - ay, L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L)) : 0; m = Math.min(m, (ax + t * dx - x) ** 2 + (ay + t * dy - y) ** 2); } return m; };
const out = cells.map(c => {
  let big = null, bA = -1, tot = 0;
  for (const p of c.polys) { const r = ringPts(p[0]), a = area(r); tot += a; if (a > bA) { bA = a; big = r; } }
  let a = 1e9, b = 1e9, cc = -1e9, d = -1e9; for (const [x, y] of big) { a = Math.min(a, x); b = Math.min(b, y); cc = Math.max(cc, x); d = Math.max(d, y); }
  let best = -1, bp = big[0]; for (let i = 1; i < 16; i++) for (let j = 1; j < 16; j++) { const x = a + (cc - a) * i / 16, y = b + (d - b) * j / 16; if (inside(big, x, y)) { const q = segd(big, x, y); if (q > best) { best = q; bp = [x, y]; } } }
  const [x, y] = put(bp, c.inset);
  return [c.name, c.pref, x, y, Math.max(1, Math.round(tot / 1e6)), c.inset ? 1 : 0, c.polys.flat()];
});
const adj = [...land].map(k => k.split(',').map(Number));
const caps = CAPITALS.map((n, p) => { const i = cells.findIndex(c => c.pref === p && c.name === n); if (i < 0) throw new Error('県庁所在地なし ' + n); return i; });
const seaOut = sea.map(([i, j, p, q]) => [i, j, ...(cells[i].inset === cells[j].inset ? [...put(p, cells[i].inset), ...put(q, cells[j].inset)] : [])]);
const [W, H] = put([mainB[2] + PAD, mainB[1] - PAD], false);
const ins = [FR / 100, FR / 100, Math.round((insB[2] - insB[0] + 2 * IP) / 100), Math.round((insB[3] - insB[1] + 2 * IP) / 100)];
fs.writeFileSync(dst, `// 出典:「国土数値情報（行政区域データ）」（国土交通省）を加工して作成（令和6年1月1日時点, CC BY 4.0）\n// cells: [名前, 都道府県番号(0始まり), ラベルx, ラベルy, 面積km2, 左上の枠か, [輪郭ごとのアーク番号]]\nwindow.MAP = {\n"w":${W},"h":${H},"inset":${JSON.stringify(ins)},\n"prefs":${JSON.stringify(PREFS)},\n"capitals":${JSON.stringify(caps)},\n"cells":[\n${out.map(c => JSON.stringify(c)).join(',\n')}\n],\n"land":${JSON.stringify(adj)},\n"sea":${JSON.stringify(seaOut)},\n"arcs":[\n${arcs.map(a => JSON.stringify(a)).join(',\n')}\n]};\n`);
const cnt = {}; cells.forEach(c => cnt[PREFS[c.pref]] = (cnt[PREFS[c.pref]] || 0) + 1);
console.log({ cells: cells.length, land: adj.length, sea: sea.length, W, H, ins, bytes: fs.statSync(dst).size });
console.log(Object.entries(cnt).map(e => e.join('')).join(' '));
console.log(sea.map(s => cells[s[0]].name + '-' + cells[s[1]].name + ' ' + Math.round(Math.hypot(s[2][0] - s[3][0], s[2][1] - s[3][1]) / 1000) + 'km').join(' / '));
