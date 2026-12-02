"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
require("../chapters.js");
require("../moves.js");
require("../combat.js");

const dt = 1 / 60;

// The pilot uses the same movement axis and action buffer as keyboard and touch.
// It waits for both telegraphs in each form before finishing the duel.
function playDuel(stage) {
  const sim = new ArchiveCombat(stage);
  const used = [new Set(), new Set()];
  const attacks = new Set();
  let shifts = 0, victories = 0, lastEvade = -10;
  for (let frame = 0; frame < 60 * 100 && !["defeated", "cleared"].includes(sim.status); frame++) {
    const p = sim.player, b = sim.boss, cast = b.cast;
    const towards = Math.sign(b.x - p.x) || 1;
    const distance = Math.abs(b.x - p.x);
    let direction = distance > 66 ? towards : 0;
    const danger = cast?.plans.some(plan => plan.locked && !plan.done && plan.onset - cast.age < .12 &&
      sim.ranges(cast, plan).some(([left, right]) => p.x >= left - 8 && p.x <= right + 8));
    if (danger && sim.time - lastEvade > .9 && !p.action && p.stamina > 22) {
      direction = towards; sim.press("roll"); lastEvade = sim.time;
    } else if (p.hp <= 65 && p.flasks && !cast && !p.action) {
      sim.press("heal");
    } else if (used[b.phase - 1].size === 2 && distance < 100 && !p.action) {
      sim.press(p.stamina >= 45 && !cast ? "heavy" : "light");
    }
    sim.step(dt, direction);
    for (const event of sim.takeEvents()) {
      if (event.type === "release") used[b.phase - 1].add(b.cast.move.name);
      if (event.type === "light" || event.type === "heavy" || event.type === "roll" || event.type === "restored") attacks.add(event.type);
      if (event.type === "phase") {
        shifts++;
        assert.equal(b.hp, b.max / 2);
        assert.equal(b.cast, null);
        assert.equal(sim.hazards.length, 0);
      }
      if (event.type === "clear") victories++;
    }
    assert.ok(p.stamina >= 0 && p.stamina <= 100);
  }
  assert.equal(sim.status, "cleared", sim.chapter.name + " final state");
  assert.equal(shifts, 1);
  assert.equal(victories, 1);
  assert.deepEqual(used.map(s => s.size), [2, 2]);
  assert.ok(attacks.has("light") && attacks.has("heavy") && attacks.has("roll"));
  return { name: sim.chapter.name, seconds: sim.time.toFixed(1), hp: sim.player.hp, moves: used.flatMap(s => [...s]).join("、") };
}

test("四场实战按顺序清关，八种形态实际释放各自的两种招式", t => {
  const results = ArchiveChapters.map((_, i) => playDuel(i));
  assert.deepEqual(results.map(r => r.name), ["豆包", "Claude", "Gemini", "GPT"]);
  for (const result of results) t.diagnostic(result.name + " · " + result.seconds + "s · HP " + result.hp + " · " + result.moves);
});

test("战败后同关重建，无敌时间、招式、恢复次数和形态复位", () => {
  const first = new ArchiveCombat(0);
  for (let i = 0; i < 60 * 100 && first.status === "active"; i++) first.step(dt);
  assert.equal(first.status, "defeated");
  const retry = new ArchiveCombat(first.stage);
  assert.deepEqual([retry.player.hp, retry.player.stamina, retry.player.flasks, retry.player.invuln], [100, 100, 3, 0]);
  assert.deepEqual([retry.status, retry.boss.hp, retry.boss.phase, retry.boss.cast, retry.hazards.length], ["active", retry.chapter.hp, 1, null, 0]);
});

test("轻斩交替，重斩断链，只有命中会冻结战斗并报告实际伤害", () => {
  const sim = new ArchiveCombat(3);
  const p = sim.player, b = sim.boss;
  b.rest = 100;
  p.x = b.x - 66;
  const frame = () => {
    sim.step(dt);
    return sim.takeEvents();
  };
  const swing = (kind, variant) => {
    sim.press(kind);
    for (let i = 0; i < 60; i++) {
      const events = frame();
      const blade = events.find(e => e.type === "swing");
      if (!blade) continue;
      assert.equal(blade.variant, variant);
      assert.equal(blade.heavy, kind === "heavy");
      return { blade, hit: events.find(e => e.type === "bossHit") };
    }
    assert.fail("missing swing");
  };
  const stop = (frames) => {
    const frozen = () => [sim.time, p.action?.age, p.x, p.stamina, b.cast?.age, b.rest, b.hurt,
      ...sim.hazards.map(h => h.age)];
    const snapshot = frozen();
    for (let i = 0; i < frames; i++) {
      assert.ok(sim.hitstop > 0);
      assert.deepEqual(frame(), []);
      assert.deepEqual(frozen(), snapshot);
    }
    assert.equal(sim.hitstop, 0);
    frame();
    const terminal = sim.status === "cleared" || sim.status === "defeated";
    assert.equal(sim.time, snapshot[0] + (terminal ? 0 : dt));
  };
  const recover = () => {
    for (let i = 0; p.action && i < 60; i++) frame();
    assert.equal(p.action, null);
  };

  sim.startCast(sim.book[0][0]);
  sim.hazards.push({ kind: "wave", x: 40, face: 1, speed: 30, width: 20, damage: 1, age: 0, span: 10, ranges: [] });
  const light = swing("light", 0);
  assert.equal(light.hit.damage, 13);
  assert.equal(light.hit.victimX, b.x);
  assert.ok(light.hit.x < light.hit.victimX);
  stop(3);
  b.cast = null;
  recover();
  swing("light", 1);
  recover();
  const lightRecoil = b.hurtForce;
  const heavy = swing("heavy", 0);
  assert.equal(heavy.hit.damage, 26);
  assert.ok(b.hurtForce > lightRecoil);
  assert.ok(b.x - p.x >= 86);
  stop(5);
  recover();
  b.hp = b.max / 2 + 4;
  const phase = swing("light", 0);
  assert.equal(phase.hit.damage, 4);
  assert.equal(sim.status, "shifting");
  assert.equal(p.action.didContact, true);
  stop(3);
  const phaseRecovery = [p.x, p.stamina, b.hp, b.rest];
  recover();
  assert.deepEqual([p.x, p.stamina, b.hp, b.rest], phaseRecovery);
  assert.equal(b.hurt, 0);
  assert.equal(sim.status, "shifting");

  while (sim.status !== "active") frame();
  p.x = 100;
  const miss = swing("light", 0);
  assert.equal(miss.hit, undefined);
  assert.equal(miss.blade.damage, 0);
  assert.equal(miss.blade.victimX, null);
  assert.equal(sim.hitstop, 0);
  recover();
  b.rest = 100;
  for (let i = 0; i < 20; i++) frame();
  swing("light", 0);
  recover();
  p.x = b.x - 66;
  p.stamina = 100;
  b.hp = 2;
  assert.equal(swing("heavy", 0).hit.damage, 2);
  assert.equal(sim.status, "cleared");
  stop(5);
  const clearRecovery = [sim.time, p.x, p.stamina, b.hp, b.rest];
  recover();
  assert.deepEqual([sim.time, p.x, p.stamina, b.hp, b.rest], clearRecovery);
  assert.equal(b.hurt, 0);

  const incoming = new ArchiveCombat(0);
  incoming.hazards.push({ kind: "mark", face: -1, damage: 12, age: 0, span: .17,
    ranges: [[incoming.player.x - 20, incoming.player.x + 20]] });
  incoming.step(dt);
  const [impact] = incoming.takeEvents();
  assert.equal(impact.type, "playerHit");
  assert.equal(impact.damage, 12);
  assert.ok(impact.x > impact.victimX);
  incoming.press("light");
  for (let i = 0; i < 3; i++) incoming.step(dt);
  assert.deepEqual(incoming.buffer, { kind: "light", left: .19 });
  assert.equal(incoming.hitstop, 0);

  const lethal = new ArchiveCombat(0);
  lethal.player.hp = 4;
  lethal.hitPlayer(12, 1);
  assert.equal(lethal.status, "defeated");
  lethal.takeEvents();
  for (let i = 0; i < 3; i++) lethal.step(dt);
  const defeated = [lethal.time, lethal.player.hp, lethal.player.x, lethal.player.stamina, lethal.player.invuln];
  for (let i = 0; i < 16; i++) lethal.step(dt, 1);
  assert.deepEqual([lethal.time, lethal.player.hp, lethal.player.x, lethal.player.stamina, lethal.player.invuln], defeated);
  assert.equal(lethal.player.hurt, 0);
  assert.deepEqual(lethal.takeEvents(), []);

  const wall = new ArchiveCombat(0);
  wall.boss.rest = 100;
  for (let i = 0; i < 120; i++) wall.step(dt, 1);
  assert.equal(wall.boss.x - wall.player.x, 88);
  wall.player.x = 28;
  wall.boss.x = 36;
  wall.takeEvents();
  wall.startCast(wall.book[0][0]);
  const cast = wall.boss.cast;
  const warning = wall.ranges(cast, cast.plans[0]);
  wall.press("heavy");
  wall.step(dt);
  assert.ok(wall.boss.x > 36 && wall.boss.x < 40);
  for (let i = 1; i < 19; i++) wall.step(dt);
  const hits = wall.takeEvents().filter(event => event.type === "bossHit");
  assert.equal(hits.length, 1);
  assert.equal(hits[0].victimX - hits[0].originX, 86);
  assert.equal(wall.player.x, 28);
  assert.deepEqual(wall.ranges(cast, cast.plans[0]), warning);
});
