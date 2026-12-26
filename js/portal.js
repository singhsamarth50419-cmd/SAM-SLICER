(function (global) {
  "use strict";

  const DojoSlice = (global.DojoSlice = global.DojoSlice || {});

  // Safe adapter for CrazyGames SDK v3 (and graceful no-op standalone / offline)
  const Portal = {
    sdkReady: false,
    isCrazyGames: false,
    gameplayActive: false,
    memoryStore: Object.create(null),
    muteChangeHandlers: [],

    async init() {
      try {
        if (global.CrazyGames && global.CrazyGames.SDK) {
          this.isCrazyGames = true;
          await global.CrazyGames.SDK.init();
          this.sdkReady = true;
          if (
            global.CrazyGames.SDK.game &&
            typeof global.CrazyGames.SDK.game.addSettingsChangeListener === "function"
          ) {
            global.CrazyGames.SDK.game.addSettingsChangeListener((newSettings) => {
              if (newSettings && typeof newSettings.muteAudio === "boolean") {
                this.muteChangeHandlers.forEach((fn) => fn(newSettings.muteAudio));
              }
            });
          }
          if (
            global.CrazyGames.SDK.game &&
            global.CrazyGames.SDK.game.settings &&
            typeof global.CrazyGames.SDK.game.settings.muteAudio === "boolean" &&
            global.CrazyGames.SDK.game.settings.muteAudio
          ) {
            this.muteChangeHandlers.forEach((fn) => fn(true));
          }
        }
      } catch (_err) {
        this.sdkReady = false;
      }
    },

    onExternalMuteChange(fn) {
      if (typeof fn === "function") this.muteChangeHandlers.push(fn);
    },

    loadingStart() {
      try {
        if (this.sdkReady && global.CrazyGames.SDK.game.loadingStart) {
          global.CrazyGames.SDK.game.loadingStart();
        }
      } catch (_err) {}
    },

    loadingStop() {
      try {
        if (this.sdkReady && global.CrazyGames.SDK.game.loadingStop) {
          global.CrazyGames.SDK.game.loadingStop();
        }
      } catch (_err) {}
    },

    gameplayStart() {
      if (this.gameplayActive) return;
      this.gameplayActive = true;
      try {
        if (this.sdkReady && global.CrazyGames.SDK.game.gameplayStart) {
          global.CrazyGames.SDK.game.gameplayStart();
        }
      } catch (_err) {}
    },

    gameplayStop() {
      if (!this.gameplayActive) return;
      this.gameplayActive = false;
      try {
        if (this.sdkReady && global.CrazyGames.SDK.game.gameplayStop) {
          global.CrazyGames.SDK.game.gameplayStop();
        }
      } catch (_err) {}
    },

    happytime() {
      try {
        if (this.sdkReady && global.CrazyGames.SDK.game.happytime) {
          global.CrazyGames.SDK.game.happytime();
        }
      } catch (_err) {}
    },

    requestMidgameAd(onPause, onResume) {
      if (
        !this.sdkReady ||
        !global.CrazyGames.SDK.ad ||
        typeof global.CrazyGames.SDK.ad.requestAd !== "function"
      ) {
        if (onResume) onResume();
        return;
      }
      try {
        global.CrazyGames.SDK.ad.requestAd("midgame", {
          adStarted: () => {
            if (onPause) onPause();
          },
          adFinished: () => {
            if (onResume) onResume();
          },
          adError: () => {
            if (onResume) onResume();
          },
        });
      } catch (_err) {
        if (onResume) onResume();
      }
    },

    storageGet(key, fallback) {
      try {
        if (this.sdkReady && global.CrazyGames.SDK.data) {
          const val = global.CrazyGames.SDK.data.getItem(key);
          if (val !== null && val !== undefined) return val;
        }
      } catch (_err) {}
      try {
        const val = global.localStorage.getItem(key);
        if (val !== null) return val;
      } catch (_err) {}
      return Object.prototype.hasOwnProperty.call(this.memoryStore, key)
        ? this.memoryStore[key]
        : fallback;
    },

    storageSet(key, value) {
      const str = String(value);
      this.memoryStore[key] = str;
      try {
        if (this.sdkReady && global.CrazyGames.SDK.data) {
          global.CrazyGames.SDK.data.setItem(key, str);
        }
      } catch (_err) {}
      try {
        global.localStorage.setItem(key, str);
      } catch (_err) {}
    },

    storageRemove(key) {
      delete this.memoryStore[key];
      try {
        if (this.sdkReady && global.CrazyGames.SDK.data) {
          global.CrazyGames.SDK.data.removeItem(key);
        }
      } catch (_err) {}
      try {
        global.localStorage.removeItem(key);
      } catch (_err) {}
    },
  };

  DojoSlice.Portal = Portal;
})(window);
