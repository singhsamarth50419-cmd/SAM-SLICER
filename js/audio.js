(function (global) {
  "use strict";

  const DojoSlice = (global.DojoSlice = global.DojoSlice || {});

  // Pure procedural Web Audio API synthesizer — zero external audio downloads
  const AudioEngine = {
    ctx: null,
    masterGain: null,
    noiseBuffer: null,
    enabled: true,
    externalMute: false,
    volume: 0.8,
    lastWhooshAt: 0,
    lastEmptyAt: 0,
    lastTickAt: 0,
    lastLaunchAt: 0,
    clips: Object.create(null),
    activeMilestone: null,

    init(enabled, volume) {
      this.enabled = enabled !== false;
      this.volume = typeof volume === "number" ? Math.max(0, Math.min(1, volume)) : 0.8;
      const cfg = DojoSlice.CONFIG || {};
      this.registerClip("emptySlice", cfg.EMPTY_SLICE_SOUND || "");
      this.registerClip("fruitSlice", cfg.FRUIT_SLICE_SOUND || "");
      this.registerClip("milestone", cfg.MILESTONE_SOUND || "");
    },

    registerClip(key, url) {
      if (!url) return;
      const entry = { url, buffer: null, el: null, fetchStarted: false };
      try {
        // Preload HTMLAudioElement fallback so custom sounds work cleanly even on file://
        const el = new global.Audio(url);
        el.preload = "auto";
        entry.el = el;
      } catch (_err) {}
      this.clips[key] = entry;
    },

    loadClipBuffers() {
      if (!this.ctx) return;
      if (global.location && global.location.protocol === "file:") return;
      Object.keys(this.clips).forEach((key) => {
        const entry = this.clips[key];
        if (!entry || entry.fetchStarted || entry.buffer) return;
        entry.fetchStarted = true;
        fetch(entry.url)
          .then((r) => (r.ok ? r.arrayBuffer() : null))
          .then((buf) => (buf && this.ctx ? this.ctx.decodeAudioData(buf) : null))
          .then((decoded) => {
            if (decoded) entry.buffer = decoded;
          })
          .catch(() => {});
      });
    },

    playClip(key, playbackRate) {
      const entry = this.clips[key];
      if (!entry) return false;
      const rate = typeof playbackRate === "number" ? playbackRate : 1;

      // Prefer zero-latency Web Audio buffer when decoded (HTTP / CrazyGames)
      if (this.ctx && this.masterGain && entry.buffer) {
        try {
          const src = this.ctx.createBufferSource();
          src.buffer = entry.buffer;
          src.playbackRate.value = rate;
          src.connect(this.masterGain);
          src.start(this.ctx.currentTime);
          return true;
        } catch (_err) {}
      }

      // Fallback HTML5 Audio element (works cleanly on direct file:// opens too!)
      if (entry.el) {
        try {
          const el = entry.el.cloneNode(true);
          el.volume = Math.max(0, Math.min(1, this.volume));
          if (rate !== 1) el.playbackRate = rate;
          el.play().catch(() => {});
          return true;
        } catch (_err) {}
      }

      return false;
    },

    unlock() {
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return false;
      if (!this.ctx) {
        try {
          this.ctx = new AudioCtx();
          this.masterGain = this.ctx.createGain();
          this.masterGain.gain.value = this.getEffectiveVolume();
          this.masterGain.connect(this.ctx.destination);
          this.noiseBuffer = this.createNoiseBuffer(1.2);
        } catch (_err) {
          return false;
        }
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      this.loadClipBuffers();
      this.loadClipBuffers();
      return true;
    },

    getEffectiveVolume() {
      return this.enabled && !this.externalMute ? this.volume : 0;
    },

    applyVolume() {
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(this.getEffectiveVolume(), this.ctx.currentTime, 0.015);
      }
      if (this.activeMilestone && typeof this.activeMilestone.volume === "number") {
        this.activeMilestone.volume = this.getEffectiveVolume();
      }
    },

    setEnabled(val) {
      this.enabled = !!val;
      this.applyVolume();
    },

    setExternalMute(val) {
      this.externalMute = !!val;
      this.applyVolume();
    },

    setVolume(val) {
      this.volume = Math.max(0, Math.min(1, val));
      this.applyVolume();
    },

    canPlay() {
      return this.ctx && this.masterGain && this.enabled && !this.externalMute && this.volume > 0.001;
    },

    createNoiseBuffer(seconds) {
      const sampleRate = this.ctx.sampleRate;
      const len = Math.floor(sampleRate * seconds);
      const buf = this.ctx.createBuffer(1, len, sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      return buf;
    },

    playMilestone() {
      if (!this.enabled || this.externalMute || this.volume <= 0.001) return;
      this.stopMilestone();
      const entry = this.clips.milestone;
      if (!entry) return;

      if (this.ctx && this.masterGain && entry.buffer) {
        try {
          const src = this.ctx.createBufferSource();
          src.buffer = entry.buffer;
          src.connect(this.masterGain);
          src.onended = () => {
            if (this.activeMilestone === src) this.activeMilestone = null;
          };
          this.activeMilestone = src;
          src.start(this.ctx.currentTime);
          return;
        } catch (_err) {}
      }

      if (entry.el) {
        try {
          const el = entry.el.cloneNode(true);
          el.volume = this.getEffectiveVolume();
          el.onended = () => {
            if (this.activeMilestone === el) this.activeMilestone = null;
          };
          this.activeMilestone = el;
          el.play().catch(() => {});
        } catch (_err) {}
      }
    },

    stopMilestone() {
      const m = this.activeMilestone;
      if (!m) return;
      this.activeMilestone = null;
      try {
        if (typeof m.stop === "function") m.stop();
        else if (typeof m.pause === "function") {
          m.pause();
          m.currentTime = 0;
        }
      } catch (_err) {}
    },

    emptySlice() {
      if (!this.enabled || this.externalMute || this.volume <= 0.001) return;
      const nowMs = performance.now();
      if (nowMs - this.lastEmptyAt < 420) return;
      this.lastEmptyAt = nowMs;

      if (this.playClip("emptySlice", 1)) return;
      this.whoosh(0.7);
    },

    whoosh(speedNorm) {
      if (!this.canPlay() || !this.noiseBuffer) return;
      const now = this.ctx.currentTime;
      if (now - this.lastWhooshAt < 0.13) return;
      this.lastWhooshAt = now;

      const s = Math.max(0.25, Math.min(1.0, speedNorm || 0.6));
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.Q.value = 2.4;
      const startFreq = 480 + s * 420;
      const peakFreq = 1600 + s * 1700;
      filter.frequency.setValueAtTime(startFreq, now);
      filter.frequency.exponentialRampToValueAtTime(peakFreq, now + 0.045);
      filter.frequency.exponentialRampToValueAtTime(340, now + 0.14);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.2 * s, now + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.145);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start(now, Math.random() * 0.4, 0.16);
    },

    slice(pitch, isLarge) {
      if (!this.enabled || this.externalMute || this.volume <= 0.001) return;
      // Play user's custom fruit-slice audio with subtle pitch variety per fruit size
      const rate = pitch ? Math.max(0.9, Math.min(1.12, 0.92 + (pitch - 0.85) * 0.45)) : 1;
      if (this.playClip("fruitSlice", rate)) return;

      if (!this.canPlay() || !this.noiseBuffer) return;
      const now = this.ctx.currentTime;
      const p = pitch || 1;

      // Crisp blade-cut transient
      const cutSrc = this.ctx.createBufferSource();
      cutSrc.buffer = this.noiseBuffer;
      const cutFilter = this.ctx.createBiquadFilter();
      cutFilter.type = "bandpass";
      cutFilter.Q.value = 1.6;
      cutFilter.frequency.setValueAtTime(2400 * p, now);
      cutFilter.frequency.exponentialRampToValueAtTime(620 * p, now + 0.085);
      const cutGain = this.ctx.createGain();
      cutGain.gain.setValueAtTime(0.001, now);
      cutGain.gain.linearRampToValueAtTime(0.32, now + 0.008);
      cutGain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
      cutSrc.connect(cutFilter);
      cutFilter.connect(cutGain);
      cutGain.connect(this.masterGain);
      cutSrc.start(now, Math.random() * 0.5, 0.11);

      // Juicy wet flesh pop
      const osc = this.ctx.createOscillator();
      osc.type = isLarge ? "triangle" : "sine";
      osc.frequency.setValueAtTime(240 * p, now);
      osc.frequency.exponentialRampToValueAtTime(75 * p, now + 0.11);
      const oGain = this.ctx.createGain();
      oGain.gain.setValueAtTime(isLarge ? 0.34 : 0.24, now);
      oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(oGain);
      oGain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.13);

      // Wet splash sparkle
      const splatSrc = this.ctx.createBufferSource();
      splatSrc.buffer = this.noiseBuffer;
      const splatFilter = this.ctx.createBiquadFilter();
      splatFilter.type = "highpass";
      splatFilter.frequency.setValueAtTime(1400, now + 0.015);
      const splatGain = this.ctx.createGain();
      splatGain.gain.setValueAtTime(0.001, now);
      splatGain.gain.linearRampToValueAtTime(0.14, now + 0.025);
      splatGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      splatSrc.connect(splatFilter);
      splatFilter.connect(splatGain);
      splatGain.connect(this.masterGain);
      splatSrc.start(now, Math.random() * 0.5, 0.17);
    },

    critical() {
      if (!this.canPlay()) return;
      const now = this.ctx.currentTime;
      const freqs = [1046.5, 1318.5, 1568, 2093];
      freqs.forEach((f, idx) => {
        const t = now + idx * 0.022;
        const osc = this.ctx.createOscillator();
        osc.type = idx % 2 === 0 ? "triangle" : "sine";
        osc.frequency.setValueAtTime(f, t);
        osc.frequency.exponentialRampToValueAtTime(f * 1.03, t + 0.28);
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.18 - idx * 0.025, t + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.36);
      });
    },

    combo(count) {
      if (!this.canPlay()) return;
      const now = this.ctx.currentTime;
      const base = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66];
      const steps = Math.min(5, Math.max(3, count));
      const offset = Math.min(2, Math.max(0, count - 3));
      for (let i = 0; i < steps; i++) {
        const f = base[(i + offset) % base.length] * (i + offset >= base.length ? 1.5 : 1);
        const t = now + i * 0.048;
        const osc = this.ctx.createOscillator();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(f, t);
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.19, t + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.26);
      }
    },

    launch(count) {
      if (!this.canPlay() || !this.noiseBuffer) return;
      const now = this.ctx.currentTime;
      if (now - this.lastLaunchAt < 0.09) return;
      this.lastLaunchAt = now;

      const osc = this.ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(115, now);
      osc.frequency.exponentialRampToValueAtTime(220 + Math.min(count, 4) * 20, now + 0.14);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.11, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.17);
    },

    miss() {
      if (!this.canPlay()) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(195, now);
      osc.frequency.exponentialRampToValueAtTime(78, now + 0.26);

      const filter = this.ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 520;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.28, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.3);
    },

    taiko(pitch) {
      if (!this.canPlay()) return;
      const now = this.ctx.currentTime;
      const p = pitch || 1;
      const osc = this.ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(155 * p, now);
      osc.frequency.exponentialRampToValueAtTime(52 * p, now + 0.28);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.42, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.36);
    },

    go() {
      if (!this.canPlay()) return;
      this.taiko(1.25);
      const now = this.ctx.currentTime;
      [392, 523.25].forEach((f) => {
        const osc = this.ctx.createOscillator();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(f, now);
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.16, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.45);
      });
    },

    bombTick() {
      if (!this.canPlay() || !this.noiseBuffer) return;
      const now = this.ctx.currentTime;
      if (now - this.lastTickAt < 0.09) return;
      this.lastTickAt = now;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = 3400 + Math.random() * 1400;
      filter.Q.value = 3.2;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.055, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start(now, Math.random() * 0.6, 0.055);
    },

    bombCharge() {
      if (!this.canPlay()) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(1250, now + 1.0);
      const filter = this.ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.Q.value = 2.0;
      filter.frequency.setValueAtTime(300, now);
      filter.frequency.exponentialRampToValueAtTime(2800, now + 1.0);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.04, now);
      gain.gain.linearRampToValueAtTime(0.28, now + 0.92);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.04);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 1.05);
    },

    bombExplode() {
      if (!this.canPlay() || !this.noiseBuffer) return;
      const now = this.ctx.currentTime;

      // Deep sub boom
      const osc = this.ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(120, now);
      osc.frequency.exponentialRampToValueAtTime(28, now + 0.72);
      const oGain = this.ctx.createGain();
      oGain.gain.setValueAtTime(0.65, now);
      oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
      osc.connect(oGain);
      oGain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.9);

      // Explosion roar
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(1800, now);
      filter.frequency.exponentialRampToValueAtTime(140, now + 0.95);
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.55, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 1.0);
      src.connect(filter);
      filter.connect(nGain);
      nGain.connect(this.masterGain);
      src.start(now, 0, 1.05);
    },

    special(kind) {
      if (!this.canPlay()) return;
      const now = this.ctx.currentTime;
      const notes =
        kind === "freeze"
          ? [880, 1174.66, 1568, 2093]
          : kind === "frenzy"
          ? [523.25, 659.25, 783.99, 1046.5]
          : [587.33, 783.99, 987.77, 1318.5];
      notes.forEach((f, i) => {
        const t = now + i * 0.055;
        const osc = this.ctx.createOscillator();
        osc.type = kind === "freeze" ? "sine" : "triangle";
        osc.frequency.setValueAtTime(f, t);
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.22, t + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.45);
      });
    },

    newBest() {
      if (!this.canPlay()) return;
      const now = this.ctx.currentTime;
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
        const t = now + i * 0.08;
        const osc = this.ctx.createOscillator();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(f, t);
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.2, t + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.48);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.5);
      });
    },

    uiClick() {
      if (!this.canPlay()) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(620, now);
      osc.frequency.exponentialRampToValueAtTime(340, now + 0.06);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.08);
    },
  };

  DojoSlice.Audio = AudioEngine;
})(window);
