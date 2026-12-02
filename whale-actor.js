"use strict";

(() => {
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const radians = Math.PI / 180;
  // Knots are relative to the combat contact frame: -1 is windup, 0 contact, 1 recovery.
  const cuts = {
    down: { poses: [[-1, 0], [-.52, 1], [0, 2], [.34, 3]], angles: [[-1, -53], [-.5, -132], [-.24, -110], [0, -12], [.22, 46], [.60, 64], [1, -26]] },
    up: { poses: [[-1, 4], [-.44, 5], [0, 6], [.38, 7]], angles: [[-1, 59], [-.48, 101], [-.22, 62], [0, -12], [.28, -65], [.56, -88], [1, -34]] },
    heavy: { poses: [[-1, 8], [-.78, 9], [-.46, 10], [0, 11], [.30, 12], [.75, 13]], angles: [[-1, -37], [-.73, -109], [-.40, -149], [-.18, -146], [0, -5], [.22, 52], [.53, 73], [1, -33]] }
  };
  function atKnot(keys, time, interpolate) {
    for (let i = 1; i < keys.length; i++) {
      if (time < keys[i][0]) {
        if (!interpolate) return keys[i - 1][1];
        let t = clamp((time - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0]), 0, 1);
        t = t * t * (3 - 2 * t);
        return keys[i - 1][1] + (keys[i][1] - keys[i - 1][1]) * t;
      }
    }
    return keys[keys.length - 1][1];
  }
  function curvedEdge(c, points, inner = false) {
    const path = inner ? points.slice().reverse() : points;
    const x = inner ? "ix" : "x", y = inner ? "iy" : "y";
    if (inner) c.lineTo(path[0][x], path[0][y]); else c.moveTo(path[0][x], path[0][y]);
    for (let i = 1; i < path.length - 1; i++) {
      const p = path[i], next = path[i + 1];
      c.quadraticCurveTo(p[x], p[y], (p[x] + next[x]) / 2, (p[y] + next[y]) / 2);
    }
    c.lineTo(path[path.length - 1][x], path[path.length - 1][y]);
  }
  const idleCycle = [[.32,0],[.59,1],[.625,2],[.80,3],[1,0]];
  const rollKeys = [[0,0],[.13,1],[.30,2],[.49,3],[.68,4],[.85,5]];
  const rollAngles = [-.55, -2.6, 2.7, 2.2, -.32, -.58];

  class WhaleActor {
    constructor() { this.reset(); }
    reset() { this.lastImpact = null; this.lastAction = null; }
    cut(action, age) {
      const timing = age < action.contact ? age / action.contact - 1 : (age - action.contact) / (action.duration - action.contact);
      const sheet = action.kind === "heavy" ? cuts.heavy : action.variant ? cuts.up : cuts.down;
      return { atlas: "strike", index: atKnot(sheet.poses, timing, false), angle: atKnot(sheet.angles, timing, true) * radians };
    }
    weapon(pose) {
      const data = WhaleFrames[pose.atlas][pose.index];
      const x = data[0], y = data[1];
      const length = WhaleFrames.bladeLength;
      const dx = Math.cos(pose.angle), dy = Math.sin(pose.angle);
      return { x, y, tipX: x + length * dx + 6.5 * dy, tipY: y + length * dy - 6.5 * dx };
    }
    hit(e, sim, floor) {
      const action = sim.player.action || this.lastAction;
      if (!action || (action.kind !== "light" && action.kind !== "heavy")) return { x: e.x, y: floor - 74 };
      // At low render frame rates the phase-change tick can clear the live action.
      const cut = { ...action, kind: e.heavy ? "heavy" : "light", variant: e.variant, face: e.face };
      const pose = this.cut(cut, cut.contact);
      this.lastImpact = { action: cut, face: e.face };
      const blade = this.weapon(pose);
      const localX = (e.x - e.originX) * e.face;
      const along = clamp((localX - blade.x) / (blade.tipX - blade.x), 0, 1);
      return { x: e.originX + e.face * (blade.x + (blade.tipX - blade.x) * along),
        y: floor + blade.y + (blade.tipY - blade.y) * along };
    }
    state(sim) {
      const p = sim.player;
      let a = p.action;
      if (!a && sim.hitstop > 0 && this.lastImpact && !p.hurt) {
        a = { ...this.lastImpact.action, age: this.lastImpact.action.contact };
      }
      if (a?.kind === "light" || a?.kind === "heavy") {
        this.lastAction = a;
        if (sim.hitstop > 0 && a.didContact && this.lastImpact) a = { ...a, age: a.contact };
        return { ...this.cut(a, a.age), attack: a };
      }
      if (p.hurt > 0 || sim.status === "defeated")
        return { atlas: "run", index: sim.status === "defeated" || p.hurt > .13 ? 6 : 7, angle: -1.22 };
      if (a?.kind === "roll") {
        const i = atKnot(rollKeys, a.age / a.duration, false);
        return { atlas: "strike", index: 14 + i, angle: rollAngles[i], tucked: i > 0 && i < 5 };
      }
      if (a?.kind === "heal") return { atlas: "run", index: a.age > .20 && a.age < .66 ? 5 : 4, sheathed: true, angle: -.8 };
      if (p.moving) {
        const i = Math.floor(p.gait * 8) % 8;
        return { atlas: "run", index: 8 + i, angle: (-46 + Math.sin(p.gait * Math.PI * 2) * 11) * radians };
      }
      const cycle = (sim.time % 2.8) / 2.8;
      const index = idleCycle.find(([end]) => cycle < end)[1];
      return { atlas: "run", index, angle: (-32 + 2 * Math.sin(sim.time * 2.2)) * radians };
    }
    body(c, images, pose) {
      const meta = WhaleFrames, im = images.get("deepseek-" + pose.atlas);
      const sx = (pose.index % meta.cols) * meta.w, sy = Math.floor(pose.index / meta.cols) * meta.h;
      c.drawImage(im, sx, sy, meta.w, meta.h, -meta.ox * meta.scale, -meta.oy * meta.scale, meta.w * meta.scale, meta.h * meta.scale);
    }
    sword(c, pose) {
      const b = this.weapon(pose), length = WhaleFrames.bladeLength;
      c.save(); c.translate(b.x, b.y); c.rotate(pose.angle);
      const steel = c.createLinearGradient(0, -4, 0, 3.5);
      steel.addColorStop(0, "#f9ffff"); steel.addColorStop(.34, "#b2d9e5"); steel.addColorStop(.52, "#63899e"); steel.addColorStop(1, "#d8edf0");
      c.fillStyle = steel; c.strokeStyle = "#344755"; c.lineWidth = .85;
      c.beginPath(); c.moveTo(3, -3.6); c.lineTo(length * .71, -3.0); c.quadraticCurveTo(length * .91, -3.9, length, -6.5);
      c.quadraticCurveTo(length * .91, .5, length * .68, 1.5); c.lineTo(9, 3.2); c.lineTo(3, 2.8); c.closePath(); c.fill(); c.stroke();
      c.strokeStyle = "#effcff"; c.lineWidth = .8; c.beginPath(); c.moveTo(7, -2.2); c.lineTo(length * .73, -2.5); c.lineTo(length - 2, -5.7); c.stroke();
      c.fillStyle = "#27394e"; c.fillRect(-9, -1.8, 13, 3.6);
      c.fillStyle = "#bc965b"; c.fillRect(-9.6, -2.2, 2.8, 4.4);
      c.beginPath(); c.moveTo(1,-1); c.quadraticCurveTo(-1,-5,-5,-7); c.quadraticCurveTo(3,-7,5,-2); c.lineTo(5,2);
      c.quadraticCurveTo(3,5,0,6); c.lineTo(1,1); c.closePath(); c.fill();
      c.fillStyle = "#98d4e1"; c.fillRect(2,-1,2,2); c.restore();
    }
    trail(c, action, reduced) {
      const age = action.age, heavy = action.kind === "heavy";
      const start = Math.max(action.contact - (heavy ? .082 : .060), age - (heavy ? .085 : .060));
      const end = Math.min(age, action.contact + (heavy ? .13 : .074));
      if (end - start < .005) return;
      const fade = clamp(1 - Math.max(0, age - end) / .075, 0, 1);
      if (!fade) return;
      const points = [];
      for (let i = 0; i <= 12; i++) {
        const f = i / 12, b = this.weapon(this.cut(action, start + (end - start) * f));
        const inner = 1 - (heavy ? .38 : .23) * Math.sin(Math.PI * f * .87);
        points.push({ x: b.tipX, y: b.tipY, ix: b.x + (b.tipX - b.x) * inner, iy: b.y + (b.tipY - b.y) * inner });
      }
      const last = points[points.length - 1], grad = c.createLinearGradient(points[0].x, points[0].y, last.x + .01, last.y);
      grad.addColorStop(0, "#85c7df00"); grad.addColorStop(.38, "#84c9dd32"); grad.addColorStop(.82, heavy ? "#b9edff9e" : "#d6fbff91"); grad.addColorStop(1, "#eafaff58");
      c.save(); c.globalAlpha = fade * (reduced ? .56 : 1); c.fillStyle = grad; c.beginPath();
      curvedEdge(c, points); curvedEdge(c, points, true);
      c.closePath(); c.fill(); c.strokeStyle = grad; c.lineWidth = heavy ? 2.1 : 1.2; c.lineJoin = "round";
      c.beginPath(); curvedEdge(c, points); c.stroke();
      c.restore();
    }
    draw(c, images, sim, floor, reduced) {
      const pose = this.state(sim), p = sim.player;
      const face = pose.attack?.face || p.face;
      const recoil = p.hurt > 0 ? p.hurtForce * (p.hurt / .26) * .35 * p.hurtFace : 0;
      c.save(); c.translate(p.x + recoil, floor); c.scale(face, 1);
      if (sim.status === "defeated") {
        const sink = 1 - p.hurt / .26;
        c.translate(0, 10 * sink); c.rotate(-.13 * sink);
      }
      if (pose.tucked && !reduced && p.velocity) {
        const previous = atKnot(rollKeys, (p.action.age - .052) / p.action.duration, false);
        c.save(); c.globalAlpha = .13; c.translate(-p.velocity * face * .052, 0);
        this.body(c, images, { atlas: "strike", index: 14 + previous }); c.restore();
      }
      if (pose.attack) this.trail(c, pose.attack, reduced);
      const behind = pose.tucked || (pose.attack && pose.angle < -1.66);
      if (!pose.sheathed && behind) this.sword(c, pose);
      this.body(c, images, pose);
      if (!pose.sheathed && !behind) {
        this.sword(c, pose);
        const b = this.weapon(pose);
        c.save(); c.beginPath(); c.arc(b.x, b.y, 2.9, 0, Math.PI * 2); c.clip(); this.body(c, images, pose); c.restore();
      }
      c.restore();
    }
  }
  globalThis.WhaleActor = WhaleActor;
})();
