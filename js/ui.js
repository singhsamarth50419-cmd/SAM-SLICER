(function (global) {
  "use strict";

  const DojoSlice = (global.DojoSlice = global.DojoSlice || {});

  const RING_STYLES = {
    blue: {
      ringLight: "#45b8ff",
      ringMid: "#1377d6",
      ringDark: "#0b3d7a",
      rim: "#a8e3ff",
      textStroke: "#06264d",
    },
    purple: {
      ringLight: "#b482ff",
      ringMid: "#6f33c4",
      ringDark: "#3b1775",
      rim: "#dfc7ff",
      textStroke: "#240a4d",
    },
    red: {
      ringLight: "#ff5c52",
      ringMid: "#c91c18",
      ringDark: "#6e0a09",
      rim: "#ffaca6",
      textStroke: "#400404",
    },
  };

  const UI = {
    els: null,
    callbacks: null,
    modePillRects: [],
    hoveredId: null,

    init(callbacks) {
      this.callbacks = callbacks;
      this.els = {
        muteBtn: document.getElementById("btn-mute"),
        pauseBtn: document.getElementById("btn-pause"),
        settingsOverlay: document.getElementById("settings-overlay"),
        settingsClose: document.getElementById("settings-close"),
        sfxToggle: document.getElementById("setting-sfx-toggle"),
        volumeSlider: document.getElementById("setting-volume"),
        volumeVal: document.getElementById("setting-volume-val"),
        bladePicker: document.getElementById("blade-picker"),
        resetBest: document.getElementById("settings-reset-best"),
        pauseOverlay: document.getElementById("pause-overlay"),
        pauseResume: document.getElementById("pause-resume"),
        pauseRestart: document.getElementById("pause-restart"),
        pauseQuit: document.getElementById("pause-quit"),
      };

      this.buildBladePicker();
      this.bindDOM();
    },

    buildBladePicker() {
      const container = this.els.bladePicker;
      container.innerHTML = "";
      DojoSlice.CONFIG.BLADES.forEach((blade) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "blade-chip";
        btn.dataset.bladeId = blade.id;
        btn.setAttribute("role", "radio");
        btn.setAttribute("aria-checked", "false");

        const swatch = document.createElement("span");
        swatch.className = "blade-swatch";
        swatch.style.background = `linear-gradient(90deg, ${blade.edge}, ${blade.core}, ${blade.glow})`;
        swatch.style.color = blade.glow;

        const txt = document.createElement("span");
        txt.textContent = blade.label;

        btn.appendChild(swatch);
        btn.appendChild(txt);
        btn.addEventListener("click", () => {
          if (this.callbacks.onSelectBlade) this.callbacks.onSelectBlade(blade.id);
        });
        container.appendChild(btn);
      });
    },

    bindDOM() {
      this.els.muteBtn.addEventListener("click", () => {
        this.callbacks.onToggleMute();
      });
      this.els.pauseBtn.addEventListener("click", () => {
        this.callbacks.onTogglePause();
      });
      this.els.settingsClose.addEventListener("click", () => {
        this.callbacks.onCloseSettings();
      });
      this.els.settingsOverlay.addEventListener("click", (e) => {
        if (e.target === this.els.settingsOverlay) this.callbacks.onCloseSettings();
      });
      this.els.sfxToggle.addEventListener("click", () => {
        this.callbacks.onToggleMute();
      });
      this.els.volumeSlider.addEventListener("input", () => {
        const pct = Number(this.els.volumeSlider.value);
        this.els.volumeVal.textContent = `${pct}%`;
        this.callbacks.onVolumeChange(pct / 100);
      });
      this.els.resetBest.addEventListener("click", () => {
        this.callbacks.onResetBest();
      });
      this.els.pauseResume.addEventListener("click", () => {
        this.callbacks.onResume();
      });
      this.els.pauseRestart.addEventListener("click", () => {
        this.callbacks.onRestart();
      });
      this.els.pauseQuit.addEventListener("click", () => {
        this.callbacks.onQuitToTitle();
      });
    },

    syncSettings(state) {
      const muted = !state.sfxEnabled;
      this.els.muteBtn.classList.toggle("is-muted", muted);
      this.els.muteBtn.setAttribute("aria-pressed", String(muted));

      this.els.sfxToggle.classList.toggle("is-on", state.sfxEnabled);
      this.els.sfxToggle.textContent = state.sfxEnabled ? "ON" : "OFF";
      this.els.sfxToggle.setAttribute("aria-pressed", String(state.sfxEnabled));

      const pct = Math.round(state.volume * 100);
      this.els.volumeSlider.value = String(pct);
      this.els.volumeVal.textContent = `${pct}%`;

      this.els.bladePicker.querySelectorAll(".blade-chip").forEach((el) => {
        const selected = el.dataset.bladeId === state.bladeId;
        el.classList.toggle("is-selected", selected);
        el.setAttribute("aria-checked", String(selected));
      });
    },

    showPauseButton(visible) {
      this.els.pauseBtn.classList.toggle("is-hidden", !visible);
    },

    showSettingsOverlay(visible) {
      this.els.settingsOverlay.classList.toggle("is-hidden", !visible);
    },

    showPauseOverlay(visible) {
      this.els.pauseOverlay.classList.toggle("is-hidden", !visible);
    },

    // Unified river tide motion: u in [-1, 1] drifts left <-> right; dir is exact flow velocity direction
    getRiverTide(time) {
      const omega = 0.42; // ~15s full ebb & flow cycle
      const u = Math.sin(time * omega);
      const dir = Math.cos(time * omega); // >0 flowing left->right, <0 flowing right->left
      const wavePhase = u * 16.0; // exact integral direction: crests travel with u/dir!
      const levelOffset = -Math.sin(time * omega * 2.0) * 6.5; // high tide swell / low tide ebb
      return { u, dir, wavePhase, levelOffset };
    },

    sampleWaveY(x, baseY, amp, freq, phase) {
      return (
        baseY +
        Math.sin(x * freq - phase) * amp +
        Math.cos(x * freq * 0.52 - phase * 0.68) * (amp * 0.42) +
        Math.sin(x * freq * 1.9 - phase * 1.35) * (amp * 0.18)
      );
    },

    // ---------------- Responsive Layout Computation ----------------
    getTitleLayout(w, h, time) {
      const t = time || 0;
      const portrait = h > w * 1.05;
      const base = Math.min(w, h);
      const modes = DojoSlice.CONFIG.MODE_ORDER;
      const tide = this.getRiverTide(t);

      if (portrait) {
        const logoScale = Math.max(0.56, Math.min(1.0, w / 520));
        const logoX = w * 0.5;
        const logoY = h * 0.125;

        const signScale = Math.max(0.56, Math.min(0.88, base / 560));
        const signX = w * 0.23;
        const signY = h * 0.275;

        const setOuter = Math.max(40, Math.min(54, base * 0.125));
        const setInner = setOuter * 0.68;
        const setX = w * 0.77;
        const setY = h * 0.275;

        const panelW = Math.min(240, w - 72);
        const pillW = panelW - 24;
        const pillH = 34;
        const pillGap = 8;
        const headerH = 38;
        const footerH = 22;
        const panelH = headerH + modes.length * pillH + (modes.length - 1) * pillGap + footerH + 10;
        const panelX = w * 0.5 - panelW * 0.5;
        const panelY = h * 0.44;
        const pillsTop = panelY + headerH + 6;

        const modePills = modes.map((modeId, i) => ({
          id: modeId,
          x: panelX + 12,
          y: pillsTop + i * (pillH + pillGap),
          w: pillW,
          h: pillH,
        }));

        // Small river across the bottom with rising/falling tides & drifting watermelon
        const riverH = Math.max(98, Math.min(128, h * 0.145));
        const riverBaseY = h - riverH + tide.levelOffset;
        const freq = 0.022;
        const wmR = Math.max(42, Math.min(54, w * 0.13));
        const maxDrift = Math.max(40, w * 0.5 - wmR - 22);
        const wmX = w * 0.5 + tide.u * maxDrift;
        const waveAtWm = this.sampleWaveY(wmX, riverBaseY + 6, 9.5, freq, tide.wavePhase);
        const slope = (this.sampleWaveY(wmX + 6, riverBaseY + 6, 9.5, freq, tide.wavePhase) - waveAtWm) / 6;
        const wmY = waveAtWm - wmR * 0.36;
        const wmTilt = Math.max(-0.26, Math.min(0.26, slope * 0.7 + tide.dir * 0.12));

        return {
          portrait: true,
          tide,
          river: { y: riverBaseY, h: riverH, freq },
          logo: { x: logoX, y: logoY, scale: logoScale },
          sign: { x: signX, y: signY, scale: signScale },
          startRing: {
            id: "start",
            fruitId: "watermelon",
            label: "SLICE TO START",
            x: wmX,
            y: wmY,
            outerR: wmR * 1.18,
            innerR: wmR,
            fruitR: wmR,
            tilt: wmTilt,
            waveY: waveAtWm,
          },
          settingsRing: {
            id: "settings",
            fruitId: "kiwi",
            label: "SETTINGS",
            x: setX,
            y: setY,
            outerR: setOuter,
            innerR: setInner,
            fruitR: setInner * 0.7,
            style: RING_STYLES.purple,
            spin: -0.52,
          },
          modesPanel: { x: panelX, y: panelY, w: panelW, h: panelH, headerH },
          modePills,
        };
      }

      // Desktop / landscape layout: rising/falling river tides carrying watermelon left <-> right!
      const logoScale = Math.max(0.56, Math.min(1.14, base / 540, w / 720));
      const logoX = w * 0.31;
      const logoY = h * 0.22;

      const signScale = Math.max(0.62, Math.min(1.1, base / 580));
      const signX = Math.max(92, w * 0.13);
      const signY = h * 0.5;

      const setOuter = Math.max(54, Math.min(82, base * 0.132));
      const setInner = setOuter * 0.68;
      const setX = Math.min(w * 0.68, w * 0.56 + setOuter * 0.9);
      const setY = Math.max(setOuter + 28, h * 0.33);

      const panelW = Math.max(176, Math.min(232, w * 0.19));
      const padX = 16;
      const pillW = panelW - padX * 2;
      const pillH = Math.max(42, Math.min(54, h * 0.075));
      const pillGap = Math.max(10, Math.min(14, h * 0.02));
      const headerH = 44;
      const footerH = 42;
      const panelH = headerH + modes.length * pillH + (modes.length - 1) * pillGap + footerH + 20;
      const rightMargin = Math.max(20, w * 0.032);
      const panelX = w - rightMargin - panelW;
      const riverH = Math.max(94, Math.min(132, h * 0.17));
      const riverBaseY = h - riverH + tide.levelOffset;
      const freq = 0.0145;
      const maxPanelY = h - riverH - panelH - 24;
      const panelY = Math.max(20, Math.min(maxPanelY, h * 0.42 - panelH * 0.5));
      const pillsTop = panelY + headerH + 8;

      const modePills = modes.map((modeId, i) => ({
        id: modeId,
        x: panelX + padX,
        y: pillsTop + i * (pillH + pillGap),
        w: pillW,
        h: pillH,
      }));

      // Floating watermelon sweeps smoothly across the river left <-> right with the tides
      const wmR = Math.max(48, Math.min(68, base * 0.094));
      const marginX = Math.max(wmR + 36, w * 0.14);
      const maxDrift = Math.max(120, w * 0.5 - marginX);
      const wmX = w * 0.5 + tide.u * maxDrift;
      const waveAtWm = this.sampleWaveY(wmX, riverBaseY + 6, 11, freq, tide.wavePhase);
      const slope = (this.sampleWaveY(wmX + 8, riverBaseY + 6, 11, freq, tide.wavePhase) - waveAtWm) / 8;
      const wmY = waveAtWm - wmR * 0.36;
      const wmTilt = Math.max(-0.26, Math.min(0.26, slope * 0.75 + tide.dir * 0.14));

      return {
        portrait: false,
        tide,
        river: { y: riverBaseY, h: riverH, freq },
        logo: { x: logoX, y: logoY, scale: logoScale },
        sign: { x: signX, y: signY, scale: signScale },
        startRing: {
          id: "start",
          fruitId: "watermelon",
          label: "SLICE TO START",
          x: wmX,
          y: wmY,
          outerR: wmR * 1.18,
          innerR: wmR,
          fruitR: wmR,
          tilt: wmTilt,
          waveY: waveAtWm,
        },
        settingsRing: {
          id: "settings",
          fruitId: "kiwi",
          label: "SETTINGS",
          x: setX,
          y: setY,
          outerR: setOuter,
          innerR: setInner,
          fruitR: setInner * 0.7,
          style: RING_STYLES.purple,
          spin: -0.52,
        },
        modesPanel: { x: panelX, y: panelY, w: panelW, h: panelH, headerH },
        modePills,
      };
    },

    getSummaryLayout(w, h) {
      const scrollW = Math.min(620, w * 0.84);
      const scrollH = Math.min(270, h * 0.41);
      const scrollX = w * 0.5;
      const scrollY = Math.max(scrollH * 0.5 + 32, h * 0.36);

      const ringOuter = Math.max(52, Math.min(88, Math.min(w, h) * 0.145));
      const ringInner = ringOuter * 0.68;
      const ringGap = Math.min(w * 0.28, ringOuter * 2.1);
      const ringY = Math.min(h - ringOuter - 32, scrollY + scrollH * 0.5 + ringOuter * 1.15);

      return {
        scroll: { x: scrollX, y: scrollY, w: scrollW, h: scrollH },
        mascot: {
          x: scrollX + scrollW * 0.46,
          y: scrollY - scrollH * 0.34,
          size: Math.max(58, Math.min(96, scrollH * 0.4)),
        },
        retryRing: {
          id: "retry",
          fruitId: "green_apple",
          label: "RETRY",
          x: scrollX - ringGap * 0.58,
          y: ringY,
          outerR: ringOuter,
          innerR: ringInner,
          fruitR: ringInner * 0.64,
          style: RING_STYLES.blue,
          spin: 0.48,
        },
        quitRing: {
          id: "quit",
          fruitId: "bomb",
          label: "QUIT",
          x: scrollX + ringGap * 0.58,
          y: ringY,
          outerR: ringOuter,
          innerR: ringInner,
          fruitR: ringInner * 0.58,
          style: RING_STYLES.red,
          spin: -0.45,
        },
      };
    },

    // ---------------- Title Canvas Render ----------------
    drawTitleScreen(ctx, w, h, time, state, transitionT) {
      const Sprites = DojoSlice.Sprites;
      const layout = this.getTitleLayout(w, h, time);
      this.modePillRects = layout.modePills;

      // Smooth upward slide-away when transitioning into gameplay
      const easeOut = transitionT > 0 ? transitionT * transitionT : 0;
      const slideUp = -easeOut * h * 0.9;
      const fade = Math.max(0, 1 - easeOut * 1.15);

      ctx.save();
      ctx.globalAlpha = fade;

      // Title logo & hanging signboard
      Sprites.drawTitleLogo(ctx, layout.logo.x, layout.logo.y + slideUp * 0.95, layout.logo.scale, time);
      Sprites.drawHangingSign(ctx, layout.sign.x, layout.sign.y + slideUp * 0.75, layout.sign.scale, time);

      // SETTINGS purple circular ring with spinning Kiwi inside
      const sRing = layout.settingsRing;
      ctx.save();
      ctx.globalAlpha = fade;
      Sprites.drawRingButton(
        ctx,
        sRing.x,
        sRing.y + slideUp * 1.1,
        sRing.outerR,
        sRing.innerR,
        sRing.style,
        sRing.label,
        time,
        sRing.spin,
        this.hoveredId === sRing.id ? 1.07 : 1.0
      );
      const kiwiSprite = Sprites.getWholeFruitCanvas(sRing.fruitId, sRing.fruitR);
      ctx.save();
      ctx.translate(sRing.x, sRing.y + slideUp * 1.1 + Math.sin(time * 2.8 + 1.4) * 3);
      ctx.rotate(time * -0.7);
      ctx.drawImage(kiwiSprite.canvas, -kiwiSprite.half, -kiwiSprite.half);
      ctx.restore();
      ctx.restore();

      // Animated small river with rising/falling reversing tides + drifting real watermelon!
      const rv = layout.river;
      const tide = layout.tide;
      const wm = layout.startRing;
      const freq = rv.freq;
      const riverSlideY = easeOut * (rv.h + 150);

      ctx.save();
      ctx.translate(0, riverSlideY);

      // Back darker tide wave layer behind the floating watermelon
      const backGrad = ctx.createLinearGradient(0, rv.y - 22, 0, h);
      backGrad.addColorStop(0, "#3b9ab8");
      backGrad.addColorStop(0.45, "#236c8c");
      backGrad.addColorStop(1, "#123c54");
      Sprites.drawRiverWave(ctx, w, h, rv.y - 10, layout.portrait ? 9 : 11.5, freq * 0.85, tide.wavePhase * 0.72, backGrad, "rgba(224, 248, 255, 0.58)", 2.8);

      // Mid vibrant cerulean tide wave carrying the watermelon
      const midGrad = ctx.createLinearGradient(0, rv.y - 4, 0, h);
      midGrad.addColorStop(0, "#47b5d4");
      midGrad.addColorStop(0.38, "#227ea3");
      midGrad.addColorStop(1, "#103a52");
      Sprites.drawRiverWave(ctx, w, h, rv.y + 6, layout.portrait ? 9.5 : 11, freq, tide.wavePhase, midGrad, "rgba(245, 253, 255, 0.9)", 3.8);

      // Trailing white wake streaks behind the drifting watermelon showing tide direction!
      if (transitionT === 0) {
        const wakeDir = tide.dir >= 0 ? -1 : 1; // trails behind direction of travel
        const wakeStrength = Math.min(1, Math.abs(tide.dir) * 1.4);
        ctx.save();
        ctx.lineCap = "round";
        for (let k = 0; k < 3; k++) {
          const offset = wm.fruitR * (0.75 + k * 0.55);
          const wx = wm.x + wakeDir * offset;
          const wy = wm.waveY + 8 + k * 5;
          const len = (wm.fruitR * 0.65 - k * 10) * (0.4 + 0.6 * wakeStrength);
          ctx.strokeStyle = `rgba(235, 251, 255, ${(0.55 - k * 0.14) * wakeStrength})`;
          ctx.lineWidth = Math.max(1.5, 4 - k * 0.9);
          ctx.beginPath();
          ctx.moveTo(wx, wy);
          ctx.quadraticCurveTo(wx + wakeDir * len * 0.5, wy - 3 + k * 2, wx + wakeDir * len, wy + 1);
          ctx.stroke();
        }
        ctx.restore();

        // Soft expanding ripple rings around the waterline
        const ripX = wm.x;
        const ripY = wm.waveY + 12;
        for (let i = 0; i < 2; i++) {
          const p = (time * 0.72 + i * 0.5) % 1;
          ctx.save();
          ctx.globalAlpha = (1 - p) * 0.56;
          ctx.strokeStyle = "#e8f9ff";
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.ellipse(ripX, ripY, wm.fruitR * (0.72 + p * 0.8), wm.fruitR * (0.13 + p * 0.1), 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }

      // Draw the floating real watermelon drifting left <-> right with the tides!
      if (transitionT === 0) {
        const hoverScale = this.hoveredId === "start" ? 1.09 : 1.0;
        const wmSprite = Sprites.getWholeFruitCanvas("watermelon", wm.fruitR);

        ctx.save();
        const glowPulse = 0.5 + 0.5 * Math.sin(time * 3.8);
        const halo = ctx.createRadialGradient(wm.x, wm.y, wm.fruitR * 0.4, wm.x, wm.y, wm.fruitR * 1.48);
        halo.addColorStop(0, `rgba(255, 252, 224, ${0.26 + glowPulse * 0.16})`);
        halo.addColorStop(0.65, `rgba(110, 228, 255, ${0.14 + glowPulse * 0.08})`);
        halo.addColorStop(1, "rgba(110, 228, 255, 0)");
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(wm.x, wm.y, wm.fruitR * 1.48, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        ctx.save();
        ctx.translate(wm.x, wm.y);
        ctx.rotate(wm.tilt);
        ctx.scale(hoverScale, hoverScale);
        ctx.drawImage(wmSprite.canvas, -wmSprite.half, -wmSprite.half);
        ctx.restore();
      }

      // Foreground translucent lapping tide wave right in FRONT of the watermelon's submerged bottom!
      const fgGrad = ctx.createLinearGradient(0, rv.y + 18, 0, h);
      fgGrad.addColorStop(0, "rgba(44, 152, 186, 0.78)");
      fgGrad.addColorStop(0.32, "rgba(25, 102, 134, 0.92)");
      fgGrad.addColorStop(1, "#0d3147");
      Sprites.drawRiverWave(ctx, w, h, rv.y + 26, layout.portrait ? 8 : 9.5, freq * 1.18, tide.wavePhase * 1.18 + 1.2, fgGrad, "rgba(244, 253, 255, 0.76)", 3.2);

      // Sunlit shimmer dashes sliding left <-> right strictly in the tide's flow direction!
      ctx.save();
      ctx.lineCap = "round";
      const dashCount = layout.portrait ? 6 : 12;
      const flowShift = tide.u * (layout.portrait ? 160 : 380);
      for (let i = 0; i < dashCount; i++) {
        const span = w + 160;
        const rawX = i * 157 + flowShift * (0.75 + (i % 3) * 0.25);
        const dx = ((rawX % span) + span) % span - 80;
        const dy = rv.y + 34 + ((i * 29) % Math.max(24, rv.h - 46));
        const len = 26 + (i % 3) * 18;
        ctx.strokeStyle = `rgba(225, 249, 255, ${0.26 + 0.14 * Math.sin(time * 3 + i)})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(dx, dy);
        ctx.lineTo(dx + len, dy);
        ctx.stroke();
      }
      ctx.restore();

      // Clean boxless "SLICE TO START" label gliding right above the drifting watermelon
      if (transitionT === 0) {
        const lblFont = layout.portrait ? 19 : Math.max(20, Math.min(26, wm.fruitR * 0.4));
        const lblY = wm.y - wm.fruitR - lblFont * 0.85 + Math.sin(time * 3.4) * 3;
        const INK = "#1c2638";
        ctx.save();
        ctx.font = `900 ${lblFont}px Impact, "Arial Black", "Trebuchet MS", sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.lineJoin = "round";
        ctx.fillStyle = INK;
        ctx.fillText("SLICE TO START", wm.x + 2, lblY + 3);
        ctx.lineWidth = 5.5;
        ctx.strokeStyle = INK;
        ctx.strokeText("SLICE TO START", wm.x, lblY);
        const lg = ctx.createLinearGradient(0, lblY - lblFont * 0.45, 0, lblY + lblFont * 0.45);
        lg.addColorStop(0, "#fff8d9");
        lg.addColorStop(1, "#ffca45");
        ctx.fillStyle = lg;
        ctx.fillText("SLICE TO START", wm.x, lblY);
        ctx.restore();
      }

      ctx.restore();

      // Right-side (or portrait bottom) boxless MODES list written directly on the scene
      // Styled in the illustration's cel-shaded palette: ink navy (#1c2638), coral red (#e4574c), cream (#fbf4e0), star gold (#f6be4f)
      const mp = layout.modesPanel;
      const modes = DojoSlice.CONFIG.MODES;
      const shiftX = layout.portrait ? 0 : easeOut * w * 0.35;
      const shiftY = layout.portrait ? easeOut * h * 0.35 : 0;
      const centerX = mp.x + mp.w * 0.5;
      const INK = "#1c2638";

      ctx.save();
      ctx.translate(shiftX, shiftY);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineJoin = "round";

      // Small decorative 4-point star helper matching the background sky sparkles
      const drawSparkle = (sx, sy, sr, color) => {
        ctx.save();
        ctx.fillStyle = color;
        ctx.strokeStyle = INK;
        ctx.lineWidth = Math.max(1.5, sr * 0.16);
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const rad = k % 2 === 0 ? sr : sr * 0.28;
          const ang = (k / 8) * Math.PI * 2;
          const px = sx + Math.cos(ang) * rad;
          const py = sy + Math.sin(ang) * rad;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      };

      // Bold cel-shaded MODES heading directly on the background
      const headFont = layout.portrait ? 24 : Math.max(30, Math.min(38, mp.w * 0.18));
      const headY = mp.y + mp.headerH * 0.5;
      ctx.font = `900 ${headFont}px Impact, "Arial Black", "Trebuchet MS", sans-serif`;

      // Hard comic offset drop shadow
      ctx.fillStyle = INK;
      ctx.fillText("MODES", centerX + 3, headY + 4);
      ctx.lineWidth = Math.max(6, headFont * 0.2);
      ctx.strokeStyle = INK;
      ctx.strokeText("MODES", centerX, headY);
      const hg = ctx.createLinearGradient(0, headY - headFont * 0.48, 0, headY + headFont * 0.46);
      hg.addColorStop(0, "#fff8e0");
      hg.addColorStop(0.55, "#ffd15c");
      hg.addColorStop(1, "#e89226");
      ctx.fillStyle = hg;
      ctx.fillText("MODES", centerX, headY);

      // Tapered coral brush underline directly under MODES (no box!)
      const lineW = layout.portrait ? 86 : 112;
      const lineY = mp.y + mp.headerH - 2;
      ctx.fillStyle = "#e04f44";
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(centerX - lineW * 0.5, lineY);
      ctx.quadraticCurveTo(centerX, lineY - 3.5, centerX + lineW * 0.5, lineY + 0.5);
      ctx.quadraticCurveTo(centerX, lineY + 4.5, centerX - lineW * 0.5, lineY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Tiny gold sparkle beside the heading
      drawSparkle(centerX + lineW * 0.56 + 6, headY - headFont * 0.24, layout.portrait ? 7 : 9, "#ffd25a");

      // Vertically stacked mode names written directly on the background (NO boxes / pills!)
      layout.modePills.forEach((pill) => {
        const mode = modes[pill.id];
        const active = state.modeId === pill.id;
        const hovered = this.hoveredId === `mode:${pill.id}`;
        const cx = pill.x + pill.w * 0.5;
        const cy = pill.y + pill.h * 0.5;
        const baseFont = layout.portrait
          ? Math.max(20, Math.round(pill.h * 0.68))
          : Math.max(26, Math.round(pill.h * 0.66));
        const sc = active ? 1.12 : hovered ? 1.08 : 1.0;

        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(sc, sc);
        ctx.font = `900 ${baseFont}px Impact, "Arial Black", "Trebuchet MS", sans-serif`;

        // Hard cel-shaded ink drop shadow
        ctx.fillStyle = INK;
        ctx.fillText(mode.label, 2.5, 3.5);

        // Bold navy ink outline
        ctx.lineWidth = Math.max(5.5, baseFont * 0.22);
        ctx.strokeStyle = INK;
        ctx.strokeText(mode.label, 0, 0);

        if (active) {
          // Coral-red martial-arts gi gradient for selected mode
          const ag = ctx.createLinearGradient(0, -baseFont * 0.45, 0, baseFont * 0.45);
          ag.addColorStop(0, "#ff9366");
          ag.addColorStop(0.52, "#e84f44");
          ag.addColorStop(1, "#b82d2b");
          ctx.fillStyle = ag;
          ctx.fillText(mode.label, 0, 0);

          // Crisp accent katana swipe underline beneath active word
          const tw = ctx.measureText(mode.label).width;
          ctx.fillStyle = "#ffe27a";
          ctx.strokeStyle = INK;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(-tw * 0.52, baseFont * 0.5);
          ctx.quadraticCurveTo(0, baseFont * 0.44, tw * 0.54, baseFont * 0.52);
          ctx.quadraticCurveTo(0, baseFont * 0.6, -tw * 0.52, baseFont * 0.5);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Golden star selector marker on left & right of selected mode
          const pulse = 0.92 + 0.14 * Math.sin(time * 6.5);
          drawSparkle(-tw * 0.5 - 15, -1, (layout.portrait ? 7 : 8.5) * pulse, "#ffd859");
          drawSparkle(tw * 0.5 + 15, -1, (layout.portrait ? 6 : 7.5) * pulse, "#fff2bd");
        } else if (hovered) {
          ctx.fillStyle = "#ffe07d";
          ctx.fillText(mode.label, 0, 0);
        } else {
          // Warm cloud-cream fill with strong navy outline for effortless readability
          const ug = ctx.createLinearGradient(0, -baseFont * 0.42, 0, baseFont * 0.42);
          ug.addColorStop(0, "#fffdf5");
          ug.addColorStop(1, "#e8dec2");
          ctx.fillStyle = ug;
          ctx.fillText(mode.label, 0, 0);
        }
        ctx.restore();
      });

      // Selected mode description & BEST score written directly below (no box!)
      const activeMode = modes[state.modeId];
      if (activeMode) {
        const lastPill = layout.modePills[layout.modePills.length - 1];
        const descY = lastPill.y + lastPill.h + (layout.portrait ? 15 : 22);
        const descFont = layout.portrait ? 12 : 14;
        ctx.font = `800 ${descFont}px "Trebuchet MS", system-ui, sans-serif`;
        ctx.lineWidth = 4;
        ctx.strokeStyle = INK;
        ctx.strokeText(activeMode.description, centerX, descY);
        ctx.fillStyle = "#fff8e6";
        ctx.fillText(activeMode.description, centerX, descY);

        if (!layout.portrait && state.bestScore > 0) {
          const bestY = descY + 23;
          ctx.font = '900 18px Impact, "Arial Black", "Trebuchet MS", sans-serif';
          ctx.fillStyle = INK;
          ctx.fillText(`BEST: ${state.bestScore}`, centerX + 1.5, bestY + 2);
          ctx.lineWidth = 4.5;
          ctx.strokeStyle = INK;
          ctx.strokeText(`BEST: ${state.bestScore}`, centerX, bestY);
          const bg = ctx.createLinearGradient(0, bestY - 9, 0, bestY + 9);
          bg.addColorStop(0, "#fff099");
          bg.addColorStop(1, "#e88f20");
          ctx.fillStyle = bg;
          ctx.fillText(`BEST: ${state.bestScore}`, centerX, bestY);
        }
      }

      ctx.restore();

      ctx.restore();
    },

    // ---------------- In-Game HUD ----------------
    drawHUD(ctx, w, h, state, time) {
      const Sprites = DojoSlice.Sprites;
      const mode = DojoSlice.CONFIG.MODES[state.modeId];
      const pad = Math.max(14, Math.min(24, Math.min(w, h) * 0.032));
      const iconR = Math.max(18, Math.min(28, Math.min(w, h) * 0.044));

      // Top-left watermelon score badge + BEST line
      const wmX = pad + iconR;
      const wmY = pad + iconR;
      Sprites.drawWatermelonIcon(ctx, wmX, wmY, iconR);

      const scoreFont = Math.max(32, Math.min(54, Math.min(w, h) * 0.082));
      const scorePop = 1 + Math.max(0, state.scorePop) * 0.28;
      ctx.save();
      ctx.translate(wmX + iconR + 12, wmY - 2);
      ctx.scale(scorePop, scorePop);
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.font = `900 ${scoreFont}px Impact, "Arial Black", "Trebuchet MS", sans-serif`;
      ctx.lineJoin = "round";
      ctx.lineWidth = Math.max(6, scoreFont * 0.16);
      ctx.strokeStyle = "#361804";
      ctx.strokeText(String(state.score), 0, 0);
      const sg = ctx.createLinearGradient(0, -scoreFont * 0.5, 0, scoreFont * 0.48);
      sg.addColorStop(0, "#fff48a");
      sg.addColorStop(0.55, "#ffc629");
      sg.addColorStop(1, "#de7d0d");
      ctx.fillStyle = sg;
      ctx.fillText(String(state.score), 0, 0);
      ctx.restore();

      const bestFont = Math.max(14, Math.min(20, Math.min(w, h) * 0.03));
      ctx.save();
      ctx.font = `900 ${bestFont}px Impact, "Arial Black", "Trebuchet MS", sans-serif`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.lineWidth = 4;
      ctx.strokeStyle = "#2b1204";
      const bestText = `BEST: ${state.bestScore}`;
      ctx.strokeText(bestText, pad + 2, wmY + iconR + 6);
      ctx.fillStyle = state.score > 0 && state.score >= state.bestScore ? "#9eff57" : "#ffd34d";
      ctx.fillText(bestText, pad + 2, wmY + iconR + 6);
      ctx.restore();

      // Top-right: 3 X icons for Classic, Timer badge for Zen / Arcade
      if (mode.lives > 0) {
        const xSize = Math.max(26, Math.min(44, Math.min(w, h) * 0.068));
        const gap = xSize * 1.12;
        for (let i = 0; i < mode.lives; i++) {
          const missed = i < state.misses;
          const ix = w - pad - xSize * 0.5 - (mode.lives - 1 - i) * gap;
          const iy = pad + xSize * 0.55;
          const bounce = i === state.misses - 1 && state.missBounce > 0 ? 1 + state.missBounce * 0.45 : 1;
          Sprites.drawXIcon(ctx, ix, iy, xSize, missed, bounce);
        }
      } else {
        const secs = Math.max(0, Math.ceil(state.timeLeft));
        const urgent = secs <= 10;
        const pulse = urgent ? 1 + Math.abs(Math.sin(time * 8)) * 0.14 : 1;
        const timerFont = Math.max(30, Math.min(50, Math.min(w, h) * 0.075));
        const mm = Math.floor(secs / 60);
        const ss = String(secs % 60).padStart(2, "0");
        const label = mm > 0 ? `${mm}:${ss}` : `${secs}`;
        ctx.save();
        ctx.translate(w - pad - 10, pad + timerFont * 0.48);
        ctx.scale(pulse, pulse);
        ctx.textAlign = "right";
        ctx.textBaseline = "middle";
        ctx.font = `900 ${timerFont}px Impact, "Arial Black", "Trebuchet MS", sans-serif`;
        ctx.lineJoin = "round";
        ctx.lineWidth = 7;
        ctx.strokeStyle = urgent ? "#470606" : "#2d1404";
        ctx.strokeText(label, 0, 0);
        ctx.fillStyle = urgent ? "#ff4c42" : "#fff18c";
        ctx.fillText(label, 0, 0);
        ctx.restore();
      }

      // Active Arcade power-up pills under top-center
      const buffs = [];
      if (state.freezeTimer > 0) buffs.push({ label: "FREEZE", t: state.freezeTimer, max: 5.0, col: "#3dd8ff" });
      if (state.frenzyTimer > 0) buffs.push({ label: "FRENZY", t: state.frenzyTimer, max: 5.5, col: "#ffb81c" });
      if (state.doubleTimer > 0) buffs.push({ label: "2X SCORE", t: state.doubleTimer, max: 6.0, col: "#c94dff" });
      if (buffs.length > 0) {
        const bw = 112;
        const bh = 22;
        let bx = w * 0.5 - ((buffs.length * bw + (buffs.length - 1) * 10) * 0.5);
        const by = pad + 8;
        buffs.forEach((b) => {
          const pct = Math.max(0, Math.min(1, b.t / b.max));
          ctx.save();
          ctx.fillStyle = "rgba(18, 8, 2, 0.72)";
          ctx.strokeStyle = b.col;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(bx, by, bw, bh, 11);
          ctx.fill();
          ctx.fillStyle = b.col;
          ctx.globalAlpha = 0.78;
          ctx.beginPath();
          ctx.roundRect(bx + 2, by + 2, Math.max(6, (bw - 4) * pct), bh - 4, 9);
          ctx.fill();
          ctx.globalAlpha = 1;
          ctx.stroke();
          ctx.font = '900 12px Impact, "Arial Black", sans-serif';
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillStyle = "#fff";
          ctx.strokeStyle = "rgba(0,0,0,0.85)";
          ctx.lineWidth = 3;
          ctx.strokeText(b.label, bx + bw * 0.5, by + bh * 0.5 + 0.5);
          ctx.fillText(b.label, bx + bw * 0.5, by + bh * 0.5 + 0.5);
          ctx.restore();
          bx += bw + 10;
        });
      }
    },

    // ---------------- Banners (READY / GO!! / GAME OVER) ----------------
    drawCenterBanner(ctx, w, h, text, variant, progress) {
      const clampP = Math.max(0, Math.min(1, progress));
      // Elastic pop-in
      let scale = 1;
      if (clampP < 0.25) {
        const t = clampP / 0.25;
        scale = 0.3 + 0.88 * Math.sin(t * Math.PI * 0.6);
      } else if (clampP > 0.82 && variant !== "gameover") {
        const t = (clampP - 0.82) / 0.18;
        scale = 1 + t * 0.35;
      }
      const alpha = variant === "gameover" ? Math.min(1, clampP * 5) : clampP > 0.82 ? Math.max(0, 1 - (clampP - 0.82) / 0.18) : 1;

      const fontSize = Math.max(48, Math.min(110, Math.min(w, h) * (variant === "gameover" ? 0.16 : 0.17)));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(w * 0.5, h * 0.48);
      ctx.scale(scale, scale);
      if (variant === "gameover") ctx.rotate(-0.02);

      ctx.font = `900 ${fontSize}px Impact, "Arial Black", "Trebuchet MS", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineJoin = "round";

      ctx.shadowColor = "rgba(0,0,0,0.68)";
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 8;
      ctx.lineWidth = Math.max(10, fontSize * 0.16);

      if (variant === "gameover") {
        ctx.strokeStyle = "#360705";
        ctx.strokeText(text, 0, 0);
        ctx.shadowBlur = 0;
        const g = ctx.createLinearGradient(0, -fontSize * 0.46, 0, fontSize * 0.46);
        g.addColorStop(0, "#ff7854");
        g.addColorStop(0.5, "#eb261e");
        g.addColorStop(1, "#960e09");
        ctx.fillStyle = g;
        ctx.fillText(text, 0, 0);
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = "rgba(255,215,190,0.45)";
        ctx.strokeText(text, 0, -2);
      } else {
        ctx.strokeStyle = "#3b1c04";
        ctx.strokeText(text, 0, 0);
        ctx.shadowBlur = 0;
        const g = ctx.createLinearGradient(0, -fontSize * 0.46, 0, fontSize * 0.46);
        g.addColorStop(0, variant === "go" ? "#eaff78" : "#fff58c");
        g.addColorStop(0.55, variant === "go" ? "#9ee024" : "#f5c41f");
        g.addColorStop(1, variant === "go" ? "#3fa310" : "#cc7806");
        ctx.fillStyle = g;
        ctx.fillText(text, 0, 0);
      }
      ctx.restore();
    },

    // ---------------- End-of-Run Parchment Summary ----------------
    drawSummaryScreen(ctx, w, h, time, summary, slideProgress) {
      const Sprites = DojoSlice.Sprites;
      const layout = this.getSummaryLayout(w, h);

      // Spring-ease scroll drop down from top
      const ease = 1 - Math.pow(1 - Math.min(1, slideProgress), 3);
      const offsetY = (1 - ease) * (-h * 0.72);
      const ringsAlpha = Math.max(0, Math.min(1, (slideProgress - 0.35) / 0.5));

      ctx.save();
      ctx.translate(0, offsetY);

      // Parchment scroll
      const sc = layout.scroll;
      Sprites.drawParchmentScroll(ctx, sc.x, sc.y, sc.w, sc.h);

      // Mascot peeking cheerfully over top-right corner
      Sprites.drawMascot(ctx, layout.mascot.x, layout.mascot.y, layout.mascot.size, summary.isNewBest, time);

      // SCORE heading
      const headFont = Math.max(28, Math.min(48, sc.h * 0.18));
      ctx.font = `900 ${headFont}px Impact, "Arial Black", "Trebuchet MS", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineJoin = "round";
      ctx.lineWidth = 6;
      ctx.strokeStyle = "#4d2708";
      ctx.strokeText("SCORE", sc.x, sc.y - sc.h * 0.25);
      const hg = ctx.createLinearGradient(0, sc.y - sc.h * 0.35, 0, sc.y - sc.h * 0.14);
      hg.addColorStop(0, "#fff299");
      hg.addColorStop(1, "#d98d16");
      ctx.fillStyle = hg;
      ctx.fillText("SCORE", sc.x, sc.y - sc.h * 0.25);

      // Massive counting gold score numeral
      const numFont = Math.max(62, Math.min(120, sc.h * 0.44));
      const pop = summary.displayScore === summary.finalScore && summary.finalScore > 0 ? 1 + Math.sin(time * 4) * 0.025 : 1;
      ctx.save();
      ctx.translate(sc.x, sc.y + sc.h * 0.06);
      ctx.scale(pop, pop);
      ctx.font = `900 ${numFont}px Impact, "Arial Black", "Trebuchet MS", sans-serif`;
      ctx.lineWidth = Math.max(9, numFont * 0.12);
      ctx.strokeStyle = "#4d2708";
      ctx.strokeText(String(summary.displayScore), 0, 0);
      const ng = ctx.createLinearGradient(0, -numFont * 0.45, 0, numFont * 0.45);
      ng.addColorStop(0, "#fff59e");
      ng.addColorStop(0.5, "#ffc928");
      ng.addColorStop(1, "#d47d0d");
      ctx.fillStyle = ng;
      ctx.fillText(String(summary.displayScore), 0, 0);
      ctx.restore();

      // NEW BEST! / BEST line + mode tag
      const subFont = Math.max(18, Math.min(28, sc.h * 0.11));
      ctx.font = `900 ${subFont}px Impact, "Arial Black", "Trebuchet MS", sans-serif`;
      ctx.lineWidth = 4.5;
      ctx.strokeStyle = "#3e1d05";
      if (summary.isNewBest && slideProgress >= 0.7) {
        const blink = 0.85 + 0.15 * Math.sin(time * 9);
        ctx.save();
        ctx.globalAlpha = blink;
        ctx.lineWidth = 6;
        ctx.strokeStyle = "#4d1d04";
        ctx.strokeText("NEW BEST!", sc.x, sc.y + sc.h * 0.34);
        const nbG = ctx.createLinearGradient(0, sc.y + sc.h * 0.27, 0, sc.y + sc.h * 0.41);
        nbG.addColorStop(0, "#fff259");
        nbG.addColorStop(1, "#ff7b00");
        ctx.fillStyle = nbG;
        ctx.fillText("NEW BEST!", sc.x, sc.y + sc.h * 0.34);
        ctx.restore();
      } else {
        const modeLabel = DojoSlice.CONFIG.MODES[summary.modeId].label;
        const txt = `${modeLabel} · BEST: ${summary.bestScore}`;
        ctx.strokeText(txt, sc.x, sc.y + sc.h * 0.34);
        ctx.fillStyle = "#f2c14e";
        ctx.fillText(txt, sc.x, sc.y + sc.h * 0.34);
      }

      ctx.restore();

      // Two sliceable circular rings below scroll (RETRY green apple + QUIT mini bomb)
      if (ringsAlpha > 0.01) {
        ctx.save();
        ctx.globalAlpha = ringsAlpha;
        [layout.retryRing, layout.quitRing].forEach((ring) => {
          const hover = this.hoveredId === ring.id ? 1.08 : 1;
          Sprites.drawRingButton(
            ctx,
            ring.x,
            ring.y,
            ring.outerR,
            ring.innerR,
            ring.style,
            ring.label,
            time,
            ring.spin,
            hover
          );
          if (ring.fruitId === "bomb") {
            ctx.save();
            ctx.translate(ring.x, ring.y + 5);
            Sprites.drawBomb(ctx, ring.fruitR, time);
            ctx.restore();
          } else {
            const sp = Sprites.getWholeFruitCanvas(ring.fruitId, ring.fruitR);
            ctx.save();
            ctx.translate(ring.x, ring.y + Math.sin(time * 3) * 3);
            ctx.rotate(time * 0.6);
            ctx.drawImage(sp.canvas, -sp.half, -sp.half);
            ctx.restore();
          }
        });
        ctx.restore();
      }
    },
  };

  DojoSlice.UI = UI;
})(window);
