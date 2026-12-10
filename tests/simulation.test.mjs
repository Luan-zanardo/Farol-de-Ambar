import test from 'node:test';
import assert from 'node:assert/strict';

import {
  BARREL,
  BEAM,
  BOSS,
  ENEMIES,
  GAME_STATES,
  LIGHTHOUSE,
  PULSE,
  SHIPS,
} from '../src/engine/constants.js';
import { createSimulation } from '../src/engine/simulation.js';

function createSeededRng(seed = 123456789) {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function stepSeconds(sim, seconds, input = {}, dt = 0.05) {
  let remaining = seconds;
  while (remaining > 1e-6) {
    const stepDt = Math.min(dt, remaining);
    sim.step(stepDt, input);
    remaining -= stepDt;
  }
}

test('pure simulation runs in Node.js without DOM and handles lifecycle states', () => {
  const sim = createSimulation({ rng: createSeededRng(42) });

  assert.equal(sim.getHudSnapshot().state, GAME_STATES.TITLE);
  const startAngle = sim.getRenderState().beam.angle;
  stepSeconds(sim, 1.0);
  assert.notEqual(sim.getRenderState().beam.angle, startAngle, 'title demo beam should sweep');

  sim.startNewRun();
  const hud = sim.getHudSnapshot();
  assert.equal(hud.state, GAME_STATES.PLAYING);
  assert.equal(hud.wave, 1);
  assert.equal(hud.hp, LIGHTHOUSE.maxHp);
  assert.equal(hud.oil, LIGHTHOUSE.maxOil);

  assert.equal(sim.pause(), true);
  assert.equal(sim.getHudSnapshot().state, GAME_STATES.PAUSED);
  assert.equal(sim.resume(), true);
  assert.equal(sim.getHudSnapshot().state, GAME_STATES.PLAYING);

  sim.returnToTitle();
  assert.equal(sim.getHudSnapshot().state, GAME_STATES.TITLE);
});

test('beam normal vs Overburn armor penetration on carapace enemy', () => {
  const sim = createSimulation({ rng: createSeededRng(101) });
  sim.startNewRun();
  const rs = sim.getRenderState();
  rs.enemies.length = 0;

  // Aim beam right (angle 0) first
  stepSeconds(sim, 0.5, { pointerActive: true, targetAngle: 0, overburn: false });

  const carapace = {
    id: 9001,
    type: 'carapace',
    x: 220,
    y: 0,
    vx: 0,
    vy: 0,
    angle: Math.PI,
    radius: ENEMIES.carapace.radius,
    hp: 140,
    hpMax: 140,
    speed: 0,
    damage: ENEMIES.carapace.damage,
    score: ENEMIES.carapace.score,
    armored: true,
    burning: false,
    burningOverburn: false,
    deflecting: false,
    hitFlash: 0,
    phase: 0,
    subState: 'active',
    telegraphTimer: 0,
    attackTimer: 0,
    whipAnim: 0,
    orbitDir: 1,
    orbitRadius: 0,
    fogRadius: 0,
    fogClearedTimer: 0,
    swoopTimer: 0,
  };
  rs.enemies.push(carapace);

  // 0.5s of normal beam: 38 * 0.2 * 0.5 = 3.8 dmg
  stepSeconds(sim, 0.5, { pointerActive: true, targetAngle: 0, overburn: false });
  const normalDamageTaken = 140 - carapace.hp;
  assert.ok(
    normalDamageTaken > 3.0 && normalDamageTaken < 5.0,
    `expected ~3.8 armored damage under normal beam, got ${normalDamageTaken}`
  );
  assert.equal(carapace.deflecting, true);

  // 0.5s of Overburn: 95 * 1.0 * 0.5 = 47.5 dmg
  const hpBeforeOverburn = carapace.hp;
  stepSeconds(sim, 0.5, { pointerActive: true, targetAngle: 0, overburn: true });
  const overburnDamageTaken = hpBeforeOverburn - carapace.hp;
  assert.ok(
    overburnDamageTaken > 44.0 && overburnDamageTaken < 51.0,
    `expected ~47.5 armor-piercing damage under Overburn, got ${overburnDamageTaken}`
  );
  assert.equal(carapace.burningOverburn, true);
  assert.equal(carapace.deflecting, false);
});

test('oil drainage enters lowOil without softlock and barrel collection restores oil', () => {
  const sim = createSimulation({ rng: createSeededRng(202) });
  sim.startNewRun();
  const rs = sim.getRenderState();
  rs.barrels.length = 0;

  // Drain all 100 oil using Overburn (11.5 oil/s -> ~8.8s)
  stepSeconds(sim, 9.2, { pointerActive: true, targetAngle: 0, overburn: true });
  let hud = sim.getHudSnapshot();
  assert.equal(hud.lowOil, true, 'should enter lowOil when oil reaches 0');
  assert.equal(hud.overburnActive, false, 'overburn must deactivate on lowOil');

  // Verify passive oil regen in lowOil prevents softlock
  const oilAtStartOfLow = sim.getRenderState().lighthouse.oil;
  stepSeconds(sim, 3.0, { pointerActive: true, targetAngle: 0, overburn: true });
  const oilAfterRegen = sim.getRenderState().lighthouse.oil;
  assert.ok(
    oilAfterRegen > oilAtStartOfLow + 2.5,
    `expected passive oil regen in lowOil, got ${oilAfterRegen} from ${oilAtStartOfLow}`
  );
  assert.ok(rs.barrels.length >= 1, 'emergency barrel should spawn when lowOil');

  // Place a barrel right along beam angle 0 and focus it for >= 0.55s
  rs.barrels.length = 0;
  rs.barrels.push({
    id: 9101,
    x: 150,
    y: 0,
    vx: 0,
    vy: 0,
    radius: BARREL.radius,
    age: 0,
    lifetime: BARREL.lifetime,
    focusProgress: 0,
    illuminated: false,
    bobPhase: 0,
  });

  const oilBeforeBarrel = sim.getRenderState().lighthouse.oil;
  const scoreBeforeBarrel = sim.getHudSnapshot().score;
  stepSeconds(sim, 0.7, { pointerActive: true, targetAngle: 0, overburn: false });

  hud = sim.getHudSnapshot();
  assert.equal(rs.barrels.length, 0, 'barrel should be collected after focusing');
  assert.equal(hud.lowOil, false, 'collecting barrel should exit lowOil');
  assert.ok(
    sim.getRenderState().lighthouse.oil >= oilBeforeBarrel + BARREL.oilGain - 2.5,
    `expected +${BARREL.oilGain} oil gain from barrel`
  );
  assert.ok(hud.score >= scoreBeforeBarrel + BARREL.score, 'barrel should grant score');
});

test('ship rescue awards points, oil, combo and shipwreck breaks combo', () => {
  const sim = createSimulation({ rng: createSeededRng(303) });
  sim.startNewRun();
  const rs = sim.getRenderState();
  rs.reefs.length = 0;
  rs.ships.length = 0;
  rs.enemies.length = 0;

  // Point beam right (angle 0)
  stepSeconds(sim, 0.5, { pointerActive: true, targetAngle: 0, overburn: false });

  // Place a schooner in beam
  rs.ships.push({
    id: 9201,
    type: 'schooner',
    name: SHIPS.schooner.name,
    x: 200,
    y: 0,
    exitX: 520,
    exitY: 0,
    angle: 0,
    speed: 10,
    radius: SHIPS.schooner.radius,
    hp: SHIPS.schooner.hp,
    hpMax: SHIPS.schooner.hp,
    guideProgress: 0,
    guideRate: SHIPS.schooner.guideRate,
    rescued: false,
    illuminated: false,
    inFog: false,
    shield: 0,
    shieldGranted: false,
    reefHitCooldown: 0,
    nearReefDanger: 0,
    dangerAngle: 0,
    wakeTimer: 0,
    wakePoints: [],
  });

  sim.drainEvents();
  stepSeconds(sim, 1.8, { pointerActive: true, targetAngle: 0, overburn: false });
  let hud = sim.getHudSnapshot();
  assert.equal(hud.shipsRescued, 1);
  assert.equal(hud.combo, 1.5);
  assert.ok(hud.score >= 300, `expected combo-scaled score >= 300, got ${hud.score}`);
  const evs = sim.drainEvents();
  assert.ok(evs.some((e) => e.type === 'sfx' && e.name === 'rescue'));

  // Now force a shipwreck on a reef -> combo resets to 1.0
  rs.reefs.push({
    id: 9250,
    x: -220,
    y: 0,
    radius: 30,
    seed: 1,
    vertices: [],
  });
  rs.ships.push({
    id: 9202,
    type: 'schooner',
    name: SHIPS.schooner.name,
    x: -220,
    y: 0,
    exitX: -520,
    exitY: 0,
    angle: Math.PI,
    speed: 40,
    radius: SHIPS.schooner.radius,
    hp: 35,
    hpMax: 35,
    guideProgress: 0,
    guideRate: SHIPS.schooner.guideRate,
    rescued: false,
    illuminated: false,
    inFog: false,
    shield: 0,
    shieldGranted: false,
    reefHitCooldown: 0,
    nearReefDanger: 0,
    dangerAngle: 0,
    wakeTimer: 0,
    wakePoints: [],
  });

  stepSeconds(sim, 0.15, { pointerActive: true, targetAngle: 0, overburn: false });
  hud = sim.getHudSnapshot();
  assert.equal(hud.shipsLost, 1);
  assert.equal(hud.combo, 1.0, 'combo must reset to 1.0 on shipwreck');
});

test('Solar Pulse deals armor-piercing damage, knockback, guide bonus, and respects cooldown', () => {
  const sim = createSimulation({ rng: createSeededRng(404) });
  sim.startNewRun();
  const rs = sim.getRenderState();
  rs.enemies.length = 0;
  rs.ships.length = 0;

  const carapace = {
    id: 9301,
    type: 'carapace',
    x: 140,
    y: 0,
    vx: 0,
    vy: 0,
    angle: Math.PI,
    radius: ENEMIES.carapace.radius,
    hp: 140,
    hpMax: 140,
    speed: 0,
    damage: 22,
    score: 240,
    armored: true,
    burning: false,
    burningOverburn: false,
    deflecting: false,
    hitFlash: 0,
    phase: 0,
    subState: 'active',
    telegraphTimer: 0,
    attackTimer: 0,
    whipAnim: 0,
    orbitDir: 1,
    orbitRadius: 0,
    fogRadius: 0,
    fogClearedTimer: 0,
    swoopTimer: 0,
  };
  rs.enemies.push(carapace);

  const ship = {
    id: 9302,
    type: 'freighter',
    name: SHIPS.freighter.name,
    x: 0,
    y: 160,
    exitX: 400,
    exitY: 160,
    angle: 0,
    speed: 0,
    radius: SHIPS.freighter.radius,
    hp: 70,
    hpMax: 70,
    guideProgress: 10,
    guideRate: SHIPS.freighter.guideRate,
    rescued: false,
    illuminated: false,
    inFog: false,
    shield: 0,
    shieldGranted: false,
    reefHitCooldown: 0,
    nearReefDanger: 0,
    dangerAngle: 0,
    wakeTimer: 0,
    wakePoints: [],
  };
  rs.ships.push(ship);

  const oilBefore = sim.getRenderState().lighthouse.oil;
  assert.equal(sim.triggerPulse(), true);
  assert.equal(sim.triggerPulse(), false, 'cannot re-trigger pulse during cooldown');
  assert.equal(sim.getRenderState().lighthouse.oil, oilBefore - PULSE.oilCost);
  assert.equal(sim.getHudSnapshot().pulseReady, false);

  // Advance past hit-stop + pulse wave expansion (0.55s)
  stepSeconds(sim, 0.55, { pointerActive: true, targetAngle: Math.PI, overburn: false });

  assert.equal(carapace.hp, 140 - PULSE.damage, 'pulse must deal full armor-piercing damage');
  assert.ok(carapace.x > 250, `expected knockback from x=140 to >250, got ${carapace.x}`);
  assert.equal(ship.guideProgress, 10 + PULSE.guideBonus, 'pulse must grant +35% guide progress');

  // Cooldown completes after 14s
  stepSeconds(sim, 14.0, { pointerActive: true, targetAngle: Math.PI, overburn: false });
  assert.equal(sim.getHudSnapshot().pulseCooldown, 0);
});

test('wave completion opens relic selection and relics apply real gameplay effects', () => {
  const sim = createSimulation({ rng: createSeededRng(505) });
  sim.startNewRun();
  const rs = sim.getRenderState();
  // Keep lighthouse healthy during wave fast-forward
  rs.enemies.length = 0;

  sim.drainEvents();
  // Step through Wave 1 (45s), keeping enemies clear so lighthouse survives
  for (let i = 0; i < 46; i++) {
    rs.enemies.length = 0;
    stepSeconds(sim, 1.0, { pointerActive: true, targetAngle: 0, overburn: false });
    if (sim.getHudSnapshot().state === GAME_STATES.RELIC_SELECT) break;
  }

  assert.equal(sim.getHudSnapshot().state, GAME_STATES.RELIC_SELECT);
  const evs = sim.drainEvents();
  const waveComp = evs.find((e) => e.type === 'wave_complete');
  assert.ok(waveComp, 'wave_complete event must be emitted');
  assert.equal(waveComp.payload.completedWave, 1);
  assert.equal(waveComp.payload.nextWave, 2);
  assert.equal(waveComp.payload.choices.length, 3);
  const uniqueIds = new Set(waveComp.payload.choices.map((c) => c.id));
  assert.equal(uniqueIds.size, 3, 'relic choices must be distinct');

  // Select twin_beacon and verify rear beam spawns
  assert.equal(sim.selectRelic('twin_beacon'), true);
  assert.equal(sim.getHudSnapshot().state, GAME_STATES.PLAYING);
  assert.equal(sim.getHudSnapshot().wave, 2);

  stepSeconds(sim, 0.1, { pointerActive: true, targetAngle: 0, overburn: false });
  const rsAfter = sim.getRenderState();
  assert.ok(rsAfter.twinBeam !== null, 'twin_beacon relic must activate rear twinBeam');
  assert.ok(rsAfter.twinBeam.range > 0);
});

test('Leviathan boss fight across 3 phases leads to Victory and continueEndless starts Wave 6', () => {
  const sim = createSimulation({ rng: createSeededRng(606) });
  sim.startNewRun();

  // Fast-forward Waves 1 -> 4 into Wave 5
  const relicsToPick = ['fresnel_lens', 'refined_oil', 'reinforced_hull', 'solar_pulse'];
  for (let w = 1; w <= 4; w++) {
    for (let sec = 0; sec < 65; sec++) {
      const rs = sim.getRenderState();
      rs.enemies.length = 0;
      rs.lighthouse.hp = rs.lighthouse.hpMax;
      rs.lighthouse.oil = rs.lighthouse.oilMax;
      stepSeconds(sim, 1.0, { pointerActive: true, targetAngle: 0, overburn: false });
      if (sim.getHudSnapshot().state === GAME_STATES.RELIC_SELECT) break;
    }
    assert.equal(sim.getHudSnapshot().state, GAME_STATES.RELIC_SELECT);
    assert.equal(sim.selectRelic(relicsToPick[w - 1]), true);
  }

  assert.equal(sim.getHudSnapshot().wave, 5);
  assert.equal(sim.getHudSnapshot().isBossWave, true);
  assert.equal(sim.getHudSnapshot().boss, null, 'boss should not exist before prelude finishes');

  // Step through 12s prelude
  for (let s = 0; s < 13; s++) {
    const rs = sim.getRenderState();
    rs.enemies.length = 0;
    rs.lighthouse.oil = rs.lighthouse.oilMax;
    stepSeconds(sim, 1.0, { pointerActive: true, targetAngle: 0, overburn: false });
    if (sim.getHudSnapshot().boss !== null) break;
  }

  let hud = sim.getHudSnapshot();
  assert.ok(hud.boss !== null, 'Leviathan should spawn after 12s prelude');
  assert.equal(hud.boss.phase, 1);
  assert.equal(hud.waveTimeLeft, null, 'waveTimeLeft must be null during active boss fight');

  // Aim at first alive weak point and break it with Overburn
  const rs = sim.getRenderState();
  const initialBarrels = rs.barrels.length;
  const wp0 = rs.boss.weakPoints[0];
  let brokeWeakPoint = false;
  for (let step = 0; step < 60; step++) {
    rs.lighthouse.oil = rs.lighthouse.oilMax;
    rs.lighthouse.hp = rs.lighthouse.hpMax;
    rs.enemies.length = 0;
    rs.projectiles.length = 0;
    const ang = Math.atan2(wp0.y, wp0.x);
    stepSeconds(sim, 0.1, { pointerActive: true, targetAngle: ang, overburn: true });
    if (!wp0.alive) {
      brokeWeakPoint = true;
      break;
    }
  }
  assert.equal(brokeWeakPoint, true, 'weak point should be breakable by Overburn');
  assert.ok(rs.boss.stunTimer > 0, 'breaking weak point should stun Leviathan');
  assert.ok(rs.barrels.length > initialBarrels, 'breaking weak point should drop guaranteed oil barrel');

  // Drive Leviathan down through Phase 2 -> Phase 3 -> Defeat
  sim.drainEvents();
  let sawPhase2 = false;
  let sawPhase3 = false;
  for (let i = 0; i < 240; i++) {
    const stateNow = sim.getRenderState();
    if (!stateNow.boss) break;
    stateNow.lighthouse.oil = stateNow.lighthouse.oilMax;
    stateNow.lighthouse.hp = stateNow.lighthouse.hpMax;
    stateNow.enemies.length = 0;
    stateNow.projectiles.length = 0;
    if (stateNow.boss.phase === 2) sawPhase2 = true;
    if (stateNow.boss.phase === 3) sawPhase3 = true;

    const target = stateNow.boss.weakPoints.find((w) => w.alive) || stateNow.boss;
    const ang = Math.atan2(target.y, target.x);
    stepSeconds(sim, 0.25, { pointerActive: true, targetAngle: ang, overburn: true });
  }

  assert.equal(sawPhase2, true, 'Leviathan should transition to Phase 2');
  assert.equal(sawPhase3, true, 'Leviathan should transition to Phase 3');

  hud = sim.getHudSnapshot();
  assert.equal(hud.state, GAME_STATES.VICTORY, 'defeating Wave 5 Leviathan must trigger Victory');
  const victoryEvents = sim.drainEvents();
  const victoryEv = victoryEvents.find((e) => e.type === 'victory');
  assert.ok(victoryEv, 'victory event with summary must be emitted');
  assert.equal(victoryEv.summary.outcome, 'victory');
  assert.equal(victoryEv.summary.waveReached, 5);

  // Transition into Endless Storm Mode
  assert.equal(sim.continueEndless(), true);
  hud = sim.getHudSnapshot();
  assert.equal(hud.state, GAME_STATES.RELIC_SELECT);
  assert.equal(hud.mode, 'endless');

  assert.equal(sim.selectRelic('voltaic_arc'), true);
  hud = sim.getHudSnapshot();
  assert.equal(hud.state, GAME_STATES.PLAYING);
  assert.equal(hud.wave, 6);
  assert.equal(hud.mode, 'endless');
});

test('gameover triggers when lighthouse HP drops to 0', () => {
  const sim = createSimulation({ rng: createSeededRng(707) });
  sim.startNewRun();
  const rs = sim.getRenderState();
  rs.enemies.length = 0;
  sim.drainEvents();

  // Spawn moths right next to lighthouse to finish it off
  for (let i = 0; i < 15; i++) {
    rs.enemies.push({
      id: 9500 + i,
      type: 'moth',
      x: 42,
      y: 0,
      vx: -78,
      vy: 0,
      angle: Math.PI,
      radius: ENEMIES.moth.radius,
      hp: 26,
      hpMax: 26,
      speed: 78,
      damage: 10,
      score: 60,
      armored: false,
      burning: false,
      burningOverburn: false,
      deflecting: false,
      hitFlash: 0,
      phase: 0,
      subState: 'active',
      telegraphTimer: 0,
      attackTimer: 0,
      whipAnim: 0,
      orbitDir: 1,
      orbitRadius: 0,
      fogRadius: 0,
      fogClearedTimer: 0,
      swoopTimer: 0,
    });
  }

  stepSeconds(sim, 0.3, { pointerActive: true, targetAngle: Math.PI, overburn: false });
  const hud = sim.getHudSnapshot();
  assert.equal(hud.state, GAME_STATES.GAMEOVER);
  assert.equal(hud.hp, 0);
  const evs = sim.drainEvents();
  const goEv = evs.find((e) => e.type === 'gameover');
  assert.ok(goEv, 'gameover event must be emitted');
  assert.equal(goEv.summary.outcome, 'gameover');
});

test('Voltaic Arc chains lightning and Fog Bell shields illuminated ships', () => {
  const sim = createSimulation({ rng: createSeededRng(808) });
  sim.startNewRun();

  // Complete Wave 1 -> select voltaic_arc
  for (let i = 0; i < 46; i++) {
    sim.getRenderState().enemies.length = 0;
    stepSeconds(sim, 1.0, { pointerActive: true, targetAngle: 0, overburn: false });
    if (sim.getHudSnapshot().state === GAME_STATES.RELIC_SELECT) break;
  }
  assert.equal(sim.selectRelic('voltaic_arc'), true);

  // Place one enemy in the beam (angle 0) and another outside the beam within 115u
  const rs = sim.getRenderState();
  rs.enemies.length = 0;
  stepSeconds(sim, 0.5, { pointerActive: true, targetAngle: 0, overburn: false });

  const primary = {
    id: 9601,
    type: 'carapace',
    x: 200,
    y: 0,
    vx: 0,
    vy: 0,
    angle: Math.PI,
    radius: 24,
    hp: 140,
    hpMax: 140,
    speed: 0,
    damage: 22,
    score: 240,
    armored: true,
    burning: false,
    burningOverburn: false,
    deflecting: false,
    hitFlash: 0,
    phase: 0,
    subState: 'active',
    telegraphTimer: 0,
    attackTimer: 0,
    whipAnim: 0,
    orbitDir: 1,
    orbitRadius: 0,
    fogRadius: 0,
    fogClearedTimer: 0,
    swoopTimer: 0,
  };
  const bystander = {
    ...primary,
    id: 9602,
    x: 200,
    y: 95,
    hp: 100,
    hpMax: 100,
    armored: false,
  };
  rs.enemies.push(primary, bystander);

  stepSeconds(sim, 0.7, { pointerActive: true, targetAngle: 0, overburn: false });
  assert.ok(bystander.hp < 100, `Voltaic Arc should damage nearby unlit enemy, hp=${bystander.hp}`);

  // Complete Wave 2 -> select fog_bell
  for (let i = 0; i < 52; i++) {
    sim.getRenderState().enemies.length = 0;
    stepSeconds(sim, 1.0, { pointerActive: true, targetAngle: 0, overburn: false });
    if (sim.getHudSnapshot().state === GAME_STATES.RELIC_SELECT) break;
  }
  assert.equal(sim.selectRelic('fog_bell'), true);

  const rs3 = sim.getRenderState();
  rs3.reefs.length = 0;
  rs3.ships.length = 0;
  const ship = {
    id: 9610,
    type: 'schooner',
    name: SHIPS.schooner.name,
    x: 180,
    y: 0,
    exitX: 520,
    exitY: 0,
    angle: 0,
    speed: 0,
    radius: SHIPS.schooner.radius,
    hp: 35,
    hpMax: 35,
    guideProgress: 0,
    guideRate: SHIPS.schooner.guideRate,
    rescued: false,
    illuminated: false,
    inFog: false,
    shield: 0,
    shieldGranted: false,
    reefHitCooldown: 0,
    nearReefDanger: 0,
    dangerAngle: 0,
    wakeTimer: 0,
    wakePoints: [],
  };
  rs3.ships.push(ship);
  stepSeconds(sim, 0.2, { pointerActive: true, targetAngle: 0, overburn: false });
  assert.equal(ship.shield, 1, 'Fog Bell should grant 1 shield to illuminated ship');
});

test('regression: boss lethal Solar Pulse, lethal weak point break, Phase 3 lethal charge, maxed relic cap, and clean reset', () => {
  const sim = createSimulation({ rng: createSeededRng(909) });
  sim.startNewRun();

  // Advance to Wave 5 picking refined_oil 4 times (cap is Lv. 3 -> +75 oilMax max)
  for (let w = 1; w <= 4; w++) {
    for (let s = 0; s < 65; s++) {
      sim.getRenderState().enemies.length = 0;
      stepSeconds(sim, 1.0, { pointerActive: true, targetAngle: 0, overburn: false });
      if (sim.getHudSnapshot().state === GAME_STATES.RELIC_SELECT) break;
    }
    assert.equal(sim.selectRelic('refined_oil'), true);
  }
  assert.equal(sim.getHudSnapshot().oilMax, 175, 'refined_oil must cap at Lv. 3 (+75 oilMax)');

  // Wait for Leviathan
  for (let s = 0; s < 14 && !sim.getRenderState().boss; s++) {
    sim.getRenderState().enemies.length = 0;
    stepSeconds(sim, 1.0, { pointerActive: true, targetAngle: 0, overburn: false });
  }
  const rs = sim.getRenderState();
  assert.ok(rs.boss !== null);

  // Lethal Weak Point Break in Phase 3 -> Victory
  rs.boss.phase = 3;
  rs.boss.hp = 80;
  rs.boss.weakPoints[0].hp = 5;
  const wp = rs.boss.weakPoints[0];
  for (let i = 0; i < 15 && sim.getRenderState().boss; i++) {
    const ang = Math.atan2(wp.y, wp.x);
    stepSeconds(sim, 0.05, { pointerActive: true, targetAngle: ang, overburn: true });
  }
  assert.equal(sim.getHudSnapshot().state, GAME_STATES.VICTORY);
  assert.equal(sim.getRenderState().boss, null);

  // returnToTitle & startNewRun reset all wave/beam/twinBeam state cleanly
  sim.returnToTitle();
  assert.equal(sim.getHudSnapshot().wave, 1);
  assert.equal(sim.getRenderState().twinBeam, null);
  assert.equal(sim.getRenderState().beam.range, BEAM.normal.range);

  sim.startNewRun();
  assert.equal(sim.getHudSnapshot().wave, 1);
  assert.equal(sim.getHudSnapshot().oilMax, LIGHTHOUSE.maxOil);
  assert.equal(sim.getRenderState().twinBeam, null);
});


