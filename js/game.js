(function (global) {
  "use strict";

  const DojoSlice = (global.DojoSlice = global.DojoSlice || {});

  const CFG = DojoSlice.CONFIG;
  const Portal = DojoSlice.Portal;
  const Audio = DojoSlice.Audio;
  const Sprites = DojoSlice.Sprites;
  const UI = DojoSlice.UI;

  // Geometry helper: exact squared distance from point (px, py) to segment (ax, ay)-(bx, by)
  function distToSegmentSq(px, py, ax, ay, bx, by) {
    const abx = bx - ax;
    const aby = by - ay;
    const lenSq = abx * abx + aby * aby;
    if (lenSq < 0.0001) {
      const dx = px - ax;
      const dy = py - ay;
      return dx * dx + dy * dy;
    }
    const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / lenSq));
    const cx = ax + t * abx;
    const cy = ay + t * aby;
    const dx = px - cx;
    const dy = py - cy;
    return dx * dx + dy * dy;
  }

  function randRange(min, max) {
    return min + Math.random() * (max - min);
  }

  function pickWeightedFruit() {
    const list = CFG.FRUITS;
    let total = 0;
    for (let i = 0; i < list.length; i++) total += list[i].weight;
    let r = Math.random() * total;
    for (let i = 0; i < list.length; i++) {
      r -= list[i].weight;
      if (r <= 0) return list[i];
    }
    return list[0];
  }

  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d", { alpha: false });

  const Game = {
    w: 960,
    h: 540,
    dpr: 1,
    woodCanvas: null,
    bgImage: null,
    bgReady: false,

    // Persistent preferences
    sfxEnabled: true,
    volume: 0.8,
    bladeId: "classic",
    modeId: "classic",

    // State machine: TITLE | TRANSITION_OUT | READY | PLAYING | BOMB_FX | GAME_OVER | SUMMARY
    state: "TITLE",
    paused: false,
    settingsOpen: false,

    // Timers & animation
    time: 0,
    lastFrameAt: 0,
    stateTimer: 0,
    bootFade: 1,
    hitStop: 0,
    shakeMag: 0,
    shakeX: 0,
    shakeY: 0,

    // Gameplay counters
    score: 0,
    bestScore: 0,
    scorePop: 0,
    misses: 0,
    missBounce: 0,
    timeLeft: 0,
    waveTimer: 0,
    waveIndex: 0,
    elapsedPlay: 0,
    runsPlayed: 0,
    isNewBest: false,
    milestonePlayed: false,
    freezeTimer: 0,
    frenzyTimer: 0,
    frenzySpawnTick: 0,
    doubleTimer: 0,

    // Bomb explosion cinematic state (radiating white rays -> flash -> GAME OVER)
    bombFx: null,
    flashAlpha: 0,

    // Summary animation state
    summary: {
      modeId: "classic",
      finalScore: 0,
      displayScore: 0,
      bestScore: 0,
      isNewBest: false,
      slide: 0,
    },

    // Entity pools
    entities: [],
    halves: [],
    particles: [],
    splats: [],
    callouts: [],
    missMarks: [],
    critSlashes: [],
    smokePuffs: [],
    stars: [],
    splatSeed: 1,
    nextEntityId: 1,

    // Pointer slicing state (supports simultaneous multi-touch pointers + fading trails!)
    pointers: new Map(),
    fadingTrails: [],
    comboState: { count: 0, timer: 0, sumX: 0, sumY: 0, strokeId: -1 },

    // ---------------- Initialization ----------------
    async init() {
      this.loadPreferences();
      Audio.init(this.sfxEnabled, this.volume);

      Portal.onExternalMuteChange((extMute) => {
        Audio.setExternalMute(extMute);
      });
      Portal.loadingStart();
      await Portal.init();

      UI.init({
        onToggleMute: () => this.toggleMute(),
        onTogglePause: () => this.togglePause(),
        onCloseSettings: () => this.closeSettings(),
        onVolumeChange: (v) => this.setVolume(v),
        onSelectBlade: (id) => this.selectBlade(id),
        onResetBest: () => this.resetBestScores(),
        onResume: () => this.setPaused(false),
        onRestart: () => {
          this.setPaused(false);
          this.startRun(this.modeId);
        },
        onQuitToTitle: () => {
          this.setPaused(false);
          this.goToTitle();
        },
      });
      this.syncUI();

      this.loadBackgroundImage();
      this.loadWatermelonImage();
      this.resize();
      global.addEventListener("resize", () => this.resize());
      global.addEventListener("keydown", (e) => this.onKeyDown(e));
      document.addEventListener("visibilitychange", () => {
        if (document.hidden && this.state === "PLAYING" && !this.paused) {
          this.setPaused(true);
        }
      });

      this.bindPointerEvents();
      Portal.loadingStop();

      this.lastFrameAt = performance.now();
      requestAnimationFrame((t) => this.loop(t));
    },

    loadPreferences() {
      const keys = CFG.STORAGE_KEYS;
      const savedSfx = Portal.storageGet(keys.SFX_ENABLED, "1");
      this.sfxEnabled = savedSfx !== "0";
      const savedVol = parseFloat(Portal.storageGet(keys.VOLUME, "0.8"));
      this.volume = Number.isFinite(savedVol) ? Math.max(0, Math.min(1, savedVol)) : 0.8;
      const savedBlade = Portal.storageGet(keys.BLADE_ID, "classic");
      this.bladeId = CFG.BLADES.some((b) => b.id === savedBlade) ? savedBlade : "classic";
      const savedMode = Portal.storageGet(keys.MODE, "classic");
      this.modeId = CFG.MODES[savedMode] ? savedMode : "classic";
      this.bestScore = this.getBestForMode(this.modeId);
    },

    getBestForMode(modeId) {
      const raw = parseInt(Portal.storageGet(CFG.STORAGE_KEYS.BEST_PREFIX + modeId, "0"), 10);
      return Number.isFinite(raw) && raw > 0 ? raw : 0;
    },

    setBestForMode(modeId, val) {
      Portal.storageSet(CFG.STORAGE_KEYS.BEST_PREFIX + modeId, String(val));
    },

    syncUI() {
      UI.syncSettings({
        sfxEnabled: this.sfxEnabled,
        volume: this.volume,
        bladeId: this.bladeId,
      });
      UI.showPauseButton(this.state === "PLAYING" || this.state === "READY");
    },

    getActiveBlade() {
      return CFG.BLADES.find((b) => b.id === this.bladeId) || CFG.BLADES[0];
    },

    loadWatermelonImage() {
      const src = CFG.WATERMELON_IMAGE;
      if (!src) return;
      const img = new Image();
      img.onload = () => {
        Sprites.setWatermelonImage(img);
      };
      img.src = src;
    },

    loadBackgroundImage() {
      const src = CFG.BACKGROUND_IMAGE;
      if (!src) return;
      const img = new Image();
      img.onload = () => {
        this.bgImage = img;
        this.bgReady = true;
        this.rebuildBackground();
      };
      img.onerror = () => {
        this.bgReady = false;
      };
      img.src = src;
    },

    rebuildBackground() {
      if (this.bgReady && this.bgImage) {
        this.woodCanvas = Sprites.createImageBackground(this.bgImage, this.w, this.h, this.dpr);
      } else {
        this.woodCanvas = Sprites.createWoodBackground(this.w, this.h, this.dpr);
      }
    },

    resize() {
      const rect = canvas.getBoundingClientRect();
      this.w = Math.max(320, Math.round(rect.width || global.innerWidth));
      this.h = Math.max(320, Math.round(rect.height || global.innerHeight));
      this.dpr = Math.min(2, global.devicePixelRatio || 1);
      canvas.width = Math.round(this.w * this.dpr);
      canvas.height = Math.round(this.h * this.dpr);
      this.rebuildBackground();
    },

    // ---------------- Controls & Settings Actions ----------------
    toggleMute() {
      Audio.unlock();
      this.sfxEnabled = !this.sfxEnabled;
      Audio.setEnabled(this.sfxEnabled);
      Portal.storageSet(CFG.STORAGE_KEYS.SFX_ENABLED, this.sfxEnabled ? "1" : "0");
      this.syncUI();
      if (this.sfxEnabled) Audio.uiClick();
    },

    setVolume(v) {
      Audio.unlock();
      this.volume = Math.max(0, Math.min(1, v));
      Audio.setVolume(this.volume);
      Portal.storageSet(CFG.STORAGE_KEYS.VOLUME, String(this.volume.toFixed(2)));
    },

    selectBlade(id) {
      Audio.unlock();
      if (!CFG.BLADES.some((b) => b.id === id)) return;
      this.bladeId = id;
      Portal.storageSet(CFG.STORAGE_KEYS.BLADE_ID, id);
      Audio.uiClick();
      this.syncUI();
    },

    selectMode(id) {
      if (!CFG.MODES[id]) return;
      Audio.unlock();
      this.modeId = id;
      this.bestScore = this.getBestForMode(id);
      Portal.storageSet(CFG.STORAGE_KEYS.MODE, id);
      Audio.uiClick();
    },

    resetBestScores() {
      Audio.unlock();
      CFG.MODE_ORDER.forEach((id) => Portal.storageRemove(CFG.STORAGE_KEYS.BEST_PREFIX + id));
      this.bestScore = 0;
      this.summary.bestScore = 0;
      this.summary.isNewBest = false;
      Audio.uiClick();
    },

    openSettings() {
      this.settingsOpen = true;
      UI.showSettingsOverlay(true);
      this.syncUI();
      Audio.uiClick();
    },

    closeSettings() {
      this.settingsOpen = false;
      UI.showSettingsOverlay(false);
      Audio.uiClick();
    },

    togglePause() {
      if (this.state !== "PLAYING" && this.state !== "READY") return;
      this.setPaused(!this.paused);
    },

    setPaused(flag) {
      this.paused = !!flag;
      UI.showPauseOverlay(this.paused);
      if (this.paused) {
        Portal.gameplayStop();
        this.pointers.clear();
        Audio.stopMilestone();
      } else if (this.state === "PLAYING" || this.state === "READY") {
        Portal.gameplayStart();
        this.lastFrameAt = performance.now();
      }
      Audio.uiClick();
    },

    onKeyDown(e) {
      if (e.key === "m" || e.key === "M") {
        this.toggleMute();
        return;
      }
      if (e.key === "p" || e.key === "P" || e.key === "Escape") {
        if (this.settingsOpen) {
          this.closeSettings();
        } else if (this.state === "PLAYING" || this.state === "READY") {
          this.togglePause();
        }
        return;
      }
      if (e.key === " " || e.key === "Enter") {
        if (this.settingsOpen || this.paused) return;
        e.preventDefault();
        Audio.unlock();
        if (this.state === "TITLE") {
          this.triggerTitleStart(-0.35);
        } else if (this.state === "SUMMARY") {
          this.startRun(this.modeId);
        }
      }
    },

    // ---------------- State Transitions ----------------
    clearPlayfield() {
      this.entities.length = 0;
      this.halves.length = 0;
      this.particles.length = 0;
      this.splats.length = 0;
      this.callouts.length = 0;
      this.missMarks.length = 0;
      this.critSlashes.length = 0;
      this.smokePuffs.length = 0;
      this.stars.length = 0;
      this.fadingTrails.length = 0;
      this.bombFx = null;
      this.flashAlpha = 0;
      this.hitStop = 0;
      this.shakeMag = 0;
      this.comboState.count = 0;
      this.comboState.timer = 0;
    },

    triggerTitleStart(cutAngle) {
      if (this.state !== "TITLE") return;
      const layout = UI.getTitleLayout(this.w, this.h, this.time);
      const sr = layout.startRing;
      this.spawnFruitSliceFX(CFG.FRUITS[0], sr.x, sr.y, sr.fruitR, cutAngle, false);
      // Add dark-crimson river splash droplets bursting up around the floating watermelon!
      for (let i = 0; i < 16; i++) {
        const ang = randRange(-Math.PI * 0.92, -Math.PI * 0.08);
        const speed = randRange(160, 420);
        this.particles.push({
          x: sr.x + randRange(-sr.fruitR * 0.7, sr.fruitR * 0.7),
          y: sr.waveY + randRange(-4, 8),
          vx: Math.cos(ang) * speed,
          vy: Math.sin(ang) * speed,
          r: randRange(3.5, 8),
          color: i % 2 === 0 ? "#ff6b80" : "#78101c",
          life: randRange(0.45, 0.78),
          maxLife: 0.78,
        });
      }
      Audio.slice(0.85, true);
      this.state = "TRANSITION_OUT";
      this.stateTimer = 0;
    },

    startRun(modeId) {
      this.modeId = CFG.MODES[modeId] ? modeId : this.modeId;
      const mode = CFG.MODES[this.modeId];
      this.clearPlayfield();
      this.score = 0;
      this.bestScore = this.getBestForMode(this.modeId);
      this.scorePop = 0;
      this.misses = 0;
      this.missBounce = 0;
      this.timeLeft = mode.duration;
      this.waveTimer = 0.65;
      this.waveIndex = 0;
      this.elapsedPlay = 0;
      this.isNewBest = false;
      this.milestonePlayed = false;
      Audio.stopMilestone();
      this.freezeTimer = 0;
      this.frenzyTimer = 0;
      this.frenzySpawnTick = 0;
      this.doubleTimer = 0;
      this.state = "READY";
      this.stateTimer = 0;
      this.paused = false;
      UI.showPauseOverlay(false);
      UI.showPauseButton(true);
      Portal.gameplayStart();
      Audio.playMilestone();
    },

    goToTitle() {
      Portal.gameplayStop();
      Audio.stopMilestone();
      this.clearPlayfield();
      this.state = "TITLE";
      this.stateTimer = 0;
      this.paused = false;
      this.bestScore = this.getBestForMode(this.modeId);
      UI.showPauseButton(false);
      UI.showPauseOverlay(false);
    },

    triggerGameOver(viaBomb) {
      if (this.state === "BOMB_FX" || this.state === "GAME_OVER" || this.state === "SUMMARY") return;
      this.saveRunEndStats();
      if (viaBomb) return;

      this.state = "GAME_OVER";
      this.stateTimer = 0;
      Audio.miss();
    },

    enterSummary() {
      this.state = "SUMMARY";
      this.stateTimer = 0;
      this.summary = {
        modeId: this.modeId,
        finalScore: this.score,
        displayScore: 0,
        bestScore: this.bestScore,
        isNewBest: this.isNewBest && this.score > 0,
        slide: 0,
      };
      if (this.summary.isNewBest) {
        Audio.newBest();
        Portal.happytime();
        this.spawnCelebrationBurst(this.w * 0.5, this.h * 0.34);
      }
    },

    // ---------------- Pointer Input & Swept Slicing ----------------
    bindPointerEvents() {
      const toLocal = (e) => {
        const rect = canvas.getBoundingClientRect();
        return { x: e.clientX - rect.left, y: e.clientY - rect.top };
      };

      canvas.addEventListener("pointerdown", (e) => {
        if (this.settingsOpen || this.paused) return;
        Audio.unlock();
        canvas.setPointerCapture?.(e.pointerId);
        const pos = toLocal(e);
        const ptr = {
          id: e.pointerId,
          x: pos.x,
          y: pos.y,
          prevX: pos.x,
          prevY: pos.y,
          downX: pos.x,
          downY: pos.y,
          lastAt: performance.now(),
          trail: [{ x: pos.x, y: pos.y, age: 0 }],
          slicedRing: false,
          slicedAny: false,
          lastSliceAt: 0,
          emptyPlayedInStroke: false,
          moveDist: 0,
          maxSpeed: 0,
        };
        this.pointers.set(e.pointerId, ptr);
      });

      canvas.addEventListener("pointermove", (e) => {
        const pos = toLocal(e);
        this.updateHover(pos.x, pos.y);
        const ptr = this.pointers.get(e.pointerId);
        if (!ptr || this.settingsOpen || this.paused) return;

        const now = performance.now();
        const dtMs = Math.max(4, now - ptr.lastAt);
        ptr.prevX = ptr.x;
        ptr.prevY = ptr.y;
        ptr.x = pos.x;
        ptr.y = pos.y;
        ptr.lastAt = now;

        const dx = ptr.x - ptr.prevX;
        const dy = ptr.y - ptr.prevY;
        const segLen = Math.hypot(dx, dy);
        if (segLen > 1.5) {
          ptr.trail.push({ x: ptr.x, y: ptr.y, age: 0 });
          if (ptr.trail.length > CFG.MAX_TRAIL_POINTS) ptr.trail.shift();

          const speed = (segLen / dtMs) * 1000;
          ptr.moveDist += segLen;
          if (speed > ptr.maxSpeed) ptr.maxSpeed = speed;
          if (speed > 420) {
            this.spawnBladeSparks(ptr.x, ptr.y, dx, dy);
          }

          if (this.state === "PLAYING" && speed >= CFG.MIN_SLICE_SPEED) {
            const hit = this.checkPlayfieldSlice(ptr.prevX, ptr.prevY, ptr.x, ptr.y, dx, dy, e.pointerId);
            if (hit) {
              ptr.slicedAny = true;
              ptr.lastSliceAt = now;
            } else if (
              !ptr.slicedAny &&
              !ptr.emptyPlayedInStroke &&
              ptr.moveDist >= 110 &&
              speed >= 480 &&
              now - ptr.lastSliceAt >= 300
            ) {
              // Fast blank swipe across empty space plays the custom empty-slice sound!
              Audio.emptySlice();
              ptr.emptyPlayedInStroke = true;
            }
          } else if (this.state === "TITLE" && !ptr.slicedRing && speed >= CFG.MIN_SLICE_SPEED * 0.7) {
            if (this.checkTitleSlice(ptr.prevX, ptr.prevY, ptr.x, ptr.y, Math.atan2(dy, dx))) {
              ptr.slicedRing = true;
            }
          } else if (this.state === "SUMMARY" && this.summary.slide > 0.65 && !ptr.slicedRing && speed >= CFG.MIN_SLICE_SPEED * 0.7) {
            if (this.checkSummarySlice(ptr.prevX, ptr.prevY, ptr.x, ptr.y, Math.atan2(dy, dx))) {
              ptr.slicedRing = true;
            }
          }
        }
      });

      const endPointer = (e) => {
        const ptr = this.pointers.get(e.pointerId);
        if (!ptr) return;
        const pos = toLocal(e);
        const totalMove = Math.hypot(pos.x - ptr.downX, pos.y - ptr.downY);

        // Allow direct click/tap activation on rings & mode pills for great desktop/mobile UX
        if (totalMove < 18 && !ptr.slicedRing && !this.settingsOpen && !this.paused) {
          if (this.state === "TITLE") {
            this.checkTitleTap(pos.x, pos.y);
          } else if (this.state === "SUMMARY" && this.summary.slide > 0.65) {
            this.checkSummaryTap(pos.x, pos.y);
          }
        } else if (
          this.state === "PLAYING" &&
          !this.settingsOpen &&
          !this.paused &&
          !ptr.slicedAny &&
          !ptr.emptyPlayedInStroke &&
          ptr.moveDist >= 60 &&
          ptr.maxSpeed >= 240
        ) {
          Audio.emptySlice();
        }
        if (ptr.trail.length >= 2) {
          this.fadingTrails.push(ptr.trail.slice());
        }
        this.pointers.delete(e.pointerId);
      };

      canvas.addEventListener("pointerup", endPointer);
      canvas.addEventListener("pointercancel", (e) => {
        const ptr = this.pointers.get(e.pointerId);
        if (ptr && ptr.trail.length >= 2) this.fadingTrails.push(ptr.trail.slice());
        this.pointers.delete(e.pointerId);
      });
      canvas.addEventListener("pointerleave", () => {
        UI.hoveredId = null;
      });
    },

    updateHover(x, y) {
      UI.hoveredId = null;
      if (this.settingsOpen || this.paused) {
        canvas.style.cursor = "default";
        return;
      }
      if (this.state === "TITLE") {
        const l = UI.getTitleLayout(this.w, this.h, this.time);
        if (Math.hypot(x - l.startRing.x, y - l.startRing.y) <= l.startRing.outerR) {
          UI.hoveredId = "start";
          canvas.style.cursor = "pointer";
          return;
        }
        if (Math.hypot(x - l.settingsRing.x, y - l.settingsRing.y) <= l.settingsRing.outerR) {
          UI.hoveredId = "settings";
          canvas.style.cursor = "pointer";
          return;
        }
        for (const p of l.modePills) {
          if (x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h) {
            UI.hoveredId = `mode:${p.id}`;
            canvas.style.cursor = "pointer";
            return;
          }
        }
        canvas.style.cursor = "crosshair";
        return;
      }
      if (this.state === "SUMMARY" && this.summary.slide > 0.65) {
        const l = UI.getSummaryLayout(this.w, this.h);
        if (Math.hypot(x - l.retryRing.x, y - l.retryRing.y) <= l.retryRing.outerR) {
          UI.hoveredId = "retry";
          canvas.style.cursor = "pointer";
          return;
        }
        if (Math.hypot(x - l.quitRing.x, y - l.quitRing.y) <= l.quitRing.outerR) {
          UI.hoveredId = "quit";
          canvas.style.cursor = "pointer";
          return;
        }
      }
      canvas.style.cursor = "crosshair";
    },

    checkTitleTap(x, y) {
      const l = UI.getTitleLayout(this.w, this.h, this.time);
      if (Math.hypot(x - l.startRing.x, y - l.startRing.y) <= l.startRing.outerR) {
        this.triggerTitleStart(-0.35);
        return true;
      }
      if (Math.hypot(x - l.settingsRing.x, y - l.settingsRing.y) <= l.settingsRing.outerR) {
        this.openSettings();
        return true;
      }
      for (const p of l.modePills) {
        if (x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h) {
          this.selectMode(p.id);
          return true;
        }
      }
      return false;
    },

    checkTitleSlice(ax, ay, bx, by, angle) {
      const l = UI.getTitleLayout(this.w, this.h, this.time);
      if (distToSegmentSq(l.startRing.x, l.startRing.y, ax, ay, bx, by) <= l.startRing.fruitR * l.startRing.fruitR * 1.15) {
        this.triggerTitleStart(angle);
        return true;
      }
      if (distToSegmentSq(l.settingsRing.x, l.settingsRing.y, ax, ay, bx, by) <= l.settingsRing.fruitR * l.settingsRing.fruitR * 1.15) {
        this.openSettings();
        return true;
      }
      return false;
    },

    checkSummaryTap(x, y) {
      const l = UI.getSummaryLayout(this.w, this.h);
      if (Math.hypot(x - l.retryRing.x, y - l.retryRing.y) <= l.retryRing.outerR) {
        const apple = CFG.FRUITS.find((f) => f.id === "green_apple");
        if (apple) this.spawnFruitSliceFX(apple, l.retryRing.x, l.retryRing.y, l.retryRing.fruitR, -0.3, false);
        Audio.slice(1.1, false);
        this.startRun(this.modeId);
        return true;
      }
      if (Math.hypot(x - l.quitRing.x, y - l.quitRing.y) <= l.quitRing.outerR) {
        this.goToTitle();
        return true;
      }
      return false;
    },

    checkSummarySlice(ax, ay, bx, by, angle) {
      const l = UI.getSummaryLayout(this.w, this.h);
      if (distToSegmentSq(l.retryRing.x, l.retryRing.y, ax, ay, bx, by) <= l.retryRing.fruitR * l.retryRing.fruitR * 1.2) {
        const apple = CFG.FRUITS.find((f) => f.id === "green_apple");
        if (apple) this.spawnFruitSliceFX(apple, l.retryRing.x, l.retryRing.y, l.retryRing.fruitR, angle, false);
        Audio.slice(1.1, false);
        this.startRun(this.modeId);
        return true;
      }
      if (distToSegmentSq(l.quitRing.x, l.quitRing.y, ax, ay, bx, by) <= l.quitRing.fruitR * l.quitRing.fruitR * 1.25) {
        Audio.uiClick();
        this.goToTitle();
        return true;
      }
      return false;
    },

    // ---------------- Playfield Slicing Logic ----------------
    checkPlayfieldSlice(ax, ay, bx, by, dx, dy, pointerId) {
      const angle = Math.atan2(dy, dx);
      let hitAny = false;
      for (let i = this.entities.length - 1; i >= 0; i--) {
        const ent = this.entities[i];
        if (ent.sliced) continue;
        const hitScale = ent.type === "bomb" ? CFG.BOMB_HIT_SCALE : CFG.FRUIT_HIT_SCALE;
        const hitR = ent.radius * hitScale;
        if (distToSegmentSq(ent.x, ent.y, ax, ay, bx, by) <= hitR * hitR) {
          ent.sliced = true;
          hitAny = true;
          if (ent.type === "bomb") {
            this.handleBombHit(ent);
            return true;
          }
          this.handleFruitHit(ent, angle, dx, dy, pointerId);
          this.entities.splice(i, 1);
        }
      }
      return hitAny;
    },

    handleFruitHit(ent, angle, dx, dy, pointerId) {
      const def = ent.def;
      const mult = this.doubleTimer > 0 ? 2 : 1;
      const isSpecial = !!ent.specialKind;

      // Critical chance (only on normal fruits after first couple points)
      const isCrit = !isSpecial && this.score >= 2 && Math.random() < CFG.CRITICAL_CHANCE;

      // Base points (+10 bonus on critical!)
      const basePts = (isSpecial ? 2 : 1) * mult;
      const critPts = isCrit ? CFG.CRITICAL_BONUS * mult : 0;
      this.score += basePts + critPts;
      this.scorePop = 1;
      if (this.score > this.bestScore) {
        this.bestScore = this.score;
      }

      // Slice VFX: halves, wood splat, juicy droplets
      this.spawnFruitSliceFX(def, ent.x, ent.y, ent.radius, angle, isCrit);
      Audio.slice(def.pitch, ent.radius > 44);

      if (isSpecial) {
        this.activateSpecial(ent.specialKind, ent.x, ent.y, def.label);
      }

      if (isCrit) {
        Audio.critical();
        this.hitStop = Math.max(this.hitStop, 0.045);
        this.shakeMag = Math.max(this.shakeMag, 9);
        this.spawnCriticalSlash(ent.x, ent.y, angle);
        this.spawnCallout(
          ent.x,
          ent.y - 16,
          "CRITICAL",
          `+${CFG.CRITICAL_BONUS * mult}`,
          "#4ce0ff",
          "#0a3d73",
          1.28
        );
      }

      // Combo tracking within continuous swipe window
      if (this.comboState.strokeId !== pointerId || this.comboState.timer <= 0) {
        this.comboState.strokeId = pointerId;
        this.comboState.count = 1;
        this.comboState.sumX = ent.x;
        this.comboState.sumY = ent.y;
      } else {
        this.comboState.count++;
        this.comboState.sumX += ent.x;
        this.comboState.sumY += ent.y;
      }
      this.comboState.timer = CFG.COMBO_WINDOW;

      if (this.comboState.count >= CFG.MIN_COMBO_COUNT) {
        const c = this.comboState.count;
        // Award incremental bonus on hitting 3, and +1 extra for each additional fruit in the chain
        const bonus = (c === CFG.MIN_COMBO_COUNT ? 3 : 1) * mult;
        this.score += bonus;
        if (this.score > this.bestScore) this.bestScore = this.score;
        const cx = this.comboState.sumX / c;
        const cy = this.comboState.sumY / c;
        this.spawnCallout(
          cx,
          Math.max(96, cy - 36),
          `${c} FRUIT COMBO!`,
          `+${c * mult}`,
          "#ffdc33",
          "#662504",
          1.05 + Math.min(0.4, (c - 3) * 0.12)
        );
        Audio.combo(c);
        this.spawnStarBurst(cx, cy, "#ffe46b", 10);
      }

      // Play milestone background voice once when crossing >50 (Classic) or >100 (Zen/Arcade)
      this.checkMilestoneAudio();
    },

    checkMilestoneAudio() {
      if (this.milestonePlayed) return;
      const thresholds = CFG.MILESTONE_SCORE || {};
      const limit = typeof thresholds[this.modeId] === "number" ? thresholds[this.modeId] : 100;
      if (this.score > limit) {
        this.milestonePlayed = true;
        Audio.playMilestone();
      }
    },

    activateSpecial(kind, x, y, label) {
      Audio.special(kind);
      if (kind === "freeze") {
        this.freezeTimer = 5.0;
        this.spawnCallout(x, y - 24, label, "SLOW TIME", "#66e8ff", "#073d66", 1.15);
      } else if (kind === "frenzy") {
        this.frenzyTimer = 5.5;
        this.frenzySpawnTick = 0.05;
        this.spawnCallout(x, y - 24, label, "FRUIT STORM", "#ffd233", "#6b2e00", 1.15);
      } else if (kind === "double") {
        this.doubleTimer = 6.0;
        this.spawnCallout(x, y - 24, label, "DOUBLE PTS", "#e080ff", "#4a0a66", 1.15);
      }
      this.shakeMag = Math.max(this.shakeMag, 8);
    },

    handleBombHit(bomb) {
      const mode = CFG.MODES[this.modeId];
      if (!mode.bombEndsRun) {
        // Arcade mode: bomb deducts points & shakes screen without ending run
        this.score = Math.max(0, this.score - 10);
        this.timeLeft = Math.max(0, this.timeLeft - 4);
        this.shakeMag = 20;
        this.flashAlpha = 0.55;
        Audio.bombExplode();
        this.spawnCallout(bomb.x, bomb.y, "-10!", "BOOM!", "#ff4d42", "#470606", 1.25);
        this.entities = this.entities.filter((e) => e !== bomb);
        return;
      }

      // Classic mode: dramatic radiating white beams -> intense shake -> white flash -> GAME OVER!
      this.saveRunEndStats();
      this.state = "BOMB_FX";
      this.stateTimer = 0;
      const rays = [];
      const rayCount = 8;
      for (let i = 0; i < rayCount; i++) {
        rays.push({
          angle: (i / rayCount) * Math.PI * 2 + randRange(-0.18, 0.18),
          spread: randRange(0.08, 0.16),
          appearAt: i * 0.11,
        });
      }
      this.bombFx = {
        x: bomb.x,
        y: bomb.y,
        r: bomb.radius,
        rays,
        exploded: false,
      };
      Audio.bombCharge();
    },

    saveRunEndStats() {
      Portal.gameplayStop();
      Audio.stopMilestone();
      this.runsPlayed++;
      if (this.score > this.bestScore) {
        this.bestScore = this.score;
      }
      const savedBest = this.getBestForMode(this.modeId);
      if (this.score > savedBest) {
        this.setBestForMode(this.modeId, this.score);
        this.bestScore = this.score;
        this.isNewBest = true;
      }
      UI.showPauseButton(false);
    },

    // ---------------- Spawning Waves & Entities ----------------
    getFruitScale() {
      return Math.max(0.76, Math.min(1.12, Math.min(this.w, this.h) / 600));
    },

    spawnWave() {
      const mode = CFG.MODES[this.modeId];
      const scale = this.getFruitScale();
      this.waveIndex++;

      // Classic opening wave: iconic single watermelon launch right up the center!
      if (this.modeId === "classic" && this.waveIndex === 1) {
        const wm = CFG.FRUITS[0];
        this.launchFruit(wm, this.w * randRange(0.38, 0.62), scale, 0.08, null);
        this.waveTimer = 1.65;
        Audio.launch(1);
        return;
      }

      // Progressive difficulty curve (stays fun & readable!)
      const diff = Math.min(1, this.elapsedPlay / 68 + this.score / 120);
      const minCount = diff < 0.15 ? 1 : diff < 0.4 ? 2 : 2;
      const maxCount = diff < 0.12 ? 2 : diff < 0.35 ? 3 : diff < 0.68 ? 4 : 5;
      const count = Math.floor(randRange(minCount, maxCount + 0.99));

      const margin = Math.max(70, this.w * 0.14);
      const span = Math.max(120, this.w - margin * 2);

      for (let i = 0; i < count; i++) {
        const laneX = margin + ((i + randRange(0.18, 0.82)) / Math.max(1, count)) * span;
        const fruitDef = pickWeightedFruit();
        this.launchFruit(fruitDef, laneX, scale, (i / count) * 0.09, null);
      }

      // Arcade special power banana chance
      if (mode.hasSpecials && this.frenzyTimer <= 0 && Math.random() < 0.24) {
        const kinds = ["freeze", "frenzy", "double"];
        const kind = kinds[Math.floor(Math.random() * kinds.length)];
        const sp = CFG.SPECIAL_FRUITS[kind];
        this.launchFruit(sp, randRange(margin, this.w - margin), scale, 0.12, kind);
      }

      // Fair bomb spawning in Classic & Arcade
      if (mode.hasBombs && this.frenzyTimer <= 0 && this.waveIndex >= 3) {
        const bombChance = mode.id === "arcade" ? 0.32 : Math.min(0.68, 0.24 + diff * 0.44);
        if (Math.random() < bombChance) {
          const bombCount = diff > 0.65 && Math.random() < 0.32 ? 2 : 1;
          for (let b = 0; b < bombCount; b++) {
            const bx = randRange(margin + 20, this.w - margin - 20);
            this.launchBomb(bx, scale);
          }
        }
      }

      Audio.launch(count);
      const baseGap = mode.id === "zen" ? 1.55 : mode.id === "arcade" ? 1.45 : 2.15;
      this.waveTimer = Math.max(0.95, baseGap - diff * 0.85) + randRange(-0.14, 0.22);
    },

    launchFruit(def, startX, scale, staggerDelay, specialKind) {
      const r = def.radius * scale;
      const g = this.h * 1.45;
      // Target apex cleanly between 14% and 34% from the top of the screen
      const apexY = this.h * randRange(0.14, 0.35);
      const travelH = this.h + r - apexY;
      const vy = -Math.sqrt(2 * g * travelH) * randRange(0.97, 1.03);
      // Aim slightly inward so fruits stay gracefully inside the dojo board
      const targetCenter = this.w * randRange(0.28, 0.72);
      const flightTime = (-vy / g) * 1.5;
      const vx = (targetCenter - startX) / Math.max(0.8, flightTime) + randRange(-38, 38);

      this.entities.push({
        id: this.nextEntityId++,
        type: "fruit",
        def,
        specialKind: specialKind || null,
        x: startX,
        y: this.h + r + staggerDelay * 60,
        vx,
        vy,
        radius: r,
        rot: randRange(0, Math.PI * 2),
        vRot: randRange(-3.2, 3.2),
        sliced: false,
        enteredScreen: false,
      });
    },

    launchBomb(startX, scale) {
      const r = CFG.BOMB_RADIUS * scale;
      const g = this.h * 1.45;
      const apexY = this.h * randRange(0.2, 0.38);
      const travelH = this.h + r - apexY;
      const vy = -Math.sqrt(2 * g * travelH);
      const targetCenter = this.w * randRange(0.26, 0.74);
      const flightTime = (-vy / g) * 1.5;
      const vx = (targetCenter - startX) / Math.max(0.8, flightTime) + randRange(-35, 35);

      this.entities.push({
        id: this.nextEntityId++,
        type: "bomb",
        x: startX,
        y: this.h + r + 10,
        vx,
        vy,
        radius: r,
        rot: randRange(-0.35, 0.35),
        vRot: randRange(-1.4, 1.4),
        sliced: false,
        enteredScreen: false,
        smokeTimer: 0.03,
      });
    },

    launchFrenzyFruit() {
      const scale = this.getFruitScale();
      const def = pickWeightedFruit();
      const r = def.radius * scale;
      const fromSide = Math.random();
      if (fromSide < 0.36) {
        this.entities.push({
          id: this.nextEntityId++,
          type: "fruit",
          def,
          specialKind: null,
          x: -r,
          y: this.h * randRange(0.55, 0.85),
          vx: this.w * randRange(0.45, 0.72),
          vy: -this.h * randRange(0.75, 1.05),
          radius: r,
          rot: randRange(0, Math.PI * 2),
          vRot: randRange(-4, 4),
          sliced: false,
          enteredScreen: false,
        });
      } else if (fromSide < 0.72) {
        this.entities.push({
          id: this.nextEntityId++,
          type: "fruit",
          def,
          specialKind: null,
          x: this.w + r,
          y: this.h * randRange(0.55, 0.85),
          vx: -this.w * randRange(0.45, 0.72),
          vy: -this.h * randRange(0.75, 1.05),
          radius: r,
          rot: randRange(0, Math.PI * 2),
          vRot: randRange(-4, 4),
          sliced: false,
          enteredScreen: false,
        });
      } else {
        this.launchFruit(def, randRange(this.w * 0.16, this.w * 0.84), scale, 0, null);
      }
    },

    // ---------------- VFX Spawners ----------------
    spawnFruitSliceFX(def, x, y, radius, angle, isCrit) {
      // Split into 2 rotating cut halves flying apart perpendicular to blade cut
      const nx = -Math.sin(angle);
      const ny = Math.cos(angle);
      const sepSpeed = randRange(130, 190);
      const pushUp = -randRange(70, 130);

      [-1, 1].forEach((side) => {
        this.halves.push({
          fruitId: def.id,
          side,
          radius,
          x: x + nx * side * radius * 0.18,
          y: y + ny * side * radius * 0.18,
          vx: nx * side * sepSpeed + randRange(-45, 45),
          vy: ny * side * sepSpeed * 0.55 + pushUp,
          rot: angle,
          vRot: side * randRange(2.2, 4.8),
          life: 1.8,
        });
      });

      // Stain the dojo wood planks with an organic juice splat
      const splatColor = isCrit ? "#1ca7f0" : def.splat;
      const splatR = radius * randRange(1.05, 1.38);
      this.splats.push({
        x,
        y,
        color: splatColor,
        angle: angle + randRange(-0.5, 0.5),
        shape: Sprites.createSplatShape(this.splatSeed++ * 9973, splatR),
        life: 5.8,
        maxLife: 5.8,
        alpha: 0.9,
      });
      if (this.splats.length > CFG.MAX_SPLATS) this.splats.shift();

      // Glossy flying juice droplets along the slash direction
      const count = isCrit ? 22 : 16;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      for (let i = 0; i < count; i++) {
        const spread = randRange(-0.9, 0.9);
        const speed = randRange(140, 470);
        const dirA = angle + spread;
        this.particles.push({
          x: x + cosA * randRange(-radius * 0.3, radius * 0.3),
          y: y + sinA * randRange(-radius * 0.3, radius * 0.3),
          vx: Math.cos(dirA) * speed,
          vy: Math.sin(dirA) * speed - randRange(40, 140),
          r: randRange(3.2, isCrit ? 8.5 : 7.5),
          color: isCrit ? (i % 2 === 0 ? "#8cf2ff" : "#1ea8ff") : i % 3 === 0 ? def.droplet : def.juice,
          life: randRange(0.38, 0.72),
          maxLife: 0.72,
        });
      }

      if (isCrit) {
        this.spawnStarBurst(x, y, "#9cf4ff", 14);
      }
    },

    spawnBladeSparks(x, y, dx, dy) {
      const blade = this.getActiveBlade();
      if (!blade.particle) return;
      if (Math.random() > 0.52) return;
      this.particles.push({
        x,
        y,
        vx: -dx * 2.5 + randRange(-55, 55),
        vy: -dy * 2.5 + randRange(-55, 35),
        r: randRange(3, 5.5),
        color: blade.accent,
        life: randRange(0.24, 0.44),
        maxLife: 0.44,
        kind: blade.particle,
      });
    },

    spawnStarBurst(x, y, color, count) {
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + randRange(-0.2, 0.2);
        const sp = randRange(120, 360);
        this.stars.push({
          x,
          y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 40,
          r: randRange(6, 13),
          rot: randRange(0, Math.PI * 2),
          vRot: randRange(-6, 6),
          color: i % 2 === 0 ? "#ffffff" : color,
          life: randRange(0.38, 0.68),
          maxLife: 0.68,
        });
      }
    },

    spawnCelebrationBurst(x, y) {
      const palette = ["#ffd54a", "#ff5e8c", "#4be87e", "#4fd8ff", "#ffffff"];
      for (let i = 0; i < 28; i++) {
        const a = randRange(0, Math.PI * 2);
        const sp = randRange(140, 420);
        this.stars.push({
          x,
          y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 120,
          r: randRange(7, 14),
          rot: randRange(0, Math.PI * 2),
          vRot: randRange(-7, 7),
          color: palette[i % palette.length],
          life: randRange(0.8, 1.45),
          maxLife: 1.45,
        });
      }
    },

    spawnCriticalSlash(x, y, angle) {
      // Dramatic jagged cyan-white slash streak across screen just like the reference video!
      const len = Math.max(this.w, this.h) * 0.9;
      const pts = [];
      const steps = 18;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps - 0.5;
        const j = i === 0 || i === steps ? 0 : randRange(-14, 14);
        pts.push({ d: t * len, o: j });
      }
      this.critSlashes.push({
        x,
        y,
        angle,
        pts,
        life: 0.42,
        maxLife: 0.42,
      });
    },

    spawnCallout(x, y, topText, subText, fillColor, strokeColor, scale) {
      this.callouts.push({
        x: Math.max(96, Math.min(this.w - 96, x)),
        y: Math.max(76, Math.min(this.h - 90, y)),
        topText,
        subText,
        fillColor,
        strokeColor,
        scale: scale || 1,
        life: 1.05,
        maxLife: 1.05,
      });
    },

    // ---------------- Simulation Loop ----------------
    loop(now) {
      const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameAt) / 1000));
      this.lastFrameAt = now;
      this.time += rawDt;

      if (this.bootFade > 0) this.bootFade = Math.max(0, this.bootFade - rawDt * 2.4);

      if (!this.paused) {
        this.update(rawDt);
      }
      this.render();
      requestAnimationFrame((t) => this.loop(t));
    },

    update(dt) {
      // Hit-stop micro-freeze for meaty critical slices
      if (this.hitStop > 0) {
        this.hitStop = Math.max(0, this.hitStop - dt);
        this.updateShake(dt);
        return;
      }

      // Decay screen shake & white flash
      this.updateShake(dt);
      if (this.flashAlpha > 0) this.flashAlpha = Math.max(0, this.flashAlpha - dt * 1.8);
      if (this.scorePop > 0) this.scorePop = Math.max(0, this.scorePop - dt * 5.2);
      if (this.missBounce > 0) this.missBounce = Math.max(0, this.missBounce - dt * 4.5);

      // Update pointer trails & released fading trails even on Title / Summary
      this.pointers.forEach((ptr) => {
        for (let i = ptr.trail.length - 1; i >= 0; i--) {
          ptr.trail[i].age += dt;
          if (ptr.trail[i].age >= CFG.TRAIL_LIFETIME) ptr.trail.splice(i, 1);
        }
      });
      for (let t = this.fadingTrails.length - 1; t >= 0; t--) {
        const trail = this.fadingTrails[t];
        for (let i = trail.length - 1; i >= 0; i--) {
          trail[i].age += dt;
          if (trail[i].age >= CFG.TRAIL_LIFETIME) trail.splice(i, 1);
        }
        if (trail.length < 2) this.fadingTrails.splice(t, 1);
      }

      // Combo timer
      if (this.comboState.timer > 0) {
        this.comboState.timer -= dt;
        if (this.comboState.timer <= 0) this.comboState.count = 0;
      }

      // State machine progression
      this.stateTimer += dt;
      if (this.state === "TRANSITION_OUT") {
        if (this.stateTimer >= 0.42) this.startRun(this.modeId);
      } else if (this.state === "READY") {
        if (this.stateTimer >= 0.72 && !this._playedGo) {
          this._playedGo = true;
          Audio.go();
        }
        if (this.stateTimer >= 1.28) {
          this._playedGo = false;
          this.state = "PLAYING";
          this.stateTimer = 0;
        }
      } else if (this.state === "PLAYING") {
        const mode = CFG.MODES[this.modeId];
        this.elapsedPlay += dt;

        if (this.freezeTimer > 0) this.freezeTimer = Math.max(0, this.freezeTimer - dt);
        if (this.doubleTimer > 0) this.doubleTimer = Math.max(0, this.doubleTimer - dt);
        if (this.frenzyTimer > 0) {
          this.frenzyTimer = Math.max(0, this.frenzyTimer - dt);
          this.frenzySpawnTick -= dt;
          if (this.frenzySpawnTick <= 0) {
            this.launchFrenzyFruit();
            this.frenzySpawnTick = 0.24;
          }
        }

        if (mode.duration > 0) {
          this.timeLeft = Math.max(0, this.timeLeft - dt);
          if (this.timeLeft <= 0) {
            this.triggerGameOver(false);
          }
        }

        this.waveTimer -= dt * (this.freezeTimer > 0 ? 0.52 : 1);
        if (this.waveTimer <= 0 && this.state === "PLAYING") {
          this.spawnWave();
        }
      } else if (this.state === "BOMB_FX") {
        const bf = this.bombFx;
        this.shakeMag = Math.max(this.shakeMag, 4 + this.stateTimer * 18);
        if (this.stateTimer >= 1.05 && bf && !bf.exploded) {
          bf.exploded = true;
          this.flashAlpha = 1.15;
          this.shakeMag = 26;
          this.entities.length = 0;
          Audio.bombExplode();
        }
        if (this.stateTimer >= 1.48) {
          this.bombFx = null;
          this.state = "GAME_OVER";
          this.stateTimer = 0;
        }
      } else if (this.state === "GAME_OVER") {
        if (this.stateTimer >= 1.75) {
          this.enterSummary();
        }
      } else if (this.state === "SUMMARY") {
        this.summary.slide = Math.min(1, this.summary.slide + dt * 2.15);
        if (this.summary.slide > 0.35 && this.summary.displayScore < this.summary.finalScore) {
          const step = Math.max(1, Math.ceil(this.summary.finalScore * dt * 2.4));
          this.summary.displayScore = Math.min(this.summary.finalScore, this.summary.displayScore + step);
        }
      }

      // Physics timestep (slowed during Freeze Banana!)
      const simDt = this.state === "BOMB_FX" ? 0 : dt * (this.freezeTimer > 0 ? 0.44 : 1);
      const g = this.h * 1.45;
      const mode = CFG.MODES[this.modeId];

      // Update airborne fruits & bombs
      for (let i = this.entities.length - 1; i >= 0; i--) {
        const e = this.entities[i];
        e.x += e.vx * simDt;
        e.y += e.vy * simDt;
        e.vy += g * simDt;
        e.rot += e.vRot * simDt;
        if (e.y < this.h - e.radius * 0.25) e.enteredScreen = true;

        if (e.type === "bomb" && simDt > 0) {
          e.smokeTimer -= dt;
          if (e.smokeTimer <= 0) {
            e.smokeTimer = 0.045;
            Audio.bombTick();
            const tipX = e.x + Math.sin(e.rot) * e.radius * 1.38 + Math.cos(e.rot) * e.radius * 0.54;
            const tipY = e.y - Math.cos(e.rot) * e.radius * 1.38 + Math.sin(e.rot) * e.radius * 0.54;
            this.smokePuffs.push({
              x: tipX,
              y: tipY,
              vx: randRange(-18, 22),
              vy: randRange(-65, -30),
              r: randRange(5, 11),
              life: randRange(0.45, 0.8),
              maxLife: 0.8,
            });
          }
        }

        // Fell off bottom of screen
        if (e.enteredScreen && e.y > this.h + e.radius * 1.45) {
          if (e.type === "fruit" && !e.specialKind && this.state === "PLAYING" && mode.lives > 0) {
            this.misses++;
            this.missBounce = 1;
            this.shakeMag = Math.max(this.shakeMag, 8);
            Audio.miss();
            this.missMarks.push({
              x: Math.max(36, Math.min(this.w - 36, e.x)),
              y: this.h - 46,
              life: 1.0,
              maxLife: 1.0,
            });
            if (this.misses >= mode.lives) {
              this.triggerGameOver(false);
            }
          }
          this.entities.splice(i, 1);
        }
      }

      // Update cut halves
      for (let i = this.halves.length - 1; i >= 0; i--) {
        const hf = this.halves[i];
        hf.x += hf.vx * simDt;
        hf.y += hf.vy * simDt;
        hf.vy += g * 1.08 * simDt;
        hf.rot += hf.vRot * simDt;
        hf.life -= dt;
        if (hf.life <= 0 || hf.y > this.h + 200) this.halves.splice(i, 1);
      }

      // Update fading wood splats
      for (let i = this.splats.length - 1; i >= 0; i--) {
        const sp = this.splats[i];
        sp.life -= dt;
        sp.alpha = sp.life > 3.2 ? 0.88 : Math.max(0, (sp.life / 3.2) * 0.88);
        if (sp.life <= 0) this.splats.splice(i, 1);
      }

      // Update juice droplets & blade particles
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += g * 0.7 * dt;
        p.life -= dt;
        if (p.life <= 0) this.particles.splice(i, 1);
      }

      // Update star bursts
      for (let i = this.stars.length - 1; i >= 0; i--) {
        const s = this.stars[i];
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vy += g * 0.4 * dt;
        s.rot += s.vRot * dt;
        s.life -= dt;
        if (s.life <= 0) this.stars.splice(i, 1);
      }

      // Update bomb smoke puffs
      for (let i = this.smokePuffs.length - 1; i >= 0; i--) {
        const sm = this.smokePuffs[i];
        sm.x += sm.vx * dt;
        sm.y += sm.vy * dt;
        sm.r += dt * 16;
        sm.life -= dt;
        if (sm.life <= 0) this.smokePuffs.splice(i, 1);
      }

      // Update critical jagged slash lines
      for (let i = this.critSlashes.length - 1; i >= 0; i--) {
        this.critSlashes[i].life -= dt;
        if (this.critSlashes[i].life <= 0) this.critSlashes.splice(i, 1);
      }

      // Update floating callouts
      for (let i = this.callouts.length - 1; i >= 0; i--) {
        const c = this.callouts[i];
        c.y -= dt * 32;
        c.life -= dt;
        if (c.life <= 0) this.callouts.splice(i, 1);
      }

      // Update bottom-edge missed red X marks
      for (let i = this.missMarks.length - 1; i >= 0; i--) {
        this.missMarks[i].life -= dt;
        if (this.missMarks[i].life <= 0) this.missMarks.splice(i, 1);
      }
    },

    updateShake(dt) {
      if (this.shakeMag > 0.2) {
        this.shakeX = (Math.random() - 0.5) * 2 * this.shakeMag;
        this.shakeY = (Math.random() - 0.5) * 2 * this.shakeMag;
        this.shakeMag *= Math.pow(0.015, dt);
      } else {
        this.shakeMag = 0;
        this.shakeX = 0;
        this.shakeY = 0;
      }
    },

    // ---------------- Rendering ----------------
    render() {
      ctx.save();
      ctx.scale(this.dpr, this.dpr);

      // Screen shake offset
      ctx.translate(this.shakeX, this.shakeY);

      // Weathered wood plank dojo background
      if (this.woodCanvas) {
        ctx.drawImage(this.woodCanvas, 0, 0, this.w, this.h);
      } else {
        ctx.fillStyle = "#3d1e0b";
        ctx.fillRect(0, 0, this.w, this.h);
      }

      // Subtle icy vignette while Freeze Banana is active
      if (this.freezeTimer > 0) {
        const ig = ctx.createRadialGradient(
          this.w * 0.5,
          this.h * 0.5,
          Math.min(this.w, this.h) * 0.28,
          this.w * 0.5,
          this.h * 0.5,
          Math.max(this.w, this.h) * 0.72
        );
        ig.addColorStop(0, "rgba(120, 230, 255, 0)");
        ig.addColorStop(1, "rgba(40, 185, 255, 0.34)");
        ctx.fillStyle = ig;
        ctx.fillRect(0, 0, this.w, this.h);
      }

      // Juice splats painted on the wood planks
      for (let i = 0; i < this.splats.length; i++) {
        Sprites.drawSplat(ctx, this.splats[i]);
      }

      // Smoke puffs rising from bomb fuses
      for (let i = 0; i < this.smokePuffs.length; i++) {
        const sm = this.smokePuffs[i];
        const a = (sm.life / sm.maxLife) * 0.58;
        ctx.fillStyle = `rgba(242, 240, 236, ${a})`;
        ctx.beginPath();
        ctx.arc(sm.x, sm.y, sm.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Sliced fruit halves spinning apart
      for (let i = 0; i < this.halves.length; i++) {
        const hf = this.halves[i];
        const sp = Sprites.getHalfFruitCanvas(hf.fruitId, hf.side, hf.radius);
        ctx.save();
        ctx.translate(hf.x, hf.y);
        ctx.rotate(hf.rot);
        ctx.drawImage(sp.canvas, -sp.half, -sp.half);
        ctx.restore();
      }

      // Title or Summary screens
      if (this.state === "TITLE" || this.state === "TRANSITION_OUT") {
        const t = this.state === "TRANSITION_OUT" ? Math.min(1, this.stateTimer / 0.42) : 0;
        UI.drawTitleScreen(ctx, this.w, this.h, this.time, { modeId: this.modeId, bestScore: this.bestScore }, t);
      }

      // Whole airborne fruits & bombs
      for (let i = 0; i < this.entities.length; i++) {
        const e = this.entities[i];
        ctx.save();
        ctx.translate(e.x, e.y);
        ctx.rotate(e.rot);
        if (e.type === "bomb") {
          Sprites.drawBomb(ctx, e.radius, this.time);
        } else {
          if (e.specialKind) {
            // Pulsing power-up halo behind Arcade special bananas
            const glowCol =
              e.specialKind === "freeze" ? "#45dcff" : e.specialKind === "frenzy" ? "#ffbe1a" : "#cf4dff";
            const pulse = 0.8 + 0.25 * Math.sin(this.time * 10);
            ctx.save();
            ctx.shadowColor = glowCol;
            ctx.shadowBlur = 24 * pulse;
            ctx.fillStyle = glowCol;
            ctx.globalAlpha = 0.36;
            ctx.beginPath();
            ctx.arc(0, 0, e.radius * 1.12 * pulse, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
          const sp = Sprites.getWholeFruitCanvas(e.def.id, e.radius);
          ctx.drawImage(sp.canvas, -sp.half, -sp.half);
        }
        ctx.restore();
      }

      // Critical cyan jagged lightning slash lines
      for (let i = 0; i < this.critSlashes.length; i++) {
        const cs = this.critSlashes[i];
        const a = Math.max(0, cs.life / cs.maxLife);
        ctx.save();
        ctx.translate(cs.x, cs.y);
        ctx.rotate(cs.angle);
        ctx.globalAlpha = a;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";

        // Outer electric cyan jagged stroke
        ctx.strokeStyle = "#2bc4ff";
        ctx.lineWidth = 18 * a + 4;
        ctx.shadowColor = "#00d5ff";
        ctx.shadowBlur = 22;
        ctx.beginPath();
        cs.pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.d, p.o) : ctx.lineTo(p.d, p.o)));
        ctx.stroke();

        // Pure white jagged core
        ctx.shadowBlur = 0;
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 8 * a + 1.5;
        ctx.stroke();
        ctx.restore();
      }

      // Juice droplets & blade sparks
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        const a = Math.max(0, p.life / p.maxLife);
        ctx.save();
        ctx.globalAlpha = a;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        if (p.kind === "petal" || p.kind === "leaf") {
          ctx.ellipse(p.x, p.y, p.r * 1.4, p.r * 0.72, p.life * 7, 0, Math.PI * 2);
        } else {
          ctx.arc(p.x, p.y, p.r * (0.45 + 0.55 * a), 0, Math.PI * 2);
        }
        ctx.fill();
        ctx.restore();
      }

      // 5-point sparkle stars (critical / combo / new best!)
      for (let i = 0; i < this.stars.length; i++) {
        const s = this.stars[i];
        const a = Math.max(0, s.life / s.maxLife);
        this.drawStar(ctx, s.x, s.y, s.r * (0.4 + 0.6 * a), s.rot, s.color, a);
      }

      // Bottom-edge red X pop-ups for missed fruits
      for (let i = 0; i < this.missMarks.length; i++) {
        const m = this.missMarks[i];
        const a = Math.min(1, m.life * 2);
        const sc = 1 + Math.max(0, m.life - 0.7) * 1.5;
        ctx.save();
        ctx.globalAlpha = a;
        Sprites.drawXIcon(ctx, m.x, m.y, 34, true, sc);
        ctx.restore();
      }

      // Bomb hit radiating pure white beams cinematic (frames 52s-53s!)
      if (this.state === "BOMB_FX" && this.bombFx && !this.bombFx.exploded) {
        const bf = this.bombFx;
        const maxLen = Math.hypot(this.w, this.h) * 1.4;
        ctx.save();
        ctx.translate(bf.x, bf.y);
        bf.rays.forEach((ray) => {
          if (this.stateTimer < ray.appearAt) return;
          const growth = Math.min(1, (this.stateTimer - ray.appearAt) / 0.14);
          const len = maxLen * growth;
          ctx.fillStyle = "rgba(255, 255, 255, 0.96)";
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(ray.angle - ray.spread) * len, Math.sin(ray.angle - ray.spread) * len);
          ctx.lineTo(Math.cos(ray.angle + ray.spread) * len, Math.sin(ray.angle + ray.spread) * len);
          ctx.closePath();
          ctx.fill();
        });
        // Re-draw bomb sharply on top of ray origins!
        Sprites.drawBomb(ctx, bf.r * (1 + Math.sin(this.stateTimer * 45) * 0.06), this.time);
        ctx.restore();
      }

      // Glowing katana blade trails (for all active pointers)
      this.drawBladeTrails(ctx);

      // In-game HUD
      if (this.state === "READY" || this.state === "PLAYING" || this.state === "BOMB_FX" || this.state === "GAME_OVER") {
        UI.drawHUD(ctx, this.w, this.h, {
          modeId: this.modeId,
          score: this.score,
          bestScore: this.bestScore,
          scorePop: this.scorePop,
          misses: this.misses,
          missBounce: this.missBounce,
          timeLeft: this.timeLeft,
          freezeTimer: this.freezeTimer,
          frenzyTimer: this.frenzyTimer,
          doubleTimer: this.doubleTimer,
        }, this.time);
      }

      // Floating CRITICAL / COMBO / Power-up callouts
      for (let i = 0; i < this.callouts.length; i++) {
        this.drawCallout(ctx, this.callouts[i]);
      }

      // READY / GO!! / GAME OVER banners
      if (this.state === "READY") {
        if (this.stateTimer < 0.72) {
          UI.drawCenterBanner(ctx, this.w, this.h, "READY", "ready", this.stateTimer / 0.72);
        } else {
          UI.drawCenterBanner(ctx, this.w, this.h, "GO!!", "go", (this.stateTimer - 0.72) / 0.56);
        }
      } else if (this.state === "GAME_OVER") {
        UI.drawCenterBanner(ctx, this.w, this.h, "GAME OVER", "gameover", this.stateTimer / 1.75);
      } else if (this.state === "SUMMARY") {
        UI.drawSummaryScreen(ctx, this.w, this.h, this.time, this.summary, this.summary.slide);
      }

      // Full-screen white explosion flash (frame 54s!)
      if (this.flashAlpha > 0.01) {
        ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(1, this.flashAlpha)})`;
        ctx.fillRect(-30, -30, this.w + 60, this.h + 60);
      }

      // Quick crisp dark wood fade-in on boot
      if (this.bootFade > 0.01) {
        ctx.fillStyle = `rgba(24, 11, 4, ${this.bootFade})`;
        ctx.fillRect(-30, -30, this.w + 60, this.h + 60);
      }

      ctx.restore();
    },

    drawBladeTrails(ctx) {
      const blade = this.getActiveBlade();
      const renderRibbon = (pts) => {
        if (pts.length < 2) return;
        ctx.save();
        ctx.lineCap = "round";
        ctx.lineJoin = "round";

        for (let i = 1; i < pts.length; i++) {
          const p0 = pts[i - 1];
          const p1 = pts[i];
          const t = i / (pts.length - 1);
          const fade = Math.max(0, 1 - p1.age / CFG.TRAIL_LIFETIME);
          const alpha = t * fade;
          if (alpha <= 0.02) continue;

          // Colored outer glow ribbon
          ctx.strokeStyle = blade.glow;
          ctx.globalAlpha = alpha * 0.55;
          ctx.lineWidth = Math.max(1.5, 18 * t * fade);
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();

          // Crisp bright katana core
          ctx.strokeStyle = blade.core;
          ctx.globalAlpha = alpha * 0.96;
          ctx.lineWidth = Math.max(1, 7.5 * t * fade);
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
        }
        ctx.restore();
      };

      for (let i = 0; i < this.fadingTrails.length; i++) renderRibbon(this.fadingTrails[i]);
      this.pointers.forEach((ptr) => renderRibbon(ptr.trail));
    },

    drawCallout(ctx, c) {
      const lifeRatio = Math.max(0, c.life / c.maxLife);
      const pop = lifeRatio > 0.84 ? 1 + (lifeRatio - 0.84) * 3.2 : 1;
      const alpha = lifeRatio < 0.25 ? lifeRatio / 0.25 : 1;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(c.x, c.y);
      ctx.scale(c.scale * pop, c.scale * pop);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineJoin = "round";

      ctx.font = '900 28px Impact, "Arial Black", "Trebuchet MS", sans-serif';
      ctx.shadowColor = "rgba(0,0,0,0.52)";
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 3;
      ctx.lineWidth = 7;
      ctx.strokeStyle = c.strokeColor;
      ctx.strokeText(c.topText, 0, -14);
      ctx.shadowColor = "transparent";
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
      ctx.fillStyle = c.fillColor;
      ctx.fillText(c.topText, 0, -14);

      if (c.subText) {
        ctx.font = '900 42px Impact, "Arial Black", "Trebuchet MS", sans-serif';
        ctx.shadowColor = "rgba(0,0,0,0.52)";
        ctx.shadowBlur = 8;
        ctx.shadowOffsetY = 3;
        ctx.lineWidth = 8;
        ctx.strokeStyle = c.strokeColor;
        ctx.strokeText(c.subText, 0, 20);
        ctx.shadowColor = "transparent";
        ctx.shadowBlur = 0;
        ctx.shadowOffsetY = 0;
        ctx.fillStyle = "#ffffff";
        ctx.fillText(c.subText, 0, 20);
        ctx.fillStyle = c.fillColor;
        ctx.fillText(c.subText, 0, 19);
      }
      ctx.restore();
    },

    drawStar(ctx, x, y, r, rot, color, alpha) {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.fillStyle = color;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const rad = i % 2 === 0 ? r : r * 0.42;
        const a = (i / 10) * Math.PI * 2;
        if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
        else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    },
  };

  // Start once DOM & scripts are ready
  DojoSlice.Game = Game;
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => Game.init());
  } else {
    Game.init();
  }
})(window);
