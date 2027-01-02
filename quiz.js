// クイズの出題と学習記録(画面に依存しない)。元データは quiz-data.js(基本)、quiz-more.js(地形・工業・旧国名・理由)、quiz-prod.js(農産物の統計)、quiz-clim.js(雨温図)、quiz-plus.js(追加分と学年別の問題。原稿は tools/)、quiz-stat.js(面積・人口・新幹線)。
(function (root) {
  const D = root.QUIZ, M = root.MAP, REG = root.BattleSim.REGIONS, KEY = 'todofuken-study', DAY = 864e5, WAIT = [1, 3, 7, 14, 30];
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const ruby = s => esc(s).replace(/\{([^|}]+)\|([^}]+)\}/g, '<ruby>$1<rt>$2</rt></ruby>').replace(/&lt;(\/?)em&gt;/g, '<$1em>'), plain = s => s.replace(/\{([^|}]+)\|[^}]+\}/g, '$1');
  const pref = p => `{${M.prefs[p]}|${D.yomi[p]}}`, regionOf = []; REG.forEach((r, i) => r.prefs.forEach(p => regionOf[p] = i));
  const region = i => D.regions[i] + (i ? '{地方|ちほう}' : '');
  const near = M.prefs.map(() => new Set()); for (const e of [...M.land, ...M.sea]) { const a = M.cells[e[0]][1], b = M.cells[e[1]][1]; if (a !== b) { near[a].add(b); near[b].add(a); } }
  const rnd = n => Math.floor(Math.random() * n), pick = a => a[rnd(a.length)], shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1);[a[i], a[j]] = [a[j], a[i]]; } return a; };
  const weighted = (a, w) => { const ws = a.map(w), sum = ws.reduce((x, y) => x + y, 0); let r = Math.random() * sum; for (let i = 0; i < a.length; i++) if ((r -= ws[i]) <= 0) return a[i]; return a[a.length - 1]; };

  /* ---------- 問題の種類と難しさ(★1・2=ふつう、★3=むずかしい、★4=最難関) ---------- */
  const KINDS = { name: ['場所と県名', 1], region: ['地方', 1], cap: ['県庁所在地', 2], find: ['地図で探す', 2], fact: ['名所・工芸品・特色', 2], write: ['漢字で書く', 2], border: ['となりの県', 3], geo: ['山地・川・平野・海', 3], ind: ['工業', 3], old: ['昔の国名', 3], prod: ['農産物の順位', 3], rail: ['新幹線', 3], size: ['面積・人口', 3], town: ['市', 3], fest: ['祭り・行事', 3], man: ['歴史の人物', 4], lead: ['全国1位の県', 4], table: ['順位表を読む', 4], clim: ['雨温図', 4], hint: ['ヒントから当てる', 4], why: ['理由・しくみを考える', 4],
    map: ['地図の見方', 2], life: ['地形・気候・くらし', 2], farm: ['農業と森林', 2], fish: ['水産業', 2], power: ['資源と電力', 2], fac: ['工業のしくみ', 2], env: ['公害と環境', 2], trade: ['貿易・交通・情報', 2], isle: ['国土と人口', 2], hist: ['歴史（昭和の戦争まで）', 2], now: ['今につながる歴史', 2], gov: ['政治と憲法', 2], tax: ['くらしと財政', 2], world: ['世界と日本', 2] };       // この行は県に結びつかない問題(D.more)。★は1題ずつ決めてある
  const TIMES = { fact: 1.5, geo: 3, why: 3, prod: 3, fest: .7, clim: 1.5, lead: 1.5, table: 2, ind: 2, old: .7, man: 1.5, town: 1.5, map: 1.2, life: 2, farm: 2, fish: 2, power: 2, fac: 2.5, env: 2, trade: 2, isle: 2.5, hist: 7, now: 3, gov: 4, tax: 2, world: 3 };      // 同じ学年・難しさの中での出やすさ(書いていない種類は1)。入試によく出る種類を多めに
  // 入試にあまり出ない問題は出さない。番号は学習記録の鍵なので、元データからは消さずに、ここで「県番号:番号,番号」を外す
  const list = s => new Set(s.split(' ').flatMap(x => { const [p, n] = x.split(':'); return n.split(',').map(i => p + ':' + i); }));
  const OFF = {
    fact: list('0:3 1:3,4 2:3,4 3:4,5 4:3,4,5 5:3,5 6:3 7:5,6 9:1,3,5 10:0,2,4 11:3 12:3,4,6,7 13:3,4,7,8 14:3,4 15:3,4 16:7 17:3,4,6,7 18:2,4,5,6 19:4 20:3,5,6 21:3 22:4,5,6,7 23:2,4,5,6 24:3,4,7,8 25:8 26:3,4,6,7 27:4,5,6,7,9 28:3,4,8 29:3,4,6 30:3,4,5 31:3,4,5,6,7 32:3,4,5 33:4,5,6 34:3,4,6,9 35:3,4,5,7 36:4,6 37:4,5,6 38:3,5 39:4,5 40:4,5 41:2,3,7 42:2,3,4,6,7 43:4,5,6,7 44:2,3,4,6,7 45:3,5 46:4,5,6,7,9'),
    town: list('1:1 2:1 4:1 12:0,1 16:1 18:1 29:1 30:1 31:1 35:1 38:0,1 40:1 43:0 44:1 45:1,2'),
    ind: list('2:1 4:0 6:0 10:2 18:0 24:0 25:1 27:1 28:0 29:0 30:1 31:0 32:2 35:0 38:0 39:3 40:0 44:1 45:1 46:1')
  }, ON = {
    fest: list('0:0 1:0 2:0 3:0 4:0,1 5:0 6:0 10:0 12:1 15:0 19:0 20:0,2 25:0,1,2 26:0,1 28:1 35:0 38:0 39:0,1 40:0 46:0'),
    man: list('2:2,3 3:0,1 5:0 6:0 7:0 8:0 10:0 11:0 12:0,1,2,3 13:1 14:0,2 18:0 19:0 20:0 21:0,1 22:0,1,2 23:0,1 24:0,1,2 25:0,1 26:0,1,2 28:0 29:0 31:0 32:0,1,2,3 33:0 34:0,1,2,3 36:0,1 37:0 38:0,1,3 40:0,2 42:0 43:0 44:0 45:0,1,2 46:0')
  }, geoOff = new Set([79, 81, 82, 83, 84, 85, 86, 88, 89, 90, 91, 92, 93, 94, 98, 99, 104, 105, 106, 110, 111, 112, 114, 115, 117, 118, 119, 120, 122, 123, 124, 126, 127, 128, 129, 130, 131, 132, 133, 137, 139, 146, 147, 150, 151, 153, 155, 156, 157, 159, 160, 161, 162, 163, 164, 166, 167, 168, 169, 171, 177, 179, 180, 181, 184, 185, 187, 188, 190, 191, 192, 197, 198, 199, 201, 202, 207, 209, 210, 215, 217, 220, 222, 223, 225, 228, 229, 232].map(i => D.geo[i])), prodOff = D.prod[15];      // 学年別の範囲を決めたときの番号。D.geo は末尾にだけ足す
  const used = (p, k, i) => { const x = p + ':' + i; return OFF[k] ? !OFF[k].has(x) : ON[k] ? ON[k].has(x) : k === 'geo' ? !geoOff.has(src.geo(p)[i]) : k === 'prod' || k === 'table' || k === 'lead' ? src[k](p)[i] !== prodOff : true; };
  // ★の例外: 基本の地形と、名前やかんたんなしくみを聞く「理由」は、やさしくする
  const geoLv = new Map([2, 9, 10, 11, 13, 14, 15, 18, 19, 21, 24, 26, 32, 33, 36, 37, 40, 41, 44, 48, 53, 60, 61, 63, 67, 69, 70, 74, 96, 134, 138, 145, 148, 158, 175, 213, 214, 226, 227].map(i => [D.geo[i], 2])), whyLv = new Map([[2, [0, 5, 6, 7, 9, 10, 16, 18, 23, 29, 31, 32, 35, 36, 37, 38, 46, 47, 48, 50, 54, 57, 62, 64, 66, 68, 78, 80, 85, 88, 89, 92, 94, 96]], [3, [1, 2, 3, 4, 8, 11, 12, 13, 14, 15, 17, 19, 20, 39, 43, 44, 51, 56, 58, 61, 63, 70, 71, 74, 75, 81, 82, 83, 91, 99, 100]]].flatMap(([l, a]) => a.map(i => [D.why[i], l])));
  // 学年。4年=都道府県・地図・気候・農林業、5年=水産・工業・貿易・環境・国土と歴史、6年=戦後の歴史・政治・国際。分け方は塾の一般的な進み方による
  const G5 = new Set(['size', 'lead', 'table', 'ind', 'rail', 'old', 'man', 'town']), why5 = new Set([12, 13, 19, 20, 21, 28, 31, 32, 34, 35, 36, 37, ...Array.from({ length: 24 }, (_, i) => i + 41), 66, 68, 69, 71, 76, 78, 80, 81, 82, 83, 89, 90, 91, 94, 99, 100].map(i => D.why[i]));
  const gradeOf = (p, k, i) => k === 'why' ? why5.has(src.why(p)[i]) ? 5 : 4 : k === 'prod' ? src.prod(p)[i].cls === 's' ? 5 : 4 : G5.has(k) ? 5 : 4;
  const GRADES = { 4: { 4: 100 }, 5: { 5: 75, 4: 25 }, 6: { 6: 50, 5: 35, 4: 15 } };          // 選んだ学年ごとに、どの学年の範囲を何%出すか
  const land = M.prefs.map(() => new Set()); for (const e of M.land) { const a = M.cells[e[0]][1], b = M.cells[e[1]][1]; if (a !== b && a + b !== 32 + 36) { land[a].add(b); land[b].add(a); } }   // 岡山と香川は小さな島の上だけで接するので除く
  const asks = g => g[4] || g[2], top = D.prod, stem = p => M.prefs[p].replace(/[都府県]$/, '');
  const lore = k => p => D.lore[k].filter(g => g[0] === p);
  const src = { town: lore('town'), fest: lore('fest'), man: lore('man'), rail: p => D.rail.filter(g => g[2].includes(p)), size: p => [D.area, D.pop].map((V, k) => ({ V, k })).filter(({ V }) => V.some(v => v > V[p] * 1.08) && V.some(v => v < V[p] * .92)), lead: p => top.filter(t => t.ask.includes(0) && t.top.length > 3 && t.top.indexOf(p) > 0 && t.top.indexOf(p) < 5), geo: p => D.geo.filter(g => asks(g).includes(p)), ind: p => D.ind.filter(g => g[1] === p), old: p => D.old.filter(g => g[1] === p), why: p => D.why.filter(g => g[0].includes(p)), clim: p => D.clim.filter(g => g[0] === p), prod: p => top.filter(t => { const i = t.top.indexOf(p); return t.ask.includes(i); }), table: p => top.filter(t => t.top.length > 3 && t.top.indexOf(p) >= 0 && t.top.indexOf(p) < 2) };
  const hints = p => { const no = s => !plain(s).includes(stem(p)), F = D.facts[p].filter((_, i) => used(p, 'fact', i)), L = [...F.filter(f => f[0] !== 'rank' && !(f[3] || []).length && no(f[1])).map(f => ({ s: 1, n: f[1], t: f[1] + (f[0] === 'craft' ? 'の{産地|さんち}' : 'がある') })), ...F.filter(f => f[0] === 'rank' && !(f[3] || []).length && no(f[1])).map(f => ({ s: 1, n: f[1], t: f[1] })), ...src.geo(p).filter((g, i) => used(p, 'geo', i) && g[2].length < 5 && no(g[1])).map(g => ({ n: g[1], t: g[1] + (g[0] === 'rv' ? 'が{流|なが}れる' : g[0] === 'sea' ? 'に{面|めん}している' : 'がある') })), ...src.ind(p).filter((g, i) => used(p, 'ind', i) && no(g[0])).map(g => ({ s: 1, n: g[0], t: g[0] })), ...src.prod(p).filter(t => t.top[0] === p).map(t => ({ s: 1, n: t.name, t: `${t.name}の${t.unit}が{全国|ぜんこく}1{位|い}` }))], H = new Map();
    for (const h of L) { const k = plain(h.n), was = H.get(k); H.set(k, { ...h, s: was?.s || h.s }); } return [...H.values()]; };      // 石狩平野・琵琶湖などは「名所・自然」と「地形」の両方に入っている。同じヒントが2つ並ばないよう、1つにまとめる
  const items = M.prefs.map((_, p) => ['name', ...(p ? ['region'] : []), 'cap', 'find', ...D.facts[p].map((_, i) => 'fact' + i), 'write', ...(land[p].size > 2 ? ['border'] : []), ...(land[p].size ? ['border1'] : []), ...(hints(p).length > 2 ? ['hint'] : []), ...Object.keys(src).flatMap(k => src[k](p).map((_, i) => k + i))].map(k => { const kind = k.replace(/\d+$/, ''); const i = +k.slice(kind.length) || 0; return { key: p + ':' + k, p, kind, i, lv: (kind === 'geo' ? geoLv.get(src.geo(p)[i]) : kind === 'why' && whyLv.get(src.why(p)[i])) || KINDS[kind][1], g: gradeOf(p, kind, i) }; }).filter(x => used(p, x.kind, x.i)));
  const nth = {}, more = D.more.map((q, i) => { const s = q[0] + q[1]; return { key: `c:${s}-${nth[s] = (nth[s] ?? -1) + 1}`, p: -1, kind: q[1], i, lv: q[2], g: q[0] }; });      // 県に結びつかない問題。p は -1
  const byKey = new Map([...items.flat(), ...more].map(i => [i.key, i]));

  /* ---------- 学習記録(この端末のブラウザだけに保存) ---------- */
  let log = { items: {}, days: {} };
  try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && s.items && s.days) log = s; } catch { }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(log)); } catch { } };
  const midnight = t => new Date(t).setHours(0, 0, 0, 0), dayKey = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const rec = k => log.items[k];
  function answer(key, ok, now = Date.now(), form = 0) {
    const r = log.items[key] ||= { n: 0, ok: 0, box: 0, due: 0, last: 0 }, m = r.m ?? (r.last ? 1 : 0); r.n++; r.f = form; r.m = ok ? m | 1 << form : m & ~(1 << form);
    if (ok) { r.ok++; if (r.due <= now) { r.box = Math.min(r.box + 1, WAIT.length); r.due = midnight(midnight(now) + WAIT[r.box - 1] * DAY + DAY / 2); } }   // 翌日 → 3日後 → 7日後 …
    else { r.box = 0; r.due = now; }
    r.last = ok ? 1 : 0; const d = log.days[dayKey(now)] ||= { n: 0, ok: 0 }; d.n++; if (ok) d.ok++; save();
  }
  const isDue = (k, now = Date.now()) => { const r = rec(k); return !!r && r.due <= now; };
  const due = (now = Date.now()) => Object.keys(log.items).filter(k => byKey.has(k) && isDue(k, now)).sort((a, b) => { const x = log.items[a], y = log.items[b]; return x.last - y.last || x.box - y.box || x.due - y.due; });      // 最後に間違えた問題 → まだあまり覚えていない問題 → 期限の古い問題
  const state = p => { const I = items[p], seen = I.filter(i => rec(i.key)); if (!seen.length) return 0; if (seen.some(i => !rec(i.key).last)) return 3; return seen.filter(i => rec(i.key).box >= 2).length >= 4 ? 2 : 1; };   // 0まだ 1練習中 2覚えた 3苦手

  const MIX = { 1: [25, 55, 20, 0], 2: [0, 20, 60, 20], 3: [0, 10, 45, 45] };       // 難しさの設定ごとに、★1〜4をどの割合(%)で出すか。ふつう=最難関は出さない、むずかしい=★3が中心、最難関=★3と★4が半分ずつ
  // どの県の問題を出すか。攻める場所とは関係なく全国から選ぶ。最近出た県(recent: 答えた問題の鍵)はさけ、まだ1問も答えていない県を出やすくする
  function where(recent = []) {
    const near = new Set(recent.slice(-30).map(k => parseInt(k)));
    return weighted(items.map((_, p) => p), p => (near.has(p) ? .02 : 1) * (items[p].some(i => rec(i.key)) ? 1 : 2));
  }
  // 遊ぶ人から見て同じ問題かどうかの目印。「理由」や順位表は同じものが何県分もあり、「○○県にある市は？」は答えだけちがうものがあるので、鍵ではなく画面に出る文でくらべる
  const faces = new Map();
  function face(it) {
    let f = faces.get(it.key); if (f) return f;
    if (it.kind === 'name' || it.kind === 'hint') f = it.key; else if (it.kind === 'table') f = 'table:' + top.indexOf(src.table(it.p)[it.i]); else { const q = make(it); f = plain(q.q) + (q.fig || ''); }
    faces.set(it.key, f); return f;
  }
  // 1回の対戦で出さない問題を決める目印。聞き方がちがっても同じこと(「房総半島」など)を聞く問題は、同じものとして扱う
  const idsOf = new Map(), ids = it => { let a = idsOf.get(it.key); if (!a) { const t = it.kind === 'lead' && src.lead(it.p)[it.i], n = t ? `${t.name}の${t.unit}1` : subject(it)?.id; idsOf.set(it.key, a = [face(it), ...(n ? ['n:' + plain(n)] : [])]); } return a; };
  const levels = (hard, grade) => { const w = [...MIX[hard]]; if (grade > 4) { w[1] += w[0]; w[0] = 0; } return w; };      // 5年・6年では★1(県名など)のかわりに★2を出す
  function choose(p, { hard = 1, grade = 4, avoid = [], cell, review = true } = {}) {      // 学年 → ★ → 種類 → 問題の順に選ぶ。まだ出ていない問題は出やすい。avoid(この対戦で出た問題の鍵)と同じ問題は出さない。cell: 学年と★を先に決めてあるとき
    const G = GRADES[grade], w = levels(hard, grade);
    const past = avoid.map(k => byKey.get(k)).filter(Boolean), seen = new Set(past.flatMap(ids)), kinds = past.slice(-2).map(i => i.kind), late = new Set(avoid.slice(-6));
    const all = [...items[p], ...more].filter(i => G[i.g] && w[i.lv - 1]), fresh = all.filter(i => !ids(i).some(x => seen.has(x))), rest = fresh.length ? fresh : all.filter(i => !late.has(i.key)), set = cell ? rest.filter(i => i.g === cell[0] && i.lv === cell[1]) : [], pool = set.length ? set : rest;      // 全部出しきったときだけ、直前の6問以外からもう一度出す
    const g = +weighted(Object.keys(G).filter(k => pool.some(i => i.g === +k)), k => G[k]); let c = pool.filter(i => i.g === g); const other = c.filter(i => !kinds.includes(i.kind)); if (other.length) c = other;
    const l = weighted([...new Set(c.map(i => i.lv))], l => w[l - 1]); c = c.filter(i => i.lv === l);
    const k = weighted([...new Set(c.map(i => i.kind))], k => TIMES[k] || 1); return weighted(c.filter(i => i.kind === k), i => (review && isDue(i.key) ? .2 : rec(i.key) ? 1 : 3) * (i.p < 0 && D.more[i.i][3].includes(p) ? 3 : 1));       // その県と結びつきの強い問題は出やすく
  }
  // 対戦の次の1問。先に学年と★を決め(割合は復習でもくずさない)、REVIEW の割合で、その中から期限の来た問題を全国から出す(間違えた問題が先)。のこりと、期限の来た問題がないときは、新しい問題を中心に選ぶ。review: false(メニューの「間違った問題を出やすくする」がOFF)なら、復習を先に出さず、後回しにもしない
  const REVIEW = .6, lvOf = Object.fromEntries([4, 5, 6].map(g => [g, [1, 2, 3, 4].filter(l => [...byKey.values()].some(i => i.g === g && i.lv === l))]));
  function next({ hard = 1, grade = 4, avoid = [], review = true } = {}) {
    const G = GRADES[grade], w = levels(hard, grade), g = +weighted(Object.keys(G), k => G[k]), l = weighted(lvOf[g].filter(l => w[l - 1]), l => w[l - 1]);
    if (review && Math.random() < REVIEW) {
      const seen = new Set(avoid.map(k => byKey.get(k)).filter(Boolean).flatMap(ids)), near = new Set(avoid.slice(-3).map(k => parseInt(k)));
      const c = due().map(k => byKey.get(k)).filter(i => i.g === g && i.lv === l && !ids(i).some(x => seen.has(x))).slice(0, 8);
      if (c.length) return weighted(c, i => i.p >= 0 && near.has(i.p) ? .1 : 1);
    }
    return choose(where(avoid), { hard, grade, avoid, review, cell: [g, l] });
  }

  /* ---------- 地図記号の図(国土地理院の記号の形にならって描いたもの) ---------- */
  const SIGN = {
    田: '<path d="M38 30V70M62 30V70"/>', 畑: '<path d="M26 36L50 64L74 36"/>', 果樹園: '<circle cx="50" cy="59" r="21"/><path d="M50 38V16"/>', 茶畑: '<g class="f"><circle cx="50" cy="32" r="9"/><circle cx="30" cy="66" r="9"/><circle cx="70" cy="66" r="9"/></g>',
    神社: '<path d="M14 24H86M28 24V82M72 24V82M28 44H72"/>', 寺: '<path d="M20 80V50H80V20M20 20H50V80H80"/>', 学校: '<path d="M50 14V30M20 30H80M34 34L74 84M66 34L26 84"/>', 郵便局: '<circle cx="50" cy="50" r="38"/><path d="M29 34H71M22 50H78M50 50V84"/>', 市役所: '<circle cx="50" cy="50" r="38"/><circle cx="50" cy="50" r="24"/>',
    警察署: '<circle cx="50" cy="50" r="38"/><path d="M23 23L77 77M77 23L23 77"/>', 針葉樹林: '<path d="M34 80L50 18L66 76M52 78H82"/>', 広葉樹林: '<circle cx="46" cy="46" r="24"/><path d="M46 70H80"/>', 老人ホーム: '<path d="M10 46L50 12L90 46M22 38V86M78 38V86M16 86H84M52 84V52a8 8 0 0 0 -16 0V60"/>', 図書館: '<path d="M50 32C40 20 24 18 10 26L18 78C32 70 46 72 54 84C60 70 72 64 90 66L82 16C68 14 56 20 50 32L54 84"/>'
  }, sign = k => `<svg viewBox="0 0 100 100" role="img" aria-label="地図記号">${SIGN[k]}</svg>`;

  /* ---------- 出題 ---------- */
  // 読みが同じもの(千代川と川内川、安房と阿波、かき(柿)とかき(貝))は、ふりがなが同じで見分けにくいので、1つの問題にいっしょに出さない
  const sound = s => s.replace(/\{[^|{}]+\|([^{}]+)\}/g, '$1').replace(/（.*?）/g, ''), apart = (good, L, of) => { const S = new Set([sound(good)]); return L.filter(x => !S.has(sound(of(x))) && S.add(sound(of(x)))); };
  const others = (p, n) => { const a = shuffle([...near[p]]), b = shuffle(REG[regionOf[p]].prefs.filter(x => x !== p && !a.includes(x))), c = shuffle(M.prefs.map((_, i) => i).filter(x => x !== p && !a.includes(x) && !b.includes(x))); return [...a, ...b, ...c].slice(0, n); };
  const ASK = { land: 'にある{自然|しぜん}や{地形|ちけい}は？', site: 'にある{名所|めいしょ}は？', craft: 'で{作|つく}られている{工芸品|こうげいひん}は？', rank: 'について{正|ただ}しいのは？' };
  const CLIM = { hok: '{北海道|ほっかいどう}の{気候|きこう}で、{冬|ふゆ}の{寒|さむ}さがきびしく、{梅雨|つゆ}のえいきょうが{少|すく}ないです。', jpn: '{日本海側|にほんかいがわ}の{気候|きこう}で、{冬|ふゆ}も{雪|ゆき}や{雨|あめ}が{多|おお}いです。', pac: '{太平洋側|たいへいようがわ}の{気候|きこう}で、{夏|なつ}に{雨|あめ}が{多|おお}く、{冬|ふゆ}は{少|すく}ないです。', inl: '{内陸|ないりく}（{中央高地|ちゅうおうこうち}）の{気候|きこう}で、{雨|あめ}が{少|すく}なく、{夏|なつ}と{冬|ふゆ}の{気温|きおん}の{差|さ}が{大|おお}きいです。', set: '{瀬戸内|せとうち}の{気候|きこう}で、{雨|あめ}が{少|すく}なく、{冬|ふゆ}もそれほど{寒|さむ}くないです。', oki: '{南西諸島|なんせいしょとう}の{気候|きこう}で、{一年中|いちねんじゅう}あたたかく{雨|あめ}が{多|おお}いです。' };
  const far = (x, y) => { let t = 0, r = 0; for (let m = 0; m < 12; m++) { t += ((x[3][m] - y[3][m]) / 4) ** 2; r += ((x[4][m] - y[4][m]) / 50) ** 2; } return Math.sqrt((t + r) / 12) > .95; };
  const CH = 600; function chart(g) {                    // 雨温図(棒=降水量 0〜600mm、折れ線=気温 -10〜30℃)
    const W = 180, H = 128, L = 22, R = 25, T = 15, B = 15, w = (W - L - R) / 12, y = v => H - B - v / CH * (H - T - B), ty = v => H - B - (v + 10) / 40 * (H - T - B), t = g[3], r = g[4];
    return `<svg viewBox="0 0 ${W} ${H + 18}" aria-hidden="true"><g class="ax">${[-10, 0, 10, 20, 30].map(v => `<path d="M${L} ${ty(v)}H${W - R}"/><text x="${L - 4}" y="${ty(v) + 4}" text-anchor="end">${v}</text>`).join('')}${[0, 200, 400, 600].map(v => `<text x="${W - R + 4}" y="${y(v) + 4}">${v}</text>`).join('')}<text x="2" y="9">℃</text><text x="${W - 2}" y="9" text-anchor="end">mm</text>${[1, 4, 7, 10].map(m => `<text x="${L + (m - .5) * w}" y="${H - 3}" text-anchor="middle">${m}</text>`).join('')}</g>${r.map((v, m) => `<rect x="${L + m * w + 1}" y="${y(v)}" width="${w - 2}" height="${H - B - y(v)}"/>`).join('')}<path class="t" d="M${t.map((v, m) => `${L + (m + .5) * w} ${ty(v)}`).join('L')}"/><text class="sum" x="${W / 2 + 14}" y="${H + 14}" text-anchor="middle">${(t.reduce((a, b) => a + b) / 12).toFixed(1)}℃　${Math.round(r.reduce((a, b) => a + b)).toLocaleString()}mm</text></svg>`;
  }
  function make(it) {
    const { p, kind, i } = it, P = p < 0 ? '' : pref(p), o = { ...it, mode: 'choice', hide: false, opts: [], exp: '' }, set = (good, bad) => { o.opts = shuffle([{ ...good, ok: true }, ...bad]); };
    if (p < 0) { const q = D.more[i]; o.q = q[4]; set({ t: q[5] }, q[6].map(t => ({ t }))); o.exp = q[7]; o.fig = q[8]; o.long = [q[5], ...q[6]].some(t => plain(t).length > 11); return o; }
    const where = p ? `${P}は${region(regionOf[p])}にあります。` : `${P}は{日本|にほん}のいちばん{北|きた}にあります。`;
    if (kind === 'name') { o.q = '{金色|きんいろ}の{線|せん}でかこまれた{都道府県|とどうふけん}は？'; o.hide = true; set({ t: P }, others(p, 3).map(x => ({ t: pref(x), p: x }))); o.exp = where; }
    if (kind === 'region') { const r = regionOf[p]; o.q = `${P}は{何地方|なにちほう}？`; set({ t: region(r) }, shuffle([...new Set([...near[p]].map(x => regionOf[x]).filter(x => x !== r)), ...shuffle([1, 2, 3, 4, 5, 6, 7])].filter((x, j, a) => x !== r && a.indexOf(x) === j).slice(0, 3)).map(x => ({ t: region(x) }))); const m = shuffle(REG[r].prefs.filter(x => x !== p)).slice(0, 2); o.exp = `${region(r)}には、${m.map(pref).join('や')}もあります。`; }
    if (kind === 'cap') { const c = D.caps[p], w = p === 0 ? '{道庁|どうちょう}がある{市|し}' : p === 12 ? '{都庁|とちょう}がある{区|く}' : p === 25 || p === 26 ? '{府庁|ふちょう}がある{市|し}' : '{県庁所在地|けんちょうしょざいち}'; o.q = `${P}の${w}は？`; set({ t: c[0] }, [...c.slice(1), D.city[p]].map(t => ({ t }))); const same = p !== 12 && plain(c[0]).slice(0, -1) === M.prefs[p].slice(0, -1); o.exp = p === 12 ? '{都庁|とちょう}は{新宿区|しんじゅくく}にあります。{教科書|きょうかしょ}では「{東京|とうきょう}」と{書|か}くこともあります。' : same ? `${c[0]}です。{都道府県|とどうふけん}と{同|おな}じ{名前|なまえ}です。` : `${c[0]}です。{都道府県|とどうふけん}と{名前|なまえ}がちがうので、テストによく{出|で}ます。`; }
    if (kind === 'find') { o.q = `${P}はどこ？ {地図|ちず}の{中|なか}をタップしよう`; o.mode = 'map'; o.hide = true; o.exp = where; }
    if (kind === 'fact') {
      const f = D.facts[p][i], pool = shuffle(M.prefs.map((_, x) => x).filter(x => x !== p)).flatMap(x => D.facts[x].filter(g => g[0] === f[0] && !(g[3] || []).includes(p)).slice(0, 9).map(g => ({ t: g[1], p: x }))), close = pool.filter(g => near[p].has(g.p) || regionOf[g.p] === regionOf[p]), a = pick(close.length ? close : pool), b = pick(pool.filter(g => g.p !== a.p)), e = pick(pool.filter(g => g.p !== a.p && g.p !== b.p));
      o.q = P + ASK[f[0]]; set({ t: f[1] }, [a, b, e].map(g => ({ ...g, note: f[0] === 'rank' ? `「${g.t}」のは${pref(g.p)}です。` : `${g.t}は${pref(g.p)}にあります。` }))); if (f[0] === 'craft') o.opts.forEach(g => { if (!g.ok) g.note = `${g.t}は${pref(g.p)}の{工芸品|こうげいひん}です。`; }); o.exp = f[0] === 'rank' ? f[2] : `${f[1]}：${f[2]}`;
    }
    if (kind === 'border' && i) { const out = M.prefs.map((_, x) => x).filter(x => x !== p && !near[p].has(x) && !land[p].has(x)), c = x => [...land[x]].some(y => land[p].has(y)) ? 0 : regionOf[x] === regionOf[p] ? 1 : 2, bad = shuffle(out).sort((x, y) => c(x) - c(y)).slice(0, 5), a = pick([...land[p]]); o.q = `${P}と{陸|りく}でとなり{合|あ}って<em>いる</em>のは？`; set({ t: pref(a), p: a }, shuffle(bad).slice(0, 3).map(x => ({ t: pref(x), p: x }))); o.exp = `${P}と{陸|りく}でとなり{合|あ}うのは、${[...land[p]].sort((x, y) => x - y).map(pref).join('、')}です。`; }
    if (kind === 'size') {
      const { V, k: i } = src.size(p)[it.i], nm = i ? '{人口|じんこう}' : '{面積|めんせき}', num = x => i ? `{約|やく}${Math.round(V[x]).toLocaleString()}{万人|まんにん}` : `{約|やく}${(Math.round(V[x] / 10) * 10).toLocaleString()}km²`, all = M.prefs.map((_, x) => x).filter(x => x !== p && Math.abs(V[x] - V[p]) / V[p] > .08), up = all.filter(x => V[x] > V[p]), dn = all.filter(x => V[x] < V[p]), more = dn.length < 3 ? false : up.length < 3 ? !!up.length : rnd(2) === 0;
      const by = a => shuffle(a).sort((x, y) => Math.abs(Math.log(V[x] / V[p])) - Math.abs(Math.log(V[y] / V[p]))), a = pick(by(more ? up : dn).slice(0, 8)), bad = shuffle(by(more ? dn : up).slice(0, 8)).slice(0, 3), rank = V.filter(v => v > V[p]).length + 1;
      o.q = `${P}より{${i ? '人口|じんこう' : '面積|めんせき'}}が<em>${i ? more ? '{多|おお}い' : '{少|すく}ない' : more ? '{広|ひろ}い' : 'せまい'}</em>のは？`; set({ t: pref(a), p: a }, bad.map(x => ({ t: pref(x), p: x, note: `${pref(x)}の${nm}は${num(x)}です。` }))); o.exp = `${P}の${nm}は${num(p)}で{全国|ぜんこく}${rank}{位|い}、${pref(a)}は${num(a)}です。`;
    }
    if (kind === 'rail') { const g = src.rail(p)[i], bad = shuffle(D.rail.filter(x => !x[1].includes(p) && !x[3].includes(p))), c = x => x[1].some(y => near[p].has(y) || regionOf[y] === regionOf[p]) ? 0 : 1; o.q = `${P}に{駅|えき}がある{新幹線|しんかんせん}は？`; set({ t: g[0] }, bad.sort((x, y) => c(x) - c(y)).slice(0, 3).map(x => ({ t: x[0], note: `${x[0]}：${x[4]}` }))); o.exp = `${g[0]}：${g[4]}`; }
    if (D.lore[kind]) {
      const g = src[kind](p)[i], pool = shuffle(D.lore[kind].filter(x => x[0] !== p && !(x[3] || []).includes(p))), c = x => near[p].has(x[0]) ? 0 : regionOf[x[0]] === regionOf[p] ? 1 : 2, bad = [], add = L => { for (const x of L) if (bad.length < 3 && !bad.some(y => y[0] === x[0])) bad.push(x); }; add(pool.filter(x => c(x) < 2).slice(0, 2)); add(pool);
      o.q = P + { town: 'にある{市|し}は？', fest: 'で{行|おこな}われる{祭|まつ}りや{行事|ぎょうじ}は？', man: 'で{生|う}まれた{人物|じんぶつ}は？' }[kind]; set({ t: g[1] }, bad.map(x => ({ t: x[1], note: `${x[1]}は${pref(x[0])}${{ town: 'の{市|し}', fest: 'の{行事|ぎょうじ}', man: 'の{生|う}まれ' }[kind]}です。` }))); o.exp = `${g[1]}：${g[2]}`;
    }
    if (kind === 'lead') { const t = src.lead(p)[i], r = t.top.indexOf(p), bad = shuffle(t.top.slice(1, 7).filter(x => x !== p)), a = [...bad, ...others(p, 9).filter(x => !t.top.includes(x))].slice(0, 3); o.q = `${t.name}の${t.unit}で、${P}は{全国|ぜんこく}${r + 1}{位|い}。では、1{位|い}は？`; set({ t: pref(t.top[0]), p: t.top[0] }, a.map(x => ({ t: pref(x), p: x, ...(t.top.includes(x) ? { note: `${pref(x)}は${t.top.indexOf(x) + 1}{位|い}です。` } : {}) }))); o.exp = `${t.name}の${t.unit}は、${t.top.slice(0, 3).map((x, j) => `${j + 1}{位|い}${pref(x)}`).join('、')}です。（${t.year}）`; }
    if (kind === 'border' && !i) { const L = shuffle([...land[p]]), out = M.prefs.map((_, x) => x).filter(x => x !== p && !near[p].has(x) && !land[p].has(x)), close = out.filter(x => L.some(y => land[y].has(x))), a = pick(close.length ? close : out); o.q = `${P}と{陸|りく}でとなり{合|あ}って<em>いない</em>のは？`; set({ t: pref(a), p: a }, L.slice(0, 3).map(x => ({ t: pref(x), p: x }))); o.exp = `${P}と{陸|りく}でとなり{合|あ}うのは、${[...land[p]].sort((x, y) => x - y).map(pref).join('、')}です。`; }
    if (kind === 'geo') {
      const g = src.geo(p)[i], pool = apart(g[1], shuffle(D.geo.filter(x => x[0] === g[0] && !x[2].includes(p))), x => x[1]), c = x => x[2].some(y => near[p].has(y)) ? 0 : x[2].some(y => regionOf[y] === regionOf[p]) ? 1 : 2, bad = pool.sort((x, y) => c(x) - c(y)).slice(0, 6), at = x => { const a = asks(x); return `${x[1]}は${pref(a[0])}${a.length > 1 ? 'など' : ''}にあります。`; };
      o.q = P + { mt: 'にある{山地|さんち}・{山脈|さんみゃく}は？', rv: 'を{流|なが}れる{川|かわ}は？', pl: 'にある{平野|へいや}・{盆地|ぼんち}・{台地|だいち}は？', lk: 'にある{湖|みずうみ}や{沼|ぬま}は？', sea: 'が{面|めん}している{海|うみ}や{海岸|かいがん}は？' }[g[0]]; set({ t: g[1] }, shuffle(bad).slice(0, 3).map(x => ({ t: x[1], note: at(x) }))); o.exp = `${g[1]}：${g[3]}`;
    }
    if (kind === 'ind') { const g = src.ind(p)[i], pool = shuffle(D.ind.filter(x => x[1] !== p && !(x[3] || []).includes(p))), seen = new Set(), bad = pool.filter(x => !seen.has(x[1]) && seen.add(x[1])).slice(0, 3); o.q = `${P}で{有名|ゆうめい}な{工業|こうぎょう}は？`; set({ t: g[0] }, bad.map(x => ({ t: x[0], note: `${x[0]}は${pref(x[1])}です。` }))); o.exp = `${g[0]}：${g[2]}`; }
    if (kind === 'old') { const g = src.old(p)[i], pool = apart(g[0], shuffle(D.old.filter(x => !x[2].includes(p))), x => x[0]), c = x => near[p].has(x[1]) ? 0 : 1, bad = pool.sort((x, y) => c(x) - c(y)).slice(0, 5); o.q = `${P}の{昔|むかし}の{国名|こくめい}は？`; set({ t: g[0] }, shuffle(bad).slice(0, 3).map(x => ({ t: x[0], note: `${x[0]}は${pref(x[1])}の{昔|むかし}の{国名|こくめい}です。` }))); o.exp = g[3] || `${g[0]}は、いまの${P}のあたりです。`; }
    if (kind === 'why') { const g = src.why(p)[i]; o.q = g[1]; set({ t: g[2] }, g[3].map(t => ({ t }))); o.exp = g[4]; o.long = true; }
    if (kind === 'prod') {
      const t = src.prod(p)[i], r = t.top.indexOf(p), pool = apart(t.name, shuffle(top.filter(x => x !== t && !x.top.includes(p) && !x.also?.includes(p))), x => x.name), bad = [...pool.filter(x => x.cls === t.cls), ...pool.filter(x => x.cls !== t.cls)].slice(0, 3);
      o.q = `${P}が{全国|ぜんこく}${r + 1}{位|い}なのは？`; const nm = x => `${x.name}の${x.unit}`; set({ t: nm(t) }, bad.map(x => ({ t: nm(x), note: `${nm(x)}の1{位|い}は${pref(x.top[0])}です。` }))); o.exp = `${nm(t)}は、${t.top.slice(0, 3).map((x, j) => `${j + 1}{位|い}${pref(x)}`).join('、')}です。（${t.year}）`;
    }
    if (kind === 'table') { const t = src.table(p)[i], sig = x => x.top.slice(0, 4).join(), all = apart(t.name, shuffle(top.filter(x => x !== t && x.top.length > 3 && sig(x) !== sig(t))), x => x.name), hit = x => x.top.slice(0, 5).filter(y => t.top.includes(y)).length, bad = [...all.filter(x => x.cls === t.cls).sort((x, y) => hit(y) - hit(x)).slice(0, 3), ...all.filter(x => x.cls !== t.cls)].slice(0, 3); o.q = 'この{表|ひょう}は、{何|なに}の{順位|じゅんい}？'; o.table = t.top.slice(0, 5).map(pref); set({ t: `${t.name}の${t.unit}` }, bad.map(x => ({ t: `${x.name}の${x.unit}`, note: `${x.name}は、1{位|い}${pref(x.top[0])}、2{位|い}${pref(x.top[1])}です。` }))); o.exp = `${t.name}の${t.unit}です。（${t.year}）${t.close ? ' この{順位|じゅんい}は{年|とし}によってかわりやすいので、テキストの{年|とし}もたしかめよう。' : ''}`; }
    if (kind === 'clim') { const g = src.clim(p)[i], bad = []; for (const x of shuffle(D.clim)) if (bad.length < 3 && [g, ...bad].every(y => y[2] !== x[2] && far(x, y))) bad.push(x); o.q = `${g[1]}の{雨温図|うおんず}は？`; o.chart = true; const n = x => `${x[1]}（${pref(x[0])}）`; set({ t: g[1], g }, bad.map(x => ({ t: x[1], g: x, note: `えらんだのは${n(x)}の{雨温図|うおんず}です。` }))); o.exp = `${g[1]}は${CLIM[g[2]]}`; }
    if (kind === 'hint') { const H = shuffle(hints(p)), a = H.find(h => h.s), top = h => plain(h.n).split(/[のを]/)[0], rest = H.filter(h => h !== a), T = new Set([top(a)]), l = [a, ...rest.filter(h => !T.has(top(h)) && T.add(top(h)))].slice(0, 4); for (const h of rest) if (l.length < 3 && !l.includes(h)) l.push(h);      // 「てんさいの収穫量」と「てんさいを使う砂糖づくり」のように、同じ物のヒントも重ねない
      o.q = '3つのヒントに{合|あ}う{都道府県|とどうふけん}をタップしよう'.replace('3', l.length); o.mode = 'map'; o.hide = true; o.hints = shuffle(l).map(h => h.t); o.exp = where; }
    if (kind === 'write') { o.q = `「${D.yomi[p]}」を{漢字|かんじ}で{書|か}いてみよう`; o.mode = 'write'; o.hide = true; o.exp = where; }
    return o;
  }
  /* ---------- 同じことの、別の聞き方 ----------
     0 ふつう(県→名前)  1 逆から(名前→県)  2 地図で(名前→地図をタップ)  3 説明から(説明→名前)。文字の形だけで答えを覚えないよう、復習で出るたびに変える */
  const SEA = { mt: 'がある', rv: 'が{流|なが}れる', pl: 'がある', lk: 'がある', sea: 'に{面|めん}している' }, WHAT = { mt: '{山地|さんち}・{山脈|さんみゃく}', rv: '{川|かわ}', pl: '{平野|へいや}・{盆地|ぼんち}・{台地|だいち}', lk: '{湖|みずうみ}や{沼|ぬま}', sea: '{海|うみ}や{海岸|かいがん}', land: '{場所|ばしょ}', site: '{名所|めいしょ}', craft: '{工芸品|こうげいひん}', town: '{市|し}', fest: '{祭|まつ}りや{行事|ぎょうじ}', man: '{人物|じんぶつ}', ind: '{工業|こうぎょう}' };
  // 「説明から」に使う文。説明だけで答えが1つに決まり、答えの字が入っていないものを、1つずつ読んで選んだ。書き方は OFF と同じ「県番号:番号」、geo は D.geo の番号
  const TELL = {
    fact: list('0:4,5 1:1,2 3:1,2,3 4:0,1 5:1,4 6:1,4,5 7:0,2,4 8:0,1 9:0,4 10:5 11:0,1,5 12:1,2,5 13:1,2,5,6 14:0,1,5 15:1,5,6 16:1,3,6 17:0,1,5 18:0,1,7 19:1,2,6 20:2 21:2,4 23:1,3,7 24:0,2,5,6 25:0,1,4,6,7 26:1,2 27:0,1,2,3,8 28:1,2,5,6,7 29:0 30:1 31:0,1 32:2 33:1,2 34:0,1,7 35:0,1,6 36:1,3,5 37:2,7 38:0,4 39:1,3,6 40:0,1,3 41:1,4,5,6 42:0,1,5 43:1,3 44:0,1 45:1,4 46:0,2,8'),
    town: list('0:1 2:0 4:0 5:0,1 6:0,1 7:1 8:1 9:1 10:0,1 11:0 13:0,1 14:0,1,2 15:0 17:0,1 18:0 19:1 20:0,1 21:0,1,2 22:2 23:0 25:0,1 26:0,1 27:0,1,2 28:0,1 29:0 31:0 32:0 33:2 34:0,1,2 35:0 36:0,1 37:0,1 39:0,1,2 40:0,2 41:0,2 42:0,1 43:1,2 45:0 46:0,1'),
    fest: list('0:0 1:0 2:0 3:0 4:0,1 6:0 10:0 15:0 19:0 20:0 25:0,1 26:0 28:1 38:0 39:1 40:0 46:0'),
    geo: new Set([0, 1, 2, 3, 4, 5, 9, 10, 11, 12, 13, 14, 15, 16, 17, 19, 21, 22, 23, 24, 26, 27, 28, 30, 31, 33, 34, 35, 36, 37, 39, 40, 41, 42, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 61, 62, 68, 69, 70, 74, 75, 76, 77, 78, 80, 87, 95, 96, 100, 101, 102, 103, 107, 109, 113, 116, 121, 125, 134, 135, 136, 138, 140, 143, 144, 145, 148, 149, 152, 158, 165, 172, 174, 176, 178, 182, 183, 193, 195, 196, 200, 203, 204, 205, 206, 208, 211, 212, 213, 214, 216, 218, 219, 224, 226, 227, 230, 231]),
    ind: list('0:3 7:1 9:1 10:0,1 11:0,1,2 12:1 13:0 14:0,1 16:0 18:1 19:0 20:0,2 21:2 22:1,3 26:1 27:0 33:1 34:2 36:1 37:2 39:0,1'),
    man: list('2:2,3 3:0,1 5:0 6:0 7:0 8:0 10:0 11:0 12:0,1,2,3 13:1 14:0,2 20:0 21:0,1 22:0,1,2 23:0,1 24:0,1,2 25:0,1 26:0,1,2 28:0 29:0 31:0 32:0,1,2,3 33:0 34:0,1,2,3 36:0,1 37:0 38:0,1,3 40:0,2 42:0 43:0 44:0 45:0,1,2 46:0')
  };
  const SPAN = { '9:4': [6, 14], '16:0': [15], '18:7': [19], '23:7': [28], '24:6': [25], '34:7': [39], '35:6': [27], '38:0': [37], '45:6': [44] };      // 名所や自然のうち、となりの県にもまたがるもの。地図ではどちらをタップしても正解
  // n 名前 / v 県へのつなぎ / d 説明 / all おもにある県 / ok 地図で正解にする県(一部だけかかる県もふくむ) / no まちがいの選択肢に出さない県 / id 同じ内容の目印 / like 「説明から」の選択肢のもと
  function subject({ p, kind, i }) {
    const row = (g, x) => ({ n: g[1], d: g[2], p: x ?? g[0] });
    if (kind === 'fact') { const f = D.facts[p][i], also = f[3] || []; return { n: f[1], v: f[0] === 'craft' ? 'がつくられている' : f[0] === 'rank' ? '' : 'がある', rank: f[0] === 'rank', d: f[2], all: [p, ...SPAN[p + ':' + i] || []], ok: [p, ...SPAN[p + ':' + i] || []], no: also, id: f[1], what: WHAT[f[0]], like: () => D.facts.flatMap((F, x) => F.filter((h, j) => h[0] === f[0] && used(x, 'fact', j)).map(h => ({ n: h[1], d: h[2], p: x }))) }; }
    if (kind === 'geo') { const g = src.geo(p)[i]; return { n: g[1], v: SEA[g[0]], d: g[3], ok: g[2], no: g[2], all: asks(g), main: !!g[4], id: g[1], what: WHAT[g[0]], like: () => D.geo.filter(h => h[0] === g[0] && !geoOff.has(h)).map(h => ({ n: h[1], d: h[3], p: h[2][0] })) }; }
    if (D.lore[kind]) { const g = src[kind](p)[i]; return { n: g[1], v: { town: 'がある', fest: 'で{有名|ゆうめい}な', man: 'が{生|う}まれた' }[kind], d: g[2], ok: [p], no: g[3] || [], id: g[1], what: WHAT[kind], like: () => M.prefs.flatMap((_, x) => src[kind](x).filter((_, j) => used(x, kind, j)).map(h => row(h))) }; }
    if (kind === 'ind') { const g = src.ind(p)[i]; return { n: g[0], v: 'で{有名|ゆうめい}な', d: g[2], ok: [p], no: g[3] || [], id: g[0], what: WHAT.ind, like: () => M.prefs.flatMap((_, x) => src.ind(x).filter((_, j) => used(x, 'ind', j)).map(h => ({ n: h[0], d: h[2], p: x }))) }; }
    if (kind === 'old') { const g = src.old(p)[i]; return { n: g[0], old: true, d: g[3] || '', ok: g[2], no: g[2], id: '昔の' + g[0] }; }
    if (kind === 'prod') { const t = src.prod(p)[i], r = t.top.indexOf(p); return { n: `${t.name}の${t.unit}`, r, t, d: '', ok: [p], no: [], id: `${t.name}の${t.unit}${r + 1}` }; }
    if (kind === 'cap') return { n: D.caps[p][0], v: p ? 'が{県庁所在地|けんちょうしょざいち}の' : 'に{道庁|どうちょう}がある', d: '', ok: [p], no: [], id: D.caps[p][0] + 'の県庁' };
    return null;
  }
  const kana = s => s.replace(/\{[^|}]+\|([^}]+)\}/g, '$1'), formsOf = new Map();
  function forms(it) {
    if (it.p < 0) return D.alt[it.i] ? [0, 1] : [0]; let F = formsOf.get(it.key); if (F) return F; F = [0]; const x = subject(it);
    if (x) {
      const leak = [it.p, ...x.ok].some(q => plain(x.n).includes(stem(q)) || kana(x.n).includes(D.yomi[q].replace(/(けん|ふ|と)$/, ''))) || it.kind === 'cap' && it.p === 12;      // 名前に答えの県名が入るもの(岡山平野など)は、逆から聞かない
      if (!leak) F.push(1); if (TELL[it.kind]?.has(it.kind === 'geo' ? D.geo.indexOf(src.geo(it.p)[it.i]) : it.p + ':' + it.i)) F.push(3); if (!leak) F.push(2);
    }
    formsOf.set(it.key, F); return F;
  }
  // 次の聞き方: 前とちがう聞き方で、まだ正解していないものから。間違えた直後は、選択肢のない「地図で」はさける
  function formOf(it) {
    const r = rec(it.key), F = forms(it); if (!r || F.length < 2) return 0; const last = r.f ?? 0, m = r.m ?? (r.last ? 1 : 0);
    let c = F.filter(f => f !== last); if (!r.last && c.some(f => f !== 2)) c = c.filter(f => f !== 2); const left = c.filter(f => !(m >> f & 1)); return pick(left.length ? left : c);
  }
  function other(it) {                                   // 県に結びつかない問題の、別の聞き方(quiz-src-alt.txt)。@ で始まる選択肢は地図記号の図
    const [q, a, bad, exp] = D.alt[it.i], t = [a, ...bad], name = k => D.more.find(m => m[8] === k)[5], opt = t => t[0] === '@' ? { t: name(t.slice(1)), sign: t.slice(1) } : { t };
    return { ...make(it), form: 1, q, exp: exp || D.more[it.i][7], fig: undefined, signs: a[0] === '@', long: t.some(x => plain(x).length > 11), opts: shuffle([{ ...opt(a), ok: true }, ...bad.map(opt)]) };
  }
  function reask(it, form) {
    if (it.p < 0) return other(it);
    const x = subject(it), { p } = it, P = pref(p), TD = '{都道府県|とどうふけん}', o = { ...make(it), form, opts: [], hide: true }, name = `「${x.n}」`, set = (good, bad) => { o.opts = shuffle([{ ...good, ok: true }, ...bad]); };
    const list = [...(x.all || [p])].sort((a, b) => a - b).map(pref).join('、'), desc = x.d && /。$/.test(x.d) ? x.d : '';
    if (!x.t) o.exp = x.old ? (plain(x.d).includes('いまの') ? '' : `${name}は、いまの${list}のあたりです。`) + x.d : x.rank ? `${P}です。${desc}` : it.kind === 'cap' ? `${P}の${p ? '{県庁所在地|けんちょうしょざいち}' : '{道庁|どうちょう}がある{市|し}'}は${x.n}です。` : `${name}${x.v}のは${x.main ? '、おもに' : ''}${list}です。${desc}`;
    if (form === 3) {
      o.veil = true; o.q = `「${x.d.replace(/。$/, '').replace(/「/g, '『').replace(/」/g, '』')}」 この${x.what}は？`; const bare = t => plain(t).replace(/（.*$/, ''), a = bare(x.n), same = h => { const b = bare(h.n); return a.slice(-2) === b.slice(-2) ? 4 : a.slice(-1) === b.slice(-1) ? 2 : 0; }, rate = h => same(h) + (regionOf[h.p] === regionOf[p] ? 1 : 0), names = new Set([sound(x.n)]), bad = [];      // 「半島」「盆地」などの字だけで選べないよう、終わりの字が同じもの、近くのものを先に使う
      const L = shuffle(x.like()); if (it.kind !== 'man') L.sort((g, h) => rate(h) - rate(g)); for (const h of L) if (bad.length < 3 && !names.has(sound(h.n))) { names.add(sound(h.n)); bad.push(h); }
      set({ t: x.n }, bad.map(h => ({ t: h.n, note: ` 「${h.n}」は、${h.d}` }))); o.long = o.opts.some(t => plain(t.t).length > 11); return o;
    }
    const ask = x.old ? `{昔|むかし}、${name}とよばれた${TD}` : x.t ? `${x.n}が{全国|ぜんこく}${x.r + 1}{位|い}の${TD}` : x.rank ? `「${x.n}」${TD}` : `${name}${x.v}${TD}`;
    if (form === 2) { o.mode = 'map'; o.ans = x.ok; o.all = x.all || [p]; o.also = y => x.old ? `${pref(y)}の{一部|いちぶ}も、${name}でした。` : `${pref(y)}にもあります。`; o.q = `${ask}はどこ？ {地図|ちず}の{中|なか}をタップしよう`; return o; }
    o.veil = true; o.q = `${ask}は？`; const top3 = x.t ? shuffle(x.t.top.filter(y => y !== p)).slice(0, 2) : [], bad = [...new Set([...top3, ...others(p, 46)])].filter(y => y !== p && !x.ok.includes(y) && !x.no.includes(y)).slice(0, 3);
    set({ t: P, p }, bad.map(y => ({ t: pref(y), p: y }))); return o;
  }
  const label = it => { if (it.p < 0) { const q = D.more[it.i]; return q[8] ? `地図記号（${q[8]}）` : plain(q[4]); } const g = src[it.kind]?.(it.p)[it.i], t = KINDS[it.kind][0]; return it.kind === 'fact' ? plain(D.facts[it.p][it.i][1]) : it.kind === 'size' ? ['面積', '人口'][g.k] : it.kind === 'border' ? t + (it.i ? '（となり合う）' : '（となり合わない）') : it.kind === 'rail' ? plain(g[0]) : D.lore[it.kind] || it.kind === 'geo' ? plain(g[1]) : it.kind === 'ind' ? plain(g[0]) : it.kind === 'old' ? '昔の国名 ' + plain(g[0]) : it.kind === 'why' ? plain(g[1]) : it.kind === 'clim' ? '雨温図 ' + plain(g[1]) : g ? `${t} ${plain(g.name)}` : t; };
  root.BattleQuiz = { ruby, plain, pref, region, regionOf, near, items, more, byKey, GRADES, sign, KINDS, answer, rec, isDue, due, state, land, chart, where, choose, next, face, forms, formOf, subject, make: (it, form = 0) => form ? reask(it, form) : make(it), label, weighted, dayKey, get log() { return log; }, clear() { log = { items: {}, days: {} }; save(); } };
})(typeof self !== 'undefined' ? self : globalThis);
