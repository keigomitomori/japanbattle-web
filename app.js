{
const { Sim, DEFAULT_RULES, ZONES, EVENT } = window.BattleSim, M = window.MAP, Z = window.BattleQuiz, $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const clone = o => JSON.parse(JSON.stringify(o)), clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ---------- ルールの説明 ---------- */
// 5つ目は効き目のゲージの5段の値。PRESETS と DEFAULT_RULES の値は、必ずこのどれかにする。
// 囲みと底力の5段目を1にすると、組み合わせしだいで決着しなくなるので、少し下げてある
const RULES = [
  ['size', '{領土|りょうど}が/{多|おお}いほど/{強|つよ}い', '{市区町村|しくちょうそん}が/{多|おお}い{県|けん}ほど、/{勝|か}ちやすくなる。', '{強|つよ}さの{差|さ}', [.15, .22, .3, .5, .7]],
  ['morale', '{士気|しき}の{波|なみ}', '{時間|じかん}がたつと、/{強|つよ}くなったり/{弱|よわ}くなったりする。', '{波|なみ}の{大|おお}きさ', [.2, .3, .4, .6, .8]],
  ['surround', '{囲|かこ}まれると/{取|と}られやすい', 'まわりを/{相手|あいて}に/{囲|かこ}まれた/{市区町村|しくちょうそん}は/{取|と}られやすい。/OFFだと/{飛|と}び{地|ち}がふえる。', '{囲|かこ}みの{効|き}き{目|め}', [.25, .37, .5, .6, .7]],
  ['sea', '{海|うみ}の{航路|こうろ}', '{橋|はし}や{船|ふね}で/{海|うみ}の{向|む}こうも/{攻|せ}められる。/OFFだと/{海|うみ}をこえられず、/{攻|せ}める{先|さき}が/なくなったら/{領土|りょうど}の{数|かず}で/{決|き}まる。'],
  ['comeback', '{劣勢|れっせい}の{底力|そこぢから}', '{領土|りょうど}が/はじめの{半分|はんぶん}に/なると、/しばらくの{間|あいだ}だけ/{強|つよ}くなる。/1つの{県|けん}で/1{回|かい}まで。', '{底力|そこぢから}の{強|つよ}さ', [.3, .45, .6, .7, .8]],
  ['capital', '{県庁|けんちょう}を/{取|と}られたら/{脱落|だつらく}', '{県庁|けんちょう}のある/{市|し}や{区|く}を/{取|と}られると、/{残|のこ}りの{領土|りょうど}も/ぜんぶ/{相手|あいて}のものになる。'],
  ['revolt', '{反乱|はんらん}と{復活|ふっかつ}', '{取|と}られた/{土地|とち}が/{元|もと}の{県|けん}に/{戻|もど}ることがある。/{県|けん}の{復活|ふっかつ}は/1{回|かい}まで。/{残|のこ}り4つからは/{起|お}きない。', '{反乱|はんらん}の{回数|かいすう}', [.1, .2, .3, .4, .5]],
  ['event', '{社会|しゃかい}のイベント', '{時間|じかん}がたつと/{起|お}きる。/{残|のこ}っている{県|けん}の/{上位|じょうい}5{県|けん}が、/しばらく{強|つよ}くなる。', '{強|つよ}くなる{大|おお}きさ', [.7, 1, 1.3, 1.6, 2]],
];
const R = (o = {}) => { const r = clone(DEFAULT_RULES); for (const k in o) Object.assign(r[k], o[k]); return r; };
const PRESETS = [
  ['{標準|ひょうじゅん}', R(), 'いつものルール。/はじめてならこれ。'],
  ['{大荒|おおあ}れ', R({ size: { v: .15 }, morale: { v: .8 }, comeback: { on: true, v: .6 }, revolt: { on: true, v: .5 } }), '{逆転|ぎゃくてん}や{反乱|はんらん}が/つぎつぎに{起|お}きる。'],
  ['{県庁|けんちょう}を{落|お}とせ', R({ capital: { on: true } }), '{県庁|けんちょう}を{取|と}れば、/{相手|あいて}の{領土|りょうど}が/ぜんぶ{手|て}に{入|はい}る。'],
  ['{強|つよ}い{県|けん}がより{強|つよ}く', R({ size: { v: .7 }, morale: { v: .2 } }), '{大|おお}きい{県|けん}ほど{有利|ゆうり}。/{逆転|ぎゃくてん}はむずかしい。'],
  ['{運|うん}だけ', R({ size: { on: false }, morale: { on: false }, surround: { on: false }, event: { on: false } }), '{強|つよ}さの{差|さ}なし。/どの{県|けん}にも/チャンスがある。'],
];

/* ---------- 保存(この端末だけ) ---------- */
let saved = {}; try { saved = JSON.parse(localStorage.getItem('todofuken-battle') || '{}'); } catch { }
const S = { rules: clone(DEFAULT_RULES), unit: saved.unit === 'region' ? 'region' : 'pref', league: saved.league === true && saved.unit !== 'region', speed: [1, 3, 10, 50].includes(saved.speed) ? saved.speed : 3, bgm: saved.bgm !== false, se: saved.se !== false, vol: Number.isFinite(saved.vol) ? clamp(saved.vol, 0, 100) : 60, me: Number.isInteger(saved.me) && M.prefs[saved.me] ? saved.me : -1, ruby: saved.ruby !== false, miss: saved.miss !== false, hard: [1, 2, 3].includes(saved.hard) && (saved.hv || saved.hard !== 2) ? saved.hard : 1, hv: 1, grade: [4, 5, 6].includes(saved.grade) ? saved.grade : 4 };      // hv: 初期設定が「むずかしい」だったころの保存と見分ける印。印のない「むずかしい」は「ふつう」にする
const HARD = [, ['ふつう', '{基本|きほん}が{中心|ちゅうしん}。むずかしい{問題|もんだい}も{少|すこ}し'], ['むずかしい', 'むずかしい{問題|もんだい}が{中心|ちゅうしん}。{最難関|さいなんかん}も{少|すこ}し'], ['{最難関|さいなんかん}', 'むずかしい{問題|もんだい}と{最難関|さいなんかん}が{半分|はんぶん}ずつ']];
const GRADE = { 4: '{都道府県|とどうふけん}・{地図|ちず}・{気候|きこう}・{農業|のうぎょう}', 5: '{工業|こうぎょう}・{貿易|ぼうえき}・{環境|かんきょう}・{歴史|れきし}', 6: '{政治|せいじ}・{世界|せかい}・{戦後|せんご}の{歴史|れきし}' };      // 学年ごとの出題範囲(割合は quiz.js の GRADES)
// 地方別決戦: 地方の中だけで勝者を決めてから(sim.stage 1)、勝者どうしで全国決戦をする(sim.stage 2)
const ZN = ['{北海道|ほっかいどう}・{東北|とうほく}', ...window.QUIZ.regions.slice(2)], zoneName = z => ZN[z] + (ZN[z].includes('・') ? '' : '{地方|ちほう}'), zoneOf = p => sim.zoneOf[p], pre = () => sim.stage === 1, zoneRank = o => sim.zalive[zoneOf(o.team)] + 1 + sim.out.filter(x => zoneOf(x.team) === zoneOf(o.team)).indexOf(o);      // zoneRank: 地方の中での順位
const waiting = () => !!P && pre() && sim.champ(zoneOf(S.me)) >= 0 && !P.down, left = () => sim.zalive.filter(n => n > 1).length;      // waiting: 自分の地方が決まり、ほかの地方を待っている / left: まだ決まっていない地方の数
let mode = 'auto', P = null, quiz = null;        // P: 県を選んで遊ぶモードの1試合分の状態 / quiz: 出題中の問題
const playing = () => mode === 'play', liveRules = () => { const r = clone(S.rules); if (playing()) r.sea.on = true; return r; };
for (const k in S.rules) { const r = saved.rules?.[k]; if (r) { S.rules[k].on = !!r.on; if ('v' in S.rules[k] && Number.isFinite(r.v)) S.rules[k].v = clamp(r.v, 0, 1); } }
// 前の版は0〜100のバーだったので、保存されていた途中の値を、いちばん近い段に合わせる。底力の .5 は前の版の標準なので、今の標準(3段目)にする
for (const [k, , , , lv] of RULES) if (lv) { const v = S.rules[k].v; S.rules[k].v = k === 'comeback' && v === .5 ? .6 : lv.reduce((a, b) => Math.abs(b - v) < Math.abs(a - v) ? b : a); }
if (saved.rules && !saved.rules.event && ['size', 'morale', 'surround'].every(k => !S.rules[k].on)) S.rules.event.on = false;      // イベントができる前に「運だけ」を選んでいた保存
const save = () => { try { localStorage.setItem('todofuken-battle', JSON.stringify(S)); } catch { } };

/* ---------- 色 ---------- */
const lch = (L, C, h) => { const a = C * Math.cos(h * Math.PI / 180), b = C * Math.sin(h * Math.PI / 180), l = (L + .3963377774 * a + .2158037573 * b) ** 3, m = (L - .1055613458 * a - .0638541728 * b) ** 3, s = (L - .0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s].map(v => Math.round(255 * clamp(v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055, 0, 1))); };
const css = c => `rgb(${c[0]},${c[1]},${c[2]})`;
function palette(sim) {                      // 隣どうしの色ができるだけ離れるように割り当てる
  const n = sim.teams.length, pool = [];
  if (n < 12) return [[0.76, .15, 95], [.72, .14, 215], [.62, .22, 28], [.7, .19, 145], [.68, .21, 330], [.6, .17, 265], [.78, .15, 65], [.75, .11, 185]].map(a => lch(...a));
  for (const [L, C, k, o] of [[.72, .16, 16, 0], [.56, .17, 16, 11], [.84, .11, 15, 6]]) for (let i = 0; i < k; i++) pool.push([L, C, (o + i * 360 / k) % 360]);
  const nb = Array.from({ length: n }, () => new Set()); for (const [a, b] of [...M.land, ...M.sea]) { const x = sim.home[a], y = sim.home[b]; if (x !== y) { nb[x].add(y); nb[y].add(x); } }
  const lab = pool.map(([L, C, h]) => [L * 1.3, C * Math.cos(h * Math.PI / 180), C * Math.sin(h * Math.PI / 180)]), d = (i, j) => Math.hypot(...lab[i].map((v, k) => v - lab[j][k]));
  const as = [...Array(n).keys()].map(i => (i * 20) % n), cost = (t, c) => { let s = 0; for (const u of nb[t]) s += 1 / (.02 + d(c, as[u])) ** 2; return s; };
  for (let it = 0; it < 12; it++) for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) { const p = cost(a, as[a]) + cost(b, as[b]);[as[a], as[b]] = [as[b], as[a]]; if (cost(a, as[a]) + cost(b, as[b]) >= p)[as[a], as[b]] = [as[b], as[a]]; }
  return as.map(i => lch(...pool[i]));
}

/* ---------- 地図の形 ---------- */
const arcs = M.arcs.map(a => { const o = []; let x = 0, y = 0; for (let i = 0; i < a.length; i += 2) o.push(x += a[i], y += a[i + 1]); return o; });
const shape = M.cells.map(c => { const p = new Path2D(), b = [1e9, 1e9, -1e9, -1e9];
  for (const ring of c[6]) { let first = true; for (const k of ring) { const a = arcs[k < 0 ? ~k : k], n = a.length / 2; for (let i = 0; i < n; i++) { const j = k < 0 ? n - 1 - i : i, x = a[2 * j], y = a[2 * j + 1]; first ? p.moveTo(x, y) : p.lineTo(x, y); first = false; b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); } } p.closePath(); }
  return { p, b }; });
const sides = arcs.map(() => []); M.cells.forEach((c, i) => c[6].forEach(r => r.forEach(k => sides[k < 0 ? ~k : k].push(i))));
const arcPath = arcs.map((a, i) => { if (sides[i].length < 2 || sides[i][0] === sides[i][1]) return null; const p = new Path2D(); p.moveTo(a[0], a[1]); for (let j = 2; j < a.length; j += 2) p.lineTo(a[j], a[j + 1]); return p; });
const inner = new Path2D(), coast = new Path2D(); arcs.forEach((a, i) => { if (arcPath[i]) inner.addPath(arcPath[i]); else { coast.moveTo(a[0], a[1]); for (let j = 2; j < a.length; j += 2) coast.lineTo(a[j], a[j + 1]); } });
const fence = new Path2D(), zoneAt = new Sim(M, { league: true }).zone; arcs.forEach((a, i) => { if (arcPath[i] && zoneAt[sides[i][0]] !== zoneAt[sides[i][1]]) fence.addPath(arcPath[i]); });      // 地方の境
const landNb = M.cells.map(() => []); for (const [a, b] of M.land) { landNb[a].push(b); landNb[b].push(a); }

/* ---------- 描画 ---------- */
const cv = $('map'), cx = cv.getContext('2d'), fillC = document.createElement('canvas'), fx = fillC.getContext('2d'), lineC = document.createElement('canvas'), lx = lineC.getContext('2d');
const view = { k: 1, x: 0, y: 0, base: 1, dpr: 1, w: 0, h: 0 };
let sim, color = [], running = false, started = false, stale = true, dirty = true, borderDirty = true, border = null, mine = null, labels = new Map(), flashes = [], dying = [], lastLabel = 0;
const scale = () => view.base * view.k;
const setT = c => { const s = scale() * view.dpr; c.setTransform(s, 0, 0, s, view.x * view.dpr, view.y * view.dpr); };
function paint(i) { fx.fillStyle = fx.strokeStyle = css(color[sim.owner[i]]); fx.fill(shape[i].p); fx.stroke(shape[i].p); }
function seen(i) { const b = shape[i].b, s = scale(); return b[2] * s + view.x > 0 && b[0] * s + view.x < view.w && b[3] * s + view.y > 0 && b[1] * s + view.y < view.h; }
function repaint() {
  for (const c of [fx, lx]) { c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, fillC.width, fillC.height); setT(c); c.lineJoin = 'round'; }
  const px = 1 / scale(); fx.lineWidth = .7 * px;
  for (let i = 0; i < shape.length; i++) if (seen(i)) paint(i);
  lx.lineWidth = clamp(.55 * Math.sqrt(view.k), .5, 1.4) * px; lx.strokeStyle = 'rgba(0,10,25,.36)'; lx.stroke(inner);
  lx.lineWidth = .8 * px; lx.strokeStyle = 'rgba(0,8,18,.7)'; lx.stroke(coast);
  stale = false; dirty = borderDirty = true;
}
function home() { view.k = 1; const s = view.base; view.x = (view.w - M.w * s) / 2; view.y = (view.h - M.h * s) / 2; stale = true; $('zfit').hidden = true; }
function resize() { const r = $('stage').getBoundingClientRect(); if (!r.width || !r.height) return; view.w = r.width; view.h = r.height; view.dpr = Math.min(2, devicePixelRatio || 1); for (const c of [cv, fillC, lineC]) { c.width = Math.round(r.width * view.dpr); c.height = Math.round(r.height * view.dpr); } view.base = Math.min(r.width / M.w, r.height / M.h); cam = null; home(); if (quiz) { backTo = { k: 1, x: view.x, y: view.y }; aim(); } }
function zoomAt(px, py, f) { cam = null; const k = clamp(view.k * f, 1, 24), g = k / view.k; view.x = px - (px - view.x) * g; view.y = py - (py - view.y) * g; view.k = k; if (k === 1) home(); else hold(); }
function hold() { const s = scale(), w = M.w * s, h = M.h * s, m = 80; view.x = clamp(view.x, m - w, view.w - m); view.y = clamp(view.y, m - h, view.h - m); stale = true; $('zfit').hidden = view.k === 1; }

function placeLabels() {                     // 各チームのいちばん大きいまとまりの中心に名前を置く
  const n = M.cells.length, mark = new Uint8Array(n), best = new Map();
  for (let i = 0; i < n; i++) if (!mark[i]) { const t = sim.owner[i], q = [i]; mark[i] = 1; let A = 0; for (let h = 0; h < q.length; h++) { A += M.cells[q[h]][4]; for (const j of landNb[q[h]]) if (!mark[j] && sim.owner[j] === t) { mark[j] = 1; q.push(j); } } if (!best.has(t) || best.get(t).A < A) best.set(t, { A, q }); }
  for (const t of labels.keys()) if (!best.has(t)) labels.delete(t);
  for (const [t, { A, q }] of best) { let X = 0, Y = 0; for (const i of q) { X += M.cells[i][2] * M.cells[i][4]; Y += M.cells[i][3] * M.cells[i][4]; } X /= A; Y /= A; let b = 1e18, p; for (const i of q) { const c = M.cells[i], d = (c[2] - X) ** 2 + (c[3] - Y) ** 2 - c[4] * 60; if (d < b) { b = d; p = c; } }
    const f = q.length > 6 ? .25 : 1, tx = p[2] * f + X * (1 - f), ty = p[3] * f + Y * (1 - f), o = labels.get(t); labels.set(t, { x: o ? o.x : tx, y: o ? o.y : ty, tx, ty, A }); }
}
const DISP = 'MPBlack,"Hiragino Sans","Noto Sans JP",sans-serif';
function text(s, x, y, z, fill = '#fff', edge = '#04101b') { cx.font = `${z}px ${DISP}`; cx.lineWidth = Math.max(2.4, z * .2); cx.strokeStyle = edge; cx.strokeText(s, x, y); cx.fillStyle = fill; cx.fillText(s, x, y); }
/* 元の県境 */
const prefArcs = M.prefs.map(() => new Path2D()), prefLines = new Path2D(); arcs.forEach((a, i) => {
  const ps = [...new Set(sides[i].map(c => M.cells[c][1]))]; if (ps.length === 1 && sides[i].length > 1) return; const p = new Path2D(); p.moveTo(a[0], a[1]); for (let j = 2; j < a.length; j += 2) p.lineTo(a[j], a[j + 1]); ps.forEach(x => prefArcs[x].addPath(p)); prefLines.addPath(p); });
const infoOf = [];
function info(p) {                           // 県のいちばん大きいまとまりの範囲と、名前を置く位置
  if (infoOf[p]) return infoOf[p]; const seen = new Set(); let best = { A: 0 };
  const dim = new Path2D(); dim.rect(-9e4, -9e4, 2e5, 2e5);
  M.cells.forEach((c, i) => { if (c[1] !== p) return; dim.addPath(shape[i].p); if (seen.has(i)) return; const q = [i]; seen.add(i); let A = 0, X = 0, Y = 0; const b = [1e9, 1e9, -1e9, -1e9]; for (let h = 0; h < q.length; h++) { const d = M.cells[q[h]], e = shape[q[h]].b; A += d[4]; X += d[2] * d[4]; Y += d[3] * d[4]; b[0] = Math.min(b[0], e[0]); b[1] = Math.min(b[1], e[1]); b[2] = Math.max(b[2], e[2]); b[3] = Math.max(b[3], e[3]); for (const j of landNb[q[h]]) if (!seen.has(j) && M.cells[j][1] === p) { seen.add(j); q.push(j); } } if (A > best.A) best = { A, b, x: X / A, y: Y / A }; });
  return infoOf[p] = { ...best, dim };
}
let cam = null; const still = matchMedia('(prefers-reduced-motion:reduce)'), tall = matchMedia('(min-width:700px) and (max-aspect-ratio:1/1)');
const under = () => quiz && !$('quiz').hidden && tall.matches ? clamp($('stage').getBoundingClientRect().bottom - $('quiz').getBoundingClientRect().top, 0, view.h * .7) : 0;      // タブレットの縦向きで、クイズの下にかくれる高さ
const fit = (b, pad) => { const h = view.h - under(), k = clamp(Math.min(view.w / (b[2] - b[0]), h / (b[3] - b[1])) * (1 - pad) / view.base, h / view.h, 24), s = view.base * k; return { k, x: view.w / 2 - (b[0] + b[2]) / 2 * s, y: h / 2 - (b[1] + b[3]) / 2 * s }; };
function fly(to, ms = 750) { if (still.matches) ms = 1; const c = v => [(view.w / 2 - v.x) / (view.base * v.k), (view.h / 2 - v.y) / (view.base * v.k)]; cam = { k: view.k, c: c(view), k2: to.k, c2: c(to), to, t: performance.now(), ms }; dirty = true; }
function flying(now) { const u = clamp((now - cam.t) / cam.ms, 0, 1), e = u * u * (3 - 2 * u), k = cam.k * (cam.k2 / cam.k) ** e, g = cam.k === cam.k2 ? e : (k - cam.k) / (cam.k2 - cam.k) * cam.k2 / k; view.k = k; const s = scale(), X = cam.c[0] + (cam.c2[0] - cam.c[0]) * g, Y = cam.c[1] + (cam.c2[1] - cam.c[1]) * g; view.x = view.w / 2 - X * s; view.y = view.h / 2 - Y * s; stale = true; $('zfit').hidden = view.k < 1.001; if (u === 1) cam = null; }
function aim() {                             // 出題する場所へ寄る。「地図で探す」は答えがばれないよう地方全体を、逆から聞く問題(veil)は日本全体を映す
  if (quiz.veil && !quiz.done) return fly(fit([0, 0, M.w, M.h], 0)); const p = quiz.p, cell = quiz.far ? -1 : quiz.cell; if (quiz.mode === 'map' && !quiz.done) { const r = window.BattleSim.REGIONS[Z.regionOf[p]].prefs; if (p === 0 || p === 46) return fly(fit([0, 0, M.w, M.h], 0)); const b = [1e9, 1e9, -1e9, -1e9]; for (const x of r) if (x !== 46) { const c = info(x).b; b[0] = Math.min(b[0], c[0]); b[1] = Math.min(b[1], c[1]); b[2] = Math.max(b[2], c[2]); b[3] = Math.max(b[3], c[3]); } return fly(fit(b, .12)); }
  if (p < 0 && cell < 0) return fly(fit([0, 0, M.w, M.h], 0)); const b = [...info(p < 0 ? M.cells[cell][1] : p).b]; if (cell >= 0) { const c = shape[cell].b; b[0] = Math.min(b[0], c[0]); b[1] = Math.min(b[1], c[1]); b[2] = Math.max(b[2], c[2]); b[3] = Math.max(b[3], c[3]); } fly(fit(b, .3));
}
function drawQuiz(now, s, px) {
  const { p, done } = quiz, cell = quiz.far ? -1 : quiz.cell, wave = still.matches ? .5 : .5 + .5 * Math.sin((now - quiz.t) / 260), show = quiz.mode !== 'map' && !quiz.veil || done, gold = x => { cx.strokeStyle = '#04101b'; cx.lineWidth = 9 * px; cx.stroke(prefArcs[x]); cx.strokeStyle = `rgba(255,236,150,${.25 + .35 * wave})`; cx.lineWidth = (9 + 5 * wave) * px; cx.stroke(prefArcs[x]); cx.strokeStyle = '#ffd34d'; cx.lineWidth = 4.5 * px; cx.stroke(prefArcs[x]); };
  if (p < 0) {                                // 県に結びつかない問題: 答えのヒントとまちがえないよう、県は目立たせず、ねらう土地だけを示す
    cx.fillStyle = 'rgba(2,9,17,.45)'; cx.fillRect(-9e4, -9e4, 2e5, 2e5); if (cell < 0) return; if (!(done && quiz.ok)) { cx.fillStyle = `rgba(255,255,255,${.25 + .45 * wave})`; cx.fill(shape[cell].p); }
    const c = M.cells[cell]; cx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0); cx.beginPath(); cx.arc(c[2] * s + view.x, c[3] * s + view.y, 13 + 7 * wave, 0, 7); cx.lineWidth = 6; cx.strokeStyle = '#04101b'; cx.stroke(); cx.lineWidth = 3; cx.strokeStyle = '#fff'; cx.stroke(); return;
  }
  if (show) { cx.fillStyle = `rgba(2,9,17,${(done ? .45 : .62) * Math.min(1, (now - quiz.t) / 500)})`; cx.fill(info(p).dim, 'evenodd'); }
  else { const t = clamp(M.h * s / 900, .45, 1) * px; cx.fillStyle = 'rgba(2,9,17,.3)'; cx.fillRect(-9e4, -9e4, 2e5, 2e5); cx.strokeStyle = '#04101b'; cx.lineWidth = 5 * t; cx.stroke(prefLines); cx.strokeStyle = '#fff'; cx.lineWidth = 2.2 * t; cx.stroke(prefLines); }      // 地図が小さいときは、県がつぶれないよう線を細くする
  if (done && quiz.miss >= 0) { cx.setLineDash([9 * px, 7 * px]); cx.strokeStyle = '#ff6b5e'; cx.lineWidth = 4 * px; cx.stroke(prefArcs[quiz.miss]); cx.setLineDash([]); }
  if (show) { if (cell >= 0 && !(done && quiz.ok)) { cx.fillStyle = `rgba(255,255,255,${.25 + .45 * wave})`; cx.fill(shape[cell].p); } gold(p); }
  cx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0); cx.textAlign = 'center'; cx.textBaseline = 'middle'; const put = (w, x, y, z, f) => text(w, x * s + view.x, y * s + view.y, z, f), big = view.w < 500 ? .8 : 1;
  if (show && cell >= 0) { const c = M.cells[cell]; cx.beginPath(); cx.arc(c[2] * s + view.x, c[3] * s + view.y, 13 + 7 * wave, 0, 7); cx.lineWidth = 6; cx.strokeStyle = '#04101b'; cx.stroke(); cx.lineWidth = 3; cx.strokeStyle = '#fff'; cx.stroke(); }
  if (done) { const vis = new Map(); M.cells.forEach(c => { const x = c[1], X = c[2] * s + view.x, Y = c[3] * s + view.y; if (x === p || !(Z.near[p].has(x) || x === quiz.miss) || X < 36 || Y < 14 || X > view.w - 36 || Y > view.h - 60) return; const v = vis.get(x) || [0, 0, 0]; vis.set(x, [v[0] + X, v[1] + Y, v[2] + 1]); });
    for (const [x, v] of vis) text(M.prefs[x], v[0] / v[2], v[1] / v[2], 17 * big, x === quiz.miss ? '#ff9a90' : '#dfe9f0');
    const c = M.cells[M.capitals[p]], X = c[2] * s + view.x, Y = c[3] * s + view.y; cx.beginPath(); cx.arc(X, Y, 6, 0, 7); cx.fillStyle = '#fff'; cx.lineWidth = 3; cx.strokeStyle = '#04101b'; cx.fill(); cx.stroke(); text(Z.plain(window.QUIZ.caps[p][0]), X, Y + 19, 16 * big, '#fff'); const y = info(p).y * s + view.y; text(M.prefs[p], info(p).x * s + view.x, Math.abs(y - Y) < 46 && Math.abs(info(p).x * s + view.x - X) < 110 ? Y - 30 : y, 32 * big, '#ffd34d'); }
  else if (!quiz.hide) put(M.prefs[p], info(p).x, info(p).y, 32 * big, '#ffd34d'); else if (show) put('？', info(p).x, info(p).y, 54 * big, '#ffd34d');
}
function draw(now) {
  const s = scale(), px = 1 / s;
  if (borderDirty) { border = new Path2D(); mine = playing() ? new Path2D() : null; for (let i = 0; i < arcs.length; i++) if (arcPath[i]) { const a = sim.owner[sides[i][0]], b = sim.owner[sides[i][1]]; if (a !== b) { border.addPath(arcPath[i]); if (mine && (a === S.me || b === S.me)) mine.addPath(arcPath[i]); } } borderDirty = false; }
  cx.setTransform(1, 0, 0, 1, 0, 0); cx.fillStyle = '#0a1d2e'; cx.fillRect(0, 0, cv.width, cv.height);
  setT(cx); cx.lineJoin = cx.lineCap = 'round';
  cx.strokeStyle = '#3f6580'; cx.lineWidth = px; const I = M.inset; cx.strokeRect(...I);
  if (sim.rules.sea.on) { cx.setLineDash([3 * px, 4 * px]); cx.strokeStyle = 'rgba(150,200,230,.34)'; cx.beginPath(); for (const e of M.sea) if (e.length > 2) { cx.moveTo(e[2], e[3]); cx.lineTo(e[4], e[5]); } for (const [a, b] of sim.ferry) { cx.moveTo(M.cells[a][2], M.cells[a][3]); cx.lineTo(M.cells[b][2], M.cells[b][3]); } cx.stroke(); cx.setLineDash([]); }
  cx.setTransform(1, 0, 0, 1, 0, 0); cx.drawImage(fillC, 0, 0); cx.drawImage(lineC, 0, 0); setT(cx);
  cx.strokeStyle = '#03101a'; cx.lineWidth = clamp(1.5 * Math.sqrt(view.k), 1.5, 3.5) * px; cx.stroke(border);
  if (pre()) { const w = clamp(Math.sqrt(view.k) * view.h / 900, .8, 2.4) * px; cx.strokeStyle = '#04101b'; cx.lineWidth = 7 * w; cx.stroke(fence); cx.strokeStyle = '#ffd34d'; cx.lineWidth = 3 * w; cx.stroke(fence); }      // 地方決戦の間は、こえられない地方の境を金色の線で見せる
  if (mine && !quiz) { const g = sim.guard[S.me] > sim.battles; if (g) { cx.strokeStyle = 'rgba(77,216,255,.45)'; cx.lineWidth = clamp(8 * Math.sqrt(view.k), 8, 14) * px; cx.stroke(mine); } cx.strokeStyle = g ? '#c9f4ff' : '#fff'; cx.lineWidth = clamp(2.2 * Math.sqrt(view.k), 2.2, 4) * px; cx.stroke(mine); }
  flashes = flashes.filter(f => now - f.t < 450); for (const f of flashes) { cx.fillStyle = `rgba(255,255,255,${.75 * (1 - (now - f.t) / 450)})`; cx.fill(shape[f.i].p); }
  if (quiz) return drawQuiz(now, s, px);
  if (sim.rules.capital.on) { cx.lineWidth = 1.2 * px; cx.strokeStyle = '#04101b'; cx.fillStyle = '#fff'; for (let t = 0; t < sim.teams.length; t++) { const i = sim.teams[t].capital; if (sim.owner[i] !== t) continue; const c = M.cells[i]; cx.beginPath(); cx.arc(c[2], c[3], 3 * px, 0, 7); cx.fill(); cx.stroke(); } }
  cx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0); cx.textAlign = 'center'; cx.textBaseline = 'middle';
  const used = [], big = Math.min(view.w, view.h) / 800, free = (x, y, w, h) => { for (const u of used) if (Math.abs(u[0] - x) < (u[2] + w) / 2 && Math.abs(u[1] - y) < (u[3] + h) / 2) return false; used.push([x, y, w, h]); return true; };
  const me = myTeam(), L = [...labels].sort((a, b) => (b[0] === me) - (a[0] === me) || b[1].A - a[1].A);
  for (const [t, l] of L) { const z = clamp(Math.sqrt(l.A) * 10 * s * .2 + 5, Math.max(9.5, 10.5 * big), 34 * Math.max(.6, big)), x = l.x * s + view.x, y = l.y * s + view.y, n = sim.teams[t].short, up = evKey && sim.lift[t] > 0; if (x < -40 || x > view.w + 40 || y < -20 || y > view.h + 20) continue; if (free(x, y, z * (n.length * .9 + (up ? 1 : 0)), z * .85) || t === me) { text(n, x, y, z, t === me ? '#ffd34d' : '#fff'); if (up) { const w = Math.max(z * .8, 12), X = x - cx.measureText(n).width / 2 - w * .62; cx.beginPath(); cx.moveTo(X, y - w * .48); cx.lineTo(X + w * .48, y + w * .36); cx.lineTo(X - w * .48, y + w * .36); cx.closePath(); cx.lineWidth = Math.max(2.4, w * .22); cx.strokeStyle = '#04101b'; cx.stroke(); cx.fillStyle = '#7dffa0'; cx.fill(); } } }      // イベントで強くなっている県は、名前の左に緑の▲を付ける
  if (view.k > 4) for (let i = 0; i < M.cells.length; i++) if (seen(i)) { const c = M.cells[i], n = c[0].replace(/^.+市(?=.+区$)/, ''), z = 12, w = z * n.length; if (Math.sqrt(c[4]) * 10 * s < w * .9) continue; const x = c[2] * s + view.x, y = c[3] * s + view.y; if (free(x, y, w, z)) text(n, x, y, z, '#e6eef4'); }
  const DL = S.speed >= 10 ? 650 : 1600; dying = dying.filter(d => now - d.t < DL); for (const d of dying) { const a = (now - d.t) / DL; cx.globalAlpha = 1 - a ** 3; text(d.n, d.x * s + view.x, d.y * s + view.y - a * 14, 22 * Math.max(.7, big), '#ff5a5a'); cx.globalAlpha = 1; }
}

/* ---------- 右側の表示 ---------- */
let rows = [], RH = 26, RN = 10; const full = t => playing() ? Z.ruby(Z.pref(t)) : esc(sim.teams[t].name);
const myTeam = () => playing() ? S.me : -1;
const MORALE = ['{低|ひく}い', 'ふつう', '{高|たか}い', 'とても{高|たか}い'], mood = t => sim.rules.morale.on ? [-1, .4, 1.6].filter(v => sim.morale[t] >= v).length : -1;      // 士気の4段階。高いほど戦いに強い。-1 は士気のルールがOFF。両端の段が長く続かないように、境目を広めにとる(両端は合わせて時間の約17%)
function buildRank() {
  const h = innerHeight; RH = Math.max(playing() && mark ? (CSS.supports('font', '-apple-system-body') ? 28 : 26) : 0, h < 720 ? 20 : h < 860 ? 23 : 27); const N = Math.min(RN, sim.teams.length);
  $('rank').style.height = N * RH + 'px';
  $('rank').innerHTML = sim.teams.map((t, i) => `<div class="rk" style="height:${RH}px;opacity:0"><span></span><i class="c" style="background:${css(color[i])}"></i><span>${full(i)}</span><span class="mo" role="img"><i></i><i></i><i></i><i></i></span><span class="bar"><u style="background:${css(color[i])}"></u><span></span></span></div>`).join('');
  rows = [...$('rank').children].map(e => ({ e, no: e.children[0], mo: e.querySelector('.mo'), u: e.querySelector('u'), n: e.querySelector('.bar span'), last: '' }));
  $('total').textContent = sim.teams.length; $('unitname').textContent = sim.unit === 'region' ? '8地方' : '47都道府県';
}
function zones() {                            // 自動で見るときの地方決戦: 地方ごとに、いま1位の県と残りの数
  const on = pre() && !playing(); $('zones').hidden = !on; $('rank').hidden = on; $('rankh').classList.toggle('cols', !on); $('war').classList.toggle('nomo', !sim.rules.morale.on);
  $('rankh').innerHTML = on ? '地方ごとの1位' : `<span>${sim.stage ? rb(pre() ? zoneName(zoneOf(S.me)) : '{全国決戦|ぜんこくけっせん}') : '領土ランキング'}</span><span>${playing() ? rb('{士気|しき}') : '士気'}</span><span><span class="wide">市区町村</span><span class="slim">領土</span></span>`;      // 2つ目からは、下の列の見出し
  if (on) $('zones').innerHTML = ZONES.map((z, i) => { const c = sim.champ(i), t = c < 0 ? sim.lead(i) : c; return `<div class="zn${c < 0 ? '' : ' won'}"><span>${z.name}</span><i class="c" style="background:${css(color[t])}"></i><b>${sim.teams[t].name}</b><small>${c < 0 ? `残り${sim.zalive[i]}` : '勝者'}</small></div>`; }).join('');
}
// 順位の行数を、パネルの高さに合わせる(3〜10行)。脱落の一覧は、入る高さがあるときだけ出す
function fitRank() {
  const w = $('war'), k = pre() && !playing() ? $('zones') : $('rank'), h = w.clientHeight; if (!h) return; let n = 10, tight = false;
  if (getComputedStyle(w).overflowY === 'hidden') { w.classList.remove('tight'); const room = h - (k.getBoundingClientRect().top - w.getBoundingClientRect().top), out = $('outs').previousElementSibling, side = out.offsetLeft > k.offsetLeft + 20, need = side ? 0 : 100; n = Math.floor((room - need) / RH); if (n < 5 && need) { tight = true; n = Math.floor(room / RH); } n = clamp(n, 3, 10); }
  $('war').classList.toggle('tight', tight); if (n !== RN) { RN = n; rows.forEach(r => { r.last = ''; }); panel(); }
}
const gaugeMo = (e, m) => { e.dataset.lv = m; e.setAttribute('aria-label', `士気 ${Z.plain(MORALE[m])}`); [...e.children].forEach((x, i) => x.classList.toggle('on', i <= m)); };      // 士気のゲージ(4つの目盛り)
let outKey = '';
function panel() {
  zones(); eventPanel(); const mz = pre() && playing() ? zoneOf(S.me) : -1, rk = sim.ranking().filter(t => mz < 0 || zoneOf(t) === mz), top = Math.max(1, sim.count[rk[0]]), pos = new Map(rk.map((t, i) => [t, i])), mine = playing() ? pos.get(S.me) ?? -1 : -1;
  rows.forEach((r, t) => { const p = pos.has(t) ? pos.get(t) : 99, y = mine >= RN ? (t === S.me ? RN - 1 : p === RN - 1 ? 99 : p) : p, on = y < RN, m = on ? mood(t) : -1, k = on ? y + ':' + p + '/' + sim.count[t] + '/' + top + '/' + m : 'x'; if (k === r.last) return; r.last = k; r.e.style.transform = `translateY(${Math.min(y, RN) * RH}px)`; r.e.style.opacity = on ? 1 : 0; r.e.setAttribute('aria-hidden', !on); if (on) { r.no.textContent = p + 1; r.u.style.width = `calc((100% - var(--num)) * ${sim.count[t] / top})`; r.n.textContent = sim.count[t]; if (m >= 0) gaugeMo(r.mo, m); } });
  $('alive').textContent = rk.length; $('total').textContent = mz >= 0 ? ZONES[mz].prefs.length : sim.stage === 2 ? ZONES.length : sim.teams.length; $('rank').style.height = Math.min(RN, rk.length) * RH + 'px';
  showMe(); const outs = sim.out.filter(o => mz >= 0 ? zoneOf(o.team) === mz : sim.stage !== 2 || o.rank <= ZONES.length), k = sim.stage + ':' + sim.out.length + ':' + (sim.out[0]?.team ?? '') + ':' + sim.winner;
  if (k !== outKey) { outKey = k; $('outs').classList.toggle('norank', pre() && mz < 0); $('outs').innerHTML = outs.length ? outs.map(o => `<li><span>${mz >= 0 ? zoneRank(o) : o.rank}位</span><i class="c" style="background:${css(color[o.team])}"></i><span>${full(o.team)}</span><small>${o.by < 0 || o.why === 'judge' ? '領土数で判定' : esc(sim.teams[o.by].name) + (o.why === 'capital' ? 'に県庁を落とされた' : 'が撃破')}</small></li>`).join('') : '<li class="none">まだ脱落はありません</li>'; }
}

/* ---------- 演出 ---------- */
let cardT, banT; const name = (t, k = 'name') => esc(sim.teams[t][k]);
const replay = (el, ms) => { el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); return ms && setTimeout(() => el.classList.remove('on'), ms); };
function cardOut(o) { const c = $('card'); c.classList.remove('good'); c.innerHTML = `<div class="r">${pre() ? `${rb(ZN[zoneOf(o.team)])} ${zoneRank(o)}位` : `${o.rank}位`} <em>脱落</em></div><div class="n" style="color:${css(color[o.team])}">${full(o.team)}</div><div class="b"><i class="c" style="background:${css(color[o.by])}"></i>${name(o.by)}が${o.why === 'capital' ? '県庁を攻略' : o.why === 'judge' ? '領土数で勝利' : '撃破'}</div>`; clearTimeout(cardT); cardT = replay(c, 2600); }
function cardBack(t, why = Z.ruby('{反乱|はんらん}で{復活|ふっかつ}。しばらく{攻|せ}められにくい')) { const c = $('card'); c.classList.add('good'); c.innerHTML = `<div class="r"><em>復活</em></div><div class="n" style="color:${css(color[t])}">${name(t)}</div><div class="b"><span>${why}</span></div>`; clearTimeout(cardT); cardT = replay(c, 2600); }
function bannerShow(t, v = '') { $('banner').innerHTML = `<div class="t">${t}</div>${v ? `<div class="v">${v}</div>` : ''}`; clearTimeout(banT); banT = replay($('banner'), 3400); }
/* 社会にちなんだイベント: 始まりは題名・どんな県が強くなるか・上位5県の順位を大きく見せ、「OK」を押すまで対戦を止める(evWait)。そのあとは小さくして、終わるまで出しておく */
const EVS = new Map(window.BattleEvents.map(e => [e.id, e])); let evKey = '', evWait = false;
const holding = on => { evWait = on; $('panel').inert = on || menuOpen; document.body.classList.toggle('evwait', on); $('event').classList.toggle('new', on); };      // 止めている間は、後ろを暗くして押せなくし、押すところを「OK」だけにする
const amount = (v, u, fine) => v === undefined ? '' : fine ? Math.round(v * 1e4).toLocaleString('ja-JP') + (u[0] === '億' ? '万' : '') + u.slice(1) : `${v >= 100 ? Math.round(v).toLocaleString('ja-JP') : +v.toPrecision(3)}${u}`;      // 上から3けた。fine は、万や億を使わない書き方(3.22万t → 32,200t)
function eventPanel() {
  const E = sim.event, on = !!E && S.speed <= 10 && !fast && !waiting() && sim.winner < 0, k = on ? [E.id, E.end, myTeam(), ...E.tops.map(([t]) => sim.count[t] > 0)].join() : '', el = $('event');
  if (k === evKey) return; evKey = k; dirty = true; el.hidden = !on; if (!on) return holding(false); const e = EVS.get(E.id), fine = /^[万億]/.test(e.u) && E.tops.some(x => x[3] < 1);      // 1万に届かない県があるときは、全部の県を小さい単位でそろえる(9,560t が 3.22万t より多く見えないように)
  el.innerHTML = `<div class="t">${rb(e.t)}</div><p>${ph(e.d)}</p><ol>${E.tops.map(([t, r, n, v]) => `<li class="${t === myTeam() ? 'me' : ''}${sim.count[t] ? '' : ' gone'}"><span>${r}位</span><i class="c" style="background:${css(color[t])}"></i><b>${full(t)}</b><em>${amount(v, e.u, fine)}</em>${n === r ? '' : `<small>${rb(`{全国|ぜんこく}${n}{位|い}`)}</small>`}</li>`).join('')}</ol><button id="evok" class="main">OK</button><div class="tm"><u></u></div>`; $('evok').onclick = () => { holding(false); keep(); $('play').focus({ preventScroll: true }); };      // 1位の県が脱落したあとも正しく覚えられるように、全国の順位がちがうときは書きそえる
}
function eventShow() {
  evKey = ''; eventPanel(); if (!evKey) return; clearTimeout(banT); $('banner').classList.remove('on'); holding(true); keep(); play('chime'); $('evok').focus({ preventScroll: true });
}
const champs = () => `<ul class="champs">${ZONES.map((_, z) => { const t = sim.champ(z); return `<li${P && t === S.me ? ' class="me"' : ''}><small>${rb(ZN[z])}</small><b><i class="c" style="background:${css(color[t])}"></i>${full(t)}</b></li>`; }).join('')}</ul>`;
function zoneShow(z) {                       // 地方の勝者が決まった
  const t = sim.champ(z); if (t < 0 || !pre()) return; const me = P && t === S.me, last = !left(); bannerShow(rb(`${zoneName(z)}の{勝者|しょうしゃ}`), `<span style="color:${css(color[t])}">${full(t)}</span>${me ? `<small>${rb('{全国決戦|ぜんこくけっせん}に{進|すす}みます')}</small>` : ''}`); play('chime', me); if (me || last) freeze = Math.max(freeze, performance.now() + (S.speed <= 10 ? 2400 : 1000));
}
function finalShow() {                       // 全部の地方の勝者がそろった。遊ぶモードはボタンを押すまで始めない。自動で見るモードは、勝者の一覧を見せてから進む
  labels = new Map(); outKey = meKey = ''; borderDirty = dirty = true; placeLabels(); panel(); fitRank(); music(); clearFx(); if (P) { play('chime', true); keep(); return menu('final'); }
  const e = epoch, ms = S.speed <= 10 ? 4600 : 2200; freeze = performance.now() + ms; play('opening'); cover(`<div class="z">全国決戦</div><div class="s">地方の勝者がそろいました</div>${champs()}`); setTimeout(() => e === epoch && !ended && hideCover(), ms - 300);
}
function cover(html, win) { const c = $('cover'); c.innerHTML = html; c.classList.toggle('win', !!win); replay(c); }
const hideCover = () => $('cover').classList.remove('on', 'win');
const clearFx = () => { clearTimeout(cardT); clearTimeout(banT); $('card').classList.remove('on'); $('banner').classList.remove('on'); holding(false); hideCover(); };

/* ---------- 音 ---------- */
let snd = null;
function audio() { if (!snd) { try { snd = new window.BattleSound(); } catch { return; } setVol(); } snd.c.resume?.(); }
function setVol() { if (!snd) return; snd.out.gain.value = (S.vol / 100) ** 1.5 * 3; snd.bgm.gain.value = S.bgm ? quiz ? .2 : .55 : 0; snd.se.gain.value = S.se ? 1 : 0; }
const play = (k, ...a) => { if (snd && S.se) snd[k](...a); };
function music() { if (snd) { snd.level = pre() ? 0 : sim.alive <= 2 ? 2 : sim.alive <= 10 && sim.teams.length > 10 || sim.alive <= 4 ? 1 : 0; snd.music(sim.winner >= 0 && ended ? 'win' : running ? 'war' : null); } }

/* ---------- 進行 ---------- */
const BASE = 33;                             // 1倍のときの1秒あたりの戦闘数(標準ルールで約12分)
let acc = 0, last = 0, calm = 0, freeze = 0, hits = new Set(), ended = false, epoch = 0, fast = false;
function reset() {
  epoch++; quiz = null; cam = null; $('quiz').hidden = true; setVol(); P = playing() ? { gauge: 1, asked: 0, right: 0, rev: 0, down: false, log: [], prefs: [], keys: [] } : null; running = started = ended = fast = false; acc = calm = freeze = 0; hits = new Set(); flashes = []; dying = []; labels = new Map(); outKey = ''; clearFx();
  sim = new Sim(M, { seed: +$('seed').value || 1, unit: playing() ? 'pref' : S.unit, rules: liveRules(), league: S.league }); color = palette(sim); buildRank(); placeLabels(); panel(); fitRank(); stale = true; music(); buttons();
}
const TOP = 'トップへ';                       // 対戦が終わってからの道は1本: 優勝画面 →「トップへ」→ 最初の画面(見出しはゲーム名)。「対戦開始」を押すまで始めない
function buttons() { $('play').innerHTML = Z.ruby(ended || sim.winner >= 0 ? TOP : running ? '{一時停止|いちじていし}' : started ? '{再開|さいかい}' : '{対戦開始|たいせんかいし}'); $('skip').disabled = fast || sim.winner >= 0; $('again').disabled = !started;
  const idle = !running && !fast; $('play').classList.toggle('main', idle); $('play').classList.toggle('hold', running && !ended && sim.winner < 0); document.body.classList.toggle('idle', idle && started); }      // 黄色の塗りは「いま押してほしい1つ」だけ。止まっているときは対戦ボタン、動いているときはクイズ。オレンジ(hold)は「一時停止」だけ
function start() {
  audio();
  if (sim.winner >= 0) { newSeed(); setMode('auto'); menu('mode'); const t = performance.now(); $('menu').firstElementChild.addEventListener('click', e => { if (performance.now() - t < 700) { e.preventDefault(); e.stopPropagation(); } }, true); return; }      // トップへ。同じ場所を続けて2回押しても先へ進まないように、出てすぐのボタンは効かなくする
  if (!started) { started = true; const slow = S.speed <= 3; if (slow) { const e = epoch; freeze = performance.now() + 2600; cover(P ? `<div class="a">${full(S.me)}で{IN}</div><div class="z">${sim.league ? rb('{地方別決戦|ちほうべつけっせん}') : 'バトルロワイヤル'}</div><div class="s">${Z.ruby(sim.league ? `まずは${zoneName(zoneOf(S.me))}の{勝者|しょうしゃ}になって、{全国決戦|ぜんこくけっせん}に{進|すす}もう` : 'クイズに{答|こた}えて、{最後|さいご}まで{残|のこ}ろう')}</div>`.replace('{IN}', Z.ruby('{出陣|しゅつじん}！')) : `<div class="a">${$('unitname').textContent}</div><div class="z">${sim.league ? '地方別決戦' : 'バトルロワイヤル'}</div><div class="s">${sim.league ? '地方ごとの勝者が、全国決戦に進みます' : '最後に残るのは、どこ？'}</div>`); play('opening'); setTimeout(() => e === epoch && !ended && hideCover(), 2400); } }
  running = true; music(); buttons(); keep();
}
function pause() { running = false; music(); buttons(); keep(); }
/* 対戦の途中保存(県を選んで遊ぶモードだけ。この端末のブラウザに1試合分) */
const GAME = 'todofuken-game'; let kept = 0;
function keep() {
  kept = performance.now(); if (!P || !started || P.over) return; const { gauge, asked, right, rev, log, prefs, keys } = P;
  try { localStorage.setItem(GAME, JSON.stringify({ v: 1, me: S.me, league: sim.league, n: sim.count[S.me], alive: sim.alive, seed: sim.seed, calm, hits: [...hits], P: { gauge: Math.min(3, gauge + (quiz?.type === 'battle' && !quiz.done ? 1 : 0)), asked, right, rev, log, prefs, keys }, sim: sim.dump() })); } catch { }      // 答える前のクイズは出さなかったことにして、ゲージを返す
}
const unkeep = () => { try { localStorage.removeItem(GAME); } catch { } };
function kepts() { try { const d = JSON.parse(localStorage.getItem(GAME) || 'null'); return d?.v === 1 && M.prefs[d.me] && d.P && d.sim ? d : null; } catch { return null; } }
function resume() {                          // 保存した対戦の続き
  const d = kepts(), was = [S.me, S.league]; if (!d) return false; S.me = d.me; S.league = !!d.league; $('seed').value = d.seed; closeMenu(); setMode('play');
  if (!sim.load(d.sim)) { unkeep(); [S.me, S.league] = was; setMode('auto'); menu('mode'); return false; }
  const num = (v, a, b) => clamp(Number.isFinite(v) ? v : 0, a, b), list = (a, f) => Array.isArray(a) ? a.filter(f) : [], q = d.P; save();
  Object.assign(P, { gauge: num(q.gauge, 0, 3), asked: num(q.asked, 0, 1e6), right: num(q.right, 0, 1e6), rev: num(q.rev, 0, LIVES), log: list(q.log, l => M.cells[l?.c]), prefs: list(q.prefs, p => M.prefs[p]), keys: list(q.keys, k => Z.byKey.has(k)) });
  P.down = !sim.count[S.me] && P.rev < LIVES; calm = num(d.calm, 0, 1e6); hits = new Set(list(d.hits, Number.isFinite)); started = true; stale = borderDirty = dirty = true; labels = new Map(); outKey = meKey = ''; placeLabels(); panel(); fitRank();
  audio(); if (sim.winner >= 0) finish(); else { start(); if (sim.event && sim.event.end - sim.battles === EVENT.last) eventShow(); } return true;      // イベントの「OK」を押す前に閉じていたら、もう一度見せる
}
addEventListener('pagehide', keep); addEventListener('visibilitychange', () => { if (document.hidden) keep(); });
const newSeed = () => { $('seed').value = 1 + Math.floor(Math.random() * 999999); };

function handle(ev, now, quiet) {
  if (!quiet) {
    for (const o of ev.outs || []) { const l = labels.get(o.team), c = M.cells[ev.changes.at(-1)[0]]; dying.push({ n: sim.teams[o.team].short, x: l ? l.x : c[2], y: l ? l.y : c[3], t: now }); }
    for (const [i] of ev.changes) { if (!stale) { paint(i); for (const j of landNb[i]) paint(j); } if (flashes.length < 260) flashes.push({ i, t: now }); }
  }
  if (ev.changes.length) borderDirty = dirty = true;
  if (quiet) return;
  if (ev.revive !== undefined) { cardBack(ev.revive, P && ev.revive === S.me ? Z.ruby('クイズに{正解|せいかい}して{復活|ふっかつ}した') : undefined); play('revive'); }
  if (ev.event === 'start') eventShow();
  if (ev.stage === 2) return finalShow();
  if (ev.out && !ev.win && sim.winner < 0) {
    calm = 0; const me = P && ev.outs.find(o => o.team === S.me); cardOut(me || ev.out); if (me) { P.down = true; freeze = now + 1600; }
    const key = pre() ? 0 : [2, 4, 10].find(k => ev.outs.some(o => o.rank - 1 === k) && (k < 10 || sim.teams.length > 10)) || 0;
    if (key && !hits.has(key)) {
      hits.add(key); const r = sim.ranking();
      if (key === 2) { bannerShow('決勝戦', `<span style="color:${css(color[r[0]])}">${name(r[0], 'short')}</span><small>対</small><span style="color:${css(color[r[1]])}">${name(r[1], 'short')}</span>`); if (S.speed <= 10) freeze = now + 1700; }
      else bannerShow(`ベスト${key} 決定`);
      play('chime', key === 2);
    } else play('drop');
    music(); if (ev.zone !== undefined) { if (quiz) quiz.zone = ev.zone; else if (!(me && P.rev < LIVES)) zoneShow(ev.zone); }      // クイズの途中や、自分が復活するかもしれないときは、あとで見せる
  } else if (ev.changes.length) play('tick');
  if (sim.winner >= 0) quiz ? quiz.fin = true : finish();
}
function finish() {                          // 一瞬の静けさ → 優勝
  if (P && sim.winner === S.me && !P.won) { P.won = true; addClear(S.me); }
  if (P) { P.over = true; unkeep(); }
  running = false; fast = false; if (snd) snd.music(null); buttons(); placeLabels(); const e = epoch;
  setTimeout(() => { if (e !== epoch) return; ended = true; clearFx(); const w = sim.winner;
    cover(`<div class="w">優勝</div><div class="x" style="color:${css(color[w])}">${full(w)}</div>${P?.won ? `<div class="cl">${rb(P.isNew ? `♛ {初|はじ}めてクリア！（${cleared()} / 47）` : `♛ ${clears[w].n}{回目|かいめ}のクリア！`)}</div>` : ''}<div class="s">${P ? result() : sim.judged ? 'これ以上攻め込める場所がないため、領土数で決着しました' : `${sim.battles.toLocaleString()}回の戦いを制しました`}</div><div class="act"><button class="main" id="w1">${TOP}</button>${P ? '' : '<button id="w2">地図と順位を見る</button>'}</div>`, true);
    $('w1').onclick = start; if (!P) $('w2').onclick = hideCover; $('w1').focus({ preventScroll: true }); play('win'); music(); buttons(); }, 900);
}
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(.1, (now - last) / 1000 || 0); last = now;
  if (cam) flying(now);
  if (P?.down && running && !quiz && !menuOpen && !evWait && now >= freeze) { P.down = false; askRevive(); }
  if (fast && sim.winner < 0) { const e = performance.now(); let ev; while (performance.now() - e < 14 && sim.winner < 0) ev = sim.step(); stale = true; borderDirty = true; if (sim.winner >= 0) { finish(); } }
  else if (running && !quiz && !menuOpen && !evWait && sim.winner < 0 && now >= freeze) {
    calm += dt * S.speed; const boost = 1 + Math.max(0, (calm - 75) / 25) ** 2;      // 膠着が続いたら少しずつ加速する
    acc = Math.min(acc + dt * BASE * (waiting() ? Math.max(S.speed, 3) * 6 : S.speed) * boost, 40000);      // ほかの地方を待つ間は早送り
    const e = performance.now();
    while (acc >= 1 && sim.winner < 0) { acc--; const ev = sim.step(); if (!ev) break; if (P) track(ev); handle(ev, now, false); if (now < freeze || evWait) { acc = 0; break; } if (performance.now() - e > 12) { acc = Math.min(acc, 1); break; } }
  }
  if (running && P && now - kept > 3000) keep();
  if (evKey && sim.event) $('event').lastElementChild.firstElementChild.style.transform = `scaleX(${clamp((sim.event.end - sim.battles) / EVENT.last, 0, 1)})`;      // イベントの残り時間
  if (stale) repaint();
  if (now - lastLabel > 220 && (dirty || lastLabel === 0)) { lastLabel = now; placeLabels(); panel(); }
  let moving = false; for (const l of labels.values()) { const dx = l.tx - l.x, dy = l.ty - l.y; if (Math.abs(dx) + Math.abs(dy) > 8) { l.x += dx * Math.min(1, dt * 5); l.y += dy * Math.min(1, dt * 5); moving = true; } }
  if (quiz) dirty = true;
  if (dirty || moving || flashes.length || dying.length) { dirty = moving || flashes.length > 0 || dying.length > 0 || now - lastLabel < 230 && dirty; draw(now); }
}

/* ---------- 操作 ---------- */
$('play').onclick = () => { if (!menuOpen) running && sim.winner < 0 ? pause() : start(); };
const restart = () => { if (playing()) { newSeed(); unkeep(); } reset(); }; $('again').onclick = () => { if (sim.winner < 0) return menu('again'); restart(); $('play').focus({ preventScroll: true }); };      // 遊ぶモードは毎回ちがう対戦にする(同じ番号だと士気の動きまで同じになる)。自動モードは同じ番号で見直せる
$('skip').onclick = () => { audio(); clearFx(); started = true; running = false; fast = true; if (snd) snd.music(null); buttons(); };
$('speed').insertAdjacentHTML('beforeend', [1, 3, 10, 50].map(v => `<label><input type="radio" name="sp" value="${v}" ${v === S.speed ? 'checked' : ''}><span><span>${Z.ruby(`${v}{倍|ばい}`)}</span></span></label>`).join(''));
$('speed').onchange = e => { S.speed = +e.target.value; save(); };
for (const k of ['bgm', 'se']) { $(k).checked = S[k]; $(k).onchange = e => { S[k] = e.target.checked; setVol(); save(); }; }
$('vol').value = S.vol; $('vol').oninput = e => { S.vol = +e.target.value; setVol(); save(); };
addEventListener('keydown', e => { if (e.code === 'Space' && !quiz && !menuOpen && !/INPUT|SELECT|BUTTON|A/.test(e.target.tagName)) { e.preventDefault(); $(evWait ? 'evok' : 'play').click(); } });

// 文の「/」は改行してよい切れ目。言葉の途中で折れないように、切れ目ごとに1かたまりにする
const ph = s => s.split('/').map(x => `<i>${rb(x)}</i>`).join('');
function drawRules() {
  $('presets').innerHTML = PRESETS.map((p, i) => `<button data-i="${i}" aria-pressed="${JSON.stringify(p[1]) === JSON.stringify(S.rules)}"><b>${rb(p[0])}</b><span>${ph(p[2])}</span></button>`).join('');
  $('rules').innerHTML = RULES.map(([k, t, d, s, lv]) => { const r = S.rules[k]; return `<div class="ru ${r.on ? '' : 'off'}"><input type="checkbox" role="switch" class="sw" id="r-${k}" ${r.on ? 'checked' : ''}><label for="r-${k}">${ph(t)}</label><p>${ph(d)}</p>${s ? `<div class="sl" role="radiogroup" aria-labelledby="n-${k}"><span id="n-${k}">${rb(s)}</span>${lv.map((v, i) => `<label><input type="radio" aria-label="${lv.length}段の${i + 1}" name="v-${k}" value="${i}" ${v === r.v ? 'checked' : ''} ${r.on ? '' : 'disabled'}><span></span></label>`).join('')}</div>` : ''}</div>`; }).join('');
}
// タブレットの1画面に収まらないときだけ、ルール画面の中身を少し縮める(文字の大きさやSafariの上の帯の高さは、端末や設定でちがうため)
function fitRule() {
  const r = $('rule'), l = $('rl'); l.style.zoom = ''; l.style.removeProperty('--tap'); if (r.hidden || !matchMedia('(min-width:700px) and (max-aspect-ratio:1/1),(min-width:821px) and (min-aspect-ratio:1/1)').matches) return;
  for (let z = .98; r.scrollHeight > r.clientHeight + 1 && z >= .74; z -= .02) { l.style.zoom = z; l.style.setProperty('--tap', Math.ceil(44 / z) + 'px'); }
}
function applyRules() { sim.setRules(liveRules()); borderDirty = true; dirty = true; panel(); save(); $('presets').querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', JSON.stringify(PRESETS[i][1]) === JSON.stringify(S.rules))); }
$('presets').onclick = e => { const b = e.target.closest('button'); if (!b) return; S.rules = clone(PRESETS[b.dataset.i][1]); drawRules(); applyRules(); $('presets').children[b.dataset.i].focus(); };
$('rules').oninput = e => {
  const t = e.target, k = (t.name || t.id).slice(2), row = t.closest('.ru');
  if (t.type === 'radio') S.rules[k].v = RULES.find(r => r[0] === k)[4][t.value];
  else { S.rules[k].on = t.checked; row.classList.toggle('off', !t.checked); for (const x of row.querySelectorAll('[type=radio]')) x.disabled = !t.checked; }
  applyRules();
};
$('unit').value = S.unit; $('unit').onchange = e => { S.unit = e.target.value; if (S.unit === 'region') S.league = false; save(); stopSurvey(); $('oddsout').innerHTML = ''; reset(); };
$('seed').onchange = e => { const v = parseInt(e.target.value.normalize('NFKC'), 10); e.target.value = v > 0 ? v : 1; reset(); };
$('reseed').onclick = () => { newSeed(); reset(); };

/* まとめて対戦 */
let job = 0; function stopSurvey() { job++; $('survey').textContent = '調べる'; $('prog').hidden = true; }
$('survey').onclick = () => {
  if ($('survey').textContent === 'やめる') return stopSurvey();
  const id = ++job, N = +$('games').value, rules = clone(S.rules), unit = S.unit, league = S.league, T = sim.teams, col = color, win = T.map(() => 0), sum = T.map(() => 0), seed0 = Math.floor(Math.random() * 1e9); let done = 0, g = null;
  $('survey').textContent = 'やめる'; $('prog').hidden = false;
  const show = () => { $('prog').firstElementChild.style.width = done / N * 100 + '%'; $('prog').lastElementChild.textContent = `${done} / ${N}回`; if (!done) return; const o = T.map((_, i) => i).sort((a, b) => win[b] - win[a] || sum[a] - sum[b]), m = Math.max(1, win[o[0]]); $('oddsout').innerHTML = `<div class="od h"><span></span><i></i><span></span><span>優勝した割合</span><span>平均順位</span></div>` + o.map((t, i) => `<div class="od"><span>${i + 1}</span><i class="c" style="background:${css(col[t])}"></i><span>${esc(T[t].name)}</span><span style="display:flex;align-items:center;gap:8px"><u style="width:${win[t] / m * 60}%;background:${css(col[t])}"></u>${(win[t] / done * 100).toFixed(1)}%</span><span>${(sum[t] / done).toFixed(1)}位</span></div>`).join(''); };
  let shown = 0; const go = () => { if (id !== job) return; const t0 = performance.now(); while (performance.now() - t0 < 22 && done < N) { g ||= new Sim(M, { seed: seed0 + done, unit, rules, league }); for (let i = 0; i < 2000 && g.winner < 0; i++) g.step(); if (g.winner >= 0) { win[g.winner]++; sum[g.winner]++; for (const o of g.out) sum[o.team] += o.rank; g = null; done++; } }
    if (performance.now() - shown > 300 || done === N) { shown = performance.now(); show(); } if (done < N) setTimeout(go, 4); else { $('survey').textContent = '調べる'; $('prog').hidden = true; } }; go();
};

/* 地図の拡大・移動・名前の表示 */
const ptr = new Map(); let pinch = 0, moved = 0, tipT = 0;      // 指やペンで押した名前は3秒で消す
const at = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
function hitCell(x, y) { const s = scale(), wx = (x - view.x) / s, wy = (y - view.y) / s; let hit = -1; cx.save(); cx.setTransform(1, 0, 0, 1, 0, 0); for (let i = 0; i < shape.length; i++) { const b = shape[i].b; if (wx >= b[0] && wx <= b[2] && wy >= b[1] && wy <= b[3] && cx.isPointInPath(shape[i].p, wx, wy)) { hit = i; break; } } cx.restore(); return hit; }
function tip(x, y) { const hit = quiz && !quiz.done ? -1 : hitCell(x, y), t = $('tip'); if (hit < 0) { t.hidden = true; return; } const c = M.cells[hit], o = sim.owner[hit], h = sim.home[hit]; t.innerHTML = `<b>${esc(c[0])}</b>${esc(M.prefs[c[1]])}${o === h ? '' : `<br>いまは${name(o)}の領土`}`; t.hidden = false; t.style.left = clamp(x + 16, 4, view.w - t.offsetWidth - 4) + 'px'; t.style.top = clamp(y - t.offsetHeight - 10, 4, view.h - t.offsetHeight - 4) + 'px'; }
cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); ptr.set(e.pointerId, at(e)); moved = 0; if (!quiz) cam = null; pinch = 0; };
cv.onpointermove = e => { const p = at(e), q = ptr.get(e.pointerId); if (!q) { if (e.pointerType === 'mouse') tip(...p); return; } moved += Math.hypot(p[0] - q[0], p[1] - q[1]);
  if (ptr.size === 1) { if (moved > 4) { $('tip').hidden = true; if (view.k > 1) { cam = null; cv.classList.add('drag'); view.x += p[0] - q[0]; view.y += p[1] - q[1]; hold(); } else if (e.pointerType === 'touch') scrollBy(0, q[1] - p[1]); } ptr.set(e.pointerId, p); }
  else { ptr.set(e.pointerId, p); const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoomAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, d / pinch); pinch = d; } };
cv.onpointerup = cv.onpointercancel = e => { if (moved < (e.pointerType === 'mouse' ? 5 : 14) && e.type === 'pointerup') quiz?.mode === 'map' && !quiz.done ? tapMap(...at(e)) : (tip(...at(e)), clearTimeout(tipT), e.pointerType !== 'mouse' && (tipT = setTimeout(() => { $('tip').hidden = true; }, 3000))); ptr.delete(e.pointerId); pinch = 0; cv.classList.remove('drag'); };
cv.onpointerleave = e => { if (!ptr.size && e.pointerType === 'mouse') $('tip').hidden = true; };
cv.addEventListener('wheel', e => { e.preventDefault(); zoomAt(...at(e), Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0022))); }, { passive: false });
// 全画面: 使えるブラウザ(iPad・パソコン)だけボタンを出す。ホーム画面のアイコンから開いたときは、はじめから全画面なので出さない
const FS = document.documentElement, fsOn = () => !!(document.fullscreenElement || document.webkitFullscreenElement), fsAble = !!(FS.requestFullscreen || FS.webkitRequestFullscreen) && !navigator.standalone && !matchMedia('(display-mode:standalone),(display-mode:fullscreen)').matches;
function fsShow() { document.querySelectorAll('.fs').forEach(b => { b.hidden = !fsAble; b.innerHTML = Z.ruby(fsOn() ? '{全画面|ぜんがめん}をやめる' : '{全画面|ぜんがめん}'); }); }
document.addEventListener('click', e => { if (!e.target.closest('.fs')) return; const p = fsOn() ? (document.exitFullscreen || document.webkitExitFullscreen).call(document) : (FS.requestFullscreen || FS.webkitRequestFullscreen).call(FS); p?.catch?.(() => {}); });
for (const t of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(t, fsShow); fsShow();
$('zin').onclick = () => zoomAt(view.w / 2, view.h / 2, 1.7); $('zout').onclick = () => zoomAt(view.w / 2, view.h / 2, 1 / 1.7); $('zfit').onclick = () => { cam = null; home(); };

/* ---------- 県を選んで遊ぶ ---------- */
const CHARGE = 1700, GAIN = [4, 8, 12, 18], HELP = .3, LIVES = 3, GUARD = 800;      // ゲージ1問分の戦闘数(劣勢だと sim.js の pinch で最大3倍速) / 正解で取る市区町村の数(★1〜★4。劣勢や終盤は sim.js の gain で増える) / 正解の勢い / 復活できる回数 / 復活したあと守られる戦闘数。復活の広さは sim.js の reviveSize。tools/balance.mjs で調整
const rb = Z.ruby, mark = S.ruby; let menuOpen = false, backTo = null; document.body.classList.toggle('noruby', !mark);
function track(ev) {
  const g = Math.floor(P.gauge); P.gauge = Math.min(3, P.gauge + sim.pinch(S.me) / CHARGE); if (Math.floor(P.gauge) > g && sim.count[S.me]) play('charge');
  for (const [c, from, to] of ev.changes) if (from === S.me || to === S.me) P.log.push({ c, lost: from === S.me }); if (P.log.length > 40) P.log.splice(0, P.log.length - 40);
}
let meKey = ''; function showMe() {
  if (!P) return; const n = sim.count[S.me], g = Math.floor(P.gauge), alive = n > 0, wait = alive && waiting() && started, ok = alive && started && !quiz && g > 0 && sim.winner < 0 && !wait, gone = !alive && sim.winner < 0 && P.rev >= LIVES, x = started && sim.winner < 0 && P.gauge < 3 ? Math.round(sim.pinch(S.me) * 10) / 10 : 1, hot = x >= 1.2, safe = alive && sim.winner < 0 ? Math.ceil(Math.max(0, sim.guard[S.me] - sim.battles) / GUARD * 10) : 0, mo = alive ? mood(S.me) : -1, key = [n, g, ok, hot && x, safe, mo, gone, started, ended, wait && left(), S.me].join();
  [...$('gauge').children].forEach((e, i) => { e.firstChild.style.width = clamp(P.gauge - i, 0, 1) * 100 + '%'; }); if (key === meKey) return; meKey = key;
  $('gauge').setAttribute('aria-label', `ゲージ ${g}問分`); [...$('gauge').children].forEach((e, i) => e.classList.toggle('full', i < g)); $('mename').innerHTML = full(S.me); $('mename').previousElementSibling.style.background = css(color[S.me]);
  $('morale').hidden = !sim.rules.morale.on; $('mlabel').innerHTML = rb('{士気|しき}'); $('mword').innerHTML = mo < 0 ? '' : rb(MORALE[mo]); if (mo >= 0) gaugeMo($('mgauge'), mo); $('mgauge').hidden = mo < 0;
  $('me').classList.toggle('hot', hot); $('me').classList.toggle('wait', wait); $('me').classList.toggle('safe', safe > 0); $('me').style.setProperty('--safe', safe * 10 + '%'); $('pinch').innerHTML = wait ? rb(`あと${left()}つの{地方|ちほう}の{決着|けっちゃく}を{待|ま}っています`) : safe ? rb('{守|まも}られています！ {攻|せ}められにくいよ') : hot ? rb(`{劣勢|れっせい}！ ゲージが${x}{倍|ばい}の{速|はや}さでたまる`) : ''; $('mestat').innerHTML = rb(alive ? `${n}の{市区町村|しくちょうそん}` : '{脱落|だつらく}'); $('ask').disabled = !ok; $('ask').classList.toggle('ready', ok);
  $('ask').innerHTML = (t => t.split('/').map(x => `<span>${rb(x)}</span>`).join(''))(sim.winner >= 0 ? '{対戦|たいせん}がおわりました' : gone ? 'このあとは{見学|けんがく}です' : wait ? '{全国決戦|ぜんこくけっせん}を/{待|ま}っています' : !started ? '{対戦開始|たいせんかいし}をおしてね' : g ? `クイズにちょうせん/（あと${g}{問|もん}）` : 'ゲージをためています');
}
function spot() {                            // いま戦っている境目から、正解したら取る場所を選ぶ(問題の県とは別)
  const w = new Map(), lost = new Set(); for (const [, b] of sim.edgesOf(S.me)) w.set(b, .05); if (!w.size) return null;
  P.log.forEach((l, i) => { if (l.lost) { if (w.has(l.c)) { w.set(l.c, w.get(l.c) + i + 1); lost.add(l.c); } } else for (const e of sim.inc[l.c]) { const d = sim.ea[e] === l.c ? sim.eb[e] : sim.ea[e]; if (w.has(d)) w.set(d, w.get(d) + (i + 1) / 3); } });
  const by = new Map(); for (const [c, v] of w) { const p = M.cells[c][1]; if (!by.has(p)) by.set(p, { p, v: 0, cs: [] }); const g = by.get(p); g.v += v; g.cs.push([c, v]); }
  const last = P.prefs.at(-1), prev = P.prefs.at(-2), g = Z.weighted([...by.values()], g => Math.sqrt(g.v) * (g.p === last ? .08 : g.p === prev ? .4 : 1)), cell = Z.weighted(g.cs, x => x[1])[0];
  return { p: g.p, cell, guard: lost.has(cell) || sim.home[cell] === S.me };
}
function ask(it, o) {                        // o: {type, cell, guard}
  if (!quiz && tour?.e !== epoch) backTo = cam ? cam.to : { k: view.k, x: view.x, y: view.y };
  // far: 問題の県と、取る場所の県がちがう
  quiz = { ...Z.make(it, Z.formOf(it)), cell: -1, miss: -1, done: false, t: performance.now(), ...o, p: it.p }; quiz.far = quiz.cell >= 0 && it.p >= 0 && M.cells[quiz.cell][1] !== it.p; clearFx(); $('tip').hidden = true; setVol(); if (innerWidth <= 820) scrollTo(0, 0); play('quizIn'); sheet(); aim(); showMe();
}
$('ask').onclick = () => { if (!P || quiz || P.gauge < 1 || !sim.count[S.me] || sim.winner >= 0) return; audio(); const s = spot(); if (!s) return; P.gauge--; const it = nextQ(); P.prefs.push(s.p); P.keys.push(it.key); ask(it, { type: 'battle', ...s }); };
function askRevive() {
  if (P.rev >= LIVES) { showMe(); return; } const it = nextQ(); P.keys.push(it.key); ask(it, { type: 'revive' });
}
const nextQ = () => location.hostname === 'localhost' && location.hash === '#write' ? Z.byKey.get(Z.where(P.keys) + ':write') : Z.next({ hard: S.hard, grade: S.grade, avoid: P.keys, review: S.miss });      // 手元の確認用: localhost で #write を付けると、書く問題だけを出す

/* 漢字を書く問題: 大きな枠に1字ずつ書き、形だけで採点する(kaku.js)。3回まで書き直せる */
const TRY = 3, canWrite = () => !!(window.Kaku && window.KAKU), WHY = { none: 'まだ{書|か}いていないよ', lost: '{線|せん}がたりないみたい', spare: '{線|せん}が{多|おお}いみたい', far: '{形|かたち}がちがうみたい' };
const whyText = r => r.why === 'like' ? `「${r.who}」に{近|ちか}い{形|かたち}みたい` : WHY[r.why];
function drawPad(c, pad, model) {            // 書いた字を描く。model: お手本も重ねる(足りない線は赤)
  const g = c.getContext('2d'), w = c.width = c.height = Math.round((c.clientWidth || 80) * Math.min(2, devicePixelRatio || 1)), line = (S, col, t) => { g.lineCap = g.lineJoin = 'round'; g.lineWidth = w * t; S.forEach((s, i) => { g.strokeStyle = col(i); g.beginPath(); g.moveTo(s[0] * w, s[1] * w); for (let k = 2; k < s.length; k += 2) g.lineTo(s[k] * w, s[k + 1] * w); g.stroke(); }); };
  g.strokeStyle = '#d8cda9'; g.lineWidth = Math.max(1, w / 260); g.setLineDash([w / 50, w / 50]); g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, w); g.moveTo(0, w / 2); g.lineTo(w, w / 2); g.stroke(); g.setLineDash([]);
  if (model) line(Kaku.line(pad.ch), i => pad.r?.why === 'lost' && pad.r.bad.includes(i) ? '#e5533d99' : '#5aa9e677', .055); line(pad.S, () => '#1a1a1a', .024);
}
let penAt = -1e9;                            // ペンで書いた時刻。そのあと20秒は、画面に置いた手のひらを線にしないよう、指を受けつけない
function writer() {
  const q = quiz, A = q.pads ||= [...M.prefs[q.p]].map(ch => ({ ch, S: [], r: null })); q.at ??= 0; q.tries ??= 0;
  $('qa').className = 'pad'; $('qa').innerHTML = `<div class="chips">${A.map((_, i) => `<button data-c="${i}" aria-label="${i + 1}文字目"><canvas></canvas><b></b></button>`).join('')}</div><p class="why" role="status"></p><canvas id="qpad" aria-label="漢字を書く枠"></canvas><div class="tools"><button data-t="undo"><span>${rb('1{画|かく}もどす')}</span></button><button data-t="wipe"><span>${rb('{消|け}す')}</span></button><button data-t="go" class="main"></button></div><button id="qshow"><span>${rb('{紙|かみ}に{書|か}いて、{答|こた}えを{見|み}る')}</span></button>`;
  const c = $('qpad'), mini = [...$('qa').querySelectorAll('.chips button')], [undo, wipe, go] = $('qa').querySelectorAll('.tools button'); let now = null, id = -1, by = '';
  const empty = () => { for (let k = 1; k <= A.length; k++) { const i = (q.at + k) % A.length; if (!A[i].S.length) return i; } return -1; };
  const show = all => { const a = A[q.at]; drawPad(c, a); if (all) A.forEach((x, i) => { const m = mini[i]; drawPad(m.firstChild, x); m.className = (i === q.at ? 'on ' : '') + (x.r ? x.r.ok ? 'ok' : 'ng' : ''); m.lastChild.textContent = x.r ? x.r.ok ? '○' : '×' : ''; }); if (all) { $('qa').querySelector('.why').innerHTML = rb(a.r ? a.r.ok ? 'この{字|じ}は{正解|せいかい}！' : whyText(a.r) + `。あと${TRY - q.tries}{回|かい}` : `${q.at + 1}{文字目|もじめ}`); undo.disabled = wipe.disabled = !a.S.length; go.innerHTML = `<span>${rb(empty() >= 0 ? '{次|つぎ}の{字|じ}' : '{採点|さいてん}する')}</span>`; go.disabled = !a.S.length || A.every(x => x.r); } };
  const at = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
  c.onpointerdown = e => { e.preventDefault(); if (e.pointerType === 'pen') { penAt = performance.now(); if (now && by === 'touch') { A[q.at].S.pop(); now = null; } } else if (e.pointerType === 'touch' && performance.now() - penAt < 2e4) return; if (now || e.button) return; by = e.pointerType; try { c.setPointerCapture(e.pointerId); } catch { } id = e.pointerId; now = at(e); A[q.at].S.push(now); A[q.at].r = null; show(); };
  c.onpointermove = e => { if (!now || e.pointerId !== id) return; const L = e.getCoalescedEvents?.() || []; for (const x of L.length ? L : [e]) now.push(...at(x)); show(); };
  c.onpointerup = c.onpointercancel = e => { if (!now || e.pointerId !== id) return; if (Kaku.len(now) < .012) A[q.at].S.pop(); now = null; if (by === 'pen') penAt = performance.now(); show(true); };      // 押しただけの点は数えない
  q.pad = k => {
    const a = A[q.at]; if (k === 'undo') { a.S.pop(); a.r = null; } if (k === 'wipe') { a.S = []; a.r = null; }
    if (k === 'go') { const n = empty(); if (n >= 0) q.at = n; else { for (const x of A) x.r ||= Kaku.judge(x.ch, x.S); const bad = A.findIndex(x => !x.r.ok); if (bad < 0) return settle(true); q.tries++; if (q.tries >= TRY) return compare(); q.at = bad; play('wrong'); } }
    if (/^\d+$/.test(k)) q.at = +k; show(true);
  }; show(true);
}
const models = A => `<div class="models">${A.map(x => `<span class="${x.r?.ok ? 'ok' : 'ng'}"><canvas></canvas><b>${x.r ? x.r.ok ? '○' : '×' : ''}</b></span>`).join('')}</div>`, drawModels = A => $('qa').querySelectorAll('.models canvas').forEach((c, i) => drawPad(c, A[i], true));
function compare() {                         // 3回とも×: お手本を重ねて見せる。判定がおかしいときは自分で正解にできる
  const q = quiz; q.shown = true; $('qa').className = ''; $('qa').innerHTML = `<p class="kanji">${esc(M.prefs[q.p])}</p>${models(q.pads)}<p class="why">${rb([...new Set(q.pads.filter(x => !x.r.ok).map(x => whyText(x.r)))].join('。') + '。{青|あお}い{線|せん}がお{手本|てほん}だよ')}</p><button data-w="0" class="main">${rb('まちがえた')}</button><button data-w="1"><span>${rb('{正|ただ}しく{書|か}けていた')}</span></button>`; $('qpass').hidden = true; drawModels(q.pads); play('wrong');
}
const TITLE = { battle: ['{攻|せ}めるクイズ', '{守|まも}るクイズ'], revive: ['{復活|ふっかつ}クイズ'] };
function sheet() {
  const q = quiz, b = q.type === 'battle', own = b ? sim.owner[q.cell] : -1, town = b ? M.cells[q.cell][0] : '';
  $('quiz').hidden = false; $('quiz').className = (q.guard ? 'guard' : q.type) + (q.p < 0 ? ' free' : '');
  const goal = b ? rb(`{正解|せいかい}すると、${q.far ? 'いま{戦|たたか}っている{所|ところ}' : q.mode === 'map' || q.veil ? 'その{県|けん}の{土地|とち}' : '{白|しろ}い{丸|まる}のまわり'}を${sim.gain(S.me, GAIN[q.lv - 1])}か{所|しょ}まで${q.guard ? '{取|と}り{返|かえ}せる' : '{取|と}れる'}！${sim.gain(S.me, GAIN[q.lv - 1]) > GAIN[q.lv - 1] ? `（ふだんは${GAIN[q.lv - 1]}か{所|しょ}）` : ''}`) + (q.hide ? '' : `<br>${rb(q.far ? `ねらう{場所|ばしょ}は、いま${Z.pref(own)}の{領土|りょうど}` : `いまは${Z.pref(own)}の{領土|りょうど}`)}`) : rb(`{正解|せいかい}すると、${Z.pref(S.me)}が{復活|ふっかつ}！（あと${LIVES - P.rev}{回|かい}）`);      // 「正解すると…」は、問題と選択肢を先に読めるように下へ置く
  $('quiz').innerHTML = `<div class="qh"><h2>${rb(TITLE[q.type][q.guard ? 1 : 0])}</h2><span>${rb('{難|むずか}しさ')} <b aria-label="${q.lv}">${'★'.repeat(q.lv)}${'☆'.repeat(4 - q.lv)}</b></span></div>
    <p class="qq" id="qq" tabindex="-1">${rb(q.q)}</p>${q.chart ? `<p class="qnote">${rb('{下|した}の{数字|すうじ}は、1{年|ねん}の{平均気温|へいきんきおん}と{降水量|こうすいりょう}です。')}</p>` : ''}${q.table ? `<ol class="qtable">${q.table.map((t, i) => `<li><i>${i + 1}${rb('{位|い}')}</i><span>${rb(t)}</span></li>`).join('')}</ol>` : ''}${q.fig ? `<div class="qfig">${Z.sign(q.fig)}</div>` : ''}${q.hints ? `<ul class="qhint">${q.hints.map(t => `<li><span>${rb(t)}</span></li>`).join('')}</ul>` : ''}<div id="qa" class="${q.chart ? 'chart' : q.signs ? 'signs' : q.long ? 'long' : ''}">${q.mode === 'choice' ? q.opts.map((o, i) => `<button data-i="${i}"${q.chart || q.signs ? ` aria-label="${q.signs ? '地図記号' : '雨温図'} ${i + 1}"` : ''}><i>${i + 1}</i>${q.chart ? Z.chart(o.g) : q.signs ? `<span class="qfig">${Z.sign(o.sign)}</span><b>${rb(o.t)}</b>` : `<span>${q.long ? o.t.split(/(?<=、)/).map(t => `<u>${rb(t)}</u>`).join('') : rb(o.t)}</span>`}</button>`).join('') : q.mode === 'write' && !canWrite() ? `<button class="main" id="qshow"><span>${rb('{答|こた}えを{見|み}る')}</span></button>` : ''}</div>
    <button id="qpass">わからない</button><p class="qs goal">${goal}</p><div id="qr" role="status"></div><p class="qk"><i></i><span>${rb(q.mode === 'map' || q.veil ? '{白|しろ}い{線|せん}は、もともとの{県|けん}の{境目|さかいめ}' : '{金色|きんいろ}の{線|せん}は、もともとの{県|けん}の{境目|さかいめ}')}</span></p>`;
  $('quiz').classList.toggle('mapmode', q.mode === 'map'); $('quiz').classList.toggle('veil', !!q.veil); $('qa').onclick = e => { const t = e.target.closest('button'); if (!t || quiz.done) return; if (t.dataset.t || t.dataset.c) quiz.pad(t.dataset.t || t.dataset.c); else if (t.id === 'qshow') { quiz.pads = null; $('qa').className = ''; $('qa').innerHTML = `<p class="kanji">${esc(M.prefs[q.p])}</p><button data-w="1" class="main"><span>${rb('{書|か}けた')}</span></button><button data-w="0">${rb('まちがえた')}</button>`; $('qpass').hidden = true; } else if (t.dataset.w) settle(t.dataset.w === '1'); else { const o = q.opts[t.dataset.i]; q.pick = o; if (o.p !== undefined && (q.kind === 'name' || q.form === 1 && !o.ok)) q.miss = o.p; settle(!!o.ok); } };
  $('qpass').onclick = () => settle(false); if (q.mode === 'write' && canWrite()) writer(); $('quiz').scrollTop = 0; $('qq').focus({ preventScroll: true });
}
function tapMap(x, y) {
  let c = hitCell(x, y); if (c < 0) { let d = 26; const s = scale(); M.cells.forEach((m, i) => { const e = Math.hypot(m[2] * s + view.x - x, m[3] * s + view.y - y); if (e < d) { d = e; c = i; } }); } if (c < 0) return;
  const p = M.cells[c][1], ok = p === quiz.p || !!quiz.ans?.includes(p); if (!ok) quiz.miss = p; else if (p !== quiz.p) { if (quiz.all.includes(p)) quiz.p = p; else quiz.exp += quiz.also(p); } settle(ok);      // いくつもの県にまたがるものは、どの県をタップしても正解
}
function settle(ok) {
  const q = quiz; if (!q || q.done) return; q.done = true; q.ok = ok; Z.answer(q.key, ok, Date.now(), q.form || 0); let got = 0, msg = '';
  play(ok ? 'right' : 'wrong'); P.asked++; if (ok) P.right++;
  if (q.type === 'battle' && ok) { const low = sim.rules.morale.on && sim.morale[S.me] < .45, ev = sim.boost(S.me, q.cell, sim.gain(S.me, GAIN[q.lv - 1]), HELP); q.took = ev.changes.filter(c => c[2] === S.me).map(c => c[0]); got = q.took.length; handle(ev, performance.now(), false); msg = `${got}か{所|しょ}の{領土|りょうど}を{取|と}った！ ${low ? '{士気|しき}も{上|あ}がったよ' : 'いきおいもついたよ'}`; }
  else if (q.type === 'battle') msg = '{領土|りょうど}はへりません。' + (!S.miss ? '' : (Z.forms(Z.byKey.get(q.key)).length > 1 ? 'べつの{聞|き}き{方|かた}で' : 'あとで') + '、もう{一度|いちど}{出|で}るよ');
  if (q.type === 'revive') { P.rev++; if (ok) { const ev = sim.revive(S.me, sim.reviveSize(S.me), HELP * 1.5, GUARD); got = ev.changes.length; P.log = []; P.gauge = 3; handle(ev, performance.now(), false); msg = `${got}か{所|しょ}の{領土|りょうど}で{再|さい}スタート！ ゲージも{満|まん}タン！ しばらくは{攻|せ}められにくいよ`; } else msg = P.rev < LIVES ? 'もう1{問|もん}ちょうせんできます' : 'このあとは{見学|けんがく}です'; }
  if (q.mode === 'choice') [...$('qa').children].forEach((e, i) => { e.disabled = true; e.classList.toggle('yes', !!q.opts[i].ok); e.classList.toggle('no', q.pick === q.opts[i] && !q.opts[i].ok); }); else { const A = q.pads?.some(x => x.S.length) ? q.pads : null; $('qa').className = ''; $('qa').innerHTML = `<p class="kanji">${rb(Z.pref(q.p))}</p>${A ? models(A) : ''}`; if (A) drawModels(A); }
  $('qpass').hidden = true; $('quiz').querySelector('.qs').hidden = true; $('qr').className = ok ? 'ok' : 'ng'; const map = q.miss >= 0 && q.mode === 'map' ? `えらんだのは${Z.pref(q.miss)}。` : '';
  $('qr').innerHTML = `<b>${rb(ok ? '{正解|せいかい}！' : 'ざんねん')}</b><p>${rb(map + q.exp + (q.pick?.note || ''))}</p>${msg ? `<p class="gain">${rb(msg)}</p>` : ''}<button class="main" id="qnext">つづける</button>`;
  $('quiz').querySelector('.qk').innerHTML = `<i></i><span>${rb('{金色|きんいろ}の{線|せん}は、もともとの{県|けん}の{境目|さかいめ}')}</span>`; $('quiz').classList.remove('mapmode'); $('quiz').classList.add('done'); $('qnext').onclick = next; $('qnext').focus({ preventScroll: true }); $('qnext').scrollIntoView({ block: 'nearest' }); dirty = true; if (q.mode === 'map' || q.veil || tall.matches) aim(); keep();
}
function next() {
  const q = quiz; if (q.type === 'revive' && !q.ok && P.rev < LIVES) return askRevive();
  shut(); if (q.fin) finish(); else if (pre() && (q.zone !== undefined || q.type === 'revive' && !q.ok)) zoneShow(zoneOf(S.me)); else if (q.far && q.took?.length) showTook(q.took);
}
let tour = null; function showTook(cells) {     // 離れた県の問題に正解したとき、取った領土を見せてから元の地図へもどる
  const b = [1e9, 1e9, -1e9, -1e9], e = epoch, me = tour = { e }; for (const c of cells) { const x = shape[c].b; b[0] = Math.min(b[0], x[0]); b[1] = Math.min(b[1], x[1]); b[2] = Math.max(b[2], x[2]); b[3] = Math.max(b[3], x[3]); }
  const w = Math.max(b[2] - b[0], b[3] - b[1], M.w / 12), x = (b[0] + b[2]) / 2, y = (b[1] + b[3]) / 2, to = fit([x - w / 2, y - w / 2, x + w / 2, y + w / 2], .3); fly(to, 600); freeze = Math.max(freeze, performance.now() + 2700);
  for (const t of [650, 1150]) setTimeout(() => { if (tour === me && e === epoch && !quiz) { for (const i of cells) flashes.push({ i, t: performance.now() }); dirty = true; } }, t);
  setTimeout(() => { if (tour !== me || e !== epoch) return; tour = null; if (!quiz && (cam ? cam.to === to : Math.abs(view.k - to.k) < 1e-6)) fly(backTo?.k ? backTo : { k: 1, x: (view.w - M.w * view.base) / 2, y: (view.h - M.h * view.base) / 2 }); }, 1900);
}
function shut() { quiz = null; $('quiz').hidden = true; setVol(); fly(backTo?.k ? backTo : { k: 1, x: (view.w - M.w * view.base) / 2, y: (view.h - M.h * view.base) / 2 }); freeze = Math.max(freeze, performance.now() + 500); meKey = ''; panel(); (P && !$('ask').disabled ? $('ask') : $('play')).focus({ preventScroll: true }); }
addEventListener('keydown', e => { if (quiz && !menuOpen && !quiz.done && quiz.mode === 'choice' && /^[1-4]$/.test(e.key)) $('qa').children[e.key - 1]?.click(); });
function result() {
  const w = sim.winner === S.me, r = w ? 1 : sim.out.find(o => o.team === S.me)?.rank, o = sim.out.find(o => o.team === S.me), z = sim.league && zoneName(zoneOf(S.me)); return rb((w ? 'おめでとう！' : z ? r > ZONES.length ? `${Z.pref(S.me)}は${z}で${zoneRank(o)}{位|い}` : `${Z.pref(S.me)}は{全国|ぜんこく}${r}{位|い}（${z}の{勝者|しょうしゃ}）` : `${Z.pref(S.me)}は${r}{位|い}`) + (P.asked ? ` クイズは${P.asked}{問中|もんちゅう}${P.right}{問|もん}{正解|せいかい}` : ''));
}

/* クリアした(その県を選んで優勝した)都道府県。この端末のブラウザだけに保存。{ 県番号: { n: 回数, first: 初めてクリアした日時 } } */
const CLEAR = 'todofuken-clear'; let clears = {}; try { for (const [p, c] of Object.entries(JSON.parse(localStorage.getItem(CLEAR) || '{}'))) if (M.prefs[p] && c?.n > 0) clears[p] = { n: c.n, first: +c.first || 0 }; } catch { }
const saveClears = () => { try { localStorage.setItem(CLEAR, JSON.stringify(clears)); } catch { } }, cleared = () => Object.keys(clears).length;
function addClear(p) { const c = clears[p] ||= { n: 0, first: Date.now() }; c.n++; P.isNew = c.n === 1; saveClears(); if (!$('log').hidden) drawLog(); }

/* 学年と難しさ。対戦の途中でも変えられ、次の問題から効く。自分の県のパネルと県を選ぶ画面の2か所をそろえる */
const grades = f => Object.keys(GRADE).map(f).join('');
$('lv').innerHTML = `<select id="gsel" aria-label="問題の学年">${grades(g => `<option value="${g}">${g}年生</option>`)}</select>` + HARD.map((h, i) => `<label><input type="radio" name="lv" value="${i}"><span>${rb(h[0])}</span></label>`).join('');
function setHard(v) { S.hard = v; $('lv').querySelector(`input[value="${v}"]`).checked = true; save(); }
function setGrade(v) { S.grade = v; $('gsel').value = v; save(); }

/* 最初の画面 */
function setMode(m) { mode = m; document.body.classList.toggle('play', playing()); $('me').hidden = !playing(); if (playing() && S.speed > 10) { S.speed = 3; $('speed').querySelector('[value="3"]').checked = true; } meKey = ''; reset(); }
// たまに使うもの(記録(自動では勝率)・ルール・遊び方・音・ふりがな・間違った問題の出し方・最初から・出典)を「メニュー」にまとめる。どれも地図の上に重ねたカードで開き、左上で1つ前へ、右上で元の画面(対戦や優勝画面)へ戻る。
// 中身の本物(#sound・#src・#log・#rule・#odds)は、開くときに #menu へ移し、閉じるときに元の場所へ戻す
const PAGE = { log: '{記録|きろく}', rule: 'ルール', odds: '勝率を調べる', mode: '{都道府県|とどうふけん}バトルロワイヤル', new: 'はじめから', pref: '{自分|じぶん}の{県|けん}を{選|えら}ぶ' }, CHANGE = '{遊|あそ}び{方|かた}を{変|か}える', LEAVE = '{元|もと}の{画面|がめん}に{戻|もど}る', SET = 'ルール{設定|せってい}'; let page = [];
const FORM = [['{全国|ぜんこく}いっせい', '47{都道府県|とどうふけん}が、/いっせいに{戦|たたか}います。'], ['{地方別決戦|ちほうべつけっせん}', '{地方|ちほう}の{中|なか}で{勝者|しょうしゃ}を{決|き}めてから、/{勝者|しょうしゃ}どうしで{全国決戦|ぜんこくけっせん}をします。']];      // 対戦の進め方(遊ぶモード・自動で見るモードの両方に効く)
function stow() {
  const m = $('menu'); if (m.contains($('sound'))) { $('more').before($('sound')); $('panel').append($('src')); }
  for (const k of ['log', 'rule', 'odds']) if (m.contains($(k))) { $(k).hidden = true; $('pages').append($(k)); }
}
const behind = on => { $('stage').inert = on; $('panel').inert = on || evWait; };      // メニューの間は、後ろのボタンに指もキーも届かないようにする
function closeMenu() { stow(); menuOpen = false; document.body.classList.remove('top'); $('menu').hidden = true; behind(false); }
const exit = () => { closeMenu(); ($('cover').classList.contains('win') ? $('w1') : $('more')).focus({ preventScroll: true }); };
const toggle = (id, t, on) => `<div class="row"><label for="${id}">${rb(t)}</label><input type="checkbox" role="switch" class="sw" id="${id}" ${on ? 'checked' : ''}></div>`;      // メニューのON/OFF
function moreMenu(from) {
  menu('more'); const m = $('menu'), first = playing() ? 'log' : 'odds'; $('msnd').append($('sound')); m.querySelector('.box').append($('src'));
  $('sruby').onchange = e => { S.ruby = e.target.checked; document.body.classList.toggle('noruby', !S.ruby); save(); }; if ($('smiss')) $('smiss').onchange = e => { S.miss = e.target.checked; save(); };
  $('mlog').onclick = () => menu(first, true); $('mrule').onclick = () => menu('rule', true); $('mhow').onclick = () => menu('mode', true); $('magain').onclick = () => { closeMenu(); $('again').click(); }; $('magain').disabled = !started;
  $({ log: 'mlog', odds: 'mlog', rule: 'mrule', mode: 'mhow' }[from] || 'mback').focus({ preventScroll: true });
}
$('more').onclick = () => moreMenu(); addEventListener('keydown', e => { if (e.key === 'Escape' && menuOpen) ($('pback') || $('pclose') || $('mback') || $('mmode'))?.click(); });
// k: 開く画面、via: メニューからたどって来たか(来たときは「1つ前へ」を出す)。'top' は最初の画面から開いたルール設定(閉じると最初の画面に戻る)
// 最初の画面: mode(つづきから・はじめから・ルール設定)→ new(進め方と、遊ぶ・自動)→ pref(県を選ぶ)
function menu(k, via = false) {
  const top = via === 'top'; if (top) via = false; document.body.classList.toggle('top', top);
  stow(); menuOpen = true; page = [k, via]; behind(true); const m = $('menu'), own = ['log', 'rule', 'odds'].includes(k), bar = own || via, title = k === 'mode' && via ? CHANGE : top ? SET : PAGE[k]; m.hidden = false; m.className = (k === 'new' ? 'mode' : k) + (bar ? ' card page' : ['more', 'again', 'final'].includes(k) ? ' card' : ''); m.setAttribute('aria-label', k === 'more' ? 'メニュー' : k === 'again' ? '最初からやり直す' : k === 'final' ? '全国決戦' : Z.plain(title));
  const back = started && !bar ? `<button id="mback">${rb(LEAVE)}</button>` : '', d = P && started && !P.over ? null : kepts(), box = x => { m.innerHTML = `<div class="box">${bar ? `<div class="mbar">${via ? `<button id="pback">${k === 'pref' ? rb('{遊|あそ}び{方|かた}') : 'メニュー'}</button>` : ''}<h2>${rb(title)}</h2><button id="pclose">${rb(LEAVE)}</button></div>` : title ? `<h2>${rb(title).replace('バトルロワイヤル', '<b>$&</b>')}</h2>` : ''}${bar && !own ? `<div class="mbody">${x}</div>` : x}</div>`; if (bar) { $('pclose').onclick = top ? () => { menu('mode'); $('mset0').focus(); } : exit; if (via) $('pback').onclick = () => k === 'pref' ? menu('mode', true) : moreMenu(k); } };
  if (own) { box(''); m.firstElementChild.append($(k)); $(k).hidden = false; $(k).scrollTop = 0; if (k === 'log') { if (logPref < 0) logPref = S.me; drawLog(); } if (k === 'rule') fitRule(); $(via ? 'pback' : 'pclose').focus({ preventScroll: true }); return; }
  const info = d ? ph(`${Z.pref(d.me)}${d.n ? `（${d.n}の{市区町村|しくちょうそん}）` : ''}　/${d.league ? '{地方別決戦|ちほうべつけっせん}　/' : ''}{残|のこ}り${d.alive}{都道府県|とどうふけん}`) : '', cont = `<button id="mcont" class="main"><b>つづきから</b><span>${info}</span></button>`;
  if (k === 'mode' && !via) {                 // 最初の画面。ボタンは3つだけ
    const set = PRESETS.find(p => JSON.stringify(p[1]) === JSON.stringify(S.rules)); box(`<div class="three">${d ? cont : `<button id="mcont" disabled><b>つづきから</b><span>${rb('{途中|とちゅう}の{対戦|たいせん}はありません')}</span></button>`}<button id="mnew" ${d ? '' : 'class="main"'}><b>はじめから</b><span>${rb('{新|あたら}しい{対戦|たいせん}をする')}</span></button><button id="mset0"><b>${rb(SET)}</b><span>${rb(`いまのルール：${set ? set[0] : '{自分|じぶん}で{変|か}えたルール'}`)}</span></button></div>`);
    $('mcont').onclick = resume; $('mnew').onclick = () => menu('new'); $('mset0').onclick = () => menu('rule', 'top'); (d ? $('mcont') : $('mnew')).focus();
  }
  else if (k === 'mode' || k === 'new') { box(`${via && d ? cont : ''}<fieldset class="fm" aria-label="対戦の進め方">${FORM.map(([t], i) => `<label><input type="radio" name="fm" value="${i}" ${!!i === S.league ? 'checked' : ''}><span><span>${rb(t)}</span></span></label>`).join('')}<p id="fnote">${ph(FORM[+S.league][1])}</p></fieldset><div class="two"><button id="mplay"><b>${rb('{県|けん}を{選|えら}んで{遊|あそ}ぶ')}</b><span>${rb('クイズに{答|こた}えて、{自分|じぶん}の{県|けん}を{勝|か}たせよう')}</span></button><button id="mauto"><b>${rb('{自動|じどう}で{見|み}る')}</b><span>${rb('47{都道府県|とどうふけん}の{戦|たたか}いをながめる')}</span></button></div><div class="mf">${k === 'new' ? `<button id="mmode">${rb('{戻|もど}る')}</button>` : back}<button class="fs" hidden></button></div>`); fsShow(); m.querySelector('.fm').onchange = e => { S.league = e.target.value === '1'; $('fnote').innerHTML = ph(FORM[+S.league][1]); if (S.league) $('unit').value = S.unit = 'pref'; save(); stopSurvey(); $('oddsout').innerHTML = ''; if (!started) reset(); }; $('mplay').onclick = () => menu('pref', via); $('mauto').onclick = () => { closeMenu(); setMode('auto'); }; if (k === 'new') $('mmode').onclick = () => { menu('mode'); $('mnew').focus(); }; if ($('mcont')) $('mcont').onclick = resume; ($('mcont') || $('mplay')).focus(); }
  else if (k === 'more') m.innerHTML = `<div class="box"><h2>メニュー</h2><div class="mi"><button id="mlog">${playing() ? rb('{記録|きろく}') : '勝率を調べる'}</button><button id="mrule">ルール</button><button id="mhow">${rb(CHANGE)}</button></div><div id="mset"><div id="msnd"></div>${toggle('sruby', 'ふりがな', S.ruby)}${playing() ? toggle('smiss', '{間違|まちが}った{問題|もんだい}を{出|で}やすくする', S.miss) : ''}</div><div class="mf"><button id="mback" class="main">${rb(LEAVE)}</button><button id="magain" class="danger">${rb('{最初|さいしょ}からやり{直|なお}す')}</button></div></div>`;
  else if (k === 'again') { m.innerHTML = `<div class="box"><h2>${rb('{最初|さいしょ}からやり{直|なお}す？')}</h2><p>${rb('いまの{対戦|たいせん}は{消|き}えて、{元|もと}に{戻|もど}せません。')}</p><div class="mf"><button id="mback" class="main">${rb('{対戦|たいせん}をつづける')}</button><button id="mredo" class="danger">${rb('{最初|さいしょ}からやり{直|なお}す')}</button></div></div>`; $('mredo').onclick = () => { closeMenu(); restart(); $('play').focus({ preventScroll: true }); }; $('mback').focus(); }
  else if (k === 'final') {                  // 遊ぶモード: 地方の勝者がそろったら、ボタンを押すまで全国決戦を始めない
    const inn = sim.count[S.me] > 0; m.innerHTML = `<div class="box"><h2>${rb('{全国決戦|ぜんこくけっせん}')}</h2><p>${ph(inn ? `${Z.pref(S.me)}は${zoneName(zoneOf(S.me))}の{勝者|しょうしゃ}！/{次|つぎ}は、ほかの{地方|ちほう}の{勝者|しょうしゃ}と{戦|たたか}います` : '{地方|ちほう}の{勝者|しょうしゃ}がそろいました')}</p>${champs()}<div class="mf"><button id="fgo" class="main">${rb(inn ? '{全国決戦|ぜんこくけっせん}を{始|はじ}める' : '{全国決戦|ぜんこくけっせん}を{見|み}る')}</button></div></div>`;
    $('fgo').onclick = () => { closeMenu(); start(); bannerShow(rb('{全国決戦|ぜんこくけっせん}')); play('opening'); freeze = Math.max(freeze, performance.now() + 1200); $('play').focus({ preventScroll: true }); }; $('fgo').focus(); return;
  }
  else { const col = palette(new Sim(M, {})), ST = ['', '', '<em>★</em>', '']; box(`<fieldset class="hard" aria-label="問題の学年と難しさ"><div class="gr"><b>${rb('{問題|もんだい}の{学年|がくねん}')}</b>${grades(g => `<label><input type="radio" name="grade" value="${g}" ${+g === S.grade ? 'checked' : ''}><span>${rb(g + '{年|ねん}')}</span></label>`)}<small id="gnote">${rb(GRADE[S.grade])}</small></div>${HARD.map((h, i) => `<label><input type="radio" name="hard" value="${i}" ${i === S.hard ? 'checked' : ''}><span><b>${rb(h[0])}</b><small>${rb(h[1])}</small></span></label>`).join('')}</fieldset><div class="prefs">${(S.league ? ZONES : window.BattleSim.REGIONS).map((r, i) => `<div><h3>${rb((S.league ? ZN : window.QUIZ.regions)[i])}</h3><p>${r.prefs.map(p => `<button data-p="${p}" ${p === S.me ? 'aria-current="true"' : ''}><i class="c" style="background:${css(col[p])}"></i><span>${rb(Z.pref(p))}</span>${ST[Z.state(p)]}${clears[p] ? '<em class="cr" aria-label="クリアずみ">♛</em>' : ''}</button>`).join('')}</p></div>`).join('')}</div><div class="mf">${via ? '' : `<button id="mmode">${rb('{戻|もど}る')}</button>`}<span>${rb('★は{覚|おぼ}えた{県|けん}、♛はクリアした{県|けん}')}</span></div>`); if (!via) $('mmode').onclick = () => menu('new'); m.querySelector('.hard').onchange = e => { if (e.target.name === 'grade') { setGrade(+e.target.value); $('gnote').innerHTML = rb(GRADE[S.grade]); } else setHard(+e.target.value); }; m.querySelector('.prefs').onclick = e => { const b = e.target.closest('button'); if (!b) return; S.me = +b.dataset.p; save(); closeMenu(); newSeed(); setMode('play'); $('play').focus(); }; (m.querySelector('[aria-current]') || m.querySelector('.prefs button')).focus(); }
  if ($('mback')) $('mback').onclick = exit;
}
$('mode').onclick = () => menu('mode');
addEventListener('touchstart', () => { }, { passive: true });      // iPad の Safari は、これがないと押したときの見た目(:active)が変わらない

/* 記録 */
const LC = ['#31475a', '#5aa9e6', '#3ddc84', '#ff7a5c'], LN = ['まだ', '{練習中|れんしゅうちゅう}', '{覚|おぼ}えた', '{苦手|にがて}']; let logPref = -1, sure = false;
function paintMap(c, col) {                   // 都道府県ごとに色を塗った小さな地図
  const w = c.clientWidth, d = Math.min(2, devicePixelRatio || 1); if (!w) return null; c.width = w * d; c.height = w * M.h / M.w * d; const g = c.getContext('2d'), s = c.width / M.w; g.setTransform(s, 0, 0, s, 0, 0); const fill = (x, i) => { g.fillStyle = g.strokeStyle = col(M.cells[i][1]); g.lineWidth = 1 / s; g.fill(x.p); g.stroke(x.p); }; shape.forEach(fill); g.strokeStyle = '#050e18'; g.lineWidth = 1.6 * d / s; g.stroke(prefLines); shape.forEach((x, i) => { if (M.cells[i][5]) fill(x, i); }); g.strokeStyle = '#3f6580'; g.lineWidth = d / s; g.strokeRect(...M.inset);      // 枠の中の小さな島は、県境の線に埋もれるので塗り直す
  return [g, s, d];
}
const TABS = [['clear', 'クリア'], ['known', '{覚|おぼ}えた{県|けん}'], ['miss', '{間違|まちが}い'], ['rate', '{正答率|せいとうりつ}']]; let logTab = 'clear';      // 記録は4つのタブに分け、開いているタブだけを描く
$('ltabs').innerHTML = TABS.map(([k, t]) => `<button role="tab" id="lt-${k}" aria-controls="lp-${k}" data-k="${k}">${rb(t)}</button>`).join('');
function showTab(k) { logTab = k; for (const [x] of TABS) { const b = $('lt-' + x); b.setAttribute('aria-selected', x === k); b.tabIndex = x === k ? 0 : -1; $('lp-' + x).hidden = x !== k; } $('log').scrollTop = 0; if (!$('log').hidden) drawLog(); }
$('ltabs').onclick = e => { const b = e.target.closest('button'); if (b) showTab(b.dataset.k); };
$('ltabs').onkeydown = e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { showTab(TABS[(TABS.findIndex(t => t[0] === logTab) + d + TABS.length) % TABS.length][0]); $('lt-' + logTab).focus(); } };
const DRAW = {
  clear() {
    const C = Object.keys(clears).map(Number).sort((a, b) => a - b), day = t => t ? new Date(t).toLocaleDateString('ja-JP') : ''; paintMap($('cmap'), p => clears[p] ? '#ffd34d' : LC[0]);
    $('ctop').innerHTML = `${rb('クリアした{県|けん}')} <b>${C.length}</b> / 47${C.length === 47 ? rb('　{全国制覇|ぜんこくせいは}！') : ''}`; $('clist').className = C.length > 10 ? 'many' : '';
    $('clist').innerHTML = C.length ? C.map(p => `<li><b>♛ ${esc(M.prefs[p])}</b><small>${clears[p].n}回${clears[p].first ? `（初めて ${day(clears[p].first)}）` : ''}</small></li>`).join('') : `<li>${rb('まだありません。{県|けん}を{選|えら}んで{優勝|ゆうしょう}すると、ここに{残|のこ}ります')}</li>`;
  },
  known() {
    const st = M.prefs.map((_, p) => Z.state(p)), k = paintMap($('lmap'), p => LC[st[p]]); if (k && logPref >= 0) { const [g, s, d] = k; g.strokeStyle = '#fff'; g.lineWidth = 3 * d / s; g.stroke(prefArcs[logPref]); }
    $('ktop').innerHTML = `${rb('{覚|おぼ}えた{県|けん}')} <b>${st.filter(x => x === 2).length}</b> / 47`; $('lkey').innerHTML = LN.map((t, i) => `<span><i class="c" style="background:${LC[i]}"></i><span>${rb(t)} ${st.filter(x => x === i).length}</span></span>`).join('');
    const done = logPref < 0 ? [] : Z.items[logPref].map(i => [i, Z.rec(i.key)]).filter(x => x[1]).sort((a, b) => a[1].last - b[1].last);      // 答えたことのある問題。間違ったままのものを先に
    $('lpref').innerHTML = logPref < 0 ? '' : `<h3>${rb(`${Z.pref(logPref)}（${LN[st[logPref]]}）`)}</h3>${done.length ? `<ul>${done.map(([i, r]) => `<li class="${r.last ? 'ok' : 'ng'}"><span>${esc(Z.label(i))}</span><small>${r.n}問中${r.ok}問</small></li>`).join('')}</ul>` : ''}<p>${rb(`まだ{出|で}ていない{問題|もんだい} ${Z.items[logPref].length - done.length}{問|もん}`)}</p>`;
    $('lnote').innerHTML = rb('{地図|ちず}の{県|けん}を{押|お}すと、その{県|けん}の{記録|きろく}が{出|で}ます。「{覚|おぼ}えた」は、{日|ひ}をあけて2{回|かい}{以上|いじょう}{正解|せいかい}した{問題|もんだい}が4{問|もん}{以上|いじょう}あり、{間違|まちが}ったままの{問題|もんだい}がない{県|けん}です。');
  },
  miss() {
    const L = Z.log.items, W = Object.keys(L).filter(k => Z.byKey.has(k) && !L[k].last).map(k => [Z.byKey.get(k), L[k]]).sort((a, b) => b[1].n - b[1].ok - a[1].n + a[1].ok), max = innerWidth >= 700 && innerHeight > innerWidth ? 30 : 20;
    $('lwn').innerHTML = `<b>${W.length}</b> ${rb('{問|もん}')}${W.length > max ? rb(`（{多|おお}く{間違|まちが}えた{順|じゅん}に${max}{問|もん}）`) : ''}`;
    $('lweak').innerHTML = W.length ? W.slice(0, max).map(([i, r]) => `<li><span>${i.p < 0 ? '' : `<b>${esc(M.prefs[i.p])}</b> `}${esc(Z.label(i))}</span><small>${r.n}問中${r.ok}問</small></li>`).join('') : `<li>${rb('{間違|まちが}ったままの{問題|もんだい}はありません')}</li>`;
    $('lmiss').innerHTML = rb(`{正解|せいかい}すると、ここから{消|き}えます。${S.miss ? 'これからの{対戦|たいせん}で{出|で}やすくなっています。' : ''}メニューの「{間違|まちが}った{問題|もんだい}を{出|で}やすくする」で{変|か}えられます。`);
  },
  rate() {      // 種類は、選んだ学年の範囲と、答えたことのあるものを出す
    const L = Z.log, today = L.days[Z.dayKey(Date.now())] || { n: 0, ok: 0 }, all = Object.values(L.days).reduce((a, d) => [a[0] + d.n, a[1] + d.ok], [0, 0]), pc = (a, b) => b ? Math.round(a / b * 100) + '%' : 'まだ', K = {}, has = new Set([...Z.byKey.values()].filter(i => i.g === S.grade).map(i => i.kind));
    for (const k in L.items) { const it = Z.byKey.get(k); if (it) { const o = K[it.kind] ||= [0, 0]; o[0] += L.items[k].ok; o[1] += L.items[k].n; } }
    $('logtop').innerHTML = [['{今日|きょう}', today.ok, today.n], ['これまで', all[1], all[0]]].map(([t, a, b]) => `<p class="ln">${rb(t)} <b>${pc(a, b)}</b>${b ? rb(`（${b}{問|もん}）`) : ''}</p>`).join('');
    $('lkind').innerHTML = Object.entries(Z.KINDS).filter(([k]) => K[k] || has.has(k)).map(([k, [t]]) => `<div class="od"><span>${t}</span><span class="lb"><u style="width:calc((100% - 52px) * ${K[k] ? K[k][0] / K[k][1] : 0})"></u>${K[k] ? pc(...K[k]) : 'まだ'}</span><span>${K[k] ? K[k][1] + '問' : ''}</span></div>`).join('');
    $('lend').firstElementChild.innerHTML = rb('{記録|きろく}はこのブラウザの{中|なか}だけに{残|のこ}ります。{消|け}すと、4つのタブの{記録|きろく}が{全部|ぜんぶ}{消|き}えます。');
  },
}, drawLog = () => DRAW[logTab]();
$('lmap').onclick = e => { const r = $('lmap').getBoundingClientRect(), x = (e.clientX - r.left) / r.width * M.w, y = (e.clientY - r.top) / r.height * M.h; cx.save(); cx.setTransform(1, 0, 0, 1, 0, 0); const i = shape.findIndex(s => cx.isPointInPath(s.p, x, y)); cx.restore(); logPref = i < 0 ? -1 : M.cells[i][1]; drawLog(); };
$('lv').onchange = e => (e.target.id === 'gsel' ? setGrade : setHard)(+e.target.value); setHard(S.hard); setGrade(S.grade); showTab(logTab);
$('lclear').onclick = () => { if (!sure) { sure = true; $('lclear').textContent = '本当に全部消す（元に戻せません）'; setTimeout(() => { sure = false; $('lclear').textContent = '記録を消す'; }, 4000); return; } Z.clear(); clears = {}; saveClears(); sure = false; $('lclear').textContent = '記録を消す'; drawLog(); };
{ const o = new ResizeObserver(() => { if (!$('log').hidden) drawLog(); }); o.observe($('lmap')); o.observe($('cmap')); }

newSeed(); drawRules(); setMode('auto'); resize(); menu('mode');
new ResizeObserver(() => { resize(); }).observe($('stage')); new ResizeObserver(fitRank).observe($('war')); new ResizeObserver(fitRule).observe($('rule')); document.fonts?.ready.then(fitRule); addEventListener('resize', () => { buildRank(); outKey = ''; panel(); fitRank(); });
document.fonts?.load('20px MPBlack', '東京').then(() => { dirty = true; }); document.fonts?.load('20px Reggae', '優勝');
addEventListener('visibilitychange', () => { if (snd) document.hidden ? snd.c.suspend() : snd.c.resume(); });
requestAnimationFrame(frame);
window.__battle = { get sim() { return sim; }, get snd() { return snd; }, get quiz() { return quiz; }, get P() { return P; }, get view() { return view; }, ask, info };
}
