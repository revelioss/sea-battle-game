/* WebAudio sound effects — no external files */
(function (global) {
  const SFX = {
    ctx: null,
    muted: false,
    master: null,
    _inited: false,

    init() {
      if (this._inited) return;
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.35;
        this.master.connect(this.ctx.destination);
        this._inited = true;
      } catch (err) {
        this._inited = false;
      }
    },

    resume() {
      this.init();
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(function () {});
      }
    },

    setMuted(flag) {
      this.muted = !!flag;
      if (!flag && this._inited) this.resume();
    },

    _now() {
      return this.ctx ? this.ctx.currentTime : 0;
    },

    _osc(type, freq, t, dur, peak, endFreq) {
      if (!this.ctx || this.muted) return;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, t);
      if (endFreq != null) o.frequency.exponentialRampToValueAtTime(Math.max(1, endFreq), t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g);
      g.connect(this.master);
      o.start(t);
      o.stop(t + dur + 0.02);
    },

    _noise(t, dur, peak, bpFreq) {
      if (!this.ctx || this.muted) return;
      const n = 2048;
      const buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < n; i++) data[i] = Math.random() * 2 - 1;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      if (bpFreq) {
        const f = this.ctx.createBiquadFilter();
        f.type = "bandpass";
        f.frequency.value = bpFreq;
        f.Q.value = 0.7;
        src.connect(f);
        f.connect(g);
      } else {
        src.connect(g);
      }
      g.connect(this.master);
      src.start(t);
      src.stop(t + dur + 0.02);
    },

    click() {
      this.resume();
      const t = this._now();
      this._osc("square", 880, t, 0.05, 0.12, 620);
    },

    shot() {
      this.resume();
      const t = this._now();
      this._noise(t, 0.12, 0.4, 900);
      this._osc("triangle", 180, t, 0.16, 0.22, 70);
    },

    splash() {
      this.resume();
      const t = this._now();
      this._noise(t, 0.2, 0.28, 1400);
      this._osc("sine", 520, t, 0.12, 0.1, 180);
      this._osc("sine", 240, t + 0.04, 0.16, 0.08, 90);
    },

    hit() {
      this.resume();
      const t = this._now();
      this._noise(t, 0.22, 0.45, 500);
      this._osc("sawtooth", 220, t, 0.2, 0.2, 80);
      this._osc("square", 140, t, 0.18, 0.12, 60);
    },

    sink() {
      this.resume();
      const t = this._now();
      this._noise(t, 0.45, 0.5, 400);
      this._osc("sawtooth", 160, t, 0.4, 0.25, 40);
      this._osc("triangle", 90, t + 0.05, 0.5, 0.2, 30);
    },

    boom() {
      this.resume();
      const t = this._now();
      this._noise(t, 0.35, 0.55, 300);
      this._osc("sine", 80, t, 0.4, 0.3, 35);
    },

    radar() {
      this.resume();
      const t = this._now();
      this._osc("sine", 740, t, 0.18, 0.16, 740);
      this._osc("sine", 980, t + 0.1, 0.25, 0.12, 1200);
    },

    scout() {
      this.resume();
      const t = this._now();
      this._osc("triangle", 520, t, 0.12, 0.14, 680);
      this._osc("triangle", 780, t + 0.1, 0.14, 0.12, 900);
    },

    tentacle() {
      this.resume();
      const t = this._now();
      this._osc("sawtooth", 90, t, 0.35, 0.22, 40);
      this._noise(t, 0.3, 0.3, 200);
    },

    ink() {
      this.resume();
      const t = this._now();
      this._osc("sine", 200, t, 0.4, 0.14, 80);
      this._noise(t, 0.4, 0.2, 250);
    },

    win() {
      this.resume();
      const t = this._now();
      const notes = [523, 659, 784, 1046];
      for (let i = 0; i < notes.length; i++) {
        this._osc("triangle", notes[i], t + i * 0.12, 0.28, 0.16, notes[i]);
      }
    },

    lose() {
      this.resume();
      const t = this._now();
      this._osc("triangle", 330, t, 0.25, 0.16, 240);
      this._osc("triangle", 247, t + 0.2, 0.3, 0.14, 160);
      this._osc("sine", 147, t + 0.4, 0.45, 0.16, 80);
    },

    ui() {
      this.resume();
      const t = this._now();
      this._osc("sine", 660, t, 0.08, 0.1, 880);
    }
  };

  global.SFX = SFX;
})(window);
