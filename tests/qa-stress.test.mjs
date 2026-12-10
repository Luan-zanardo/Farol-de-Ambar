import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  BARREL,
  BEAM,
  BOSS,
  COMBO,
  ENEMIES,
  GAME_STATES,
  LIGHTHOUSE,
  PULSE,
  RELICS,
  SHIPS,
} from '../src/engine/constants.js';
import { createSimulation } from '../src/engine/simulation.js';
import { createRenderer } from '../src/engine/renderer.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

function createSeededRng(seed = 987654321) {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function stepSeconds(sim, seconds, input = {}, dt = 1 / 60) {
  let remaining = seconds;
  while (remaining > 1e-7) {
    const stepDt = Math.min(dt, remaining);
    sim.step(stepDt, input);
    remaining -= stepDt;
  }
}

function assertAllFiniteNumbers(obj, pathStr = 'root', seen = new WeakSet()) {
  if (obj === null || obj === undefined) return;
  if (typeof obj === 'number') {
    assert.ok(Number.isFinite(obj), `Non-finite number at ${pathStr}: ${obj}`);
    return;
  }
  if (typeof obj !== 'object') return;
  if (obj instanceof Set || obj instanceof Map) return;
  if (seen.has(obj)) return;
  seen.add(obj);

  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i++) {
      assertAllFiniteNumbers(obj[i], `${pathStr}[${i}]`, seen);
    }
    return;
  }
  for (const [k, v] of Object.entries(obj)) {
    assertAllFiniteNumbers(v, `${pathStr}.${k}`, seen);
  }
}

function feedOilViaBarrels(sim, targetOil = 80) {
  let guard = 0;
  while (sim.getHudSnapshot().state === GAME_STATES.PLAYING && sim.getRenderState().lighthouse.oil < targetOil && guard < 12) {
    guard++;
    const rs = sim.getRenderState();
    rs.enemies.length = 0;
    const beamAng = rs.beam.angle;
    rs.barrels.push({
      id: 700000 + guard * 17 + Math.floor(rs.time * 100),
      x: Math.cos(beamAng) * 140,
      y: Math.sin(beamAng) * 140,
      vx: 0,
      vy: 0,
      radius: BARREL.radius,
      age: 0,
      lifetime: BARREL.lifetime,
      focusProgress: 0.99,
      illuminated: false,
      bobPhase: 0,
    });
    stepSeconds(sim, 0.05, { pointerActive: true, targetAngle: beamAng, overburn: false }, 0.05);
  }
}

function advanceToRelicSelect(sim, maxSec = 70) {
  for (let i = 0; i < maxSec; i++) {
    const rs = sim.getRenderState();
    rs.enemies.length = 0;
    rs.projectiles.length = 0;
    if (rs.lighthouse.oil < 35) {
      feedOilViaBarrels(sim, 85);
      if (sim.getHudSnapshot().state === GAME_STATES.RELIC_SELECT) return true;
    }
    stepSeconds(sim, 1.0, { pointerActive: true, targetAngle: 0, overburn: false }, 0.05);
    if (sim.getHudSnapshot().state === GAME_STATES.RELIC_SELECT) {
      return true;
    }
  }
  return false;
}

function defeatActiveBossByBeam(sim, maxIter = 350) {
  for (let i = 0; i < maxIter; i++) {
    const rs = sim.getRenderState();
    if (!rs.boss) return true;
    rs.enemies.length = 0;
    rs.projectiles.length = 0;
    if (rs.lighthouse.oil < 25) {
      feedOilViaBarrels(sim, 85);
      continue;
    }
    const target = rs.boss.weakPoints.find((w) => w.alive) || rs.boss;
    const ang = Math.atan2(target.y, target.x);
    stepSeconds(sim, 0.2, { pointerActive: true, targetAngle: ang, overburn: true }, 0.05);
    const st = sim.getHudSnapshot().state;
    if (st === GAME_STATES.VICTORY || st === GAME_STATES.RELIC_SELECT) return true;
  }
  return false;
}

function makeDummyEnemy(overrides = {}) {
  return {
    id: Math.floor(Math.random() * 1e6) + 100000,
    type: 'moth',
    x: 200,
    y: 0,
    vx: 0,
    vy: 0,
    angle: Math.PI,
    radius: ENEMIES.moth.radius,
    hp: 26,
    hpMax: 26,
    speed: 0,
    damage: 8,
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
    ...overrides,
  };
}

function makeDummyShip(overrides = {}) {
  return {
    id: Math.floor(Math.random() * 1e6) + 200000,
    type: 'schooner',
    name: SHIPS.schooner.name,
    x: 190,
    y: 0,
    exitX: 520,
    exitY: 0,
    angle: 0,
    speed: 0,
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
    ...overrides,
  };
}

// ============================================================================
// 1. STRESS TEST: 10,000 ticks (dt = 1/60) with all 9 relics at max level (3)
// ============================================================================

test('10,000-tick stress test (dt=1/60) with all 9 relics at max level produces zero NaN/Infinity/exceptions', () => {
  const sim = createSimulation({ rng: createSeededRng(20261210) });
  sim.startNewRun();

  // Equip all 9 relics to maxLevel (3) = 27 selections through campaign + endless waves
  const relicQueue = [];
  for (let lvl = 0; lvl < 3; lvl++) {
    for (const r of RELICS) {
      relicQueue.push(r.id);
    }
  }

  let pickedCount = 0;
  let guardWaves = 0;
  while (pickedCount < relicQueue.length && guardWaves < 40) {
    guardWaves++;
    const hud = sim.getHudSnapshot();
    if (hud.state === GAME_STATES.PLAYING) {
      if (hud.isBossWave) {
        // Wait for prelude then defeat boss
        for (let s = 0; s < 15 && !sim.getRenderState().boss; s++) {
          sim.getRenderState().enemies.length = 0;
          stepSeconds(sim, 1.0, { pointerActive: true, targetAngle: 0, overburn: false }, 0.05);
        }
        const defeated = defeatActiveBossByBeam(sim);
        const postBoss = sim.getRenderState().boss;
        assert.equal(
          defeated,
          true,
          `Boss in wave ${hud.wave} should be defeatable (state=${sim.getHudSnapshot().state}, boss.hp=${postBoss ? postBoss.hp : 'null'})`
        );
        if (sim.getHudSnapshot().state === GAME_STATES.VICTORY) {
          assert.equal(sim.continueEndless(), true);
        }
      } else {
        assert.equal(advanceToRelicSelect(sim), true, `Wave ${hud.wave} should finish`);
      }
    }
    if (sim.getHudSnapshot().state === GAME_STATES.RELIC_SELECT) {
      const nextRelic = relicQueue[pickedCount++];
      assert.equal(sim.selectRelic(nextRelic), true, `Should equip ${nextRelic}`);
    }
  }

  const maxRelicsHud = sim.getHudSnapshot();
  assert.equal(maxRelicsHud.relics.length, 9, 'All 9 relics must be equipped');
  for (const r of maxRelicsHud.relics) {
    assert.equal(r.level, 3, `Relic ${r.id} must be at max level 3`);
  }

  // Now run 10,000 ticks at dt = 1/60 exercising rotation, overburn, pulse, enemies, ships, bosses, wave transitions
  const dt = 1 / 60;
  for (let tick = 0; tick < 10000; tick++) {
    const hudBefore = sim.getHudSnapshot();

    // Auto-select a relic whenever wave completes
    if (hudBefore.state === GAME_STATES.RELIC_SELECT) {
      sim.selectRelic(RELICS[tick % RELICS.length].id);
    } else if (hudBefore.state === GAME_STATES.VICTORY) {
      sim.continueEndless();
    } else if (hudBefore.state === GAME_STATES.GAMEOVER) {
      sim.startNewRun();
    }

    const angle = (tick * 0.045) % (Math.PI * 2);
    const useKeyboard = tick % 300 > 220;
    const overburn = tick % 180 < 50;

    if (tick % 240 === 120) {
      sim.triggerPulse();
    }

    sim.step(dt, {
      pointerActive: !useKeyboard,
      targetAngle: angle,
      turnDir: useKeyboard ? (tick % 2 === 0 ? 1 : -1) : 0,
      overburn,
    });

    // Periodically drain events to avoid unbounded array growth like game.js does
    if (tick % 30 === 0) {
      sim.drainEvents();
    }

    // Validate full renderState and hudSnapshot every 10 ticks (and first/last ticks)
    if (tick % 10 === 0 || tick === 9999) {
      const hud = sim.getHudSnapshot(tick % 2 === 0);
      const rs = sim.getRenderState();
      assertAllFiniteNumbers(hud, `hud@tick${tick}`);
      assertAllFiniteNumbers(rs, `renderState@tick${tick}`);

      assert.ok(hud.hp >= 0 && hud.hp <= hud.hpMax, `hp out of bounds at tick ${tick}: ${hud.hp}/${hud.hpMax}`);
      assert.ok(hud.oil >= 0 && hud.oil <= hud.oilMax, `oil out of bounds at tick ${tick}: ${hud.oil}/${hud.oilMax}`);
      assert.ok(hud.combo >= COMBO.min && hud.combo <= COMBO.max, `combo out of bounds at tick ${tick}: ${hud.combo}`);
    }
  }
});

// ============================================================================
// 2. ALL 9 RELICS VERIFICATION
// ============================================================================

test('all 9 relics alter simulation stats and gameplay behavior as specified', () => {
  // Helper to start run and pick one specific relic after Wave 1
  function simWithRelic(relicId, levels = 1, seed = 111) {
    const sim = createSimulation({ rng: createSeededRng(seed) });
    sim.startNewRun();
    for (let l = 0; l < levels; l++) {
      assert.equal(advanceToRelicSelect(sim), true);
      assert.equal(sim.selectRelic(relicId), true);
    }
    stepSeconds(sim, 0.1, { pointerActive: true, targetAngle: 0, overburn: false }, 0.05);
    return sim;
  }

  // Baseline without relics
  const baseSim = createSimulation({ rng: createSeededRng(111) });
  baseSim.startNewRun();
  stepSeconds(baseSim, 0.1, { pointerActive: true, targetAngle: 0, overburn: false }, 0.05);
  const baseBeam = { ...baseSim.getRenderState().beam };

  // 1. fresnel_lens: +25% range, +15% dps
  {
    const sim = simWithRelic('fresnel_lens', 2);
    const bm = sim.getRenderState().beam;
    assert.ok(Math.abs(bm.range - baseBeam.range * 1.5) < 1e-6, `fresnel range expected ${baseBeam.range * 1.5}, got ${bm.range}`);
    assert.ok(Math.abs(bm.dps - baseBeam.dps * 1.3) < 1e-6, `fresnel dps expected ${baseBeam.dps * 1.3}, got ${bm.dps}`);
  }

  // 2. prismatic_mirror: +28% halfAngle, +20% guideMult
  {
    const sim = simWithRelic('prismatic_mirror', 2);
    const bm = sim.getRenderState().beam;
    assert.ok(Math.abs(bm.halfAngle - Math.min(0.85, baseBeam.halfAngle * 1.56)) < 1e-6);
    assert.ok(Math.abs(bm.guideMult - baseBeam.guideMult * 1.4) < 1e-6);
  }

  // 3. refined_oil: +25 oilMax, +25 immediate oil, -22% drain
  {
    const sim = createSimulation({ rng: createSeededRng(113) });
    sim.startNewRun();
    // Drain some oil first
    stepSeconds(sim, 4.0, { pointerActive: true, targetAngle: 0, overburn: true }, 0.05);
    assert.equal(advanceToRelicSelect(sim), true);
    const oilBefore = sim.getRenderState().lighthouse.oil;
    assert.equal(sim.selectRelic('refined_oil'), true);
    assert.equal(sim.getHudSnapshot().oilMax, LIGHTHOUSE.maxOil + 25);
    assert.ok(
      Math.abs(sim.getRenderState().lighthouse.oil - Math.min(LIGHTHOUSE.maxOil + 25, oilBefore + 25)) < 1e-6,
      'refined_oil must grant +25 oil immediately'
    );
    // Measure drain over 2s normal beam
    const oilStart = sim.getRenderState().lighthouse.oil;
    stepSeconds(sim, 2.0, { pointerActive: true, targetAngle: 0, overburn: false }, 0.05);
    const drained = oilStart - sim.getRenderState().lighthouse.oil;
    const expectedDrain = BEAM.normal.oilPerSec * (1 - 0.22) * 2.0;
    assert.ok(Math.abs(drained - expectedDrain) < 0.05, `expected oil drain ~${expectedDrain}, got ${drained}`);
  }

  // 4. solar_pulse: -25% cooldown (min 5), +30% radius, +30 damage
  {
    const sim = simWithRelic('solar_pulse', 2);
    const rs = sim.getRenderState();
    rs.enemies.length = 0;
    const farEnemy = makeDummyEnemy({ x: 350, y: 0, hp: 200, hpMax: 200 }); // outside base 250, inside 250*1.6=400
    rs.enemies.push(farEnemy);
    assert.equal(sim.triggerPulse(), true);
    assert.equal(sim.getHudSnapshot().pulseCooldownMax, PULSE.cooldown * 0.5);
    stepSeconds(sim, 0.55, { pointerActive: true, targetAngle: Math.PI, overburn: false }, 0.05);
    const expectedDmg = PULSE.damage + 60;
    assert.equal(farEnemy.hp, 200 - expectedDmg, `solar_pulse Lv2 must hit at 350u for ${expectedDmg} dmg`);
  }

  // 5. fog_bell: +35% guideMult, shield on illuminated ship, rescue shockwave (25*lvl dmg, r=120)
  {
    const sim = simWithRelic('fog_bell', 1);
    const rs = sim.getRenderState();
    assert.ok(Math.abs(rs.beam.guideMult - baseBeam.guideMult * 1.35) < 1e-6);
    rs.reefs.length = 0;
    rs.ships.length = 0;
    rs.enemies.length = 0;
    const ship = makeDummyShip({ x: 180, y: 0, guideProgress: 95 });
    const nearbyEnemy = makeDummyEnemy({ x: 180, y: 70, hp: 50, hpMax: 50 });
    rs.ships.push(ship);
    rs.enemies.push(nearbyEnemy);
    stepSeconds(sim, 0.5, { pointerActive: true, targetAngle: 0, overburn: false }, 0.05);
    assert.equal(ship.shield, 1, 'fog_bell must grant 1 shield');
    assert.equal(ship.rescued, true, 'ship should complete rescue');
    assert.equal(nearbyEnemy.hp, 25, 'fog_bell rescue shockwave must deal 25 dmg at Lv1');
  }

  // 6. voltaic_arc: chains lightning every 0.6s to nearby unlit enemies (Lv1: 2 targets, 18 dmg)
  {
    const sim = simWithRelic('voltaic_arc', 1);
    const rs = sim.getRenderState();
    rs.enemies.length = 0;
    const lit = makeDummyEnemy({ x: 200, y: 0, hp: 300, hpMax: 300, armored: true });
    const near1 = makeDummyEnemy({ x: 200, y: 80, hp: 100, hpMax: 100 });
    const near2 = makeDummyEnemy({ x: 200, y: -80, hp: 100, hpMax: 100 });
    const near3 = makeDummyEnemy({ x: 200, y: 110, hp: 100, hpMax: 100 });
    rs.enemies.push(lit, near1, near2, near3);
    stepSeconds(sim, 0.65, { pointerActive: true, targetAngle: 0, overburn: false }, 0.05);
    assert.equal(near1.hp, 100 - 18, 'voltaic_arc Lv1 should deal 18 dmg to nearest target 1');
    assert.equal(near2.hp, 100 - 18, 'voltaic_arc Lv1 should deal 18 dmg to nearest target 2');
    assert.equal(near3.hp, 100, 'voltaic_arc Lv1 should cap at 2 targets');
  }

  // 7. reinforced_hull: +30 hpMax, +35 immediate hp, 15% damage reduction (cap 40%)
  {
    const sim = createSimulation({ rng: createSeededRng(117) });
    sim.startNewRun();
    const rs = sim.getRenderState();
    rs.enemies.length = 0;
    // Hit lighthouse for 20 raw damage first
    rs.enemies.push(makeDummyEnemy({ x: 40, y: 0, speed: 100, damage: 20 }));
    stepSeconds(sim, 0.15, { pointerActive: true, targetAngle: Math.PI, overburn: false }, 0.05);
    assert.equal(sim.getHudSnapshot().hp, 80);

    assert.equal(advanceToRelicSelect(sim), true); // +15 wave repair -> 95
    assert.equal(sim.selectRelic('reinforced_hull'), true); // +30 hpMax (130), +35 hp (130)
    assert.equal(sim.getHudSnapshot().hpMax, 130);
    assert.equal(sim.getHudSnapshot().hp, 130);

    // Take 20 raw dmg with Lv1 (15% reduction -> 17 dmg)
    const rs2 = sim.getRenderState();
    rs2.enemies.length = 0;
    rs2.enemies.push(makeDummyEnemy({ x: 40, y: 0, speed: 100, damage: 20 }));
    stepSeconds(sim, 0.15, { pointerActive: true, targetAngle: Math.PI, overburn: false }, 0.05);
    assert.equal(sim.getHudSnapshot().hp, 130 - 17, 'reinforced_hull Lv1 must reduce 20 dmg to 17');
  }

  // 8. golden_compass: +35% score, +30% oil gain from barrels/ships
  {
    const sim = simWithRelic('golden_compass', 1);
    const rs = sim.getRenderState();
    rs.barrels.length = 0;
    // Drain oil so we can measure exact oil gain
    stepSeconds(sim, 4.0, { pointerActive: true, targetAngle: Math.PI, overburn: true }, 0.05);
    stepSeconds(sim, 0.6, { pointerActive: true, targetAngle: 0, overburn: false }, 0.05);
    rs.barrels.length = 0;
    rs.barrels.push({
      id: 777001,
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
    const scoreBefore = sim.getHudSnapshot().score;
    const oilBefore = sim.getRenderState().lighthouse.oil;
    stepSeconds(sim, 0.65, { pointerActive: true, targetAngle: 0, overburn: false }, 0.05);
    const expectedScoreGain = Math.round(BARREL.score * 1.35);
    const expectedOilGain = Math.round(BARREL.oilGain * 1.3);
    assert.equal(sim.getHudSnapshot().score - scoreBefore, expectedScoreGain, 'golden_compass must boost barrel score by 35%');
    const netOilGain = sim.getRenderState().lighthouse.oil - oilBefore + BEAM.normal.oilPerSec * 0.65;
    assert.ok(Math.abs(netOilGain - expectedOilGain) < 0.6, `golden_compass must boost oil gain to ~${expectedOilGain}, got ${netOilGain}`);
  }

  // 9. twin_beacon: rear beam at angle+PI, 55% range, 60% dps, 70% guideMult, no extra oil cost
  {
    const sim = simWithRelic('twin_beacon', 1);
    const rs = sim.getRenderState();
    assert.ok(rs.twinBeam !== null, 'twin_beacon must create twinBeam');
    assert.ok(Math.abs(Math.abs(rs.twinBeam.angle - rs.beam.angle) - Math.PI) < 1e-4, 'twinBeam must face 180 deg opposite');
    assert.ok(Math.abs(rs.twinBeam.range - rs.beam.range * 0.55) < 1e-6);
    assert.ok(Math.abs(rs.twinBeam.dps - rs.beam.dps * 0.6) < 1e-6);
    assert.ok(Math.abs(rs.twinBeam.guideMult - rs.beam.guideMult * 0.7) < 1e-6);

    // Verify rear beam actually damages an enemy behind the lighthouse
    rs.enemies.length = 0;
    const rearEnemy = makeDummyEnemy({ x: -140, y: 0, hp: 100, hpMax: 100 });
    rs.enemies.push(rearEnemy);
    const oilStart = rs.lighthouse.oil;
    stepSeconds(sim, 0.5, { pointerActive: true, targetAngle: 0, overburn: false }, 0.05);
    assert.ok(rearEnemy.hp < 100, 'twinBeam must damage enemy behind lighthouse');
    const oilDrained = oilStart - sim.getRenderState().lighthouse.oil;
    assert.ok(Math.abs(oilDrained - BEAM.normal.oilPerSec * 0.5) < 0.05, 'twinBeam must not drain extra oil');
  }
});

// ============================================================================
// 3. FULL CAMPAIGN FLOW -> ENDLESS -> GAMEOVER -> CLEAN startNewRun()
// ============================================================================

test('full campaign flow W1->W5->victory->continueEndless->W6+->gameover->clean startNewRun()', () => {
  const sim = createSimulation({ rng: createSeededRng(314159) });
  sim.startNewRun();
  assert.equal(sim.getHudSnapshot().wave, 1);
  assert.equal(sim.getHudSnapshot().mode, 'campaign');

  // Waves 1 -> 4
  const picks = ['twin_beacon', 'fresnel_lens', 'refined_oil', 'reinforced_hull'];
  for (let w = 1; w <= 4; w++) {
    assert.equal(sim.getHudSnapshot().wave, w);
    assert.equal(advanceToRelicSelect(sim), true, `Wave ${w} should complete`);
    assert.equal(sim.selectRelic(picks[w - 1]), true);
  }

  // Wave 5 (Boss)
  assert.equal(sim.getHudSnapshot().wave, 5);
  assert.equal(sim.getHudSnapshot().isBossWave, true);
  for (let s = 0; s < 14 && !sim.getRenderState().boss; s++) {
    sim.getRenderState().enemies.length = 0;
    stepSeconds(sim, 1.0, { pointerActive: true, targetAngle: 0, overburn: false }, 0.05);
  }
  assert.ok(sim.getHudSnapshot().boss !== null, 'Leviathan must spawn in Wave 5');
  assert.equal(defeatActiveBossByBeam(sim), true);
  assert.equal(sim.getHudSnapshot().state, GAME_STATES.VICTORY);

  // Endless mode Wave 6 -> 7
  assert.equal(sim.continueEndless(), true);
  assert.equal(sim.getHudSnapshot().state, GAME_STATES.RELIC_SELECT);
  assert.equal(sim.getHudSnapshot().mode, 'endless');
  assert.equal(sim.selectRelic('voltaic_arc'), true);
  assert.equal(sim.getHudSnapshot().wave, 6);
  assert.equal(sim.getHudSnapshot().mode, 'endless');

  assert.equal(advanceToRelicSelect(sim), true);
  assert.equal(sim.selectRelic('fog_bell'), true);
  assert.equal(sim.getHudSnapshot().wave, 7);

  // Trigger Game Over in Endless Mode
  const rs = sim.getRenderState();
  rs.enemies.length = 0;
  for (let i = 0; i < 30; i++) {
    rs.enemies.push(makeDummyEnemy({ id: 990000 + i, x: 40, y: 0, speed: 90, damage: 15 }));
  }
  stepSeconds(sim, 0.3, { pointerActive: true, targetAngle: Math.PI, overburn: false }, 0.05);
  assert.equal(sim.getHudSnapshot().state, GAME_STATES.GAMEOVER);
  assert.equal(sim.getHudSnapshot().hp, 0);

  // startNewRun() must cleanly reset EVERY field without any leaked state from previous run
  sim.drainEvents();
  sim.startNewRun();
  const freshHud = sim.getHudSnapshot();
  const freshRs = sim.getRenderState();

  assert.equal(freshHud.state, GAME_STATES.PLAYING);
  assert.equal(freshHud.mode, 'campaign');
  assert.equal(freshHud.wave, 1);
  assert.equal(freshHud.hp, LIGHTHOUSE.maxHp);
  assert.equal(freshHud.hpMax, LIGHTHOUSE.maxHp);
  assert.equal(freshHud.oil, LIGHTHOUSE.maxOil);
  assert.equal(freshHud.oilMax, LIGHTHOUSE.maxOil);
  assert.equal(freshHud.lowOil, false);
  assert.equal(freshHud.overburnActive, false);
  assert.equal(freshHud.score, 0);
  assert.equal(freshHud.combo, COMBO.min);
  assert.equal(freshHud.comboStreak, 0);
  assert.equal(freshHud.shipsRescued, 0);
  assert.equal(freshHud.shipsLost, 0);
  assert.equal(freshHud.enemiesDefeated, 0);
  assert.deepEqual(freshHud.relics, []);
  assert.equal(freshHud.boss, null);
  assert.equal(freshRs.twinBeam, null, 'twinBeam from previous run must NOT leak into new run');
  assert.equal(freshRs.beam.range, BEAM.normal.range, 'beam.range from previous run must NOT leak into new run');
  assert.equal(freshRs.beam.dps, BEAM.normal.dps, 'beam.dps from previous run must NOT leak into new run');
});

// ============================================================================
// 4. LIFECYCLE (pause/resume/returnToTitle) & RESOURCE/COMBO BOUNDS
// ============================================================================

test('pause/resume, returnToTitle, and strict hp/oil/combo bounds (max x4)', () => {
  const sim = createSimulation({ rng: createSeededRng(4242) });

  // Cannot pause or resume on title
  assert.equal(sim.pause(), false);
  assert.equal(sim.resume(), false);

  sim.startNewRun();
  stepSeconds(sim, 1.0, { pointerActive: true, targetAngle: 0, overburn: true }, 0.05);
  assert.equal(sim.pause(), true);
  assert.equal(sim.pause(), false, 'double pause returns false');
  assert.equal(sim.getHudSnapshot().overburnActive, false, 'pause clears overburn');

  const pausedSnapshot = sim.getHudSnapshot();
  stepSeconds(sim, 3.0, { pointerActive: true, targetAngle: 1.5, overburn: true }, 0.05);
  assert.equal(sim.getHudSnapshot().waveTimeLeft, pausedSnapshot.waveTimeLeft, 'paused simulation must not advance wave timer');
  assert.equal(sim.getHudSnapshot().oil, pausedSnapshot.oil, 'paused simulation must not drain oil');

  assert.equal(sim.resume(), true);
  assert.equal(sim.resume(), false, 'double resume returns false');

  // Test combo ceiling at x4.0 after 10 consecutive ship rescues & oil clamped to oilMax
  const rs = sim.getRenderState();
  rs.reefs.length = 0;
  rs.enemies.length = 0;
  rs.ships.length = 0;
  for (let i = 0; i < 10; i++) {
    rs.ships.push(makeDummyShip({ id: 550000 + i, x: 180, y: 0, guideProgress: 99 }));
  }
  stepSeconds(sim, 0.25, { pointerActive: true, targetAngle: 0, overburn: false }, 0.05);
  const hud = sim.getHudSnapshot();
  assert.equal(hud.shipsRescued, 10);
  assert.equal(hud.combo, 4.0, 'combo must cap strictly at x4.0');
  assert.ok(hud.oil <= hud.oilMax, 'oil must never exceed oilMax');
  assert.ok(hud.hp <= hud.hpMax, 'hp must never exceed hpMax');

  // Heavy hit (>= 18 dmg) breaks combo back to 1.0
  rs.enemies.push(makeDummyEnemy({ id: 559000, x: 40, y: 0, speed: 100, damage: 20 }));
  stepSeconds(sim, 0.15, { pointerActive: true, targetAngle: Math.PI, overburn: false }, 0.05);
  assert.equal(sim.getHudSnapshot().combo, 1.0, 'heavy hit >= 18 must break combo');

  // Advance to Wave 2 then returnToTitle() and verify clean title state
  assert.equal(advanceToRelicSelect(sim), true);
  assert.equal(sim.selectRelic('twin_beacon'), true);
  stepSeconds(sim, 0.2, { pointerActive: true, targetAngle: 0, overburn: false }, 0.05);
  sim.returnToTitle();
  const titleHud = sim.getHudSnapshot();
  assert.equal(titleHud.state, GAME_STATES.TITLE);
  assert.equal(titleHud.wave, 1, 'returnToTitle should reset wave to 1');
  assert.equal(sim.getRenderState().twinBeam, null, 'returnToTitle should clear twinBeam');
});

// ============================================================================
// 5. BOSS KILL EDGE CASES & PHASE 3 FATAL CHARGE CRASH CHECK
// ============================================================================

test('EDGE CASE: killing Leviathan with Solar Pulse triggers Victory (not zombie 0-HP boss)', () => {
  const sim = createSimulation({ rng: createSeededRng(7771) });
  sim.startNewRun();
  for (let w = 1; w <= 4; w++) {
    assert.equal(advanceToRelicSelect(sim), true);
    assert.equal(sim.selectRelic('fresnel_lens'), true);
  }
  for (let s = 0; s < 14 && !sim.getRenderState().boss; s++) {
    sim.getRenderState().enemies.length = 0;
    stepSeconds(sim, 1.0, { pointerActive: true, targetAngle: 0, overburn: false }, 0.05);
  }
  const rs = sim.getRenderState();
  assert.ok(rs.boss !== null);
  feedOilViaBarrels(sim, 80);
  // Bring boss within Solar Pulse radius and below PULSE.damage (55)
  rs.boss.hp = 30;
  rs.boss.orbitRadius = 180;
  rs.boss.x = 180;
  rs.boss.y = 0;

  assert.equal(sim.triggerPulse(), true);
  stepSeconds(sim, 0.6, { pointerActive: true, targetAngle: Math.PI, overburn: false }, 0.05);

  assert.equal(sim.getHudSnapshot().state, GAME_STATES.VICTORY, 'Solar Pulse killing blow on Leviathan must trigger Victory');
  assert.equal(sim.getRenderState().boss, null, 'Defeated Leviathan must be cleared');
});

test('EDGE CASE: killing Leviathan with Weak Point Break bonus (-120) triggers Victory', () => {
  const sim = createSimulation({ rng: createSeededRng(7772) });
  sim.startNewRun();
  for (let w = 1; w <= 4; w++) {
    assert.equal(advanceToRelicSelect(sim), true);
    assert.equal(sim.selectRelic('fresnel_lens'), true);
  }
  for (let s = 0; s < 14 && !sim.getRenderState().boss; s++) {
    sim.getRenderState().enemies.length = 0;
    stepSeconds(sim, 1.0, { pointerActive: true, targetAngle: 0, overburn: false }, 0.05);
  }
  const rs = sim.getRenderState();
  assert.ok(rs.boss !== null);
  feedOilViaBarrels(sim, 80);
  // Set boss to Phase 3 (consistent with hp=80 < 33%), and weak point HP = 5
  rs.boss.phase = 3;
  rs.boss.hp = 80;
  rs.boss.weakPoints[0].hp = 5;
  const wp = rs.boss.weakPoints[0];
  const ang = Math.atan2(wp.y, wp.x);
  stepSeconds(sim, 0.8, { pointerActive: true, targetAngle: ang, overburn: true }, 0.05);

  assert.equal(sim.getHudSnapshot().state, GAME_STATES.VICTORY, 'Weak point break killing blow must trigger Victory');
  assert.equal(sim.getRenderState().boss, null, 'Defeated Leviathan must be cleared');
});

test('EDGE CASE: Leviathan Phase 3 charge killing lighthouse transitions cleanly to GameOver without throwing', () => {
  const sim = createSimulation({ rng: createSeededRng(7773) });
  sim.startNewRun();
  for (let w = 1; w <= 4; w++) {
    assert.equal(advanceToRelicSelect(sim), true);
    assert.equal(sim.selectRelic('fresnel_lens'), true);
  }
  for (let s = 0; s < 14 && !sim.getRenderState().boss; s++) {
    sim.getRenderState().enemies.length = 0;
    stepSeconds(sim, 1.0, { pointerActive: true, targetAngle: 0, overburn: false }, 0.05);
  }
  const rs = sim.getRenderState();
  assert.ok(rs.boss !== null);
  // Reduce lighthouse HP below BOSS.chargeDamage (26) using moths
  rs.enemies.length = 0;
  for (let i = 0; i < 11; i++) {
    rs.enemies.push(makeDummyEnemy({ id: 880000 + i, x: 40, y: 0, speed: 90, damage: 8 }));
  }
  stepSeconds(sim, 0.15, { pointerActive: true, targetAngle: Math.PI, overburn: false }, 0.05);
  assert.ok(sim.getHudSnapshot().hp > 0 && sim.getHudSnapshot().hp <= BOSS.chargeDamage);

  // Put Leviathan into Phase 3 active charge about to impact lighthouse
  rs.boss.phase = 3;
  rs.boss.chargeState = 'charging';
  rs.boss.x = 70;
  rs.boss.y = 0;

  assert.doesNotThrow(() => {
    stepSeconds(sim, 0.15, { pointerActive: true, targetAngle: Math.PI, overburn: false }, 0.05);
  }, 'Fatal Phase 3 Leviathan charge must not throw TypeError');
  assert.equal(sim.getHudSnapshot().state, GAME_STATES.GAMEOVER);
});

test('EDGE CASE: selecting already-maxed refined_oil or reinforced_hull does not inflate oilMax/hpMax past cap', () => {
  const sim = createSimulation({ rng: createSeededRng(7774) });
  sim.startNewRun();
  for (let i = 0; i < 3; i++) {
    assert.equal(advanceToRelicSelect(sim), true);
    assert.equal(sim.selectRelic('refined_oil'), true);
  }
  const maxOilAtLv3 = sim.getHudSnapshot().oilMax;
  assert.equal(maxOilAtLv3, LIGHTHOUSE.maxOil + 75);

  assert.equal(advanceToRelicSelect(sim), true);
  assert.equal(sim.selectRelic('refined_oil'), true);
  assert.equal(
    sim.getHudSnapshot().oilMax,
    maxOilAtLv3,
    'Selecting maxed refined_oil must not increase oilMax beyond Lv3 cap'
  );
});

// ============================================================================
// 6. CONTRACT, PALETTE, RENDERER SMOKE & STANDALONE BUNDLE AUDIT
// ============================================================================

test('standalone bundle dist/farol-de-ambar.html is self-contained with zero external resources or purple clichés', () => {
  const distPath = path.join(ROOT_DIR, 'dist', 'farol-de-ambar.html');
  assert.equal(fs.existsSync(distPath), true, 'dist/farol-de-ambar.html must exist');
  const html = fs.readFileSync(distPath, 'utf8');

  assert.equal(/<script\b[^>]*\bsrc\s*=/i.test(html), false, 'must not have <script src=>');
  assert.equal(/<link\b[^>]*rel=["']?stylesheet["']?[^>]*\bhref\s*=/i.test(html), false, 'must not have <link rel="stylesheet" href=>');

  // Allow ONLY inline data: URI favicon <link rel="icon" ... href="data:...">
  const linkTags = html.match(/<link\b[^>]*>/gi) || [];
  for (const tag of linkTags) {
    const isInlineIcon = /\brel\s*=\s*["']?icon["']?/i.test(tag) && /\bhref\s*=\s*["']data:/i.test(tag);
    assert.equal(isInlineIcon, true, `Unexpected external <link> tag in standalone HTML: ${tag}`);
  }

  const urls = (html.match(/https?:\/\/[^\s"'<>)]+/gi) || []).filter(
    (u) => u !== 'http://www.w3.org/2000/svg' && u !== 'http://www.w3.org/2000/svg%27'
  );
  assert.deepEqual(urls, [], `Unexpected external URLs in standalone HTML: ${urls.join(', ')}`);

  // Check zero purple/violet hex or rgb in styles.css and renderer.js
  for (const rel of ['src/ui/styles.css', 'src/engine/renderer.js']) {
    const src = fs.readFileSync(path.join(ROOT_DIR, rel), 'utf8');
    const hexes = [...new Set(src.match(/#[0-9a-fA-F]{3,8}\b/g) || [])];
    for (const h of hexes) {
      const raw = h.slice(1);
      let r, g, b;
      if (raw.length === 3) {
        r = parseInt(raw[0] + raw[0], 16);
        g = parseInt(raw[1] + raw[1], 16);
        b = parseInt(raw[2] + raw[2], 16);
      } else if (raw.length === 6 || raw.length === 8) {
        r = parseInt(raw.slice(0, 2), 16);
        g = parseInt(raw.slice(2, 4), 16);
        b = parseInt(raw.slice(4, 6), 16);
      } else continue;
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const d = max - min;
      const sat = max === 0 ? 0 : d / max;
      let hue = 0;
      if (d > 0) {
        if (max === r) hue = ((g - b) / d + (g < b ? 6 : 0)) * 60;
        else if (max === g) hue = ((b - r) / d + 2) * 60;
        else hue = ((r - g) / d + 4) * 60;
      }
      assert.ok(!(sat > 0.18 && hue >= 250 && hue <= 325), `Forbidden purple/violet hex ${h} in ${rel}`);
    }
  }
});

test('renderer.js renders all entity types cleanly without throwing on mock 2D context', () => {
  const noop = () => {};
  const gradStub = { addColorStop: noop };
  const ctxStub = {
    save: noop,
    restore: noop,
    setTransform: noop,
    translate: noop,
    scale: noop,
    rotate: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    quadraticCurveTo: noop,
    arc: noop,
    ellipse: noop,
    roundRect: noop,
    fill: noop,
    stroke: noop,
    fillRect: noop,
    strokeRect: noop,
    setLineDash: noop,
    fillText: noop,
    strokeText: noop,
    createRadialGradient: () => gradStub,
    createLinearGradient: () => gradStub,
  };
  const canvasStub = {
    width: 1280,
    height: 720,
    style: {},
    getContext: () => ctxStub,
  };

  const renderer = createRenderer(canvasStub);
  renderer.resize(1280, 720, 2);

  const sim = createSimulation({ rng: createSeededRng(999) });
  sim.startNewRun();
  for (let w = 1; w <= 4; w++) {
    assert.equal(advanceToRelicSelect(sim), true);
    assert.equal(sim.selectRelic(w === 1 ? 'twin_beacon' : 'voltaic_arc'), true);
  }
  for (let s = 0; s < 14 && !sim.getRenderState().boss; s++) {
    stepSeconds(sim, 1.0, { pointerActive: true, targetAngle: 0, overburn: false }, 0.05);
  }
  sim.triggerPulse();
  stepSeconds(sim, 0.2, { pointerActive: true, targetAngle: 0.4, overburn: true }, 0.05);

  assert.doesNotThrow(() => {
    renderer.render(sim.getRenderState());
  });
});
