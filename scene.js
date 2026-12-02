"use strict";

(() => {
  const floorY = [434, 434, 416, 416];
  const bossSize = [[158, 192], [173, 202], [166, 181], [180, 212]];
  const bossAnchor = [[.41, .43], [.52, .51], [.43, .46], [.4, .43]];
  const TAU = Math.PI * 2;
  const visibleForm = sim => sim.status === "shifting" && sim.hitstop > 0 ? 1 : sim.boss.phase;

  class ArchiveScene {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.images = new Map();
      this.requests = new Map();
      this.reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
      this.hero = new WhaleActor();
      this.impact = new ArchiveImpact(this.reduced);
      this.flashMasks = new Map();
    }
    load(key) {
      if (this.requests.has(key)) return this.requests.get(key);
      const request = new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => { this.images.set(key, image); resolve(image); };
        image.onerror = () => { this.requests.delete(key); reject(new Error("无法读取 " + key)); };
        image.src = archiveArt(key);
      });
      this.requests.set(key, request);
      return request;
    }
    preload(chapter) {
      return Promise.all([chapter.id + "-arena", chapter.id + "-1", chapter.id + "-2",
        "deepseek-run", "deepseek-strike"].map(key => this.load(key)));
    }
    reset() { this.hero.reset(); this.impact.reset(); }
    resize() {
      const box = this.canvas.getBoundingClientRect();
      if (!box.width || !box.height) return;
      const ratio = Math.min(1.8, window.devicePixelRatio || 1);
      this.canvas.width = Math.max(1, Math.round(box.width * ratio));
      this.canvas.height = Math.max(1, Math.round(box.height * ratio));
      this.cameraWidth = 0;
    }
    event(e, sim) {
      if (e.type === "light" || e.type === "heavy") this.hero.lastAction = sim.player.action;
      this.impact.event(e, sim, floorY[sim.stage], this.hero, bossSize[sim.stage][visibleForm(sim) - 1]);
    }
    floorMist(sim, y) {
      const c = this.ctx;
      c.save();
      c.fillStyle = sim.chapter.accent;
      for (let i = 0; i < (this.reduced ? 8 : 28); i++) {
        const t = this.reduced ? 0 : sim.time;
        const x = (i * 67.3 + Math.sin(i * 5.3 + t * .3) * 9 + 960) % 960;
        const py = y - 8 - ((i * 31.7 + t * (3 + i % 4)) % 170);
        c.globalAlpha = .18 + (1 + Math.sin(i + t * .8)) * .14;
        c.fillRect(x, py, i % 5 === 0 ? 1.7 : 1, i % 5 === 0 ? 1.7 : 1);
      }
      c.restore();
    }
    paintZone(left, right, floor, strength, live, color) {
      const c = this.ctx;
      const height = live ? 45 : 31;
      const grad = c.createLinearGradient(0, floor - height, 0, floor);
      grad.addColorStop(0, color + "00");
      grad.addColorStop(1, color + (live ? "85" : "48"));
      c.fillStyle = grad;
      c.fillRect(left, floor - height, right - left, height);
      c.globalAlpha = strength;
      c.strokeStyle = color;
      c.lineWidth = live ? 3 : 1.5;
      c.beginPath();
      c.moveTo(left, floor - 9); c.lineTo(left, floor + 1); c.lineTo(right, floor + 1); c.lineTo(right, floor - 9);
      c.stroke();
      if (!live) {
        c.globalAlpha = strength * .55;
        c.lineWidth = 1;
        c.beginPath();
        for (let x = left + 3; x < right - 8; x += 19) {
          c.moveTo(x, floor); c.lineTo(x + 6, floor - 5);
        }
        c.stroke();
      }
      c.globalAlpha = 1;
    }
    warnings(sim, floor) {
      const cast = sim.boss.cast;
      if (!cast) return;
      const c = this.ctx;
      c.save();
      const seen = new Set();
      for (const plan of cast.plans) {
        if (!plan.locked || plan.done) continue;
        const ranges = sim.ranges(cast, plan);
        const key = ranges.flat().map(Math.round).join("/");
        if (seen.has(key)) continue;
        seen.add(key);
        const k = plan.hit.kind;
        const gold = "#f0b977";
        const pulse = this.reduced ? .85 : .68 + .29 * Math.sin(cast.age * 15) ** 2;
        if (k === "wave") {
          c.strokeStyle = gold; c.lineWidth = 1.7; c.globalAlpha = pulse;
          c.beginPath();
          for (let i = 0; i < 6; i++) {
            const x = cast.origin + cast.face * (35 + 25 * i);
            c.moveTo(x, floor - 13); c.lineTo(x + cast.face * 6, floor - 9); c.lineTo(x, floor - 5);
          }
          c.stroke(); c.globalAlpha = 1;
        } else {
          for (const r of ranges) this.paintZone(r[0], r[1], floor, pulse, false, gold);
          if (k === "gap") {
            const from = ranges[0][1], to = ranges[1][0];
            c.strokeStyle = "#b7e6cb"; c.lineWidth = 2.6;
            c.beginPath(); c.moveTo(from + 3, floor - 4); c.lineTo(to - 3, floor - 4); c.stroke();
          }
        }
      }
      c.restore();
    }
    hazards(sim, floor) {
      const c = this.ctx;
      c.save();
      for (const h of sim.hazards) {
        if (h.kind === "wave") {
          this.impact.wave(c, h, sim, floor);
        } else {
          for (const range of h.ranges) {
            this.paintZone(range[0], range[1], floor, .9, true, sim.chapter.accent);
            this.impact.area(c, h, range, sim, floor);
          }
        }
      }
      c.restore();
    }
    shadow(x, y, width) {
      const c = this.ctx;
      c.fillStyle = "#17171350"; c.beginPath(); c.ellipse(x, y + 1, width, 4.3, 0, 0, TAU); c.fill();
      c.fillStyle = "#16151270"; c.beginPath(); c.ellipse(x, y, width * .65, 2.5, 0, 0, TAU); c.fill();
    }
    flashMask(key, image) {
      if (this.flashMasks.has(key)) return this.flashMasks.get(key);
      const mask = document.createElement("canvas");
      mask.width = image.width; mask.height = image.height;
      const m = mask.getContext("2d");
      m.drawImage(image, 0, 0);
      m.globalCompositeOperation = "source-atop";
      m.fillStyle = "#fff0cf"; m.fillRect(0, 0, mask.width, mask.height);
      this.flashMasks.set(key, mask);
      return mask;
    }
    boss(sim, floor) {
      const c = this.ctx, b = sim.boss, t = this.reduced ? 0 : sim.time;
      const form = visibleForm(sim);
      const key = sim.chapter.id + "-" + form, im = this.images.get(key);
      if (!im) return;
      const cast = b.cast;
      const prep = cast ? Math.min(1, cast.age / cast.move.windup) : 0;
      const release = cast ? Math.max(0, cast.age - cast.move.windup) : 0;
      const h = bossSize[sim.stage][form - 1], w = h * im.width / im.height;
      const left = -w * bossAnchor[sim.stage][form - 1];
      const float = sim.stage >= 2 && form === 2 ? 3 + 2.6 * Math.sin(t * 2) : 0;
      const gait = b.walking ? Math.sin(t * 10) : 0;
      const motion = this.reduced ? .5 : 1;
      const pull = cast && !release ? -9 * prep * prep : 0;
      const thrust = release ? 11 * Math.sin(Math.min(1, release / .31) * Math.PI) ** .75 : 0;
      const hitAge = .18 - b.hurt;
      const recoil = b.hurt > 0 ? b.hurtForce * (b.hurt / .18) * Math.cos(hitAge * 25) : 0;
      const upper = (pull + thrust + gait * 2.6 + Math.sin(t * 2.2) * 1.1) * b.face + recoil * 1.38 * b.hurtFace;
      const flash = b.hurt > .112 ? ((b.hurt - .112) / .068) * (this.reduced ? .24 : .40) : 0;
      const mask = flash ? this.flashMask(key, im) : null;
      const flip = -b.face;
      const shift = t => (upper * (1 - t) ** 1.22 + gait * Math.sin(t * Math.PI) * 2) * flip * motion;
      c.save(); c.translate(b.x, floor - float - Math.abs(gait) * 1.1);
      c.scale(flip, 1 - Math.max(0, recoil) * .0019 * motion);
      // Neighbouring affine strips share both boundary points, keeping the feet on the ground.
      const bands = 12;
      for (let i = 0; i < bands; i++) {
        const from = i / bands, to = (i + 1) / bands, y = (from - 1) * h, height = h / bands;
        const a = shift(from), slope = (shift(to) - a) / height;
        c.save(); c.transform(1, 0, slope, 1, a - slope * y, 0);
        const sourceY = im.height * from;
        const overlap = i + 1 === bands ? 0 : Math.min(1, im.height / h * .4);
        const args = [0, sourceY, im.width, im.height / bands + overlap, left, y, w, height + overlap * h / im.height];
        c.drawImage(im, ...args);
        if (mask) { c.globalAlpha = flash; c.drawImage(mask, ...args); }
        c.restore();
      }
      c.restore();
      if (cast && cast.age < cast.move.windup) {
        const x = b.x + b.face * (20 + pull * .5), y = floor - h * .62;
        const radius = 5 + (1 - prep) * 13;
        c.save(); c.translate(x, y); c.rotate(prep * .8); c.strokeStyle = "#ffe4b0";
        c.globalAlpha = .5 + .4 * prep; c.lineWidth = 1.1; c.beginPath();
        for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; c.moveTo(Math.cos(a) * radius, Math.sin(a) * radius); c.arc(0, 0, radius, a, a + .75); }
        c.stroke(); c.fillStyle = "#fff1be"; c.fillRect(-1.5, -1.5, 3, 3); c.restore();
      }
    }
    paint(sim, dt = 0) {
      const c = this.ctx;
      const floor = floorY[sim.stage];
      const bg = this.images.get(sim.chapter.id + "-arena");
      if (!bg) return;
      const cw = this.canvas.width, ch = this.canvas.height;
      if (cw / ch < 1.60) {
        // Keep both fighters in frame on a tall screen. The collision world stays 960 units wide.
        const separation = Math.abs(sim.player.x - sim.boss.x);
        const target = Math.min(960, Math.max(470, separation + 188));
        this.cameraWidth = this.cameraWidth && dt ? this.cameraWidth + (target - this.cameraWidth) * Math.min(1, dt * 7) : target;
        const width = Math.max(this.cameraWidth, Math.min(960, separation + 104));
        const center = Math.max(width / 2, Math.min(960 - width / 2, (sim.player.x + sim.boss.x) / 2));
        const scale = cw / width, height = ch / scale;
        const top = height > 540 ? (540 - height) / 2 : Math.max(0, Math.min(540 - height, floor - height * .78));
        c.setTransform(scale, 0, 0, scale, -(center - width / 2) * scale, -top * scale);
        if (height > 540) {
          c.drawImage(bg, 0, 0, bg.width, 2, 0, top - 1, 960, -top + 2);
          c.drawImage(bg, 0, bg.height - 2, bg.width, 2, 0, 539, 960, -top + 2);
        }
      } else c.setTransform(cw / 960, 0, 0, ch / 540, 0, 0);
      c.save();
      this.impact.camera(c);
      c.drawImage(bg, -5, -3, 970, 546);
      this.floorMist(sim, floor);
      this.warnings(sim, floor);
      this.shadow(sim.boss.x, floor, sim.boss.phase === 1 ? 35 : 50);
      this.shadow(sim.player.x, floor, 30);
      this.boss(sim, floor);
      this.hero.draw(c, this.images, sim, floor, this.reduced);
      this.hazards(sim, floor);
      this.impact.draw(c, dt, sim.hitstop > 0);
      c.restore();
    }
  }
  globalThis.ArchiveScene = ArchiveScene;
})();
