(function (global) {
  "use strict";

  const DojoSlice = (global.DojoSlice = global.DojoSlice || {});

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function makeCanvas(w, h) {
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }

  const Sprites = {
    cache: new Map(),
    watermelonImg: null,

    setWatermelonImage(img) {
      this.watermelonImg = img;
      // Invalidate cached whole/half watermelon sprites so they immediately use the real photo
      for (const k of Array.from(this.cache.keys())) {
        if (k.startsWith("whole:watermelon:") || k.startsWith("half:watermelon:")) {
          this.cache.delete(k);
        }
      }
    },

    // ---------------- Custom Image Background (seamless blur-cover + feathered center) ----------------
    createImageBackground(img, width, height, dpr) {
      const c = makeCanvas(width * dpr, height * dpr);
      const ctx = c.getContext("2d");
      ctx.scale(dpr, dpr);

      const iw = img.naturalWidth || img.width;
      const ih = img.naturalHeight || img.height;

      // Teal sky base fallback while compositing blur edges
      ctx.fillStyle = "#528c96";
      ctx.fillRect(0, 0, width, height);

      // 1) Seamless matching teal-sky & cream-clouds landscape wings (no muddy enlarged blobs!)
      const isWide = width / height > (iw / ih) * 1.08;
      if (isWide) {
        const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
        skyGrad.addColorStop(0, "#4c8a95");
        skyGrad.addColorStop(0.42, "#56959f");
        skyGrad.addColorStop(0.7, "#b6b7a8");
        skyGrad.addColorStop(1, "#dfd3b6");
        ctx.fillStyle = skyGrad;
        ctx.fillRect(0, 0, width, height);

        // Soft cel-shaded solid cloud banks (no overlapping Venn-diagram transparency!)
        const randBg = mulberry32(7711);
        const backClouds = [];
        for (let i = 0; i < 18; i++) {
          backClouds.push({
            x: (i / 17) * width + (randBg() - 0.5) * 90,
            y: height * (0.58 + randBg() * 0.2),
            r: height * (0.14 + randBg() * 0.13),
          });
        }
        ctx.fillStyle = "#ece3c8";
        ctx.beginPath();
        ctx.rect(0, height * 0.72, width, height * 0.3);
        ctx.fill();
        backClouds.forEach((cl) => {
          ctx.beginPath();
          ctx.arc(cl.x, cl.y, cl.r, 0, Math.PI * 2);
          ctx.fill();
        });

        // Lower warm-tan cloud shadow layer
        ctx.fillStyle = "#d3c6a8";
        ctx.beginPath();
        ctx.rect(0, height * 0.86, width, height * 0.18);
        ctx.fill();
        for (let i = 0; i < 16; i++) {
          const cx = (i / 15) * width + (randBg() - 0.5) * 80;
          const cy = height * (0.8 + randBg() * 0.18);
          const cr = height * (0.11 + randBg() * 0.1);
          ctx.beginPath();
          ctx.arc(cx, cy, cr, 0, Math.PI * 2);
          ctx.fill();
        }

        // Subtle matching 4-point gold/cream sparkles across the teal upper sky wings
        for (let i = 0; i < 16; i++) {
          const sx = randBg() * width;
          const sy = randBg() * height * 0.52;
          const sr = 5 + randBg() * 10;
          ctx.fillStyle = i % 3 === 0 ? "rgba(232, 166, 78, 0.85)" : "rgba(248, 240, 214, 0.82)";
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
        }

        // 2) Full crisp portrait centered with smooth feathered side edges melting into sky & clouds
        const fitH = height;
        const fitW = (iw / ih) * fitH;
        const fx = (width - fitW) * 0.5;
        const temp = makeCanvas(fitW * dpr, fitH * dpr);
        const tctx = temp.getContext("2d");
        tctx.scale(dpr, dpr);
        tctx.drawImage(img, 0, 0, fitW, fitH);
        tctx.globalCompositeOperation = "destination-in";
        const mask = tctx.createLinearGradient(0, 0, fitW, 0);
        mask.addColorStop(0, "rgba(0,0,0,0)");
        mask.addColorStop(0.14, "rgba(0,0,0,1)");
        mask.addColorStop(0.86, "rgba(0,0,0,1)");
        mask.addColorStop(1, "rgba(0,0,0,0)");
        tctx.fillStyle = mask;
        tctx.fillRect(0, 0, fitW, fitH);
        ctx.drawImage(temp, fx, 0, fitW, fitH);
      } else {
        const s = Math.max(width / iw, height / ih);
        const dw = iw * s;
        const dh = ih * s;
        ctx.drawImage(img, (width - dw) * 0.5, (height - dh) * 0.5, dw, dh);
      }

      // 3) Subtle contrast veil & soft vignette so fruits, white blades & HUD stay super readable
      ctx.fillStyle = "rgba(18, 20, 28, 0.22)";
      ctx.fillRect(0, 0, width, height);

      const vig = ctx.createRadialGradient(
        width * 0.5,
        height * 0.48,
        Math.min(width, height) * 0.25,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.78
      );
      vig.addColorStop(0, "rgba(0, 0, 0, 0)");
      vig.addColorStop(0.72, "rgba(12, 16, 24, 0.22)");
      vig.addColorStop(1, "rgba(8, 12, 18, 0.56)");
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, width, height);

      return c;
    },

    // ---------------- Wood Dojo Background ----------------
    createWoodBackground(width, height, dpr) {
      const c = makeCanvas(width * dpr, height * dpr);
      const ctx = c.getContext("2d");
      ctx.scale(dpr, dpr);

      const rand = mulberry32(20261226);

      // Base warm mahogany fill
      ctx.fillStyle = "#3a1d0c";
      ctx.fillRect(0, 0, width, height);

      // Build vertical planks of natural varying widths
      const avgPlankW = Math.max(84, Math.min(132, width / 8.5));
      let x = 0;
      let idx = 0;
      while (x < width) {
        const w = avgPlankW * (0.78 + rand() * 0.44);
        const plankW = Math.min(w, width - x + 2);
        const tone = (rand() - 0.5) * 26;
        const r = Math.min(255, Math.max(40, Math.round(126 + tone)));
        const g = Math.min(255, Math.max(20, Math.round(67 + tone * 0.55)));
        const b = Math.min(255, Math.max(10, Math.round(31 + tone * 0.3)));

        const grad = ctx.createLinearGradient(x, 0, x + plankW, 0);
        grad.addColorStop(0, `rgb(${Math.max(0, r - 38)},${Math.max(0, g - 24)},${Math.max(0, b - 12)})`);
        grad.addColorStop(0.08, `rgb(${r},${g},${b})`);
        grad.addColorStop(0.45, `rgb(${Math.min(255, r + 14)},${Math.min(255, g + 8)},${Math.min(255, b + 4)})`);
        grad.addColorStop(0.92, `rgb(${Math.max(0, r - 10)},${Math.max(0, g - 6)},${Math.max(0, b - 3)})`);
        grad.addColorStop(1, `rgb(${Math.max(0, r - 44)},${Math.max(0, g - 28)},${Math.max(0, b - 15)})`);
        ctx.fillStyle = grad;
        ctx.fillRect(x, 0, plankW, height);

        // Fine vertical wood grain fibers
        const grainCount = 14 + Math.floor(rand() * 10);
        ctx.save();
        ctx.beginPath();
        ctx.rect(x + 1, 0, Math.max(1, plankW - 2), height);
        ctx.clip();

        // Occasional prominent oval knot (like the dojo planks)
        const hasKnot = rand() < 0.72;
        const knotX = x + plankW * (0.28 + rand() * 0.44);
        const knotY = height * (0.18 + rand() * 0.62);
        const knotRx = plankW * (0.14 + rand() * 0.14);
        const knotRy = knotRx * (1.7 + rand() * 1.1);

        for (let i = 0; i < grainCount; i++) {
          const baseGx = x + ((i + rand() * 0.7) / grainCount) * plankW;
          const dark = rand() > 0.35;
          ctx.strokeStyle = dark
            ? `rgba(38, 16, 4, ${0.13 + rand() * 0.16})`
            : `rgba(196, 128, 70, ${0.07 + rand() * 0.1})`;
          ctx.lineWidth = 1 + rand() * 2.1;
          ctx.beginPath();
          const steps = 16;
          for (let s = 0; s <= steps; s++) {
            const py = (s / steps) * height;
            let wave = Math.sin(py * 0.011 + i * 1.3 + idx) * (3 + rand() * 1.8);
            if (hasKnot) {
              const dx = baseGx - knotX;
              const dy = (py - knotY) / (knotRy / Math.max(1, knotRx));
              const dist = Math.hypot(dx, dy);
              if (dist < knotRx * 2.8) {
                const push = (1 - dist / (knotRx * 2.8)) * (dx >= 0 ? 1 : -1) * knotRx * 0.9;
                wave += push;
              }
            }
            if (s === 0) ctx.moveTo(baseGx + wave, py);
            else ctx.lineTo(baseGx + wave, py);
          }
          ctx.stroke();
        }

        if (hasKnot) {
          for (let ring = 4; ring >= 1; ring--) {
            const frac = ring / 4;
            ctx.beginPath();
            ctx.ellipse(knotX, knotY, knotRx * frac, knotRy * frac, (rand() - 0.5) * 0.08, 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(32, 12, 3, ${0.22 + (1 - frac) * 0.25})`;
            ctx.lineWidth = ring === 1 ? 2.6 : 1.5;
            ctx.stroke();
          }
          const kg = ctx.createRadialGradient(knotX, knotY, 1, knotX, knotY, knotRx * 0.65);
          kg.addColorStop(0, "rgba(28,11,2,0.68)");
          kg.addColorStop(1, "rgba(56,26,8,0)");
          ctx.fillStyle = kg;
          ctx.beginPath();
          ctx.ellipse(knotX, knotY, knotRx * 0.62, knotRy * 0.58, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        // Deep plank seam crevice
        if (x > 0) {
          ctx.fillStyle = "rgba(15, 5, 1, 0.78)";
          ctx.fillRect(x - 1.5, 0, 3, height);
          ctx.fillStyle = "rgba(218, 152, 92, 0.14)";
          ctx.fillRect(x + 1.5, 0, 1.5, height);
        }

        x += plankW;
        idx++;
      }

      // Decorative left & right wooden wall-trim braces + iron nails
      const trimH = Math.max(48, Math.min(72, height * 0.12));
      const trimY1 = height * 0.22;
      const trimY2 = height * 0.68;
      const drawTrim = (tx, tw) => {
        ctx.save();
        [trimY1, trimY2].forEach((ty) => {
          const tg = ctx.createLinearGradient(0, ty, 0, ty + trimH);
          tg.addColorStop(0, "#6d3b1b");
          tg.addColorStop(0.5, "#4a240e");
          tg.addColorStop(1, "#2a1205");
          ctx.fillStyle = tg;
          ctx.fillRect(tx, ty, tw, trimH);
          ctx.strokeStyle = "rgba(15,5,1,0.72)";
          ctx.lineWidth = 2.5;
          ctx.strokeRect(tx, ty, tw, trimH);
          ctx.fillStyle = "rgba(235,175,110,0.12)";
          ctx.fillRect(tx, ty + 2, tw, 2);

          // Decorative iron rivets
          const cols = Math.max(2, Math.floor(tw / 42));
          for (let ci = 0; ci < cols; ci++) {
            const rx = tx + ((ci + 0.5) / cols) * tw;
            const ry = ty + trimH * 0.5;
            ctx.fillStyle = "rgba(14, 6, 2, 0.85)";
            ctx.beginPath();
            ctx.arc(rx, ry, 5, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = "rgba(180, 130, 88, 0.25)";
            ctx.beginPath();
            ctx.arc(rx - 1.5, ry - 1.5, 2, 0, Math.PI * 2);
            ctx.fill();
          }
        });
        // Vertical notched post accents on sides
        const notchW = Math.min(20, tw * 0.22);
        const sideX = tx === 0 ? tw - notchW : tx;
        ctx.fillStyle = "rgba(22, 9, 2, 0.35)";
        ctx.fillRect(sideX, trimY1 + trimH, notchW, trimY2 - (trimY1 + trimH));
        ctx.restore();
      };
      const trimW = Math.max(70, Math.min(180, width * 0.16));
      drawTrim(0, trimW);
      drawTrim(width - trimW, trimW);

      // Battle-worn katana slash scars etched into the wood
      const scarCount = 13;
      for (let i = 0; i < scarCount; i++) {
        const sx = width * (0.08 + rand() * 0.84);
        const sy = height * (0.08 + rand() * 0.82);
        const len = Math.min(width, height) * (0.16 + rand() * 0.32);
        const ang = (rand() - 0.5) * Math.PI * 1.4;
        const thick = 2.4 + rand() * 4.2;
        const x1 = sx - Math.cos(ang) * len * 0.5;
        const y1 = sy - Math.sin(ang) * len * 0.5;
        const x2 = sx + Math.cos(ang) * len * 0.5;
        const y2 = sy + Math.sin(ang) * len * 0.5;
        const nx = -Math.sin(ang) * thick;
        const ny = Math.cos(ang) * thick;

        // Subtle pale wood-splinter rim highlight
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(sx + nx * 0.72, sy + ny * 0.72);
        ctx.lineTo(x2, y2);
        ctx.lineTo(sx - nx * 0.55, sy - ny * 0.55);
        ctx.closePath();
        ctx.fillStyle = "rgba(218, 154, 92, 0.16)";
        ctx.fill();

        // Dark carved groove
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(sx + nx * 0.5, sy + ny * 0.5);
        ctx.lineTo(x2, y2);
        ctx.lineTo(sx - nx * 0.5, sy - ny * 0.5);
        ctx.closePath();
        ctx.fillStyle = `rgba(18, 6, 1, ${0.52 + rand() * 0.28})`;
        ctx.fill();
      }

      // Warm top-center overhead lantern light & deep framing vignette
      const light = ctx.createRadialGradient(
        width * 0.5,
        height * 0.42,
        Math.min(width, height) * 0.08,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.74
      );
      light.addColorStop(0, "rgba(255, 195, 118, 0.11)");
      light.addColorStop(0.55, "rgba(0, 0, 0, 0)");
      light.addColorStop(0.84, "rgba(18, 7, 2, 0.42)");
      light.addColorStop(1, "rgba(10, 3, 1, 0.78)");
      ctx.fillStyle = light;
      ctx.fillRect(0, 0, width, height);

      // Subtle tactile surface noise grain
      ctx.fillStyle = "rgba(255,220,170,0.025)";
      for (let i = 0; i < 650; i++) {
        ctx.fillRect(rand() * width, rand() * height, 1.5, 1.5 + rand() * 3);
      }

      return c;
    },

    // ---------------- Offscreen Whole Fruit Cache ----------------
    getWholeFruitCanvas(fruitId, baseRadius) {
      const r = Math.round(baseRadius);
      const key = `whole:${fruitId}:${r}`;
      if (this.cache.has(key)) return this.cache.get(key);

      const pad = Math.ceil(r * 0.55);
      const size = (r + pad) * 2;
      const c = makeCanvas(size, size);
      const ctx = c.getContext("2d");
      ctx.translate(size / 2, size / 2);

      // Soft contact shadow baked lightly for depth
      ctx.save();
      ctx.shadowColor = "rgba(10, 4, 0, 0.45)";
      ctx.shadowBlur = Math.max(6, r * 0.18);
      ctx.shadowOffsetY = Math.max(3, r * 0.09);
      this.paintWholeFruit(ctx, fruitId, r);
      ctx.restore();

      const entry = { canvas: c, half: size / 2 };
      this.cache.set(key, entry);
      return entry;
    },

    getHalfFruitCanvas(fruitId, side, baseRadius) {
      const r = Math.round(baseRadius);
      const sKey = side < 0 ? "L" : "R";
      const key = `half:${fruitId}:${sKey}:${r}`;
      if (this.cache.has(key)) return this.cache.get(key);

      const pad = Math.ceil(r * 0.55);
      const size = (r + pad) * 2;
      const c = makeCanvas(size, size);
      const ctx = c.getContext("2d");
      ctx.translate(size / 2, size / 2);
      this.paintHalfFruit(ctx, fruitId, side, r);

      const entry = { canvas: c, half: size / 2 };
      this.cache.set(key, entry);
      return entry;
    },

    paintWholeFruit(ctx, fruitId, r) {
      const id = fruitId.startsWith("special_") ? "banana" : fruitId;

      if (id === "watermelon") {
        if (this.watermelonImg && (this.watermelonImg.naturalWidth || this.watermelonImg.width)) {
          const size = r * 2.04;
          ctx.drawImage(this.watermelonImg, -size * 0.5, -size * 0.5, size, size);
          return;
        }
        // Fallback oval green striped watermelon
        const rx = r * 1.06;
        const ry = r * 0.9;
        const g = ctx.createRadialGradient(-rx * 0.3, -ry * 0.32, r * 0.08, 0, 0, rx * 1.05);
        g.addColorStop(0, "#c8ff52");
        g.addColorStop(0.28, "#70d62a");
        g.addColorStop(0.72, "#2f8c1d");
        g.addColorStop(1, "#16490d");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();

        // Dark wavy meridian stripes
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.clip();
        ctx.strokeStyle = "rgba(18, 66, 12, 0.72)";
        ctx.lineCap = "round";
        [-0.68, -0.34, 0, 0.34, 0.68].forEach((offset, idx) => {
          ctx.lineWidth = r * (idx === 2 ? 0.16 : 0.13);
          ctx.beginPath();
          ctx.moveTo(-rx * 1.02, 0);
          ctx.bezierCurveTo(
            -rx * 0.45,
            ry * (offset * 1.55) + Math.sin(idx) * 3,
            rx * 0.45,
            ry * (offset * 1.55) - Math.cos(idx) * 3,
            rx * 1.02,
            0
          );
          ctx.stroke();
        });
        // Glossy specular sheen
        const sheen = ctx.createRadialGradient(-rx * 0.32, -ry * 0.36, 2, -rx * 0.25, -ry * 0.32, r * 0.52);
        sheen.addColorStop(0, "rgba(255,255,255,0.52)");
        sheen.addColorStop(0.6, "rgba(255,255,255,0.12)");
        sheen.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = sheen;
        ctx.fillRect(-rx, -ry, rx * 2, ry * 2);
        ctx.restore();

        // Stem nubs on ends
        ctx.fillStyle = "#3f2e12";
        ctx.beginPath();
        ctx.ellipse(-rx * 0.96, 0, r * 0.08, r * 0.13, 0, 0, Math.PI * 2);
        ctx.ellipse(rx * 0.96, 0, r * 0.07, r * 0.11, 0, 0, Math.PI * 2);
        ctx.fill();
        return;
      }

      if (id === "pineapple") {
        // Spiky leafy green crown
        ctx.save();
        ctx.translate(0, -r * 0.62);
        const leaves = [
          { ang: -0.75, len: r * 0.72, w: r * 0.22, col: "#256e17" },
          { ang: 0.75, len: r * 0.72, w: r * 0.22, col: "#256e17" },
          { ang: -0.45, len: r * 0.85, w: r * 0.24, col: "#3ca122" },
          { ang: 0.45, len: r * 0.85, w: r * 0.24, col: "#3ca122" },
          { ang: -0.18, len: r * 0.92, w: r * 0.23, col: "#5cc72a" },
          { ang: 0.18, len: r * 0.92, w: r * 0.23, col: "#5cc72a" },
          { ang: 0, len: r * 0.98, w: r * 0.22, col: "#74db35" },
        ];
        leaves.forEach((lf) => {
          ctx.save();
          ctx.rotate(lf.ang);
          ctx.fillStyle = lf.col;
          ctx.beginPath();
          ctx.moveTo(0, r * 0.16);
          ctx.quadraticCurveTo(-lf.w, -lf.len * 0.36, 0, -lf.len);
          ctx.quadraticCurveTo(lf.w, -lf.len * 0.36, 0, r * 0.16);
          ctx.fill();
          ctx.restore();
        });
        ctx.restore();

        // Oval golden textured body
        const rx = r * 0.78;
        const ry = r * 0.9;
        ctx.save();
        ctx.translate(0, r * 0.16);
        const g = ctx.createRadialGradient(-rx * 0.28, -ry * 0.32, r * 0.08, 0, 0, ry * 1.15);
        g.addColorStop(0, "#fff06b");
        g.addColorStop(0.45, "#e6a817");
        g.addColorStop(0.85, "#9c6209");
        g.addColorStop(1, "#5c3404");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();

        // Diamond scale grid
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.clip();
        ctx.strokeStyle = "rgba(92, 46, 4, 0.65)";
        ctx.lineWidth = Math.max(1.5, r * 0.055);
        const step = r * 0.34;
        for (let i = -ry * 2.2; i <= ry * 2.2; i += step) {
          ctx.beginPath();
          ctx.moveTo(-rx * 1.2, i - rx);
          ctx.lineTo(rx * 1.2, i + rx);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(-rx * 1.2, i + rx);
          ctx.lineTo(rx * 1.2, i - rx);
          ctx.stroke();
        }
        // Bright diamond highlights
        ctx.fillStyle = "rgba(255, 248, 175, 0.38)";
        for (let gx = -rx * 0.7; gx <= rx * 0.7; gx += step * 0.72) {
          for (let gy = -ry * 0.7; gy <= ry * 0.7; gy += step * 0.72) {
            ctx.beginPath();
            ctx.arc(gx + (Math.round(gy) % 2) * 4, gy - step * 0.14, r * 0.055, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();
        return;
      }

      if (id === "banana") {
        let c1 = "#fff89a", c2 = "#ffd41c", c3 = "#b58508";
        if (fruitId === "special_freeze") {
          c1 = "#e3fbff";
          c2 = "#4bd9ff";
          c3 = "#0f6ca3";
        } else if (fruitId === "special_frenzy") {
          c1 = "#fffbe0";
          c2 = "#ffbd14";
          c3 = "#b55200";
        } else if (fruitId === "special_double") {
          c1 = "#fde8ff";
          c2 = "#cf59ff";
          c3 = "#6b139e";
        }

        // Curved banana silhouette
        ctx.save();
        ctx.rotate(-0.35);
        const bg = ctx.createLinearGradient(-r, -r * 0.5, r, r * 0.6);
        bg.addColorStop(0, c1);
        bg.addColorStop(0.5, c2);
        bg.addColorStop(1, c3);
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.moveTo(-r * 1.05, -r * 0.25);
        ctx.quadraticCurveTo(0, r * 0.92, r * 1.05, -r * 0.15);
        ctx.quadraticCurveTo(r * 0.95, r * 0.05, r * 0.85, r * 0.08);
        ctx.quadraticCurveTo(0, r * 0.44, -r * 0.88, -r * 0.12);
        ctx.closePath();

        // Thicker plump banana body
        ctx.beginPath();
        ctx.moveTo(-r * 1.02, -r * 0.42);
        ctx.bezierCurveTo(-r * 0.65, r * 0.68, r * 0.55, r * 0.72, r * 1.02, -r * 0.3);
        ctx.bezierCurveTo(r * 0.98, -r * 0.38, r * 0.86, -r * 0.38, r * 0.82, -r * 0.24);
        ctx.bezierCurveTo(r * 0.42, r * 0.26, -r * 0.46, r * 0.22, -r * 0.82, -r * 0.42);
        ctx.closePath();
        ctx.fill();

        // Ridge highlight
        ctx.strokeStyle = "rgba(255,255,255,0.55)";
        ctx.lineWidth = r * 0.09;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(-r * 0.72, -r * 0.08);
        ctx.quadraticCurveTo(0, r * 0.42, r * 0.72, -r * 0.06);
        ctx.stroke();

        // Dark woody tips
        ctx.fillStyle = fruitId.startsWith("special_") ? "#1f2e4a" : "#4d2f0e";
        ctx.beginPath();
        ctx.ellipse(-r * 0.95, -r * 0.42, r * 0.11, r * 0.08, -0.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(r * 0.93, -r * 0.33, r * 0.09, r * 0.07, 0.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        return;
      }

      if (id === "orange" || id === "lemon" || id === "lime") {
        const isLemon = id === "lemon";
        const rx = isLemon ? r * 1.06 : r * 0.96;
        const ry = isLemon ? r * 0.8 : r * 0.94;
        const g = ctx.createRadialGradient(-rx * 0.32, -ry * 0.32, r * 0.08, 0, 0, rx * 1.08);
        if (id === "orange") {
          g.addColorStop(0, "#ffd24c");
          g.addColorStop(0.35, "#ff8f14");
          g.addColorStop(0.85, "#cf5306");
          g.addColorStop(1, "#7d2900");
        } else if (id === "lemon") {
          g.addColorStop(0, "#ffffad");
          g.addColorStop(0.4, "#ffe633");
          g.addColorStop(0.85, "#d4a800");
          g.addColorStop(1, "#826400");
        } else {
          g.addColorStop(0, "#d4ff73");
          g.addColorStop(0.38, "#7ad91b");
          g.addColorStop(0.85, "#328510");
          g.addColorStop(1, "#184706");
        }
        ctx.fillStyle = g;
        ctx.beginPath();
        if (isLemon) {
          ctx.moveTo(-rx * 1.08, 0);
          ctx.bezierCurveTo(-rx * 0.85, -ry * 1.05, rx * 0.85, -ry * 1.05, rx * 1.08, 0);
          ctx.bezierCurveTo(rx * 0.85, ry * 1.05, -rx * 0.85, ry * 1.05, -rx * 1.08, 0);
        } else {
          ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        }
        ctx.fill();

        // Citrus rind dimples
        ctx.fillStyle = "rgba(0,0,0,0.09)";
        for (let i = 0; i < 24; i++) {
          const ang = i * 2.39996;
          const dist = Math.sqrt(i / 24) * rx * 0.78;
          ctx.beginPath();
          ctx.arc(Math.cos(ang) * dist, Math.sin(ang) * dist * (ry / rx), Math.max(1.2, r * 0.032), 0, Math.PI * 2);
          ctx.fill();
        }
        // Specular highlight
        ctx.fillStyle = "rgba(255,255,255,0.42)";
        ctx.beginPath();
        ctx.ellipse(-rx * 0.34, -ry * 0.34, r * 0.24, r * 0.14, -0.5, 0, Math.PI * 2);
        ctx.fill();
        return;
      }

      if (id === "green_apple") {
        // Classic apple silhouette with stem & tiny leaf
        const g = ctx.createRadialGradient(-r * 0.3, -r * 0.28, r * 0.1, 0, r * 0.05, r * 1.05);
        g.addColorStop(0, "#e7ff80");
        g.addColorStop(0.35, "#92e024");
        g.addColorStop(0.82, "#459e12");
        g.addColorStop(1, "#215906");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.68);
        ctx.bezierCurveTo(r * 0.55, -r * 1.05, r * 1.12, -r * 0.45, r * 0.92, r * 0.28);
        ctx.bezierCurveTo(r * 0.78, r * 0.92, r * 0.25, r * 1.02, 0, r * 0.82);
        ctx.bezierCurveTo(-r * 0.25, r * 1.02, -r * 0.78, r * 0.92, -r * 0.92, r * 0.28);
        ctx.bezierCurveTo(-r * 1.12, -r * 0.45, -r * 0.55, -r * 1.05, 0, -r * 0.68);
        ctx.fill();

        // Stem hollow + brown stem + green leaf
        ctx.strokeStyle = "rgba(38, 70, 8, 0.55)";
        ctx.lineWidth = r * 0.08;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.arc(0, -r * 0.52, r * 0.26, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();

        ctx.strokeStyle = "#5c3614";
        ctx.lineWidth = r * 0.1;
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.62);
        ctx.quadraticCurveTo(r * 0.06, -r * 0.95, r * 0.16, -r * 1.06);
        ctx.stroke();

        ctx.fillStyle = "#3ba81d";
        ctx.beginPath();
        ctx.moveTo(r * 0.04, -r * 0.82);
        ctx.quadraticCurveTo(r * 0.48, -r * 1.06, r * 0.56, -r * 0.72);
        ctx.quadraticCurveTo(r * 0.3, -r * 0.66, r * 0.04, -r * 0.82);
        ctx.fill();

        // Glossy sheen
        ctx.fillStyle = "rgba(255,255,255,0.48)";
        ctx.beginPath();
        ctx.ellipse(-r * 0.38, -r * 0.24, r * 0.18, r * 0.32, 0.42, 0, Math.PI * 2);
        ctx.fill();
        return;
      }

      if (id === "peach") {
        // Warm blushed golden-crimson peach
        const g = ctx.createRadialGradient(-r * 0.26, -r * 0.28, r * 0.1, r * 0.08, r * 0.08, r * 1.05);
        g.addColorStop(0, "#fff07d");
        g.addColorStop(0.35, "#ffae36");
        g.addColorStop(0.75, "#e84a20");
        g.addColorStop(1, "#8c1d0b");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.78);
        ctx.bezierCurveTo(r * 0.72, -r * 0.98, r * 1.04, -r * 0.2, r * 0.88, r * 0.42);
        ctx.bezierCurveTo(r * 0.7, r * 0.92, r * 0.2, r * 0.98, 0, r * 0.95);
        ctx.bezierCurveTo(-r * 0.2, r * 0.98, -r * 0.7, r * 0.92, -r * 0.88, r * 0.42);
        ctx.bezierCurveTo(-r * 1.04, -r * 0.2, -r * 0.72, -r * 0.98, 0, -r * 0.78);
        ctx.fill();

        // Soft peach crease
        ctx.strokeStyle = "rgba(130, 26, 8, 0.34)";
        ctx.lineWidth = r * 0.06;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.75);
        ctx.quadraticCurveTo(r * 0.22, -r * 0.02, 0, r * 0.86);
        ctx.stroke();

        // Tiny bright highlight
        ctx.fillStyle = "rgba(255,255,225,0.42)";
        ctx.beginPath();
        ctx.ellipse(-r * 0.36, -r * 0.28, r * 0.22, r * 0.16, -0.45, 0, Math.PI * 2);
        ctx.fill();
        return;
      }

      // Kiwi: fuzzy warm brown oval with subtle sunlit halo so it pops cleanly off brown wood
      if (id === "kiwi") {
        // Soft sunlit rim contrast against wood planks
        const halo = ctx.createRadialGradient(0, 0, r * 0.72, 0, 0, r * 1.05);
        halo.addColorStop(0, "rgba(182, 232, 92, 0.25)");
        halo.addColorStop(1, "rgba(182, 232, 92, 0)");
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.05, 0, Math.PI * 2);
        ctx.fill();

        const g = ctx.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.1, 0, 0, r * 1.05);
        g.addColorStop(0, "#c89958");
        g.addColorStop(0.55, "#8d5e28");
        g.addColorStop(1, "#4a2c0f");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.94, r * 0.82, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(42, 22, 6, 0.55)";
        ctx.lineWidth = Math.max(1.5, r * 0.045);
        ctx.stroke();

        // Fine fuzzy hairs/speckles
        const rand = mulberry32(90210);
        ctx.strokeStyle = "rgba(56, 30, 8, 0.45)";
        ctx.lineWidth = 1.4;
        for (let i = 0; i < 48; i++) {
          const ang = rand() * Math.PI * 2;
          const dist = Math.sqrt(rand()) * r * 0.8;
          const px = Math.cos(ang) * dist;
          const py = Math.sin(ang) * dist * 0.86;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px + (rand() - 0.5) * 8, py + (rand() - 0.5) * 5);
          ctx.stroke();
        }
        // Subtle green calyx nubs on ends
        ctx.fillStyle = "#5c8c2a";
        ctx.beginPath();
        ctx.ellipse(-r * 0.9, 0, r * 0.08, r * 0.12, 0, 0, Math.PI * 2);
        ctx.ellipse(r * 0.9, 0, r * 0.07, r * 0.1, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "rgba(255, 240, 200, 0.28)";
        ctx.beginPath();
        ctx.ellipse(-r * 0.28, -r * 0.26, r * 0.28, r * 0.14, -0.35, 0, Math.PI * 2);
        ctx.fill();
        return;
      }

      // Coconut: rich fibrous tropical brown shell with subtle top-clustered eyes (no bowling-ball look!)
      const g = ctx.createRadialGradient(-r * 0.3, -r * 0.32, r * 0.08, 0, 0, r * 1.05);
      g.addColorStop(0, "#d9b082");
      g.addColorStop(0.45, "#9c6838");
      g.addColorStop(0.84, "#5c3415");
      g.addColorStop(1, "#301706");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.95, r * 0.91, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(32, 14, 4, 0.52)";
      ctx.lineWidth = Math.max(1.5, r * 0.045);
      ctx.stroke();

      // Textured coconut husk fibers
      const randC = mulberry32(445566);
      ctx.strokeStyle = "rgba(245, 220, 185, 0.22)";
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 34; i++) {
        const ax = (randC() - 0.5) * r * 1.3;
        const ay = (randC() - 0.5) * r * 1.2;
        if (Math.hypot(ax, ay) > r * 0.72) continue;
        ctx.beginPath();
        ctx.moveTo(ax - 3, ay - r * 0.14);
        ctx.quadraticCurveTo(ax + (randC() - 0.5) * 6, ay, ax + 3, ay + r * 0.14);
        ctx.stroke();
      }
      // Subtle top-pole coconut eyes clustered closely near crown
      ctx.fillStyle = "rgba(42, 20, 6, 0.66)";
      [[-0.14, -0.56], [0.12, -0.55], [-0.01, -0.44]].forEach(([ex, ey]) => {
        ctx.beginPath();
        ctx.ellipse(ex * r, ey * r, r * 0.068, r * 0.052, 0, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.fillStyle = "rgba(255,248,232,0.28)";
      ctx.beginPath();
      ctx.ellipse(-r * 0.34, -r * 0.18, r * 0.22, r * 0.13, -0.65, 0, Math.PI * 2);
      ctx.fill();
    },

    paintHalfFruit(ctx, fruitId, side, r) {
      // Clip to top half (side < 0) or bottom half (side > 0) along horizontal cut line y = 0
      ctx.save();
      ctx.beginPath();
      if (side < 0) ctx.rect(-r * 1.8, -r * 1.8, r * 3.6, r * 1.8);
      else ctx.rect(-r * 1.8, 0, r * 3.6, r * 1.8);
      ctx.clip();
      this.paintWholeFruit(ctx, fruitId, r);
      ctx.restore();

      // Paint realistic 3D-tilted cross-section face right along the cut line
      const id = fruitId.startsWith("special_") ? "banana" : fruitId;
      const faceW =
        id === "watermelon" ? r * 1.05
        : id === "pineapple" ? r * 0.77
        : id === "banana" ? r * 0.44
        : id === "lemon" ? r * 1.02
        : r * 0.92;
      const faceH = r * 0.28;

      ctx.save();
      if (id === "watermelon") {
        ctx.fillStyle = "#2b7a24";
        ctx.beginPath();
        ctx.ellipse(0, 0, faceW, faceH + 4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#eef5d6";
        ctx.beginPath();
        ctx.ellipse(0, 0, faceW * 0.93, faceH * 0.88, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ed2b34";
        ctx.beginPath();
        ctx.ellipse(0, 0, faceW * 0.85, faceH * 0.74, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#2b0d09";
        [-0.55, -0.25, 0.05, 0.35, 0.58].forEach((sx, idx) => {
          ctx.beginPath();
          ctx.ellipse(sx * faceW, (idx % 2 === 0 ? -0.18 : 0.18) * faceH, 3.2, 2, sx * 0.4, 0, Math.PI * 2);
          ctx.fill();
        });
      } else if (id === "orange" || id === "lemon" || id === "lime") {
        const rind = id === "orange" ? "#e66308" : id === "lemon" ? "#d9b100" : "#2e8b12";
        const flesh = id === "orange" ? "#ff9518" : id === "lemon" ? "#ffef5c" : "#8be02f";
        ctx.fillStyle = rind;
        ctx.beginPath();
        ctx.ellipse(0, 0, faceW, faceH + 3, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#fff8dc";
        ctx.beginPath();
        ctx.ellipse(0, 0, faceW * 0.9, faceH * 0.86, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = flesh;
        ctx.beginPath();
        ctx.ellipse(0, 0, faceW * 0.8, faceH * 0.72, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(255, 252, 224, 0.82)";
        ctx.lineWidth = 2;
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(a) * faceW * 0.78, Math.sin(a) * faceH * 0.7);
          ctx.stroke();
        }
      } else if (id === "kiwi") {
        ctx.fillStyle = "#704a21";
        ctx.beginPath();
        ctx.ellipse(0, 0, faceW, faceH + 2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#7dd42c";
        ctx.beginPath();
        ctx.ellipse(0, 0, faceW * 0.89, faceH * 0.82, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#edf7cf";
        ctx.beginPath();
        ctx.ellipse(0, 0, faceW * 0.34, faceH * 0.34, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#1d2612";
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(Math.cos(a) * faceW * 0.52, Math.sin(a) * faceH * 0.48, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (id === "coconut") {
        ctx.fillStyle = "#6e401d";
        ctx.beginPath();
        ctx.ellipse(0, 0, faceW, faceH + 3, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.ellipse(0, 0, faceW * 0.88, faceH * 0.82, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#d9e6eb";
        ctx.beginPath();
        ctx.ellipse(0, 0, faceW * 0.58, faceH * 0.52, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (id === "pineapple") {
        ctx.fillStyle = "#b87a14";
        ctx.beginPath();
        ctx.ellipse(0, 0, faceW, faceH + 2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ffe961";
        ctx.beginPath();
        ctx.ellipse(0, 0, faceW * 0.88, faceH * 0.82, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#fff6c2";
        ctx.beginPath();
        ctx.ellipse(0, 0, faceW * 0.3, faceH * 0.3, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (id === "green_apple") {
        ctx.fillStyle = "#4fb819";
        ctx.beginPath();
        ctx.ellipse(0, 0, faceW, faceH + 2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#f4f7d0";
        ctx.beginPath();
        ctx.ellipse(0, 0, faceW * 0.89, faceH * 0.84, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#3f220c";
        ctx.beginPath();
        ctx.ellipse(-faceW * 0.14, 0, 3.2, 2.2, 0.3, 0, Math.PI * 2);
        ctx.ellipse(faceW * 0.14, 0, 3.2, 2.2, -0.3, 0, Math.PI * 2);
        ctx.fill();
      } else if (id === "peach") {
        ctx.fillStyle = "#e85420";
        ctx.beginPath();
        ctx.ellipse(0, 0, faceW, faceH + 2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ffca52";
        ctx.beginPath();
        ctx.ellipse(0, 0, faceW * 0.89, faceH * 0.84, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#c92d18";
        ctx.beginPath();
        ctx.ellipse(0, 0, faceW * 0.36, faceH * 0.38, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#6e1b0a";
        ctx.beginPath();
        ctx.ellipse(0, 0, faceW * 0.22, faceH * 0.24, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Banana / special banana cream slice
        ctx.fillStyle = fruitId === "special_freeze" ? "#4bd9ff" : fruitId === "special_double" ? "#b840e8" : "#ffe047";
        ctx.beginPath();
        ctx.ellipse(0, 0, faceW, faceH * 0.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#fffbe0";
        ctx.beginPath();
        ctx.ellipse(0, 0, faceW * 0.82, faceH * 0.62, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Glossy wet cut sheen line
      ctx.strokeStyle = "rgba(255,255,255,0.45)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, -faceH * 0.14, faceW * 0.72, faceH * 0.42, 0, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
      ctx.restore();
    },

    // ---------------- Bomb Sprite (red pulsing rim + red X + fuse spark) ----------------
    drawBomb(ctx, r, time) {
      const pulse = 0.5 + 0.5 * Math.sin(time * 9.5);
      ctx.save();

      // Pulsing outer red warning aura
      ctx.strokeStyle = `rgba(255, 36, 28, ${0.72 + pulse * 0.28})`;
      ctx.lineWidth = Math.max(3.5, r * 0.12) + pulse * 2.2;
      ctx.shadowColor = "#ff241c";
      ctx.shadowBlur = 12 + pulse * 10;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.99, 0, Math.PI * 2);
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Cast-iron matte black sphere
      const body = ctx.createRadialGradient(-r * 0.34, -r * 0.34, r * 0.06, 0, 0, r * 1.05);
      body.addColorStop(0, "#666b75");
      body.addColorStop(0.28, "#292c33");
      body.addColorStop(0.75, "#0d0f13");
      body.addColorStop(1, "#050608");
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.95, 0, Math.PI * 2);
      ctx.fill();

      // Specular metallic highlight arc
      ctx.fillStyle = "rgba(215, 228, 255, 0.28)";
      ctx.beginPath();
      ctx.ellipse(-r * 0.35, -r * 0.36, r * 0.24, r * 0.13, -0.7, 0, Math.PI * 2);
      ctx.fill();

      // Bold painted crimson X on bomb face
      ctx.strokeStyle = "#e81d1d";
      ctx.lineWidth = r * 0.2;
      ctx.lineCap = "round";
      ctx.shadowColor = "rgba(255, 20, 20, 0.55)";
      ctx.shadowBlur = 6;
      const d = r * 0.4;
      ctx.beginPath();
      ctx.moveTo(-d, -d * 0.92);
      ctx.lineTo(d, d * 0.92);
      ctx.moveTo(d, -d * 0.92);
      ctx.lineTo(-d, d * 0.92);
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Fuse collar cap
      ctx.fillStyle = "#3a3d45";
      ctx.strokeStyle = "#14151a";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-r * 0.26, -r * 1.15, r * 0.52, r * 0.28, 5);
      ctx.fill();
      ctx.stroke();

      // Braided curved fuse rope
      ctx.strokeStyle = "#bfa272";
      ctx.lineWidth = Math.max(4, r * 0.12);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.1);
      ctx.quadraticCurveTo(r * 0.18, -r * 1.5, r * 0.54, -r * 1.38);
      ctx.stroke();

      // Live flickering spark star at fuse tip
      const sx = r * 0.54;
      const sy = -r * 1.38;
      const sparkR = r * (0.28 + 0.14 * Math.sin(time * 38));
      const sg = ctx.createRadialGradient(sx, sy, 1, sx, sy, sparkR * 1.4);
      sg.addColorStop(0, "#ffffff");
      sg.addColorStop(0.35, "#ffe44d");
      sg.addColorStop(0.7, "#ff5e00");
      sg.addColorStop(1, "rgba(255,60,0,0)");
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(sx, sy, sparkR * 1.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    },

    // ---------------- Watermelon Score Icon ----------------
    drawWatermelonIcon(ctx, x, y, r) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-0.42);
      ctx.shadowColor = "rgba(0,0,0,0.55)";
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 3;

      // Outer striped green half-dome
      ctx.fillStyle = "#2b7f1b";
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.08, r * 0.96, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      // Bright green stripe highlight
      ctx.strokeStyle = "#8ce031";
      ctx.lineWidth = r * 0.16;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.8, Math.PI * 0.6, Math.PI * 1.45);
      ctx.stroke();

      // Sliced front face tilted showing juicy red flesh
      ctx.translate(r * 0.18, 0);
      ctx.fillStyle = "#eef7d5";
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.62, r * 0.86, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#f0242d";
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.5, r * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#260806";
      [[-0.14, -0.32], [0.16, -0.18], [-0.1, 0.08], [0.15, 0.28], [-0.08, 0.42]].forEach(([sx, sy]) => {
        ctx.beginPath();
        ctx.ellipse(sx * r, sy * r, 2.2, 1.5, 0.3, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.restore();
    },

    // ---------------- Organic Wood Juice Splat ----------------
    createSplatShape(seed, radius) {
      const rand = mulberry32(seed);
      const blobs = [];
      const streaks = 7 + Math.floor(rand() * 5);
      for (let i = 0; i < streaks; i++) {
        const ang = (i / streaks) * Math.PI * 2 + (rand() - 0.5) * 0.42;
        const len = radius * (0.65 + rand() * 0.95);
        const w = radius * (0.14 + rand() * 0.2);
        blobs.push({ ang, len, w });
      }
      const dots = [];
      const dotCount = 8 + Math.floor(rand() * 6);
      for (let i = 0; i < dotCount; i++) {
        const ang = rand() * Math.PI * 2;
        const dist = radius * (0.85 + rand() * 1.15);
        const dr = radius * (0.06 + rand() * 0.14);
        dots.push({ x: Math.cos(ang) * dist, y: Math.sin(ang) * dist, r: dr });
      }
      return { blobs, dots, coreR: radius * (0.58 + rand() * 0.18) };
    },

    drawSplat(ctx, splat) {
      ctx.save();
      ctx.translate(splat.x, splat.y);
      ctx.rotate(splat.angle);
      ctx.globalAlpha = Math.max(0, splat.alpha);
      ctx.fillStyle = splat.color;

      // Central splash puddle
      ctx.beginPath();
      ctx.arc(0, 0, splat.shape.coreR, 0, Math.PI * 2);
      ctx.fill();

      // Radiating organic splash fingers
      splat.shape.blobs.forEach((b) => {
        ctx.save();
        ctx.rotate(b.ang);
        ctx.beginPath();
        ctx.moveTo(0, -b.w * 0.65);
        ctx.quadraticCurveTo(b.len * 0.62, -b.w * 0.35, b.len, 0);
        ctx.quadraticCurveTo(b.len * 0.62, b.w * 0.35, 0, b.w * 0.65);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.arc(b.len, 0, b.w * 0.45, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      // Satellite droplets
      splat.shape.dots.forEach((d) => {
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.restore();
    },

    // ---------------- Original Chibi Dojo Mascot (peeking from scroll!) ----------------
    drawMascot(ctx, x, y, size, isNewBest, time) {
      ctx.save();
      ctx.translate(x, y);
      const bob = Math.sin(time * 3.8) * size * 0.03;
      ctx.translate(0, bob);
      ctx.rotate(0.14);

      // Headband tails fluttering behind head
      const wave = Math.sin(time * 6.5) * size * 0.08;
      ctx.fillStyle = "#1b2838";
      ctx.beginPath();
      ctx.moveTo(size * 0.25, -size * 0.24);
      ctx.quadraticCurveTo(size * 0.62, -size * 0.32 + wave, size * 0.72, -size * 0.14 + wave);
      ctx.lineTo(size * 0.62, -size * 0.02 + wave);
      ctx.quadraticCurveTo(size * 0.46, -size * 0.16, size * 0.22, -size * 0.1);
      ctx.closePath();
      ctx.fill();

      // Shoulders / cobalt dojo gi robe
      ctx.fillStyle = "#1f5a99";
      ctx.strokeStyle = "#14100d";
      ctx.lineWidth = Math.max(2, size * 0.05);
      ctx.beginPath();
      ctx.roundRect(-size * 0.48, size * 0.22, size * 0.96, size * 0.65, size * 0.22);
      ctx.fill();
      ctx.stroke();

      // White robe collar V
      ctx.fillStyle = "#f2efe4";
      ctx.beginPath();
      ctx.moveTo(-size * 0.24, size * 0.24);
      ctx.lineTo(0, size * 0.56);
      ctx.lineTo(size * 0.24, size * 0.24);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Dark head / spiky top hair
      ctx.fillStyle = "#1b1d24";
      ctx.beginPath();
      ctx.arc(0, -size * 0.04, size * 0.46, Math.PI, Math.PI * 2);
      ctx.fill();
      // Cute hair tuft
      ctx.beginPath();
      ctx.moveTo(-size * 0.12, -size * 0.46);
      ctx.lineTo(-size * 0.04, -size * 0.7);
      ctx.lineTo(size * 0.12, -size * 0.5);
      ctx.lineTo(size * 0.24, -size * 0.64);
      ctx.lineTo(size * 0.2, -size * 0.36);
      ctx.closePath();
      ctx.fill();

      // Round warm mascot face
      ctx.fillStyle = "#f5caa0";
      ctx.beginPath();
      ctx.ellipse(0, -size * 0.02, size * 0.43, size * 0.38, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Ears (separate beginPath for each ear so no line connects across the face!)
      ctx.fillStyle = "#f0be8f";
      ctx.beginPath();
      ctx.arc(-size * 0.43, -size * 0.02, size * 0.11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(size * 0.43, -size * 0.02, size * 0.11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Navy dojo headband with gold dojo crest diamond
      ctx.fillStyle = "#1d2a3d";
      ctx.beginPath();
      ctx.roundRect(-size * 0.44, -size * 0.32, size * 0.88, size * 0.19, size * 0.07);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#ffd54a";
      ctx.beginPath();
      ctx.moveTo(0, -size * 0.28);
      ctx.lineTo(size * 0.08, -size * 0.22);
      ctx.lineTo(0, -size * 0.16);
      ctx.lineTo(-size * 0.08, -size * 0.22);
      ctx.closePath();
      ctx.fill();

      // Rosy cheeks
      ctx.fillStyle = "rgba(235, 104, 88, 0.38)";
      ctx.beginPath();
      ctx.ellipse(-size * 0.25, size * 0.06, size * 0.09, size * 0.055, 0, 0, Math.PI * 2);
      ctx.ellipse(size * 0.25, size * 0.06, size * 0.09, size * 0.055, 0, 0, Math.PI * 2);
      ctx.fill();

      // Happy eyes (sparkling grin on New Best!)
      ctx.strokeStyle = "#1c130d";
      ctx.lineWidth = Math.max(2.2, size * 0.06);
      ctx.lineCap = "round";
      if (isNewBest) {
        ctx.beginPath();
        ctx.arc(-size * 0.16, -size * 0.02, size * 0.08, Math.PI * 1.1, Math.PI * 1.9);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(size * 0.16, -size * 0.02, size * 0.08, Math.PI * 1.1, Math.PI * 1.9);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(-size * 0.24, -size * 0.02);
        ctx.lineTo(-size * 0.08, -size * 0.02);
        ctx.moveTo(size * 0.08, -size * 0.02);
        ctx.lineTo(size * 0.24, -size * 0.02);
        ctx.stroke();
      }

      // Cheerful open grin
      ctx.fillStyle = "#5c1b15";
      ctx.beginPath();
      ctx.arc(0, size * 0.08, size * 0.14, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(-size * 0.11, size * 0.08, size * 0.22, size * 0.05);

      // Bamboo waving hand peeking on left side
      ctx.fillStyle = "#f5caa0";
      ctx.beginPath();
      ctx.arc(-size * 0.44, size * 0.36, size * 0.11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.restore();
    },

    // ---------------- Title Logo (original colorful fruit-carved arcade title) ----------------
    drawTitleLogo(ctx, cx, y, scale, time) {
      const cfg = DojoSlice.CONFIG;
      const lettersTop = cfg.TITLE_TOP.split("");
      const lettersBot = cfg.TITLE_BOTTOM.split("");
      const paletteTop = [
        ["#c67aff", "#6b23b8"],
        ["#ffda45", "#d97700"],
        ["#ff7061", "#bf1e1e"],
        ["#89f23f", "#27870d"],
        ["#4bd9ff", "#0e6eb8"],
      ];

      ctx.save();
      ctx.translate(cx, y + Math.sin(time * 2.1) * 4 * scale);
      ctx.scale(scale, scale);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      // First word ("SAM") — juicy colorful arcade letters
      const fontSizeTop = 94;
      ctx.font = `900 ${fontSizeTop}px Impact, "Arial Black", "Trebuchet MS", sans-serif`;
      const spacingTop = lettersTop.length <= 3 ? 76 : 64;
      const startXTop = -((lettersTop.length - 1) * spacingTop) / 2;

      lettersTop.forEach((ch, idx) => {
        const lx = startXTop + idx * spacingTop;
        const rot = (idx - (lettersTop.length - 1) / 2) * 0.045;
        const ly = -28 + Math.abs(idx - (lettersTop.length - 1) / 2) * 3.5;
        const [cTop, cBot] = paletteTop[idx % paletteTop.length];

        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate(rot);

        // Deep carved wood drop shadow
        ctx.fillStyle = "rgba(18, 6, 1, 0.85)";
        ctx.fillText(ch, 5, 9);

        // Thick cream-dark outline
        ctx.lineJoin = "round";
        ctx.lineWidth = 14;
        ctx.strokeStyle = "#2b1204";
        ctx.strokeText(ch, 0, 0);

        // Gradient fill
        const lg = ctx.createLinearGradient(0, -fontSizeTop * 0.48, 0, fontSizeTop * 0.45);
        lg.addColorStop(0, cTop);
        lg.addColorStop(1, cBot);
        ctx.fillStyle = lg;
        ctx.fillText(ch, 0, 0);

        // Top gloss rim
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = "rgba(255,255,255,0.42)";
        ctx.strokeText(ch, 0, -1);

        ctx.restore();
      });

      // Diagonal gleaming katana slash line across the logo
      ctx.save();
      ctx.rotate(-0.09);
      const sg = ctx.createLinearGradient(-220, 12, 220, 12);
      sg.addColorStop(0, "rgba(255,255,255,0)");
      sg.addColorStop(0.25, "rgba(255,248,210,0.85)");
      sg.addColorStop(0.75, "rgba(200,245,255,0.9)");
      sg.addColorStop(1, "rgba(255,255,255,0)");
      ctx.strokeStyle = sg;
      ctx.lineWidth = 5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-225, 16);
      ctx.lineTo(225, 16);
      ctx.stroke();
      ctx.restore();

      // Second word ("SLICER") — warm carved parchment-gold letters
      const fontSizeBot = 66;
      ctx.font = `900 ${fontSizeBot}px Impact, "Arial Black", "Trebuchet MS", sans-serif`;
      const spacingBot = 50;
      const startXBot = -((lettersBot.length - 1) * spacingBot) / 2;
      lettersBot.forEach((ch, idx) => {
        const lx = startXBot + idx * spacingBot;
        const rot = ((idx % 2 === 0 ? -1 : 1) * 0.04);
        ctx.save();
        ctx.translate(lx, 46 + (idx % 2 === 0 ? -2 : 2));
        ctx.rotate(rot);
        ctx.fillStyle = "rgba(18, 6, 1, 0.85)";
        ctx.fillText(ch, 4, 7);
        ctx.lineJoin = "round";
        ctx.lineWidth = 11;
        ctx.strokeStyle = "#331605";
        ctx.strokeText(ch, 0, 0);
        const bg = ctx.createLinearGradient(0, -30, 0, 28);
        bg.addColorStop(0, "#fff8e0");
        bg.addColorStop(0.55, "#f0cf88");
        bg.addColorStop(1, "#c28632");
        ctx.fillStyle = bg;
        ctx.fillText(ch, 0, 0);
        ctx.restore();
      });

      ctx.restore();
    },

    // ---------------- Hanging Wooden Signboard ("SLICE FRUIT TO BEGIN") ----------------
    drawHangingSign(ctx, cx, cy, scale, time) {
      const cfg = DojoSlice.CONFIG;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(Math.sin(time * 2.4) * 0.035 - 0.06);
      ctx.scale(scale, scale);

      // Rope nails
      ctx.strokeStyle = "#cfa972";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-48, -32);
      ctx.lineTo(-42, -52);
      ctx.moveTo(48, -32);
      ctx.lineTo(42, -52);
      ctx.stroke();

      // Scroll-style beige wooden banner
      const g = ctx.createLinearGradient(0, -34, 0, 34);
      g.addColorStop(0, "#f0dbb0");
      g.addColorStop(0.5, "#dfc082");
      g.addColorStop(1, "#b8904c");
      ctx.fillStyle = g;
      ctx.strokeStyle = "#3d1e0a";
      ctx.lineWidth = 4;
      ctx.shadowColor = "rgba(0,0,0,0.55)";
      ctx.shadowBlur = 12;
      ctx.shadowOffsetY = 6;
      ctx.beginPath();
      ctx.roundRect(-78, -32, 156, 64, 10);
      ctx.fill();
      // Fully reset shadow state so signboard text renders razor-sharp!
      ctx.shadowColor = "transparent";
      ctx.shadowBlur = 0;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;
      ctx.stroke();

      // Wood rivet dots
      ctx.fillStyle = "#593014";
      ctx.beginPath();
      ctx.arc(-62, -19, 3.5, 0, Math.PI * 2);
      ctx.arc(62, -19, 3.5, 0, Math.PI * 2);
      ctx.fill();

      // Bold signboard text
      ctx.fillStyle = "#3d1d06";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = '900 18px Impact, "Arial Black", "Trebuchet MS", sans-serif';
      ctx.fillText(cfg.SIGN_TEXT_TOP, 0, -9);
      ctx.font = '900 17px Impact, "Arial Black", "Trebuchet MS", sans-serif';
      ctx.fillText(cfg.SIGN_TEXT_BOTTOM, 0, 13);

      ctx.restore();
    },

    // ---------------- Rotating Sliceable Circular Ring Button ----------------
    drawRingButton(ctx, x, y, outerR, innerR, colorScheme, label, time, spinSpeed, hoverScale) {
      const s = hoverScale || 1;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(s, s);

      // Soft outer shadow
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.6)";
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 8;
      ctx.fillStyle = colorScheme.ringDark;
      ctx.beginPath();
      ctx.arc(0, 0, outerR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Dark wood well inside ring
      const wellG = ctx.createRadialGradient(0, -innerR * 0.25, innerR * 0.1, 0, 0, innerR);
      wellG.addColorStop(0, "rgba(22, 10, 4, 0.72)");
      wellG.addColorStop(1, "rgba(10, 4, 1, 0.94)");
      ctx.fillStyle = wellG;
      ctx.beginPath();
      ctx.arc(0, 0, innerR, 0, Math.PI * 2);
      ctx.fill();

      // Beveled colored donut ring
      ctx.save();
      const rg = ctx.createRadialGradient(-outerR * 0.25, -outerR * 0.28, innerR * 0.85, 0, 0, outerR);
      rg.addColorStop(0, colorScheme.ringLight);
      rg.addColorStop(0.55, colorScheme.ringMid);
      rg.addColorStop(1, colorScheme.ringDark);
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(0, 0, outerR, 0, Math.PI * 2);
      ctx.arc(0, 0, innerR, 0, Math.PI * 2, true);
      ctx.closePath();
      ctx.fill();

      // Crisp inner & outer borders
      ctx.strokeStyle = colorScheme.rim;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, outerR - 1.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = "rgba(0,0,0,0.55)";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, innerR + 1, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Rotating curved text around the ring (two repeating copies top & bottom, never overlapping!)
      const textR = (outerR + innerR) * 0.5;
      const fontSize = Math.max(10, Math.round((outerR - innerR) * 0.54));
      ctx.save();
      ctx.rotate(time * spinSpeed);
      ctx.font = `900 ${fontSize}px Impact, "Arial Black", "Trebuchet MS", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = colorScheme.textStroke;
      ctx.lineWidth = 2.6;
      ctx.lineJoin = "round";

      const drawArcText = (txt, centerAngle, flipped) => {
        const chars = txt.split("");
        const maxArc = Math.PI * 0.72; // keeps generous gap between the two opposite labels
        const idealStep = (fontSize * 0.68) / textR;
        const step = Math.min(0.22, idealStep, maxArc / Math.max(1, chars.length));
        const start = centerAngle - ((chars.length - 1) * step) / 2;
        chars.forEach((ch, i) => {
          const a = (start + i * step) * (flipped ? -1 : 1);
          ctx.save();
          ctx.rotate(a);
          ctx.translate(0, flipped ? textR : -textR);
          ctx.strokeText(ch, 0, 0);
          ctx.fillText(ch, 0, 0);
          ctx.restore();
        });
      };

      drawArcText(label, 0, false);
      drawArcText(label, 0, true);
      ctx.restore();

      ctx.restore();
    },

    // ---------------- Parchment Scroll Frame (Summary Screen) ----------------
    drawParchmentScroll(ctx, cx, cy, w, h) {
      ctx.save();
      ctx.translate(cx, cy);

      // Scroll body shadow
      ctx.shadowColor = "rgba(0, 0, 0, 0.65)";
      ctx.shadowBlur = 24;
      ctx.shadowOffsetY = 12;

      // Aged cream parchment canvas
      const pg = ctx.createLinearGradient(-w * 0.5, -h * 0.5, w * 0.5, h * 0.5);
      pg.addColorStop(0, "#f5ead0");
      pg.addColorStop(0.5, "#ebdab2");
      pg.addColorStop(1, "#d9be8b");
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.roundRect(-w * 0.5, -h * 0.5, w, h, 8);
      ctx.fill();
      ctx.shadowBlur = 0;

      // Inner warm border shading
      const edge = ctx.createRadialGradient(0, 0, Math.min(w, h) * 0.25, 0, 0, Math.max(w, h) * 0.64);
      edge.addColorStop(0, "rgba(255, 250, 235, 0)");
      edge.addColorStop(1, "rgba(130, 88, 36, 0.28)");
      ctx.fillStyle = edge;
      ctx.beginPath();
      ctx.roundRect(-w * 0.5, -h * 0.5, w, h, 8);
      ctx.fill();

      ctx.strokeStyle = "#5c3412";
      ctx.lineWidth = 4;
      ctx.strokeRect(-w * 0.5 + 2, -h * 0.5 + 2, w - 4, h - 4);

      // Top & bottom dark wooden dowel rollers
      const rodH = Math.max(18, h * 0.085);
      const rodW = w + 34;
      [-h * 0.5, h * 0.5 - rodH].forEach((ry) => {
        const rg = ctx.createLinearGradient(0, ry, 0, ry + rodH);
        rg.addColorStop(0, "#854c24");
        rg.addColorStop(0.35, "#572c10");
        rg.addColorStop(1, "#2b1204");
        ctx.fillStyle = rg;
        ctx.strokeStyle = "#1c0b02";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(-rodW * 0.5, ry, rodW, rodH, 7);
        ctx.fill();
        ctx.stroke();

        // Gold bevel end caps
        ctx.fillStyle = "#c79440";
        ctx.beginPath();
        ctx.roundRect(-rodW * 0.5, ry + 1, 10, rodH - 2, 4);
        ctx.roundRect(rodW * 0.5 - 10, ry + 1, 10, rodH - 2, 4);
        ctx.fill();
      });

      ctx.restore();
    },

    // ---------------- Animated River Wave Layer ----------------
    drawRiverWave(ctx, w, h, baseY, amp, freq, speed, time, fillStyle, foamColor, foamWidth) {
      const step = 18;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(-24, h + 30);
      for (let x = -24; x <= w + 24; x += step) {
        const y =
          baseY +
          Math.sin(x * freq + time * speed) * amp +
          Math.cos(x * freq * 0.55 - time * speed * 0.7) * (amp * 0.42);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w + 24, h + 30);
      ctx.closePath();
      ctx.fillStyle = fillStyle;
      ctx.fill();

      if (foamColor && foamWidth > 0) {
        ctx.beginPath();
        for (let x = -24; x <= w + 24; x += step) {
          const y =
            baseY +
            Math.sin(x * freq + time * speed) * amp +
            Math.cos(x * freq * 0.55 - time * speed * 0.7) * (amp * 0.42);
          if (x === -24) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = foamColor;
        ctx.lineWidth = foamWidth;
        ctx.lineCap = "round";
        ctx.stroke();
      }
      ctx.restore();
    },

    // ---------------- X Life Icon (cyan unmissed / crimson missed) ----------------
    drawXIcon(ctx, x, y, size, missed, scale) {
      ctx.save();
      ctx.translate(x, y);
      const s = scale || 1;
      ctx.scale(s, s);

      const arm = size * 0.44;
      const thick = size * 0.25;
      ctx.rotate(Math.PI / 4);
      ctx.lineJoin = "round";

      // Drop shadow
      ctx.save();
      ctx.translate(2, 3);
      ctx.fillStyle = "rgba(0,0,0,0.52)";
      ctx.beginPath();
      ctx.roundRect(-arm, -thick * 0.5, arm * 2, thick, 4);
      ctx.roundRect(-thick * 0.5, -arm, thick, arm * 2, 4);
      ctx.fill();
      ctx.restore();

      // Build unified X path via thick strokes for crisp outline + fill
      const strokeCross = (lw, style) => {
        ctx.strokeStyle = style;
        ctx.lineWidth = lw;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(-arm * 0.78, 0);
        ctx.lineTo(arm * 0.78, 0);
        ctx.moveTo(0, -arm * 0.78);
        ctx.lineTo(0, arm * 0.78);
        ctx.stroke();
      };

      if (missed) {
        ctx.shadowColor = "rgba(255, 38, 38, 0.7)";
        ctx.shadowBlur = 10;
        strokeCross(thick + 6, "#3b0707");
        ctx.shadowBlur = 0;
        strokeCross(thick + 2, "#ff9999");
        strokeCross(thick - 2, "#e81a1a");
      } else {
        strokeCross(thick + 6, "#0c2c4d");
        strokeCross(thick + 2, "#4ec5ff");
        strokeCross(thick - 3, "#102840");
      }

      ctx.restore();
    },
  };

  DojoSlice.Sprites = Sprites;
})(window);
