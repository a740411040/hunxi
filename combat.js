"use strict";

(() => {
  const WIDTH = 960;
  const BODY_GAP = 88;
  const GAIT_DISTANCE = 144;
  const FRAME = 1 / 60;
  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
  const inside = (x, left, right) => x + 8 >= left && x - 8 <= right;
  const actions = {
    light: { cost: 14, contact: .115, duration: .35, reach: 97, damage: 13,
      draw: 6, drive: 20, driveTime: .075, settle: .105, stop: 3 * FRAME, recoil: 7, spacing: 72 },
    heavy: { cost: 26, contact: .305, duration: .67, reach: 127, damage: 26,
      draw: 12, drive: 43, driveTime: .10, settle: .17, stop: 5 * FRAME, recoil: 15, spacing: 86 },
    roll: { cost: 21, duration: .46 },
    heal: { cost: 0, contact: .57, duration: .79 }
  };

  function strikeStep(age, spec) {
    const driveStart = spec.contact - spec.driveTime;
    const draw = clamp(age / driveStart, 0, 1);
    const drive = clamp((age - driveStart) / spec.driveTime, 0, 1);
    const settle = clamp((age - spec.contact) / spec.settle, 0, 1);
    return -spec.draw * (1 - (1 - draw) ** 2) + spec.drive * drive ** 2 + 4 * settle * (2 - settle);
  }

  class ArchiveCombat {
    constructor(stage) {
      this.stage = stage;
      this.chapter = globalThis.ArchiveChapters[stage];
      this.book = globalThis.ArchiveMoves[stage];
      this.player = { x: 284, face: 1, hp: 100, stamina: 100, flasks: 3, action: null,
        moving: false, velocity: 0, gait: 0, invuln: 0, regenDelay: 0, hurt: 0, hurtFace: 0, hurtForce: 0 };
      this.boss = { x: 694, face: -1, hp: this.chapter.hp, max: this.chapter.hp, phase: 1,
        cast: null, rest: .7, chase: 0, next: 0, hurt: 0, hurtFace: 0, hurtForce: 0, walking: false };
      this.time = 0;
      this.hitstop = 0;
      this.comboUntil = 0;
      this.lightVariant = 0;
      this.status = "active";
      this.shiftLeft = 0;
      this.hazards = [];
      this.events = [];
      this.buffer = null;
    }

    press(kind) {
      if (this.status === "active" && Object.hasOwn(actions, kind)) this.buffer = { kind, left: .19 };
    }

    takeEvents() { return this.events.splice(0); }
    emit(type, details = {}) { this.events.push({ type, ...details }); }

    beginAction(kind, direction) {
      const p = this.player;
      const spec = actions[kind];
      if (p.stamina < spec.cost || (kind === "heal" && (!p.flasks || p.hp >= 100))) return false;
      const blade = kind === "light" || kind === "heavy";
      if (blade) p.face = Math.sign(this.boss.x - p.x) || p.face;
      if (kind === "roll") p.face = direction || p.face;
      let variant = 0;
      if (kind === "light") {
        variant = this.time <= this.comboUntil ? this.lightVariant : 0;
        this.lightVariant = 1 - variant;
        this.comboUntil = this.time + spec.duration + .24;
      } else if (kind === "heavy") this.comboUntil = 0;
      p.action = { kind, age: 0, didContact: false, face: p.face, variant, contact: spec.contact, duration: spec.duration };
      if (blade) p.action.initialGap = Math.abs(this.boss.x - p.x);
      p.stamina -= spec.cost;
      if (spec.cost) p.regenDelay = kind === "heavy" ? .67 : .50;
      if (kind === "heal") p.flasks--;
      this.emit(kind, { x: p.x, face: p.face, variant, heavy: kind === "heavy" });
      return true;
    }

    movePlayer(distance, clearance = BODY_GAP) {
      const p = this.player;
      const direction = Math.sign(distance);
      const gap = (this.boss.x - p.x) * direction;
      if (clearance && gap > 0) distance = direction * Math.min(Math.abs(distance), Math.max(0, gap - clearance));
      p.x = clamp(p.x + distance, 28, WIDTH - 28);
    }

    stepBlade(act, spec, previousAge) {
      const p = this.player, b = this.boss;
      if (!act.didContact && act.initialGap < spec.spacing) {
        const progress = Math.min(1, act.age / act.contact);
        const easing = progress ** 2 * (3 - 2 * progress);
        const spacing = act.initialGap + (spec.spacing - act.initialGap) * easing;
        const gap = (b.x - p.x) * act.face;
        if (gap >= 0 && gap < spacing) {
          const previousX = p.x;
          this.movePlayer(-act.face * (spacing - gap));
          const missing = spacing - gap - Math.abs(p.x - previousX);
          if (missing > 0) {
            // At the arena wall, let the boss yield inward without moving its telegraph.
            const previousBossX = b.x;
            b.x = clamp(b.x + act.face * missing, 36, WIDTH - 36);
            if (b.cast?.dash) b.cast.dash.offset += b.x - previousBossX;
          }
        }
      }
      this.movePlayer(act.face * (strikeStep(act.age, spec) - strikeStep(previousAge, spec)), spec.spacing);
    }

    stepGait(previousX) {
      const p = this.player;
      const stride = Math.abs(p.x - previousX) / GAIT_DISTANCE;
      const end = p.gait + stride;
      for (let plant = (Math.floor(p.gait * 2) + 1) * .5; plant <= end; plant += .5) {
        const x = previousX + p.face * (plant - p.gait) * GAIT_DISTANCE;
        this.emit("footstep", { x, face: p.face, leg: plant % 1 === .5 ? 1 : 0 });
      }
      p.gait = end % 1;
    }

    stepPlayer(dt, direction) {
      const p = this.player;
      p.invuln = Math.max(0, p.invuln - dt);
      p.hurt = Math.max(0, p.hurt - dt);
      p.regenDelay = Math.max(0, p.regenDelay - dt);
      if (!p.regenDelay) p.stamina = Math.min(100, p.stamina + 29 * dt);
      if (this.buffer) {
        const rollCancel = this.buffer.kind === "roll" && p.action?.kind === "light" && p.action.age > .23;
        if ((!p.action || rollCancel) && p.hurt <= .1) {
          this.beginAction(this.buffer.kind, direction);
          this.buffer = null;
        } else if ((this.buffer.left -= dt) <= 0) this.buffer = null;
      }
      p.moving = false;
      const previousX = p.x;
      const act = p.action;
      if (!act) {
        if (direction) {
          p.face = direction;
          this.movePlayer(direction * 235 * dt);
          p.moving = p.x !== previousX;
          if (p.moving) this.stepGait(previousX);
        }
      } else {
        const spec = actions[act.kind];
        const previousAge = act.age;
        act.age += dt;
        if (act.kind === "roll") {
          if (act.age < .36) this.movePlayer(act.face * 420 * dt, 0);
        } else {
          const blade = act.kind === "light" || act.kind === "heavy";
          if (blade) this.stepBlade(act, spec, previousAge);
          if (!act.didContact && act.age >= act.contact) {
            act.didContact = true;
            if (blade) this.strike(spec, act);
            else {
              p.hp = Math.min(100, p.hp + 43);
              this.emit("restored", { x: p.x });
            }
          }
        }
        if (act.age >= act.duration) p.action = null;
      }
      p.velocity = dt ? (p.x - previousX) / dt : 0;
    }

    strike(spec, act) {
      const b = this.boss;
      const originX = this.player.x;
      const gap = (b.x - originX) * act.face;
      const edge = b.phase === 2 ? 26 : 16;
      const connects = gap >= -23 && gap <= spec.reach + edge;
      const hp = Math.max(b.phase === 1 ? b.max / 2 : 0, b.hp - spec.damage);
      const contact = { originX, face: act.face, heavy: act.kind === "heavy", variant: act.variant,
        x: connects ? b.x - act.face * Math.min(edge, Math.max(0, gap)) : originX + act.face * spec.reach,
        victimX: connects ? b.x : null, damage: connects ? b.hp - hp : 0 };
      this.emit("swing", contact);
      if (!connects) return;
      b.hp = hp;
      b.hurt = .18;
      b.hurtFace = act.face;
      b.hurtForce = spec.recoil;
      this.hitstop = spec.stop;
      this.emit("bossHit", contact);
      if (b.phase === 1 && b.hp <= b.max / 2) {
        b.phase = 2;
        b.next = 0;
        b.rest = .48;
        b.chase = 0;
        b.walking = false;
        b.cast = null;
        this.hazards.length = 0;
        this.buffer = null;
        this.comboUntil = 0;
        this.player.moving = false;
        this.status = "shifting";
        this.shiftLeft = 2.05;
        this.emit("phase", { x: b.x });
      } else if (b.hp === 0) {
        this.status = "cleared";
        this.hazards.length = 0;
        this.buffer = null;
        b.cast = null;
        this.emit("clear", { x: b.x });
      }
    }

    hitPlayer(damage, direction) {
      const p = this.player;
      const roll = p.action?.kind === "roll" && p.action.age >= .045 && p.action.age <= .325;
      if (p.invuln > 0 || roll || this.status !== "active") return;
      const previousHp = p.hp;
      const heavy = damage >= 15;
      p.hp = Math.max(0, p.hp - damage);
      p.invuln = .44;
      p.hurt = .26;
      p.hurtFace = direction;
      p.hurtForce = heavy ? 11 : 7;
      p.action = null;
      p.moving = false;
      p.velocity = 0;
      this.comboUntil = 0;
      const victimX = p.x;
      p.x = clamp(p.x + direction * 13, 28, WIDTH - 28);
      this.hitstop = 3 * FRAME;
      this.emit("playerHit", { x: victimX - direction * 15, victimX, face: direction,
        heavy, variant: 0, damage: previousHp - p.hp });
      if (!p.hp) {
        this.status = "defeated";
        this.buffer = null;
        this.emit("death", { x: p.x });
      }
    }

    startCast(move) {
      const b = this.boss;
      const lock = this.player.x;
      b.face = Math.sign(lock - b.x) || b.face;
      b.walking = false;
      b.chase = 0;
      b.cast = { move, age: 0, origin: b.x, face: b.face, target: lock,
        plans: move.hits.map((hit, i) => ({
          hit, onset: move.windup + hit.at, done: false, x: lock,
          lockAt: this.stage === 3 && b.phase === 2 && hit.kind === "mark" && i > 0 ? hit.at : 0,
          locked: !(this.stage === 3 && b.phase === 2 && hit.kind === "mark" && i > 0)
        })) };
      this.emit("windup", { x: b.x, name: move.name });
    }

    ranges(cast, plan) {
      const { kind, width, offset = 0 } = plan.hit;
      const half = width / 2;
      if (kind === "sweep" || kind === "lunge") {
        const from = cast.origin - cast.face * 15;
        const to = cast.origin + cast.face * width;
        return [[Math.min(from, to), Math.max(from, to)]];
      }
      if (kind === "gap") {
        const towardsMiddle = plan.x <= WIDTH / 2 ? 1 : -1;
        const safe = clamp(plan.x + towardsMiddle * offset, 28 + half, WIDTH - 28 - half);
        return [[0, safe - half], [safe + half, WIDTH]];
      }
      if (kind === "wave") {
        const x = cast.origin + cast.face * 32;
        return [[x - half, x + half]];
      }
      const x = (kind === "mirror" ? WIDTH - plan.x : plan.x) + offset;
      return [[x - half, x + half]];
    }

    release(cast, plan) {
      const hit = plan.hit;
      const ranges = this.ranges(cast, plan);
      const x = cast.origin + cast.face * 32;
      this.hazards.push({ kind: hit.kind, x, face: cast.face, speed: hit.speed || 0, width: hit.width,
        damage: hit.damage, ranges, age: 0, span: hit.kind === "wave" ? 4.2 : .17 });
      if (hit.kind === "lunge") {
        cast.dash = { from: this.boss.x, to: clamp(cast.origin + cast.face * (hit.width - 35), 42, WIDTH - 42),
          age: 0, offset: 0 };
      }
      this.emit("release", { x: hit.kind === "wave" ? x : (ranges[0][0] + ranges[0][1]) / 2, kind: hit.kind });
    }

    stepBoss(dt) {
      const b = this.boss;
      const p = this.player;
      b.hurt = Math.max(0, b.hurt - dt);
      const cast = b.cast;
      if (cast) {
        cast.age += dt;
        for (const plan of cast.plans) {
          if (!plan.locked && cast.age >= plan.lockAt) { plan.x = p.x; plan.locked = true; }
          if (!plan.done && cast.age >= plan.onset) { plan.done = true; this.release(cast, plan); }
        }
        if (cast.dash) {
          cast.dash.age += dt;
          const t = Math.min(1, cast.dash.age / .17);
          b.x = clamp(cast.dash.from + (cast.dash.to - cast.dash.from) * (1 - (1 - t) ** 2) + cast.dash.offset,
            36, WIDTH - 36);
        }
        if (cast.age > cast.plans[cast.plans.length - 1].onset + .20) {
          b.rest = cast.move.rest;
          b.cast = null;
        }
        return;
      }
      b.face = Math.sign(p.x - b.x) || b.face;
      b.walking = false;
      if (b.rest > 0) { b.rest -= dt; return; }
      const list = this.book[b.phase - 1];
      let move = list[b.next % list.length];
      const dist = Math.abs(p.x - b.x);
      const first = move.hits[0];
      const melee = first.kind === "sweep" || first.kind === "lunge";
      if (dist > (melee ? first.width * .83 : 205) && b.chase < (melee ? 2.65 : .72)) {
        b.x = clamp(b.x + b.face * this.chapter.pace * dt, 36, WIDTH - 36);
        b.walking = true;
        b.chase += dt;
        return;
      }
      if (melee && dist > first.width + 26) { b.next++; move = list[b.next % list.length]; }
      b.next++;
      this.startCast(move);
    }

    stepHazards(dt) {
      for (const h of this.hazards) {
        h.age += dt;
        if (h.kind === "wave") {
          h.x += h.face * h.speed * dt;
          h.ranges = [[h.x - h.width / 2, h.x + h.width / 2]];
        }
      }
      for (const h of this.hazards) {
        if (!h.spent && h.ranges.some(([left, right]) => inside(this.player.x, left, right))) {
          const before = this.player.hp;
          this.hitPlayer(h.damage, h.face);
          if (this.player.hp < before) {
            h.spent = true;
            break;
          }
        }
      }
      this.hazards = this.hazards.filter(h => h.age < h.span && (h.kind !== "wave" || (h.x > -45 && h.x < WIDTH + 45)));
    }

    stepRecovery(dt) {
      const p = this.player;
      p.velocity = 0;
      p.hurt = Math.max(0, p.hurt - dt);
      this.boss.hurt = Math.max(0, this.boss.hurt - dt);
      const act = p.action;
      if (act?.didContact) {
        act.age += dt;
        if (act.age >= act.duration) p.action = null;
      }
    }

    step(dt, direction = 0) {
      if (this.hitstop > 0) {
        this.hitstop = this.hitstop <= dt + Number.EPSILON ? 0 : this.hitstop - dt;
        return;
      }
      if (this.status !== "active") {
        this.stepRecovery(dt);
        if (this.status === "shifting") {
          this.time += dt;
          this.shiftLeft -= dt;
          if (this.shiftLeft <= 0) this.status = "active";
        }
        return;
      }
      this.time += dt;
      this.stepPlayer(dt, Math.sign(direction));
      if (this.hitstop || this.status !== "active") return;
      this.stepBoss(dt);
      this.stepHazards(dt);
    }
  }
  globalThis.ArchiveCombat = ArchiveCombat;
})();
