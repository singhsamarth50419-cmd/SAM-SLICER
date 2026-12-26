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

    // ---------------- Responsive Layout Computation ----------------
    getTitleLayout(w, h) {
      const portrait = h > w * 1.05;
      const base = Math.min(w, h);
      const modes = DojoSlice.CONFIG.MODE_ORDER;

      if (portrait) {
        const logoScale = Math.max(0.56, Math.min(1.0, w / 520));
        const logoX = w * 0.5;
        const logoY = h * 0.13;

        const signScale = Math.max(0.58, Math.min(0.95, base / 560));
        const signX = w * 0.22;
        const signY = h * 0.285;

        const startOuter = Math.max(54, Math.min(92, base * 0.175));
        const startInner = startOuter * 0.7;
        const startX = w * 0.5;
        const startY = h * 0.435;

        const setOuter = startOuter * 0.72;
        const setInner = setOuter * 0.68;
        const setX = w * 0.5;
        const setY = h * 0.625;

        const panelW = Math.min(240, w - 92);
        const pillW = panelW - 24;
        const pillH = 34;
        const pillGap = 7;
        const headerH = 28;
        const footerH = 22;
        const panelH = headerH + modes.length * pillH + (modes.length - 1) * pillGap + footerH + 16;
        const panelX = w * 0.5 - panelW * 0.5;
        const panelY = Math.min(h - panelH - 18, h * 0.73);
        const pillsTop = panelY + headerH + 6;

        const modePills = modes.map((modeId, i) => ({
          id: modeId,
          x: panelX + 12,
          y: pillsTop + i * (pillH + pillGap),
          w: pillW,
          h: pillH,
        }));

        return {
          portrait: true,
          logo: { x: logoX, y: logoY, scale: logoScale },
          sign: { x: signX, y: signY, scale: signScale },
          startRing: {
            id: "start",
            fruitId: "watermelon",
            label: "SLICE TO START",
            x: startX,
            y: startY,
            outerR: startOuter,
            innerR: startInner,
            fruitR: startInner * 0.72,
            style: RING_STYLES.blue,
            spin: 0.42,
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

      // Desktop / landscape layout: right-side vertical MODES stack well clear of rings & mute button
      const logoScale = Math.max(0.56, Math.min(1.14, base / 540, w / 720));
      const logoX = w * 0.31;
      const logoY = h * 0.22;

      const signScale = Math.max(0.62, Math.min(1.1, base / 580));
      const signX = Math.max(92, w * 0.13);
      const signY = h * 0.51;

      const startOuter = Math.max(58, Math.min(112, base * 0.195));
      const startInner = startOuter * 0.7;
      const startX = w * 0.42;
      const startY = h * 0.59;

      const setOuter = startOuter * 0.74;
      const setInner = setOuter * 0.68;
      const setX = startX + startOuter + setOuter * 1.16;
      const setY = Math.max(setOuter + 28, h * 0.36);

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
      const maxPanelY = h - panelH - 70; // stay cleanly above the bottom-right mute button
      const panelY = Math.max(20, Math.min(maxPanelY, h * 0.46 - panelH * 0.5));
      const pillsTop = panelY + headerH + 8;

      const modePills = modes.map((modeId, i) => ({
        id: modeId,
        x: panelX + padX,
        y: pillsTop + i * (pillH + pillGap),
        w: pillW,
        h: pillH,
      }));

      return {
        portrait: false,
        logo: { x: logoX, y: logoY, scale: logoScale },
        sign: { x: signX, y: signY, scale: signScale },
        startRing: {
          id: "start",
          fruitId: "watermelon",
          label: "SLICE TO START",
          x: startX,
          y: startY,
          outerR: startOuter,
          innerR: startInner,
          fruitR: startInner * 0.72,
          style: RING_STYLES.blue,
          spin: 0.42,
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
      const layout = this.getTitleLayout(w, h);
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

      // Sliceable rings + spinning fruit inside
      [layout.startRing, layout.settingsRing].forEach((ring) => {
        const hover = this.hoveredId === ring.id ? 1.07 : 1.0;
        const ry = ring.y + (ring.id === "settings" ? slideUp * 1.1 : slideUp * 0.3);
        const rAlpha = ring.id === "start" && transitionT > 0 ? Math.max(0, 1 - transitionT * 1.8) : 1;
        ctx.save();
        ctx.globalAlpha = fade * rAlpha;
        Sprites.drawRingButton(
          ctx,
          ring.x,
          ry,
          ring.outerR,
          ring.innerR,
          ring.style,
          ring.label,
          time,
          ring.spin,
          hover
        );

        // Hide intact fruit inside Start ring once sliced during transition
        if (!(ring.id === "start" && transitionT > 0)) {
          const fruitSprite = Sprites.getWholeFruitCanvas(ring.fruitId, ring.fruitR);
          const bob = Math.sin(time * 2.8 + (ring.id === "start" ? 0 : 1.4)) * 3;
          ctx.save();
          ctx.translate(ring.x, ry + bob);
          ctx.rotate(time * (ring.id === "start" ? 0.55 : -0.7));
          ctx.drawImage(fruitSprite.canvas, -fruitSprite.half, -fruitSprite.half);
          ctx.restore();
        }
        ctx.restore();
      });

      // Right-side (or portrait bottom) vertical MODES panel with heading & stacked pills
      const mp = layout.modesPanel;
      const modes = DojoSlice.CONFIG.MODES;
      const shiftX = layout.portrait ? 0 : easeOut * w * 0.35;
      const shiftY = layout.portrait ? easeOut * h * 0.35 : 0;

      ctx.save();
      ctx.translate(shiftX, shiftY);

      // Carved dark-wood backing panel
      const panelGrad = ctx.createLinearGradient(mp.x, mp.y, mp.x, mp.y + mp.h);
      panelGrad.addColorStop(0, "rgba(74, 38, 15, 0.88)");
      panelGrad.addColorStop(0.5, "rgba(44, 21, 8, 0.92)");
      panelGrad.addColorStop(1, "rgba(26, 12, 4, 0.94)");
      ctx.fillStyle = panelGrad;
      ctx.strokeStyle = "rgba(226, 174, 92, 0.72)";
      ctx.lineWidth = 3;
      ctx.shadowColor = "rgba(0, 0, 0, 0.58)";
      ctx.shadowBlur = 16;
      ctx.shadowOffsetY = 6;
      ctx.beginPath();
      ctx.roundRect(mp.x, mp.y, mp.w, mp.h, 16);
      ctx.fill();
      ctx.shadowColor = "transparent";
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
      ctx.stroke();

      // Small corner brass rivets
      ctx.fillStyle = "rgba(235, 186, 102, 0.55)";
      const rv = 9;
      [[mp.x + rv, mp.y + rv], [mp.x + mp.w - rv, mp.y + rv], [mp.x + rv, mp.y + mp.h - rv], [mp.x + mp.w - rv, mp.y + mp.h - rv]].forEach(([rx, ry]) => {
        ctx.beginPath();
        ctx.arc(rx, ry, 2.5, 0, Math.PI * 2);
        ctx.fill();
      });

      // Bold MODES heading
      const headFont = layout.portrait ? 18 : Math.max(22, Math.min(28, mp.w * 0.135));
      const headY = mp.y + mp.headerH * 0.54;
      ctx.font = `900 ${headFont}px Impact, "Arial Black", "Trebuchet MS", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineJoin = "round";
      ctx.lineWidth = 5;
      ctx.strokeStyle = "#2b1204";
      ctx.strokeText("MODES", mp.x + mp.w * 0.5, headY);
      const hg = ctx.createLinearGradient(0, headY - headFont * 0.5, 0, headY + headFont * 0.5);
      hg.addColorStop(0, "#fff299");
      hg.addColorStop(1, "#e69a1c");
      ctx.fillStyle = hg;
      ctx.fillText("MODES", mp.x + mp.w * 0.5, headY);

      // Subtle gold divider under MODES heading
      ctx.strokeStyle = "rgba(230, 178, 92, 0.35)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(mp.x + 18, mp.y + mp.headerH);
      ctx.lineTo(mp.x + mp.w - 18, mp.y + mp.headerH);
      ctx.stroke();

      // Vertically stacked mode pills (one right after the other)
      layout.modePills.forEach((pill) => {
        const mode = modes[pill.id];
        const active = state.modeId === pill.id;
        const hovered = this.hoveredId === `mode:${pill.id}`;
        const cx = pill.x + pill.w * 0.5;
        const cy = pill.y + pill.h * 0.5;

        ctx.save();
        if (hovered && !active) {
          ctx.translate(cx, cy);
          ctx.scale(1.04, 1.04);
          ctx.translate(-cx, -cy);
        }

        const bg = ctx.createLinearGradient(0, pill.y, 0, pill.y + pill.h);
        if (active) {
          bg.addColorStop(0, "#ffd447");
          bg.addColorStop(1, "#c7740c");
        } else {
          bg.addColorStop(0, "rgba(78, 42, 18, 0.9)");
          bg.addColorStop(1, "rgba(38, 17, 6, 0.95)");
        }
        ctx.fillStyle = bg;
        ctx.strokeStyle = active ? "#fff2b2" : "rgba(225, 178, 102, 0.45)";
        ctx.lineWidth = active ? 3 : 2;
        ctx.shadowColor = active ? "rgba(255, 196, 40, 0.42)" : "rgba(0,0,0,0.45)";
        ctx.shadowBlur = active ? 12 : 5;
        ctx.beginPath();
        ctx.roundRect(pill.x, pill.y, pill.w, pill.h, pill.h * 0.45);
        ctx.fill();
        ctx.shadowColor = "transparent";
        ctx.shadowBlur = 0;
        ctx.stroke();

        ctx.font = `900 ${Math.max(13, Math.round(pill.h * 0.42))}px Impact, "Arial Black", "Trebuchet MS", sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = active ? "#2b1202" : "#f2dbb0";
        ctx.fillText(mode.label, cx, cy + 1);
        ctx.restore();
      });

      // Selected mode description & BEST score tucked neatly at bottom of panel
      const activeMode = modes[state.modeId];
      if (activeMode) {
        ctx.font = `700 ${layout.portrait ? 10.5 : 12}px "Trebuchet MS", system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "rgba(250, 224, 170, 0.9)";
        const lastPill = layout.modePills[layout.modePills.length - 1];
        const descY = lastPill.y + lastPill.h + (layout.portrait ? 13 : 16);
        ctx.fillText(activeMode.description, mp.x + mp.w * 0.5, descY);
        if (!layout.portrait && state.bestScore > 0) {
          ctx.font = '900 13px Impact, "Arial Black", "Trebuchet MS", sans-serif';
          ctx.fillStyle = "#ffd54a";
          ctx.fillText(`BEST: ${state.bestScore}`, mp.x + mp.w * 0.5, descY + 18);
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
