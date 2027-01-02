// 陣取りシミュレーション本体(画面に依存しない)。ブラウザの画面・Worker・Node のどれからでも使う。
(function (root) {
  const REGIONS = [
    { name: '北海道', prefs: [0], cap: 0 },
    { name: '東北', prefs: [1, 2, 3, 4, 5, 6], cap: 3 },
    { name: '関東', prefs: [7, 8, 9, 10, 11, 12, 13], cap: 12 },
    { name: '中部', prefs: [14, 15, 16, 17, 18, 19, 20, 21, 22], cap: 22 },
    { name: '近畿', prefs: [23, 24, 25, 26, 27, 28, 29], cap: 26 },
    { name: '中国', prefs: [30, 31, 32, 33, 34], cap: 33 },
    { name: '四国', prefs: [35, 36, 37, 38], cap: 36 },
    { name: '九州・沖縄', prefs: [39, 40, 41, 42, 43, 44, 45, 46], cap: 39 },
  ];

  // 地方別決戦の分け方。北海道は1道だけで相手がいないので、東北といっしょにする
  const ZONES = [{ name: '北海道・東北', prefs: [0, ...REGIONS[1].prefs] }, ...REGIONS.slice(2)];

  // on: 使うかどうか / v: 効き目(0〜1)
  const DEFAULT_RULES = {
    size: { on: true, v: 0.3 },
    morale: { on: true, v: 0.4 },
    surround: { on: true, v: 0.5 },
    sea: { on: true },
    comeback: { on: false, v: 0.6 },
    capital: { on: false },
    revolt: { on: false, v: 0.3 },
    event: { on: true, v: 1.3 },
  };

  const GUARD = .85;                         // クイズで復活した直後の守りで、攻撃をはね返す割合
  const REVOLT_GUARD = [800, .95];           // 反乱で復活した県の守り: 続く戦闘数(3倍速で約8秒)と、攻撃をはね返す割合。土地が少ないので強めにする
  const HOME = [12000, .6];                  // 地元の守り: どの県も、もともとの自分の土地は取られにくい。守りがなくなる戦闘数と、開始直後に攻撃をはね返す割合。ずっと続くと決着が遅くなる(強さの差がないルールでは終わらない)ので、だんだん弱める

  // 地方別決戦だけで使う航路。東京の島・大崎上島・上島町は、ふだんの航路だと別の地方を通らないと行けないため(どれも実際にある船の便)
  const FERRY = [['港区', 12, '大島町', 12], ['竹原市', 33, '大崎上島町', 33], ['今治市', 37, '上島町', 37]];

  // 社会にちなんだイベント(一覧は events.js): 最初に起きる戦闘数(3倍速で約25秒)、続く長さ(約24秒)、次までの間(約16秒)、強くなる県の数、順位ごとの強さの割合。
  // 強さは、残っている県の中の順位で決まる(1位がいちばん強く、5位がいちばん弱い)。起きたときの5県は、終わるまで変えない
  const EVENTS = root.BattleEvents || [], EVENT = { first: 2500, last: 2400, gap: 1600, top: 5, power: [1.3, .87, .74, .62, .5] };      // power: 1位〜5位の強さ。ルールの「強くなる大きさ」(標準1.3)をかけて e の何乗かにする(1位は約5.4倍、5位は約1.9倍)
  const orders = new Map();
  function orderOf(def, region) {            // 全国の順位: [[県(8地方のときは地方)の番号, 全国の順位, 値], …]。8地方では、全県の値があるものだけ
    const key = def.id + (region ? '/' : ''); if (orders.has(key)) return orders.get(key); let L = null;
    if (!region) L = def.v ? def.v.map((v, i) => [i, v]) : def.top.map(x => Array.isArray(x) ? [...x] : [x]);
    else if (def.add) L = REGIONS.map((r, i) => { const v = r.prefs.map(p => def.v[p]); return [i, def.add === 'max' ? Math.max(...v) : v.reduce((a, b) => a + b, 0)]; });
    if (L && L[0].length > 1) { L = L.filter(x => x[1] > 0).sort((a, b) => (def.low ? a[1] - b[1] : b[1] - a[1]) || a[0] - b[0]); L = L.map(x => [x[0], L.findIndex(y => y[1] === x[1]) + 1, x[1]]); } else if (L) L = L.map((x, i) => [x[0], i + 1]);
    orders.set(key, L); return L;
  }

  const GRIT = [1600, .5];                   // 劣勢の底力: 続く戦闘数(3倍速で約16秒)と、始まる広さ(はじめの半分)。ずっと続くと決着が遅くなるので、1つの県で1回だけ

  function rng(seed) {                       // mulberry32
    let a = seed >>> 0;
    const f = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    f.at = v => v === undefined ? a : a = v | 0; return f;      // at(): いまの位置を読む / at(値): 続きから始める(途中保存用)
  }

  class Sim {
    constructor(map, { seed = 1, unit = 'pref', rules, league = false } = {}) {
      this.map = map; this.seed = seed; this.unit = unit; this.rand = rng(seed);
      // 地方別決戦: stage 1 は地方の中だけで戦い、全部の地方で勝者が決まると stage 2(勝者どうしの全国決戦)になる。0 はふつうの対戦
      this.league = league && unit === 'pref'; this.stage = this.league ? 1 : 0; this.zoneOf = []; ZONES.forEach((r, i) => r.prefs.forEach(p => this.zoneOf[p] = i));
      const n = map.cells.length;
      if (unit === 'region') {
        this.teams = REGIONS.map(r => ({ name: r.name, short: r.name, capital: map.capitals[r.cap] }));
        const of = []; REGIONS.forEach((r, i) => r.prefs.forEach(p => of[p] = i));
        this.home = Int16Array.from(map.cells, c => of[c[1]]);
      } else {
        this.teams = map.prefs.map((p, i) => ({ name: p, short: p === '北海道' ? p : p.slice(0, -1), capital: map.capitals[i] }));
        this.home = Int16Array.from(map.cells, c => c[1]);
      }
      const T = this.teams.length;
      this.owner = Int16Array.from(this.home);
      this.count = new Int32Array(T); for (const o of this.owner) this.count[o]++;
      this.start = Int32Array.from(this.count);
      this.peak = Int32Array.from(this.count);
      this.morale = new Float64Array(T);
      this.revived = new Uint8Array(T);
      this.help = new Float64Array(T);         // クイズ正解の勢い(遊ぶモードだけ)。少しずつ消える
      this.guard = new Float64Array(T);        // 復活直後の守りが切れる戦闘数
      this.wall = new Float64Array(T);         // その守りが攻撃をはね返す割合
      this.grit = new Float64Array(T);         // 劣勢の底力が切れる戦闘数(0: まだ使っていない)
      this.lift = new Float64Array(T);         // イベントで強くなっている割合(EVENT.power)
      this.event = null; this.next = EVENT.first; this.used = []; this.dice = rng(seed ^ 0x5bd1e995);      // 起きているイベント {id, end, tops} / 次に起きる戦闘数 / もう起きたもの / イベントを選ぶ乱数(戦いの乱数と分けて、OFFなら今までと同じ展開にする)
      this.alive = T; this.battles = 0; this.out = []; this.winner = -1; this.judged = false;
      const at = (name, p) => map.cells.findIndex(c => c[0] === name && c[1] === p);
      this.ferry = this.league ? FERRY.map(([a, p, b, q]) => [at(a, p), at(b, q)]) : [];
      const E = [...map.land.map(e => [e[0], e[1], 0]), ...map.sea.map(e => [e[0], e[1], 1]), ...this.ferry.map(e => [...e, 1])];
      this.ea = Int16Array.from(E, e => e[0]); this.eb = Int16Array.from(E, e => e[1]); this.es = Uint8Array.from(E, e => e[2]);
      this.inc = Array.from({ length: n }, () => []);
      E.forEach((e, i) => { this.inc[e[0]].push(i); this.inc[e[1]].push(i); });
      this.zone = Uint8Array.from(map.cells, c => this.zoneOf[c[1]]); this.zsize = new Int32Array(ZONES.length); for (const z of this.zone) this.zsize[z]++;      // 市区町村ごとの地方 / 地方の広さ
      this.zalive = Int32Array.from(ZONES, r => r.prefs.length); this.zfront = new Int32Array(ZONES.length);      // 地方に残っている県の数 / 地方の中の境目の数
      this.setRules(rules || DEFAULT_RULES);
    }

    setRules(rules) {                        // 対戦中の変更も可
      this.rules = JSON.parse(JSON.stringify(rules)); if (this.event && !this.rules.event?.on) this._calm();
      this.front = []; this.pos = new Int32Array(this.ea.length).fill(-1); this.zfront.fill(0);
      for (let e = 0; e < this.ea.length; e++) this._edge(e);
    }

    _shut(e) { return this.es[e] && !this.rules.sea.on || this.stage === 1 && this.zone[this.ea[e]] !== this.zone[this.eb[e]]; }   // 通れない境目(航路OFF・地方決戦の間の地方の境)
    _edge(e) {                               // 境目リストを最新にする
      const want = this.owner[this.ea[e]] !== this.owner[this.eb[e]] && !this._shut(e), p = this.pos[e];
      if (want && p < 0) { this.pos[e] = this.front.length; this.front.push(e); this.zfront[this.zone[this.ea[e]]]++; }
      else if (!want && p >= 0) { this.zfront[this.zone[this.ea[e]]]--; const l = this.front.pop(); if (l !== e) { this.front[p] = l; this.pos[l] = p; } this.pos[e] = -1; }
    }

    _held(cell, team) {                      // cell のまわりを team が囲んでいる割合
      let a = 0, n = 0;
      for (const e of this.inc[cell]) { if (this._shut(e)) continue; n++; if (this.owner[this.ea[e] === cell ? this.eb[e] : this.ea[e]] === team) a++; }
      return n ? a / n : 0;
    }

    strength(t) {
      const R = this.rules; let s = 1;
      if (R.size.on) s *= Math.pow(this.count[t], R.size.v);
      if (R.morale.on) s *= Math.exp(this.morale[t] * R.morale.v * 1.2);
      if (R.comeback.on && this.grit[t] > this.battles) s *= 1 + 3 * R.comeback.v * Math.max(0, 1 - this.count[t] / this.start[t]);
      if (this.lift[t]) s *= Math.exp(this.lift[t] * R.event.v);
      return this.help[t] ? s * Math.exp(this.help[t]) : s;
    }

    // --- イベント ---
    _calm() { this.event = null; this.lift.fill(0); this.next = this.battles + EVENT.gap; }
    topsOf(def) {                            // 残っている県の中の上位5県まで: [[県, 残りの中の順位, 全国の順位, 値], …]。順位が決められないときは null
      const o = orderOf(def, this.unit === 'region'); if (!o) return null;
      const live = o.filter(x => this.count[x[0]] > 0), n = Math.min(EVENT.top, this.alive); if (!def.v && live.length < n && (!def.vague || def.vague.some(p => this.count[p] > 0))) return null;      // 上位しか分からない統計では、足りない分の順位が分からない。順位のあいまいな県(vague)が全部脱落していれば、残りは0の県だけなので分かる
      let k = Math.min(n, live.length); if (live[k] && live[k][1] === live[k - 1][1]) while (k && live[k - 1][1] === live[n][1]) k--;      // 5位と6位が同じ順位なら、その同じ順位の県は入れない
      if (k < Math.min(3, this.alive) || live[0][1] === live[k - 1][1]) return null; const t = live.slice(0, k);
      return t.map(x => [x[0], t.findIndex(y => y[1] === x[1]) + 1, x[1], ...x.slice(2)]);
    }
    _event(ev) {
      if (this.event) { if (this.battles >= this.event.end) { this._calm(); ev.event = 'end'; } return; }
      if (this.battles < this.next) return; const last = EVENTS.find(e => e.id === this.used.at(-1))?.k, by = {};
      for (const e of EVENTS) { if (this.used.includes(e.id)) continue; const tops = this.topsOf(e); if (tops && (this.stage !== 1 || tops.some(([t]) => this.zalive[this.zoneOf[t]] > 1))) (by[e.k] ||= []).push([e.id, tops]); }
      const ks = Object.keys(by), k2 = ks.length > 1 ? ks.filter(k => k !== last) : ks; if (!ks.length) { this.next = this.battles + EVENT.gap; return; }
      let x = this.dice() * k2.reduce((a, k) => a + Math.sqrt(by[k].length), 0); const k = k2.find(k => (x -= Math.sqrt(by[k].length)) < 0) || k2[0], [id, tops] = by[k][Math.floor(this.dice() * by[k].length)];      // 分野を先に選ぶ。数の多い分野が少し選ばれやすい
      this.event = { id, end: this.battles + EVENT.last, tops }; this.used.push(id); for (const [t, r] of tops) this.lift[t] = EVENT.power[r - 1]; ev.event = 'start';
    }

    _give(cell, to, ev) {
      const from = this.owner[cell];
      this.owner[cell] = to; this.count[from]--; this.count[to]++;
      if (this.count[to] > this.peak[to]) this.peak[to] = this.count[to];
      if (this.rules.comeback.on && !this.grit[from] && this.count[from] > 0 && this.count[from] <= this.start[from] * GRIT[1]) this.grit[from] = this.battles + GRIT[0];
      ev.changes.push([cell, from, to]);
      for (const e of this.inc[cell]) this._edge(e);
    }

    _drop(t, by, ev, why) {
      this.out.unshift({ team: t, by, rank: this.alive, why, at: this.battles }); this.alive--;
      ev.out = this.out[0]; (ev.outs ||= []).push(this.out[0]);
      const z = this.zoneOf[t]; if (this.stage === 1 && --this.zalive[z] === 1) ev.zone = z;      // この地方の勝者が決まった
      if (this.alive === 1) { this.winner = this.count.findIndex(c => c > 0); ev.win = this.winner; }
    }

    step() {
      if (this.winner >= 0) return null;
      const ev = { changes: [] }, r = this.rand, R = this.rules;
      if (this.stage === 1) { const z = this.zalive.findIndex((n, i) => n > 1 && !this.zfront[i]); if (z >= 0) return this._settle(z, ev); if (this.zalive.every(n => n === 1)) return this._final(ev); }
      if (!this.front.length) {              // 攻め込める境目がない → 領土数で判定
        const left = [...this.count.keys()].filter(t => this.count[t] > 0).sort((a, b) => this.count[a] - this.count[b]);
        this.judged = true;
        for (const t of left.slice(0, -1)) { this.out.unshift({ team: t, by: -1, rank: this.alive--, why: 'judge', at: this.battles }); }
        ev.win = this.winner = left[left.length - 1]; ev.judged = true;
        return ev;
      }
      this.battles++; if (R.event?.on) this._event(ev);
      if (this.battles % 250 === 1) for (let t = 0; t < this.morale.length; t++) {    // 士気はゆるやかに上下する
        const g = Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
        this.morale[t] = this.morale[t] * 0.93 + g * 0.37;
        if (this.help[t]) this.help[t] = this.help[t] < .02 ? 0 : this.help[t] * .88;
      }
      if (R.revolt.on && this.alive > 4 && r() < R.revolt.v / 60) { this._revolt(ev); if (ev.changes.length) return ev; }
      const e = this.front[Math.floor(r() * this.front.length)];
      const a = this.ea[e], b = this.eb[e], A = this.owner[a], B = this.owner[b];
      let wa = this.strength(A), wb = this.strength(B);
      if (R.surround.on) { const k = R.surround.v * 4; wa *= Math.pow(0.15 + this._held(b, A), k); wb *= Math.pow(0.15 + this._held(a, B), k); }
      const x = r() * (wa + wb), aw = x < wa, W = aw ? A : B, L = aw ? B : A, cell = aw ? b : a;
      const wall = Math.max(this.guard[L] > this.battles ? this.wall[L] : 0, this.home[cell] === L ? HOME[1] * Math.max(0, 1 - this.battles / HOME[0]) : 0);      // 復活直後の守りと、地元の守り
      if (wall && (aw ? x / wa : (x - wa) / wb) < wall) { ev.guard = L; return ev; }   // はね返した: 負けても取られない
      ev.from = aw ? a : b; ev.to = cell; ev.sea = this.es[e] === 1;
      this._take(cell, W, ev);
      return ev;
    }

    // --- 地方別決戦 ---
    champ(z) { return this.zalive[z] === 1 ? ZONES[z].prefs.find(p => this.count[p] > 0) : -1; }   // 地方の勝者(決まるまでは -1)
    lead(z) { return ZONES[z].prefs.reduce((a, p) => this.count[p] > this.count[a] ? p : a); }      // いま、その地方でいちばん広い県
    _settle(z, ev) {                         // 海をこえられず、攻め込める境目がなくなった地方: いちばん広い県の勝ち。残りの土地も勝者のものにする
      const W = this.lead(z), left = ZONES[z].prefs.filter(p => p !== W && this.count[p] > 0).sort((a, b) => this.count[a] - this.count[b]);
      for (const t of left) { for (let i = 0; i < this.owner.length; i++) if (this.owner[i] === t) this._give(i, W, ev); this._drop(t, W, ev, 'judge'); }
      return ev;
    }
    _final(ev) { this.stage = 2; this.start.set(this.count); this.setRules(this.rules); ev.stage = 2; return ev; }   // 全部の地方で勝者が決まった → 地方の境を開いて全国決戦へ

    _take(cell, W, ev) {                     // W が cell を取る。県庁の陥落と脱落もここで決まる
      const L = this.owner[cell]; this._give(cell, W, ev);
      const cap = this.rules.capital.on && cell === this.teams[L].capital && this.count[L] > 0;
      if (cap) { ev.capital = L; for (let i = 0; i < this.owner.length; i++) if (this.owner[i] === L) this._give(i, W, ev); }
      if (this.count[L] === 0) this._drop(L, W, ev, cap ? 'capital' : 'land');
    }

    _back(t) { this.alive++; if (this.stage === 1) this.zalive[this.zoneOf[t]]++; this.out = this.out.filter(x => x.team !== t); this.out.forEach((x, i) => x.rank = this.alive + 1 + i); }

    // --- 県を選んで遊ぶモード用 ---
    near(cell, n, ok) {                      // cell から近い順に、ok を満たす市区町村を n 個まで。同じ県の土地を先に選ぶ
      const p = this.map.cells[cell][1], mark = new Set([cell]), q = [cell], later = [], got = [];
      while ((q.length || later.length) && got.length < n) {
        const c = q.length ? q.shift() : later.shift(); if (ok(c)) got.push(c);
        for (const e of this.inc[c]) { if (this._shut(e)) continue; const d = this.ea[e] === c ? this.eb[e] : this.ea[e]; if (mark.has(d)) continue; mark.add(d); if (ok(d) || got.length === 0) (this.map.cells[d][1] === p ? q : later).push(d); }
      }
      return got;
    }
    boost(t, cell, n, help = 0) {            // クイズに正解: cell のまわりをまとめて取り、しばらく勢いがつく
      const ev = { changes: [] };
      if (this.winner >= 0 || !this.count[t]) return ev;
      this.help[t] = Math.min(1.2, this.help[t] + help); this.morale[t] = Math.max(this.morale[t], .45);   // 低くなった士気も「高い」まで上がる
      for (const c of this.near(cell, n, c => this.owner[c] !== t)) { if (this.winner >= 0) break; if (this.owner[c] !== t) this._take(c, t, ev); }
      return ev;
    }
    revive(t, n, help = 0, guard = 0) {                 // 復活クイズに正解: 県庁のまわりから再開。元の土地を先に、足りなければ周りの土地も。相手を脱落はさせない
      const ev = { changes: [] }, cap = this.teams[t].capital;
      if (this.winner >= 0 || this.count[t]) return ev;
      const home = this.near(cap, n, c => this.home[c] === t), more = home.length < n ? this.near(cap, n, c => this.home[c] !== t).slice(0, n - home.length) : [];
      for (const c of [...home, ...more]) if (this.count[this.owner[c]] > 1) this._give(c, t, ev);
      if (ev.changes.length) { this._back(t); this.help[t] = help; this.morale[t] = Math.max(this.morale[t], 0); this.guard[t] = this.battles + guard; this.wall[t] = GUARD; ev.revive = t; }
      return ev;
    }
    _field(t) { const z = this.zoneOf[t]; return this.stage === 1 ? [this.zalive[z], ZONES[z].prefs.length, this.zsize[z]] : [this.alive, this.teams.length, this.owner.length]; }   // いま戦っている範囲の [残りの県, はじめの県, 広さ]。地方決戦の間は自分の地方だけ
    pinch(t, max = 3) { const [n, , size] = this._field(t); return this.count[t] ? 1 + (max - 1) * Math.max(0, 1 - this.count[t] * n / size) : 1; }   // 劣勢のときのゲージの速さ(残っている県の平均より領土が少ないほど速い。1〜max倍)
    gain(t, n) { const [a, all] = this._field(t); return Math.round(n * this.pinch(t, 2) * Math.sqrt(all / a)); }   // 正解で取れる数。劣勢ほど多く(最大2倍)、残りの県が減るほど多い(10県で約2倍、5県で約3倍)
    reviveSize(t, k = .35, min = 12) { const [n, , size] = this._field(t); return Math.max(min, Math.round(size / (this.stage === 1 ? n + 1 : n) * k)); }   // 残っている県の平均の広さに合わせる(終盤ほど広い)
    edgesOf(t) { const o = []; for (const e of this.front) { const a = this.ea[e], b = this.eb[e]; if (this.owner[a] === t) o.push([a, b]); else if (this.owner[b] === t) o.push([b, a]); } return o; }   // [自分の土地, 相手の土地]

    _revolt(ev) {                            // 奪われた土地が元の持ち主に戻る。脱落した側の復活は1回まで
      const c = Math.floor(this.rand() * this.owner.length), h = this.home[c], o = this.owner[c];
      if (h === o || (this.count[h] === 0 && this.revived[h])) return; if (this.stage === 1 && this.zalive[this.zone[c]] < 3 || this.stage === 2 && !this.count[h]) return;      // 地方決戦では、残り2県になったら起きない(いつまでも決まらなくなるため)。全国決戦では、負けた県は戻らない(勝者どうしの戦いのため)
      const grp = [c]; for (const e of this.inc[c]) { const d = this.ea[e] === c ? this.eb[e] : this.ea[e]; if (!this.es[e] && this.home[d] === h && this.owner[d] === o) grp.push(d); }
      if (this.count[o] <= grp.length) return;
      if (this.count[h] === 0) { this.revived[h] = 1; this._back(h); ev.revive = h; this.guard[h] = this.battles + REVOLT_GUARD[0]; this.wall[h] = REVOLT_GUARD[1]; }
      ev.revolt = h;
      for (const d of grp) this._give(d, h, ev);
    }

    // --- 途中保存 ---
    dump() { const A = Array.from; return { owner: A(this.owner), peak: A(this.peak), morale: A(this.morale), help: A(this.help), guard: A(this.guard), wall: A(this.wall), grit: A(this.grit), revived: A(this.revived), front: this.front, out: this.out, battles: this.battles, winner: this.winner, judged: this.judged, rand: this.rand.at(), ev: { now: this.event, next: this.next, used: this.used, dice: this.dice.at() }, ...(this.league ? { stage: this.stage, start: A(this.start) } : {}) }; }
    load(d) {                                // dump() の続きから始める。こわれた記録や、地図が変わる前の記録なら何も変えずに false
      const n = this.owner.length, T = this.teams.length, int = (v, a, b) => Number.isInteger(v) && v >= a && v < b, nums = (a, l) => Array.isArray(a) && a.length === l && a.every(Number.isFinite);
      if (d && !d.grit) d = { ...d, grit: new Array(T).fill(0) };      // 底力が時間限定になる前の記録
      if (!d || !nums(d.owner, n) || !d.owner.every(o => int(o, 0, T)) || !['peak', 'morale', 'help', 'guard', 'wall', 'grit', 'revived'].every(k => nums(d[k], T)) || !int(d.battles, 0, 1e9) || !int(d.winner, -1, T) || !Number.isInteger(d.rand) || !Array.isArray(d.front) || !Array.isArray(d.out)) return false;
      const count = new Int32Array(T), gone = new Set(d.out.map(o => o?.team)); for (const o of d.owner) count[o]++;
      if (gone.size !== d.out.length || !d.out.every((o, i) => int(o.team, 0, T) && int(o.by, -1, T) && o.rank === T - d.out.length + 1 + i) || !d.judged && count.some((c, t) => c > 0 === gone.has(t)) || d.winner >= 0 !== (d.out.length === T - 1) || gone.has(d.winner)) return false;
      const za = new Int32Array(ZONES.length); count.forEach((c, t) => { if (c > 0 && this.league) za[this.zoneOf[t]]++; });
      if (!!d.stage !== this.league || this.league && (!int(d.stage, 1, 3) || !nums(d.start, T) || d.stage === 1 && (za.some(n => !n) || d.owner.some((o, i) => this.zoneOf[o] !== this.zone[i])))) return false;
      const E = d.ev, tm = EVENTS.length && E?.now; if (E && (!int(E.next, 0, 2e9) || !Array.isArray(E.used) || !Number.isInteger(E.dice) || tm && (!EVENTS.some(e => e.id === tm.id) || !int(tm.end, 0, 2e9) || !Array.isArray(tm.tops) || !tm.tops.length || !tm.tops.every(x => Array.isArray(x) && int(x[0], 0, T) && int(x[1], 1, EVENT.top + 1) && int(x[2], 1, 48))))) return false;
      this.lift.fill(0); this.event = tm ? { id: tm.id, end: tm.end, tops: tm.tops.map(x => [...x]) } : null; if (tm) for (const [t, r] of tm.tops) this.lift[t] = EVENT.power[r - 1];
      if (E) { this.next = E.next; this.used = [...E.used]; this.dice.at(E.dice); } else this.next = d.battles + EVENT.gap;      // イベントができる前の記録には ev がない
      if (this.league) { this.stage = d.stage; this.start.set(d.start); this.zalive.set(za); }
      this.owner.set(d.owner); this.count.set(count); for (const k of ['peak', 'morale', 'help', 'guard', 'wall', 'grit', 'revived']) this[k].set(d[k]);
      this.out = d.out.map(o => ({ ...o })); this.alive = T - d.out.length; this.battles = d.battles; this.winner = d.winner; this.judged = !!d.judged; this.rand.at(d.rand); this.setRules(this.rules);
      if (d.front.length === this.front.length && new Set(d.front).size === d.front.length && d.front.every(e => this.pos[e] >= 0)) { this.front = [...d.front]; this.front.forEach((e, i) => this.pos[e] = i); }      // 並び順までそろえると、保存しなかったときと同じ展開になる
      return true;
    }

    run(max = 5e6) { while (this.winner < 0 && this.battles < max) this.step(); return this.winner; }
    ranking() { return [...this.count.keys()].filter(t => this.count[t] > 0).sort((a, b) => this.count[b] - this.count[a] || a - b); }
  }

  root.BattleSim = { Sim, DEFAULT_RULES, REGIONS, ZONES, EVENT };
})(typeof self !== 'undefined' ? self : globalThis);
