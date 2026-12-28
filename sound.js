// BGMと効果音。すべてその場で合成する(音声ファイルは使わない)。
(function () {
  const f = m => 440 * Math.pow(2, (m - 69) / 12);
  class Sound {
    constructor(ctx) {
      this.c = ctx || new (window.AudioContext || window.webkitAudioContext)();
      const c = this.c; this.out = c.createGain(); this.lim = c.createDynamicsCompressor();
      this.lim.threshold.value = -8; this.lim.ratio.value = 12; this.lim.attack.value = .002; this.lim.release.value = .12;
      const sh = c.createWaveShaper(), cv = new Float32Array(1025); for (let i = 0; i < 1025; i++) { const x = i / 512 - 1, a = Math.abs(x); cv[i] = Math.sign(x) * (a < .7 ? a : .7 + .25 * Math.tanh((a - .7) / .25)); } sh.curve = cv;   // 音割れ防止
      this.out.connect(this.lim).connect(sh).connect(c.destination);
      this.bgm = c.createGain(); this.se = c.createGain(); this.duck = c.createGain();
      this.bgm.connect(this.duck).connect(this.out); this.se.connect(this.out);
      this.bgm.gain.value = .55; this.se.gain.value = 1;
      const n = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.nb = n;
      this.mode = null; this.level = 0; this.nextTick = 0;
    }
    tone(t, midi, len, { type = 'triangle', g = .2, to = this.se, a = .004, slide = 0, cut = 0 } = {}) {
      const c = this.c, o = c.createOscillator(), v = c.createGain(); o.type = type; o.frequency.setValueAtTime(f(midi), t);
      if (slide) o.frequency.exponentialRampToValueAtTime(f(midi + slide), t + len);
      v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + a); v.gain.exponentialRampToValueAtTime(.0005, t + len);
      let h = o; if (cut) { const q = c.createBiquadFilter(); q.type = 'lowpass'; q.frequency.value = cut; o.connect(q); h = q; }
      h.connect(v).connect(to); o.start(t); o.stop(t + len + .02);
    }
    noise(t, len, { g = .2, type = 'highpass', hz = 5000, end = 0, to = this.se, a = .002, q = .7 } = {}) {
      const c = this.c, s = c.createBufferSource(), v = c.createGain(), b = c.createBiquadFilter(); s.buffer = this.nb; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(hz, t);
      if (end) b.frequency.exponentialRampToValueAtTime(end, t + len);
      v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + a); v.gain.exponentialRampToValueAtTime(.0005, t + len);
      s.connect(b).connect(v).connect(to); s.start(t, Math.random()); s.stop(t + len + .02);
    }
    // --- 効果音 ---
    tick() {                                 // 澄んだ短い電子音。高さは一定(約2600Hz)で、すぐ消える。間隔だけ少し揺らす
      const t = this.c.currentTime; if (t < this.nextTick) return; this.nextTick = t + .055 + Math.random() * .025;
      this.tone(t, 99.755, .055, { type: 'sine', g: .055, a: .001 });
    }
    boom(t, g = 1) { this.tone(t, 45, .7, { type: 'sine', g: .8 * g, slide: -22 }); this.noise(t, .5, { g: .26 * g, hz: 3500, end: 1200 }); this.noise(t, .12, { g: .3 * g, type: 'lowpass', hz: 900 }); }
    drop() { const t = this.c.currentTime; this.boom(t, .8); this.dip(t, .5, .35); }
    chime(big) { const t = this.c.currentTime; this.boom(t, .9); this.dip(t, .35, 1.1); [72, 76, 79, 84].forEach((m, i) => { this.tone(t + .12 + i * .11, m, .9, { g: .24 }); this.tone(t + .12 + i * .11, m + 12, .5, { type: 'sine', g: .1 }); }); if (big) this.tone(t + .56, 88, 1.4, { g: .2 }); }
    revive() { const t = this.c.currentTime; [67, 71, 74].forEach((m, i) => this.tone(t + i * .07, m, .5, { type: 'square', g: .08, cut: 3000 })); }
    // 県を選んで遊ぶモード
    charge() { const t = this.c.currentTime; [79, 86].forEach((m, i) => this.tone(t + i * .08, m, .22, { g: .16 })); }
    quizIn() { const t = this.c.currentTime; this.noise(t, .35, { g: .14, type: 'bandpass', hz: 500, end: 4000, a: .2 }); [69, 76].forEach((m, i) => this.tone(t + .2 + i * .12, m, .4, { g: .2 })); }
    right() { const t = this.c.currentTime; [[0, 76], [.11, 72], [.24, 76], [.35, 72], [.46, 79]].forEach(([d, m]) => { this.tone(t + d, m, .3, { g: .22 }); this.tone(t + d, m + 12, .2, { type: 'sine', g: .1 }); }); }
    wrong() { const t = this.c.currentTime; [55, 51].forEach((m, i) => this.tone(t + i * .2, m, .3, { type: 'triangle', g: .3, cut: 900 })); }
    opening() { const t = this.c.currentTime; this.boom(t); this.boom(t + .3, .9); this.noise(t + .7, 1.5, { g: .2, type: 'bandpass', hz: 500, end: 7000, a: 1.3 }); for (let i = 0; i < 18; i++) this.noise(t + .7 + i * .083, .06, { g: .05 + i * .012, type: 'bandpass', hz: 420, q: 1.5 }); this.boom(t + 2.25, 1.1); }
    win() { const t = this.c.currentTime; this.boom(t, 1.25); [48, 55, 60, 64, 67].forEach(m => this.tone(t + .02, m, 2.2, { type: 'sawtooth', g: .09, cut: 2400 })); [[0, 67], [.16, 67], [.32, 67], [.48, 72], [.96, 70], [1.28, 74], [1.6, 76]].forEach(([d, m]) => { this.tone(t + .25 + d, m, d === 1.6 ? 1.8 : .34, { type: 'sawtooth', g: .15, cut: 3200 }); this.tone(t + .25 + d, m - 12, d === 1.6 ? 1.8 : .34, { type: 'square', g: .05, cut: 1800 }); }); this.noise(t + 1.85, 1.6, { g: .16, hz: 6000 }); }
    dip(t, to, len) { const g = this.duck.gain; g.cancelScheduledValues(t); g.setValueAtTime(to, t); g.linearRampToValueAtTime(1, t + len); }
    // --- BGM: 118BPM・ニ短調。残りが減るほど音が増える。優勝後は長調のゆったりした曲 ---
    music(mode) { if (mode === this.mode) return; this.mode = mode; this.step = 0; this.next = this.c.currentTime + (mode === 'win' ? 2.6 : .06); clearInterval(this.tm); if (mode) { this.tm = setInterval(() => this.pump(), 40); this.pump(); } }
    pump(until = this.c.currentTime + .16) { if (this.next < this.c.currentTime - .3) this.next = this.c.currentTime + .05; while (this.next < until) { this.mode === 'win' ? this.barWin(this.next, this.step) : this.barWar(this.next, this.step); this.next += 60 / (this.mode === 'win' ? 100 : this.level > 1 ? 126 : 118) / 4; this.step++; } }
    barWar(t, s) {
      const B = this.bgm, i = s % 16, bar = (s >> 4) % 8, L = this.level;
      const roots = [38, 38, 34, 36, 38, 41, 43, 45], ch = [[62, 65, 69], [62, 65, 69], [58, 62, 65], [60, 64, 67], [62, 65, 69], [60, 65, 69], [62, 67, 70], [61, 64, 69]][bar], r = roots[bar];
      if (i % 4 === 0) { this.tone(t, 43, .22, { type: 'sine', g: .75, slide: -19, to: B }); }
      if (i % 4 === 2) this.noise(t, .06, { g: .12, hz: 8000, to: B });
      if (L > 0 && i % 8 === 4) this.noise(t, .16, { g: .24, type: 'bandpass', hz: 1900, to: B });
      if (L > 0 && i % 2 === 1) this.noise(t, .03, { g: .05, hz: 9000, to: B });
      if (i % 2 === 0 && i % 4 !== 0 || i % 8 === 3) this.tone(t, r, .2, { type: 'sawtooth', g: .3, cut: 520, to: B });
      const arp = [0, 1, 2, 1, 0, 2, 1, 2][i % 8]; if (i % 2 === 0 || L > 1) this.tone(t, ch[arp] + (i >= 8 ? 12 : 0), .17, { type: 'square', g: .05, cut: 2600, to: B });
      if (i === 0) ch.forEach(m => this.tone(t, m - 12, 1.9, { type: 'sawtooth', g: .045, cut: 900, a: .08, to: B }));
      const lead = { 0: [0, 74], 6: [0, 72], 8: [0, 69], 12: [0, 70], 14: [0, 72] }[i]; if (L > 0 && lead && bar % 2 === 0) this.tone(t, lead[1] + (bar === 6 ? 5 : 0), .38, { type: 'sawtooth', g: .08, cut: 2800, to: B });
      if (bar === 7 && i >= 8) this.noise(t, .07, { g: .06 + (i - 8) * .02, type: 'bandpass', hz: 1500, to: B });
    }
    barWin(t, s) {
      const B = this.bgm, i = s % 16, bar = (s >> 4) % 4, ch = [[60, 64, 67], [59, 62, 67], [57, 60, 64], [57, 60, 65]][bar], r = [36, 43, 45, 41][bar];
      if (i % 8 === 0) { this.tone(t, r, .9, { g: .3, to: B }); this.tone(t, 40, .2, { type: 'sine', g: .4, slide: -14, to: B }); }
      if (i % 8 === 4) this.noise(t, .1, { g: .07, hz: 6000, to: B });
      if (i % 2 === 0) this.tone(t, ch[(i / 2) % 3] + 12, .5, { g: .11, to: B });
      if (i === 0) ch.forEach(m => this.tone(t, m, 2.3, { g: .07, a: .1, to: B }));
      const mel = [[79, , , , 76, , 79, , 84, , , , 83, , , ,], [79, , , , , , 74, , 79, , , , , , , ,], [76, , , , 72, , 76, , 81, , , , 79, , , ,], [77, , , , 76, , 74, , 72, , , , , , , ,]][bar][i]; if (mel) this.tone(t, mel, .7, { type: 'triangle', g: .17, to: B });
    }
  }
  window.BattleSound = Sound;
})();
