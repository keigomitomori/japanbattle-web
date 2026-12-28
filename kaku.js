// 手書きの漢字の形の採点(画面に依存しない)。線の順番と向きは見ない。2画をつなげて書いた字や、1画を2回に分けて書いた字も受けつける。
// お手本の線と書いた線を、形と場所がいちばん近くなるように1対1で組にする。その組から全体のゆがみ(大きさ・かたむき・ゆるやかなずれ)を
// 求めて取り除くことをくり返し、最後に残った「組にならない線」と「線ごとのずれ」で採点する。
(function (root) {
  const K = 12, GAP = .62, JOIN = .65;       // 1画の点の数 / 組にならない線1本の重さ / つなげてよい端どうしの距離(字の広がりを1とする)
  const len = s => { let l = 0; for (let i = 2; i < s.length; i += 2) l += Math.hypot(s[i] - s[i - 2], s[i + 1] - s[i - 1]); return l; };
  function even(s, n = K) {                  // 等間隔の n 点にする
    const L = len(s), o = new Float64Array(n * 2); let i = 2, a = 0, l = Math.hypot(s[2] - s[0], s[3] - s[1]) || 0; if (s.length < 4 || !L) { for (let k = 0; k < n; k++) { o[k * 2] = s[0]; o[k * 2 + 1] = s[1]; } return o; }
    for (let k = 0; k < n; k++) { const t = L * k / (n - 1); while (a + l < t && i < s.length - 2) { a += l; i += 2; l = Math.hypot(s[i] - s[i - 2], s[i + 1] - s[i - 1]); } const q = l ? Math.min(1, Math.max(0, (t - a) / l)) : 0; o[k * 2] = s[i - 2] + (s[i] - s[i - 2]) * q; o[k * 2 + 1] = s[i - 1] + (s[i + 1] - s[i - 1]) * q; }
    return o;
  }
  function unhook(s) {                       // 終わりの「はね」を落とした形(はねの有無は採点しない)。はねがなければ null
    const n = 24, p = even(s, n), at = (i, j) => [p[j * 2] - p[i * 2], p[j * 2 + 1] - p[i * 2 + 1]];
    for (let i = n - 2; i >= n * .68; i--) { const a = at(i - 3, i), b = at(i, n - 1), c = (a[0] * b[0] + a[1] * b[1]) / (Math.hypot(...a) * Math.hypot(...b) || 1); if (c < .3) return Array.from(p.slice(0, i * 2 + 2)); }
    return null;
  }
  const flip = s => { const o = new Float64Array(s.length); for (let i = 0; i < s.length; i += 2) { o[i] = s[s.length - 2 - i]; o[i + 1] = s[s.length - 1 - i]; } return o; };
  function gap(a, b) {                       // 2つの線のずれ(向きは良いほう)。位置のずれ + 線の向きのずれ
    let r = 9; for (const c of [b, flip(b)]) {
      let s = 0, t = 0; for (let i = 0; i < a.length; i += 2) { s += Math.hypot(a[i] - c[i], a[i + 1] - c[i + 1]); }
      const m = a.length - 2, h = K & ~1; for (const [i, j] of [[0, h], [h, m], [0, m]]) t += Math.hypot(a[j] - a[i] - c[j] + c[i], a[j + 1] - a[i + 1] - c[j + 1] + c[i + 1]);
      r = Math.min(r, s / K + t / 3 * .35);
    } return r;
  }
  function hung(C, N) {                      // 割り当て問題。C は N×N
    const u = new Float64Array(N + 1), v = new Float64Array(N + 1), p = new Int32Array(N + 1), way = new Int32Array(N + 1);
    for (let i = 1; i <= N; i++) { p[0] = i; let j0 = 0; const mn = new Float64Array(N + 1).fill(Infinity), used = new Uint8Array(N + 1);
      do { used[j0] = 1; const i0 = p[j0]; let dl = Infinity, j1 = 0; for (let j = 1; j <= N; j++) if (!used[j]) { const c = C[(i0 - 1) * N + j - 1] - u[i0] - v[j]; if (c < mn[j]) { mn[j] = c; way[j] = j0; } if (mn[j] < dl) { dl = mn[j]; j1 = j; } } for (let j = 0; j <= N; j++) if (used[j]) { u[p[j]] += dl; v[j] -= dl; } else mn[j] -= dl; j0 = j1; } while (p[j0]);
      do { const j1 = way[j0]; p[j0] = p[j1]; j0 = j1; } while (j0); }
    const r = new Int32Array(N); for (let j = 1; j <= N; j++) r[p[j] - 1] = j - 1; return r;
  }
  const near = (t, u) => Math.min(gap(t.p, u.p), t.q ? gap(t.q, u.p) : 9, u.q ? gap(t.p, u.q) : 9, GAP * 2.2);      // t, u: {p: 点, q: はねなし, id: 元の線の番号たち}
  function solve(G, n, m) {                  // G[i][j]: お手本 i と書いた線 j のずれ
    const N = Math.max(n, m), C = new Float64Array(N * N).fill(GAP); for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) C[i * N + j] = G[i][j];
    const r = hung(C, N), M = []; let sum = 0; for (let i = 0; i < N; i++) { const c = C[i * N + r[i]]; sum += c; if (i < n && r[i] < m) M.push([i, r[i], c]); } return { M, sum, N };
  }
  function covers(w, x) {                    // つないだ線 w の2つの部分のどちらにも、線 x が通っているか
    const X = even(x.s, 32); return w.parts.every(p => { const q = even(p, 8); let s = 0, far = 0; for (let i = 0; i < 16; i += 2) { let d = 9; for (let k = 0; k < 64; k += 2) d = Math.min(d, Math.hypot(q[i] - X[k], q[i + 1] - X[k + 1])); s += d; if (d > .3) far++; } return s / 8 < .2 && far < 3; });
  }
  const mk = (s, id) => { const h = unhook(s); return { s, p: even(s), q: h && even(h), id }; };
  function joins(A) {                        // 端が近い2本をつないだ線の候補
    const o = []; for (let i = 0; i < A.length; i++) for (let j = 0; j < A.length; j++) if (i !== j) for (const a of i < j ? [A[i].s, flip(A[i].s)] : [A[i].s]) for (const b of i < j ? [A[j].s] : [A[j].s, ]) { const n = a.length, d = Math.hypot(a[n - 2] - b[0], a[n - 1] - b[1]); if (d < JOIN) o.push([i, j, { ...mk([...a, ...b], [...A[i].id, ...A[j].id]), parts: [a, b] }]); }
    for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) { const a = A[i].s, b = flip(A[j].s), n = a.length; if (Math.hypot(a[n - 2] - b[0], a[n - 1] - b[1]) < JOIN) o.push([i, j, { ...mk([...a, ...b], [...A[i].id, ...A[j].id]), parts: [a, b] }]); }
    return o;
  }
  function best(T, U, join) {                // 本数がちがうときは、多いほうの2本をつないでみて、よくなるなら採用する
    let G = T.map(t => U.map(u => near(t, u))), r = solve(G, T.length, U.length), joined = 0;
    while (join && T.length !== U.length && Math.abs(T.length - U.length) < 5 && joined < 4) {
      const big = T.length > U.length, L = big ? T : U, S = big ? U : T; let b = null;
      for (const [i, j, w] of joins(L)) {
        const row = S.map(x => { const g = big ? near(w, x) : near(x, w); return g < GAP * 1.3 && covers(w, x) ? g : GAP * 2.2; }); if (Math.min(...row) > GAP * 1.3) continue; const keep = (_, k) => k !== i && k !== j;
        const H = big ? [...G.filter(keep), row] : G.map((g, k) => [...g.filter(keep), row[k]]), X = [...L.filter(keep), w], q = big ? solve(H, X.length, S.length) : solve(H, S.length, X.length); if (!b || q.sum < b.q.sum) b = { q, X, H };
      }
      if (!b || b.q.sum + .05 > r.sum) break; joined++; r = b.q; G = b.H; if (big) T = b.X; else U = b.X;
    }
    return { ...r, T, U, joined };
  }
  function norm(S) { let L = 0, mx = 0, my = 0, vx = 0, vy = 0; const P = []; for (const s of S) { const l = len(s), n = Math.max(2, Math.ceil(l * 30)), e = even(s, n); for (let i = 0; i < n; i++) P.push([e[i * 2], e[i * 2 + 1], (l || .001) / n]); L += l || .001; } for (const p of P) { mx += p[0] * p[2] / L; my += p[1] * p[2] / L; } for (const p of P) { vx += (p[0] - mx) ** 2 * p[2] / L; vy += (p[1] - my) ** 2 * p[2] / L; } return { mx, my, vx: Math.sqrt(vx) || .001, vy: Math.sqrt(vy) || .001 }; }
  function affine(A, B, R) { const n = A.length; let sx = 0, sy = 0, ux = 0, uy = 0; for (let i = 0; i < n; i++) { sx += A[i][0] / n; sy += A[i][1] / n; ux += B[i][0] / n; uy += B[i][1] / n; } let xx = R, xy = 0, yy = R; const a = [R, 0], b = [0, R]; for (let i = 0; i < n; i++) { const x = A[i][0] - sx, y = A[i][1] - sy, X = B[i][0] - ux, Y = B[i][1] - uy; xx += x * x; xy += x * y; yy += y * y; a[0] += x * X; a[1] += y * X; b[0] += x * Y; b[1] += y * Y; } const D = xx * yy - xy * xy, s = c => [(c[0] * yy - c[1] * xy) / D, (c[1] * xx - c[0] * xy) / D], p = s(a), q = s(b); return (x, y) => [ux + p[0] * (x - sx) + p[1] * (y - sy), uy + q[0] * (x - sx) + q[1] * (y - sy)]; }
  const move = (S, f) => S.map(s => { const o = new Array(s.length); for (let i = 0; i < s.length; i += 2) { const p = f(s[i], s[i + 1]); o[i] = p[0]; o[i + 1] = p[1]; } return o; });
  function pts(r) { const A = [], B = []; for (const [i, j, c] of r.M) { if (c >= GAP) continue; const a = r.U[j].p; let b = r.T[i].p; const f = flip(b); let d = 0, e = 0; for (let k = 0; k < a.length; k++) { d += (a[k] - b[k]) ** 2; e += (a[k] - f[k]) ** 2; } if (e < d) b = f; for (let k = 0; k < a.length; k += 4) { A.push([a[k], a[k + 1]]); B.push([b[k], b[k + 1]]); } } return [A, B]; }
  function box(S) { let a = 9, b = 9, c = -9, d = -9; for (const s of S) for (let i = 0; i < s.length; i += 2) { a = Math.min(a, s[i]); c = Math.max(c, s[i]); b = Math.min(b, s[i + 1]); d = Math.max(d, s[i + 1]); } return { mx: (a + c) / 2, my: (b + d) / 2, vx: Math.max(c - a, .02) / 3.4, vy: Math.max(d - b, .02) / 3.4 }; }
  function compare(tmpl, user) {
    if (!user.length) return { score: 9, worst: 9, mean: 9, lost: tmpl.length, spare: 0, joined: 0, bad: [], squash: 1 };
    const p = fit(tmpl, user, norm), q = fit(tmpl, user, box); return q.score < p.score ? q : p;
  }
  function fit(tmpl, user, how) {
    const a = how(tmpl), b = how(user), ra = a.vx / a.vy, rb = b.vx / b.vy, sq = Math.sqrt(Math.max(1 / 1.4, Math.min(1.4, ra / rb)) / (ra / rb)), g = Math.sqrt(a.vx * a.vy), gb = Math.sqrt(b.vx * b.vy);
    // お手本は縦横比を保って広がりを1に、書いた字は縦横比の差を1.4倍までそろえる
    const ax = Math.sqrt(ra), bx = Math.sqrt(ra) / sq, TS = move(tmpl, (x, y) => [(x - a.mx) / g, (y - a.my) / g]), T = TS.map((s, i) => mk(s, [i])); let US = move(user, (x, y) => [(x - b.mx) / b.vx * ax / sq, (y - b.my) / b.vy / ax * sq]);
    let r; for (let it = 0; it < 4; it++) {
      r = best(T, US.map((s, i) => mk(s, [i])), it === 3); if (it === 3) break; const [A, B] = pts(r); if (A.length < 5) break; const f = affine(A, B, it ? 1.5 : 4); US = move(US, f);
      if (it) { const X = A.map(p => f(...p)), h = it === 1 ? .6 : .45; US = move(US, (x, y) => { let w = it === 1 ? 5 : 3.5, dx = 0, dy = 0; for (let i = 0; i < X.length; i++) { const q = Math.exp(-((x - X[i][0]) ** 2 + (y - X[i][1]) ** 2) / (2 * h * h)); w += q; dx += q * (B[i][0] - X[i][0]); dy += q * (B[i][1] - X[i][1]); } return [x + dx / w, y + dy / w]; }); }
    }
    const M = r.M, c = M.map(m => m[2]), lost = r.T.length - M.length, spare = r.U.length - M.length, hit = new Set(M.filter(m => m[2] < GAP * .8).flatMap(m => r.T[m[0]].id));
    return { score: r.sum / r.N + r.joined * .02, worst: Math.max(...c), mean: c.reduce((x, y) => x + y, 0) / c.length, lost, spare, joined: r.joined, squash: Math.max(sq, 1 / sq), bad: tmpl.map((_, i) => i).filter(i => !hit.has(i)) };
  }
  /* 採点。S: 書いた線 [[x, y, x, y, …], …](0〜1くらいの座標)。基準の値は県名以外の漢字150字で決めた */
  const cache = {}, line = c => cache[c] ||= root.KAKU.line[c].split(',').map(s => s.split(' ').map(v => v / 200));
  function judge(c, S) {
    S = S.filter(s => len(s) > .012); const r = compare(line(c), S); let who = '', b = 9; for (const o of root.KAKU.like[c]) { const q = compare(line(o), S); if (q.score < b) { b = q.score; who = o; } }
    const why = !S.length ? 'none' : b <= r.score && b < .5 ? 'like' : r.score > .5 ? 'far' : r.lost ? 'lost' : r.spare ? 'spare' : b <= r.score || r.worst > 1.1 ? 'far' : '';
    return { ok: !why, why, who, score: r.score, other: b, worst: r.worst, bad: r.bad };
  }
  root.Kaku = { compare, len, judge, line };
})(typeof self !== 'undefined' ? self : globalThis);
