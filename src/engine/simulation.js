import {
  BARREL,
  BEAM,
  BOSS,
  COMBO,
  ENEMIES,
  GAME_STATES,
  LIGHTHOUSE,
  PALETTE,
  PULSE,
  RELICS,
  RELICS_BY_ID,
  SHIPS,
  WORLD,
  getWaveConfig,
} from './constants.js';

const TWO_PI = Math.PI * 2;

function clamp(val, min, max) {
  return val < min ? min : val > max ? max : val;
}

function normalizeAngle(angle) {
  let a = angle % TWO_PI;
  if (a > Math.PI) a -= TWO_PI;
  if (a < -Math.PI) a += TWO_PI;
  return a;
}

function angleDiff(target, current) {
  return normalizeAngle(target - current);
}

function hypot(dx, dy) {
  return Math.sqrt(dx * dx + dy * dy);
}

function toRoman(num) {
  const map = [
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ];
  let n = Math.max(1, Math.floor(num));
  let out = '';
  for (const [val, sym] of map) {
    while (n >= val) {
      out += sym;
      n -= val;
    }
  }
  return out;
}

export function createSimulation(options = {}) {
  const rng = typeof options.rng === 'function' ? options.rng : Math.random;

  let nextId = 1;
  function uid() {
    return nextId++;
  }

  function randRange(min, max) {
    return min + rng() * (max - min);
  }

  function pickWeighted(weights) {
    let total = 0;
    const entries = Object.entries(weights);
    for (let i = 0; i < entries.length; i++) {
      if (entries[i][1] > 0) total += entries[i][1];
    }
    if (total <= 0) return entries[0][0];
    let r = rng() * total;
    for (let i = 0; i < entries.length; i++) {
      const [key, w] = entries[i];
      if (w <= 0) continue;
      r -= w;
      if (r <= 0) return key;
    }
    return entries[entries.length - 1][0];
  }

  // Core state
  let state = GAME_STATES.TITLE;
  let mode = 'campaign';
  let time = 0;
  let runDuration = 0;
  let hitStop = 0;

  // Wave state
  let wave = 1;
  let waveConfig = getWaveConfig(1);
  let waveElapsed = 0;
  let waveTimeLeft = waveConfig.duration;
  let bossPreludeTimer = 0;
  let bossSpawnedInWave = false;
  let stormIntensity = 0.35;

  // Lighthouse & resources
  let hpMax = LIGHTHOUSE.maxHp;
  let hp = hpMax;
  let oilMax = LIGHTHOUSE.maxOil;
  let oil = oilMax;
  let lowOil = false;
  let lighthouseHurtTimer = 0;

  // Beam state
  let beamAngle = -Math.PI * 0.35;
  let overburnActive = false;
  let burningTargets = 0;

  const beamState = {
    angle: beamAngle,
    halfAngle: BEAM.normal.halfAngle,
    range: BEAM.normal.range,
    dps: BEAM.normal.dps,
    guideMult: BEAM.normal.guideMult,
    armorPen: BEAM.normal.armorPen,
    mode: 'normal',
    overburn: false,
    lowOil: false,
    active: true,
  };

  let twinBeamState = null;

  // Pulse
  let pulseCooldown = 0;
  let pulseCooldownMax = PULSE.cooldown;

  // Score & stats
  let score = 0;
  let comboStreak = 0;
  let combo = COMBO.min;
  let maxCombo = COMBO.min;
  let shipsRescued = 0;
  let shipsLost = 0;
  let enemiesDefeated = 0;

  // Relics
  const relicLevels = {};
  let pendingRelicChoices = [];
  let pendingNextWave = 2;

  // Spawners & timers
  let enemySpawnTimer = 2.0;
  let shipSpawnTimer = 4.0;
  let barrelSpawnTimer = 8.0;
  let voltaicTimer = 0;
  let lightningTimer = 7.0;
  let lightningFlash = 0;

  // Announcement banner
  let announcement = null;
  let announcementTimer = 0;

  // Camera shake
  const shake = {
    intensity: 0,
    x: 0,
    y: 0,
  };

  // World entities
  let reefs = [];
  let ships = [];
  let barrels = [];
  let enemies = [];
  let projectiles = [];
  let pulses = [];
  let arcs = [];
  let particles = [];
  let floatingTexts = [];
  let boss = null;

  // Event queue
  let events = [];

  function pushEvent(ev) {
    events.push(ev);
  }

  function setAnnouncement(text, tone = 'info', duration = 3.2) {
    announcement = { text, tone };
    announcementTimer = duration;
  }

  function addShake(amount) {
    shake.intensity = Math.min(20, Math.max(shake.intensity, amount));
  }

  function getRelicLevel(id) {
    return relicLevels[id] || 0;
  }

  function getScoreMultiplier() {
    return 1 + 0.35 * getRelicLevel('golden_compass');
  }

  function getOilGainMultiplier() {
    return 1 + 0.3 * getRelicLevel('golden_compass');
  }

  function getDamageReduction() {
    return Math.min(0.4, 0.15 * getRelicLevel('reinforced_hull'));
  }

  function getPulseStats() {
    const lvl = getRelicLevel('solar_pulse');
    return {
      cooldownMax: Math.max(5, PULSE.cooldown * (1 - 0.25 * lvl)),
      radius: PULSE.radius * (1 + 0.3 * lvl),
      damage: PULSE.damage + 30 * lvl,
    };
  }

  function spawnParticles(x, y, count, opts = {}) {
    const {
      color = PALETTE.amber,
      speedMin = 20,
      speedMax = 90,
      sizeMin = 1.8,
      sizeMax = 4.2,
      lifeMin = 0.25,
      lifeMax = 0.7,
      drag = 0.94,
      targetX = null,
      targetY = null,
      kind = 'spark',
    } = opts;
    for (let i = 0; i < count; i++) {
      if (particles.length >= 260) {
        particles.shift();
      }
      const a = randRange(0, TWO_PI);
      const spd = randRange(speedMin, speedMax);
      const life = randRange(lifeMin, lifeMax);
      particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: randRange(sizeMin, sizeMax),
        life,
        maxLife: life,
        color,
        drag,
        targetX,
        targetY,
        kind,
      });
    }
  }

  function spawnFloatingText(x, y, text, color = PALETTE.ivory, scale = 1.0) {
    if (floatingTexts.length >= 36) {
      floatingTexts.shift();
    }
    floatingTexts.push({
      x,
      y,
      vy: -28,
      text,
      color,
      scale,
      life: 1.15,
      maxLife: 1.15,
    });
  }

  function transitionState(nextState) {
    if (state === nextState) return;
    const prevState = state;
    state = nextState;
    pushEvent({ type: 'state_change', nextState, prevState });
  }

  function generateReefs(count) {
    const placed = [];
    let attempts = 0;
    while (placed.length < count && attempts < 220) {
      attempts++;
      const angle = randRange(0, TWO_PI);
      const dist = randRange(WORLD.REEF_MIN_R, WORLD.REEF_MAX_R);
      const radius = randRange(23, 33);
      const x = Math.cos(angle) * dist;
      const y = Math.sin(angle) * dist;

      let valid = true;
      for (let i = 0; i < placed.length; i++) {
        const other = placed[i];
        const minCenterDist = radius + other.radius + WORLD.REEF_MIN_GAP;
        if (hypot(x - other.x, y - other.y) < minCenterDist) {
          valid = false;
          break;
        }
      }
      if (!valid) continue;

      const vertexCount = 9;
      const vertices = [];
      for (let v = 0; v < vertexCount; v++) {
        const va = (v / vertexCount) * TWO_PI;
        const vr = radius * randRange(0.76, 1.12);
        vertices.push({ x: Math.cos(va) * vr, y: Math.sin(va) * vr });
      }
      placed.push({
        id: uid(),
        x,
        y,
        radius,
        seed: randRange(0, 100),
        vertices,
      });
    }
    reefs = placed;
  }

  function findSafeWaterPosition(minR, maxR, pad = 28) {
    for (let attempt = 0; attempt < 40; attempt++) {
      const a = randRange(0, TWO_PI);
      const r = randRange(minR, maxR);
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      let ok = true;
      for (let i = 0; i < reefs.length; i++) {
        if (hypot(x - reefs[i].x, y - reefs[i].y) < reefs[i].radius + pad) {
          ok = false;
          break;
        }
      }
      if (ok) return { x, y };
    }
    const fallbackA = randRange(0, TWO_PI);
    const fallbackR = (minR + maxR) * 0.5;
    return { x: Math.cos(fallbackA) * fallbackR, y: Math.sin(fallbackA) * fallbackR };
  }

  function spawnBarrel(x = null, y = null) {
    let pos = x !== null && y !== null ? { x, y } : findSafeWaterPosition(BARREL.minRadius, BARREL.maxRadius, 34);
    const driftAngle = randRange(0, TWO_PI);
    const driftSpeed = randRange(5, 10);
    barrels.push({
      id: uid(),
      x: pos.x,
      y: pos.y,
      vx: Math.cos(driftAngle) * driftSpeed,
      vy: Math.sin(driftAngle) * driftSpeed,
      radius: BARREL.radius,
      age: 0,
      lifetime: BARREL.lifetime,
      focusProgress: 0,
      illuminated: false,
      bobPhase: randRange(0, TWO_PI),
    });
  }

  function spawnShip(forcedType = null) {
    const weights = { ...waveConfig.shipWeights };
    const compassLvl = getRelicLevel('golden_compass');
    if (compassLvl > 0 && weights.galleon > 0) {
      weights.galleon *= Math.pow(2, compassLvl);
    }
    const type = forcedType || pickWeighted(weights);
    const def = SHIPS[type] || SHIPS.schooner;

    const entryAngle = randRange(0, TWO_PI);
    const startX = Math.cos(entryAngle) * WORLD.SPAWN_RADIUS;
    const startY = Math.sin(entryAngle) * WORLD.SPAWN_RADIUS;

    // Pick a chord across the archipelago that passes at safe distance from lighthouse
    const side = rng() < 0.5 ? 1 : -1;
    const chordSpread = randRange(1.85, 2.55);
    const exitAngle = normalizeAngle(entryAngle + side * chordSpread);
    const exitX = Math.cos(exitAngle) * (WORLD.SPAWN_RADIUS + 55);
    const exitY = Math.sin(exitAngle) * (WORLD.SPAWN_RADIUS + 55);

    const heading = Math.atan2(exitY - startY, exitX - startX);
    const ship = {
      id: uid(),
      type: def.id,
      name: def.name,
      x: startX,
      y: startY,
      exitX,
      exitY,
      angle: heading,
      speed: def.speed,
      radius: def.radius,
      hp: def.hp,
      hpMax: def.hp,
      guideProgress: 0,
      guideRate: def.guideRate,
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
    ships.push(ship);

    if (def.id === 'galleon') {
      setAnnouncement('GALEÃO DOURADO AVISTADO!', 'gold', 2.8);
    }
    return ship;
  }

  function spawnEnemy(forcedType = null, posOverride = null) {
    const type = forcedType || pickWeighted(waveConfig.enemyWeights);
    const def = ENEMIES[type] || ENEMIES.moth;
    const hpScale = waveConfig.enemyHpScale || 1.0;

    if (type === 'moth' && !posOverride && !forcedType) {
      // Spawn pack of 2-4 moths
      const packSize = 2 + Math.floor(rng() * 3);
      const baseAngle = randRange(0, TWO_PI);
      for (let i = 0; i < packSize; i++) {
        const spread = (i - (packSize - 1) / 2) * 0.14;
        const a = baseAngle + spread;
        const r = WORLD.SPAWN_RADIUS + randRange(-8, 18);
        spawnSingleEnemy('moth', { x: Math.cos(a) * r, y: Math.sin(a) * r }, hpScale);
      }
      return;
    }

    spawnSingleEnemy(type, posOverride, hpScale);
  }

  function spawnSingleEnemy(type, posOverride = null, hpScale = 1.0) {
    const def = ENEMIES[type] || ENEMIES.moth;
    let x;
    let y;
    if (posOverride) {
      x = posOverride.x;
      y = posOverride.y;
    } else if (type === 'tentacle') {
      const pos = findSafeWaterPosition(def.minRadius, def.maxRadius, 32);
      x = pos.x;
      y = pos.y;
    } else {
      const a = randRange(0, TWO_PI);
      x = Math.cos(a) * WORLD.SPAWN_RADIUS;
      y = Math.sin(a) * WORLD.SPAWN_RADIUS;
    }

    const scaledHp = Math.round(def.hp * hpScale);
    const enemy = {
      id: uid(),
      type: def.id,
      x,
      y,
      vx: 0,
      vy: 0,
      angle: Math.atan2(-y, -x),
      radius: def.radius,
      hp: scaledHp,
      hpMax: scaledHp,
      speed: def.speed,
      damage: def.damage,
      score: def.score,
      armored: def.armored,
      burning: false,
      burningOverburn: false,
      deflecting: false,
      hitFlash: 0,
      phase: randRange(0, TWO_PI),
      // Tentacle specifics
      subState: type === 'tentacle' ? 'telegraph' : 'active',
      telegraphTimer: type === 'tentacle' ? def.telegraphTime : 0,
      attackTimer: type === 'tentacle' ? def.attackInterval * 0.55 : 0,
      whipAnim: 0,
      // Wraith specifics
      orbitDir: rng() < 0.5 ? 1 : -1,
      orbitRadius: type === 'wraith' ? randRange(def.orbitMinR, def.orbitMaxR) : 0,
      fogRadius: def.fogRadius || 0,
      fogClearedTimer: 0,
      swoopTimer: type === 'wraith' ? randRange(6.5, 9.5) : 0,
    };
    enemies.push(enemy);
    return enemy;
  }

  function createBossWeakPoints(phase) {
    const indices = phase === 1 ? [1, 3] : [1, 2, 4];
    const hpScale = 1 + BOSS.endlessHpScale * (waveConfig.endlessBossTier || 0);
    const wpHp = Math.round(BOSS.weakPointHp * hpScale);
    return indices.map((segIndex) => ({
      id: uid(),
      segmentIndex: segIndex,
      hp: wpHp,
      hpMax: wpHp,
      alive: true,
      burning: false,
      x: 0,
      y: 0,
    }));
  }

  function updateBossSegments(b) {
    if (!b) return;
    const baseAngle = b.angle;
    const segStep = 0.19;
    b.segments = [];
    for (let i = 0; i < BOSS.segmentCount; i++) {
      const segAngle = baseAngle - b.orbitDir * segStep * (i + 1);
      const sway = Math.sin(time * 3.8 - i * 0.9) * (8 + i * 2.5);
      let sx;
      let sy;
      if (b.chargeState === 'charging' || b.chargeState === 'recovering') {
        const backX = -Math.cos(b.heading);
        const backY = -Math.sin(b.heading);
        const perpX = -backY;
        const perpY = backX;
        const distBack = (i + 1) * 38;
        sx = b.x + backX * distBack + perpX * sway * 0.6;
        sy = b.y + backY * distBack + perpY * sway * 0.6;
      } else {
        const r = b.orbitRadius + sway;
        sx = Math.cos(segAngle) * r;
        sy = Math.sin(segAngle) * r;
      }
      b.segments.push({
        x: sx,
        y: sy,
        radius: Math.max(14, BOSS.segmentRadius - i * 1.8),
      });
    }
    for (let i = 0; i < b.weakPoints.length; i++) {
      const wp = b.weakPoints[i];
      const seg = b.segments[wp.segmentIndex] || b.segments[0];
      if (seg) {
        wp.x = seg.x;
        wp.y = seg.y;
      }
    }
  }

  function spawnBoss() {
    const tier = waveConfig.endlessBossTier || 0;
    const scaledMaxHp = Math.round(BOSS.maxHp * (1 + BOSS.endlessHpScale * tier));
    const startAngle = randRange(0, TWO_PI);
    boss = {
      id: uid(),
      name: tier > 0 ? BOSS.endlessName : BOSS.name,
      hp: scaledMaxHp,
      hpMax: scaledMaxHp,
      phase: 1,
      angle: startAngle,
      orbitRadius: BOSS.orbitRadius,
      orbitDir: 1,
      x: Math.cos(startAngle) * BOSS.orbitRadius,
      y: Math.sin(startAngle) * BOSS.orbitRadius,
      heading: normalizeAngle(startAngle + Math.PI * 0.5),
      headRadius: BOSS.headRadius,
      segments: [],
      weakPoints: createBossWeakPoints(1),
      stunTimer: 0,
      submerged: false,
      submergeTimer: BOSS.phase2SubmergeInterval,
      submergeCountdown: 0,
      projectileTimer: 2.8,
      summonTimer: 6.0,
      chargeState: 'none', // 'none' | 'telegraph' | 'charging' | 'recovering'
      chargeTimer: BOSS.phase3ChargeInterval,
      chargeTelegraphTimer: 0,
      chargeCancelProgress: 0,
      chargeTargetX: 0,
      chargeTargetY: 0,
      burning: false,
      hitFlash: 0,
    };
    updateBossSegments(boss);
    bossSpawnedInWave = true;
    addShake(12);
    pushEvent({ type: 'sfx', name: 'boss_horn', intensity: 1.2 });
    setAnnouncement(`${boss.name.toUpperCase()} EMERGIU!`, 'boss', 3.8);
  }

  function spawnBossProjectile(fromX, fromY, angleOffset = 0) {
    const baseAngle = Math.atan2(-fromY, -fromX) + angleOffset;
    projectiles.push({
      id: uid(),
      x: fromX,
      y: fromY,
      vx: Math.cos(baseAngle) * BOSS.projectileSpeed,
      vy: Math.sin(baseAngle) * BOSS.projectileSpeed,
      radius: BOSS.projectileRadius,
      hp: BOSS.projectileHp,
      hpMax: BOSS.projectileHp,
      damage: BOSS.projectileDamage,
      burning: false,
      life: 7.5,
    });
  }

  function buildSummary(outcome, cause) {
    return {
      outcome,
      mode,
      score: Math.round(score),
      waveReached: wave,
      shipsRescued,
      shipsLost,
      enemiesDefeated,
      maxCombo: Number(maxCombo.toFixed(1)),
      durationSec: Math.round(runDuration),
      cause,
      relics: getActiveRelicsList(),
    };
  }

  function getActiveRelicsList() {
    const list = [];
    for (let i = 0; i < RELICS.length; i++) {
      const r = RELICS[i];
      const level = getRelicLevel(r.id);
      if (level > 0) {
        list.push({
          id: r.id,
          name: r.name,
          level,
          icon: r.icon,
        });
      }
    }
    return list;
  }

  function damageLighthouse(rawAmount, sourceX = 0, sourceY = 0) {
    if (state !== GAME_STATES.PLAYING) return;
    const reduced = Math.max(1, Math.round(rawAmount * (1 - getDamageReduction())));
    hp = Math.max(0, hp - reduced);
    lighthouseHurtTimer = 0.45;
    addShake(reduced >= LIGHTHOUSE.heavyHitThreshold ? 11 : 7);
    pushEvent({ type: 'sfx', name: 'hit_lighthouse', intensity: reduced >= 18 ? 1.2 : 0.9 });
    spawnFloatingText(0, -48, `-${reduced} HP`, PALETTE.danger, 1.1);
    spawnParticles(
      sourceX * 0.25,
      sourceY * 0.25,
      14,
      { color: PALETTE.danger, speedMin: 40, speedMax: 130, sizeMin: 2, sizeMax: 4.5 }
    );

    if (reduced >= LIGHTHOUSE.heavyHitThreshold && comboStreak > 0) {
      comboStreak = 0;
      combo = COMBO.min;
      spawnFloatingText(0, -72, 'COMBO QUEBRADO', PALETTE.danger, 0.95);
    }

    if (hp <= 0) {
      boss = null;
      overburnActive = false;
      transitionState(GAME_STATES.GAMEOVER);
      pushEvent({ type: 'sfx', name: 'gameover_bell', intensity: 1.0 });
      pushEvent({
        type: 'gameover',
        summary: buildSummary('gameover', 'A lanterna cedeu à tempestade abissal.'),
      });
    }
  }

  function addOil(amount) {
    oil = clamp(oil + amount, 0, oilMax);
    if (lowOil && oil >= 10) {
      lowOil = false;
    }
  }

  function drawRelicChoices() {
    const eligible = RELICS.filter((r) => getRelicLevel(r.id) < r.maxLevel);
    const pool = eligible.length >= 3 ? [...eligible] : [...RELICS];
    const picked = [];
    while (picked.length < 3 && pool.length > 0) {
      const idx = Math.floor(rng() * pool.length);
      const r = pool.splice(idx, 1)[0];
      const currentLevel = getRelicLevel(r.id);
      picked.push({
        id: r.id,
        name: r.name,
        category: r.category,
        icon: r.icon,
        currentLevel,
        nextLevel: Math.min(r.maxLevel, currentLevel + 1),
        maxLevel: r.maxLevel,
        shortEffect: r.shortEffect,
        description: r.description,
      });
    }
    return picked;
  }

  function openRelicSelection(completedWave, nextWave, repairAmount) {
    const nextCfg = getWaveConfig(nextWave);
    pendingNextWave = nextWave;
    pendingRelicChoices = drawRelicChoices();
    overburnActive = false;
    transitionState(GAME_STATES.RELIC_SELECT);
    pushEvent({
      type: 'wave_complete',
      payload: {
        completedWave,
        nextWave,
        nextWaveTitle: nextCfg.title,
        mode,
        repairAmount,
        choices: pendingRelicChoices,
      },
    });
  }

  function startWave(waveNumber) {
    wave = waveNumber;
    waveConfig = getWaveConfig(waveNumber);
    waveElapsed = 0;
    waveTimeLeft = waveConfig.duration;
    stormIntensity = waveConfig.stormIntensity;
    boss = null;
    bossSpawnedInWave = false;
    bossPreludeTimer = waveConfig.isBossWave ? BOSS.preludeDuration : 0;

    // Clear hostile entities & rebuild reefs for fresh navigation
    enemies = [];
    projectiles = [];
    arcs = [];
    pulses = [];
    ships = [];
    barrels = [];

    generateReefs(waveConfig.reefCount);

    enemySpawnTimer = waveConfig.isBossWave ? 2.5 : 1.6;
    shipSpawnTimer = 3.2;
    barrelSpawnTimer = 6.5;

    // Give a helpful starting barrel on wave 1 or when oil is below 60%
    if (waveNumber === 1 || oil < oilMax * 0.6) {
      spawnBarrel();
    }

    pushEvent({ type: 'sfx', name: 'foghorn', intensity: 1.0 });
    setAnnouncement(
      `VIGÍLIA ${toRoman(waveNumber)} — ${waveConfig.title.toUpperCase()}`,
      waveConfig.isBossWave ? 'boss' : 'info',
      3.5
    );
  }

  function resetAllToDefaults() {
    time = 0;
    runDuration = 0;
    hitStop = 0;
    mode = 'campaign';
    wave = 1;
    waveConfig = getWaveConfig(1);
    waveElapsed = 0;
    waveTimeLeft = waveConfig.duration;
    bossPreludeTimer = 0;
    bossSpawnedInWave = false;
    stormIntensity = waveConfig.stormIntensity;
    hpMax = LIGHTHOUSE.maxHp;
    hp = hpMax;
    oilMax = LIGHTHOUSE.maxOil;
    oil = oilMax;
    lowOil = false;
    lighthouseHurtTimer = 0;
    beamAngle = -Math.PI * 0.35;
    overburnActive = false;
    burningTargets = 0;
    beamState.angle = beamAngle;
    beamState.halfAngle = BEAM.normal.halfAngle;
    beamState.range = BEAM.normal.range;
    beamState.dps = BEAM.normal.dps;
    beamState.guideMult = BEAM.normal.guideMult;
    beamState.armorPen = BEAM.normal.armorPen;
    beamState.mode = 'normal';
    beamState.overburn = false;
    beamState.lowOil = false;
    beamState.active = true;
    twinBeamState = null;
    pulseCooldown = 0;
    pulseCooldownMax = PULSE.cooldown;
    score = 0;
    comboStreak = 0;
    combo = COMBO.min;
    maxCombo = COMBO.min;
    shipsRescued = 0;
    shipsLost = 0;
    enemiesDefeated = 0;
    for (const k of Object.keys(relicLevels)) {
      delete relicLevels[k];
    }
    pendingRelicChoices = [];
    pendingNextWave = 2;
    voltaicTimer = 0;
    lightningTimer = 7.0;
    lightningFlash = 0;
    shake.intensity = 0;
    shake.x = 0;
    shake.y = 0;
    announcement = null;
    announcementTimer = 0;
    reefs = [];
    ships = [];
    barrels = [];
    enemies = [];
    projectiles = [];
    pulses = [];
    arcs = [];
    particles = [];
    floatingTexts = [];
    boss = null;
  }

  function setupTitleDemo() {
    resetAllToDefaults();
    stormIntensity = 0.38;
    generateReefs(4);
    transitionState(GAME_STATES.TITLE);
  }

  function updateBeamParams(dt, input) {
    const wantOverburn = Boolean(input && input.overburn);
    if (lowOil) {
      overburnActive = false;
    } else if (wantOverburn) {
      if (overburnActive) {
        if (oil <= 0) overburnActive = false;
      } else if (oil >= BEAM.overburn.minOilToStart) {
        overburnActive = true;
      }
    } else {
      overburnActive = false;
    }

    // Rotate beam
    const pointerActive = Boolean(input && input.pointerActive);
    const turnDir = input && input.turnDir ? clamp(input.turnDir, -1, 1) : 0;

    if (turnDir !== 0) {
      const turnRate = overburnActive ? BEAM.turnSpeedKeyOverburn : BEAM.turnSpeedKey;
      beamAngle = normalizeAngle(beamAngle + turnDir * turnRate * dt);
    } else if (pointerActive && typeof input.targetAngle === 'number' && Number.isFinite(input.targetAngle)) {
      const diff = angleDiff(input.targetAngle, beamAngle);
      const maxStep = BEAM.turnSpeedPointer * dt;
      if (Math.abs(diff) <= maxStep) {
        beamAngle = normalizeAngle(input.targetAngle);
      } else {
        beamAngle = normalizeAngle(beamAngle + Math.sign(diff) * maxStep);
      }
    }

    // Oil consumption / regeneration
    const oilMult = Math.max(0.4, Math.pow(1 - 0.22, getRelicLevel('refined_oil')));
    if (lowOil) {
      oil = Math.min(oilMax, oil + BEAM.lowOil.oilRegenPerSec * dt);
      if (oil >= 10) {
        lowOil = false;
      }
    } else {
      const baseDrain = overburnActive ? BEAM.overburn.oilPerSec : BEAM.normal.oilPerSec;
      oil = Math.max(0, oil - baseDrain * oilMult * dt);
      if (oil <= 0) {
        oil = 0;
        lowOil = true;
        overburnActive = false;
        setAnnouncement('ÓLEO ESGOTADO — CHAMA FRACA!', 'warning', 2.4);
      }
    }

    if (overburnActive) {
      addShake(2.2);
    }

    // Compute final beam stats with relics
    const baseCfg = lowOil ? BEAM.lowOil : overburnActive ? BEAM.overburn : BEAM.normal;
    const fresnelLvl = getRelicLevel('fresnel_lens');
    const prismLvl = getRelicLevel('prismatic_mirror');
    const fogBellLvl = getRelicLevel('fog_bell');

    const range = baseCfg.range * (1 + 0.25 * fresnelLvl);
    const dps = baseCfg.dps * (1 + 0.15 * fresnelLvl);
    const halfAngle = Math.min(0.85, baseCfg.halfAngle * (1 + 0.28 * prismLvl));
    const guideMult = baseCfg.guideMult * (1 + 0.2 * prismLvl) * (1 + 0.35 * fogBellLvl);

    beamState.angle = beamAngle;
    beamState.halfAngle = halfAngle;
    beamState.range = range;
    beamState.dps = dps;
    beamState.guideMult = guideMult;
    beamState.armorPen = baseCfg.armorPen;
    beamState.mode = lowOil ? 'lowOil' : overburnActive ? 'overburn' : 'normal';
    beamState.overburn = overburnActive;
    beamState.lowOil = lowOil;
    beamState.active = true;

    const twinLvl = getRelicLevel('twin_beacon');
    if (twinLvl > 0) {
      const twinRangeScale = 0.55 + 0.15 * (twinLvl - 1);
      const twinDpsScale = 0.6 + 0.15 * (twinLvl - 1);
      twinBeamState = {
        angle: normalizeAngle(beamAngle + Math.PI),
        halfAngle: halfAngle * 0.92,
        range: range * twinRangeScale,
        dps: dps * twinDpsScale,
        guideMult: guideMult * 0.7,
        armorPen: baseCfg.armorPen,
        mode: beamState.mode,
        overburn: overburnActive,
        lowOil,
        active: true,
      };
    } else {
      twinBeamState = null;
    }
  }

  function isHitByBeam(x, y, radius, beam) {
    if (!beam || !beam.active) return false;
    const dist = hypot(x, y);
    if (dist > beam.range + radius) return false;
    if (dist < 1) return true;
    const ang = Math.atan2(y, x);
    const angMargin = Math.asin(clamp(radius / dist, 0, 0.95));
    return Math.abs(angleDiff(ang, beam.angle)) <= beam.halfAngle + angMargin;
  }

  function getActiveBeams() {
    return twinBeamState ? [beamState, twinBeamState] : [beamState];
  }

  function killEnemy(enemy, index) {
    enemies.splice(index, 1);
    enemiesDefeated++;
    const pts = Math.round(enemy.score * combo * getScoreMultiplier());
    score += pts;

    if (enemy.type === 'carapace' || enemy.type === 'wraith') {
      hitStop = Math.max(hitStop, 0.03);
    }

    pushEvent({ type: 'sfx', name: 'enemy_die', intensity: enemy.type === 'carapace' ? 1.15 : 0.85 });
    spawnFloatingText(enemy.x, enemy.y - 12, `+${pts}`, PALETTE.amberBright, 0.9);
    spawnParticles(enemy.x, enemy.y, enemy.type === 'carapace' ? 18 : 11, {
      color: PALETTE.amber,
      speedMin: 35,
      speedMax: 120,
      sizeMin: 2,
      sizeMax: 4.5,
    });

    const def = ENEMIES[enemy.type];
    if (def && def.barrelChance > 0 && rng() < def.barrelChance) {
      spawnBarrel(enemy.x, enemy.y);
    }
  }

  function applyDamageToEnemy(enemy, rawDamage, ignoreArmor = false) {
    const mult = enemy.armored && !ignoreArmor ? BEAM.normal.armorPen : 1.0;
    const dmg = rawDamage * mult;
    enemy.hp -= dmg;
    enemy.hitFlash = 0.14;
    return dmg;
  }

  function applyDamageToBoss(rawDamage, isWeakPoint = false, overburnBonus = false, ignoreArmor = false) {
    if (!boss) return;
    if (rawDamage > 0) {
      const mult = ignoreArmor
        ? 1.0
        : isWeakPoint
          ? overburnBonus
            ? BOSS.weakPointOverburnMult
            : 1.0
          : BOSS.hullArmorMult;
      boss.hp = Math.max(0, boss.hp - rawDamage * mult);
      boss.hitFlash = Math.max(boss.hitFlash, ignoreArmor ? 0.2 : 0.1);
    }

    const hpRatio = boss.hp / boss.hpMax;
    if (boss.phase === 1 && hpRatio <= BOSS.phase2Threshold && boss.hp > 0) {
      boss.phase = 2;
      boss.weakPoints = createBossWeakPoints(2);
      updateBossSegments(boss);
      boss.submergeTimer = 3.0;
      addShake(10);
      pushEvent({ type: 'sfx', name: 'boss_horn', intensity: 1.0 });
      setAnnouncement('FASE II — MARÉ DE TENTÁCULOS!', 'boss', 3.0);
    } else if (boss.phase === 2 && hpRatio <= BOSS.phase3Threshold && boss.hp > 0) {
      boss.phase = 3;
      boss.weakPoints = createBossWeakPoints(3);
      updateBossSegments(boss);
      boss.submerged = false;
      boss.chargeTimer = 4.0;
      addShake(12);
      pushEvent({ type: 'sfx', name: 'boss_horn', intensity: 1.15 });
      setAnnouncement('FASE III — FÚRIA ABISSAL!', 'boss', 3.2);
    }

    if (boss.hp <= 0) {
      handleBossDefeated();
    }
  }

  function handleBossDefeated() {
    if (!boss) return;
    const bx = boss.x;
    const by = boss.y;
    const bossName = boss.name;
    boss = null;
    enemiesDefeated++;
    const pts = Math.round(BOSS.score * combo * getScoreMultiplier());
    score += pts;
    hitStop = Math.max(hitStop, 0.08);
    addShake(16);
    spawnParticles(bx, by, 44, {
      color: PALETTE.amberBright,
      speedMin: 45,
      speedMax: 210,
      sizeMin: 2.5,
      sizeMax: 6.5,
      lifeMin: 0.45,
      lifeMax: 1.15,
    });
    spawnFloatingText(bx, by, `+${pts}`, PALETTE.amberBright, 1.35);

    // Clear remaining projectiles
    projectiles = [];

    if (mode === 'campaign' && wave === 5) {
      overburnActive = false;
      transitionState(GAME_STATES.VICTORY);
      pushEvent({ type: 'sfx', name: 'victory_fanfare', intensity: 1.1 });
      pushEvent({
        type: 'victory',
        summary: buildSummary('victory', `${bossName} foi dissipado!`),
      });
    } else {
      const repair = LIGHTHOUSE.waveRepairHp;
      hp = Math.min(hpMax, hp + repair);
      openRelicSelection(wave, wave + 1, repair);
    }
  }

  function updatePulses(dt) {
    for (let i = pulses.length - 1; i >= 0; i--) {
      const p = pulses[i];
      p.elapsed += dt;
      const progress = clamp(p.elapsed / p.duration, 0, 1);
      p.radius = p.startRadius + (p.maxRadius - p.startRadius) * (1 - Math.pow(1 - progress, 2));

      // Hit enemies inside expanding wave
      for (let eIdx = enemies.length - 1; eIdx >= 0; eIdx--) {
        const e = enemies[eIdx];
        if (p.hitIds.has(e.id)) continue;
        const d = hypot(e.x - p.x, e.y - p.y);
        if (d <= p.radius + e.radius) {
          p.hitIds.add(e.id);
          // Pulse ignores armor
          applyDamageToEnemy(e, p.damage, true);
          if (e.type === 'tentacle') {
            e.attackTimer = ENEMIES.tentacle.attackInterval;
            e.telegraphTimer = Math.max(e.telegraphTimer, 0.6);
          } else {
            const nx = d > 1 ? (e.x - p.x) / d : 1;
            const ny = d > 1 ? (e.y - p.y) / d : 0;
            e.x += nx * p.knockback;
            e.y += ny * p.knockback;
          }
          if (e.type === 'wraith') {
            e.fogClearedTimer = 6.5;
          }
          if (e.hp <= 0) {
            killEnemy(e, eIdx);
          }
        }
      }

      // Destroy mist projectiles inside pulse
      for (let prIdx = projectiles.length - 1; prIdx >= 0; prIdx--) {
        const pr = projectiles[prIdx];
        if (hypot(pr.x - p.x, pr.y - p.y) <= p.radius + pr.radius) {
          spawnParticles(pr.x, pr.y, 6, { color: PALETTE.amberBright, speedMin: 20, speedMax: 65 });
          projectiles.splice(prIdx, 1);
        }
      }

      // Guide boost on ships (for lighthouse solar pulse)
      if (p.guideBonus > 0) {
        for (let sIdx = 0; sIdx < ships.length; sIdx++) {
          const s = ships[sIdx];
          if (s.rescued || p.shipHitIds.has(s.id)) continue;
          if (hypot(s.x - p.x, s.y - p.y) <= p.radius + s.radius) {
            p.shipHitIds.add(s.id);
            s.guideProgress = Math.min(100, s.guideProgress + p.guideBonus);
            spawnFloatingText(s.x, s.y - 22, `+${p.guideBonus}% GUIA`, PALETTE.guide, 0.9);
            if (s.guideProgress >= 100) {
              completeShipRescue(s);
            }
          }
        }
      }

      // Hit boss
      if (boss && !boss.submerged && !p.bossHit) {
        const bd = hypot(boss.x - p.x, boss.y - p.y);
        if (bd <= p.radius + boss.headRadius + 24) {
          p.bossHit = true;
          if (boss.chargeState === 'telegraph' || boss.chargeState === 'charging') {
            boss.chargeState = 'recovering';
            boss.stunTimer = 2.0;
            boss.chargeCancelProgress = 0;
            spawnFloatingText(boss.x, boss.y - 26, 'INVESTIDA CANCELADA!', PALETTE.amberBright, 1.1);
          }
          // Solar Pulse ignores boss armor
          spawnFloatingText(boss.x, boss.y - 10, `-${p.damage}`, PALETTE.amberBright, 1.05);
          applyDamageToBoss(p.damage, false, false, true);
          if (state !== GAME_STATES.PLAYING) {
            return;
          }
        }
      }

      if (p.elapsed >= p.duration) {
        pulses.splice(i, 1);
      }
    }
  }

  function completeShipRescue(ship) {
    if (ship.rescued) return;
    ship.rescued = true;
    ship.guideProgress = 100;
    shipsRescued++;

    const def = SHIPS[ship.type] || SHIPS.schooner;
    comboStreak += def.comboGain;
    combo = Math.min(COMBO.max, COMBO.min + comboStreak * COMBO.step);
    if (combo > maxCombo) maxCombo = combo;

    const pts = Math.round(def.score * combo * getScoreMultiplier());
    const oilGain = Math.round(def.oil * getOilGainMultiplier());
    score += pts;
    addOil(oilGain);

    if (def.hpRepair > 0) {
      hp = Math.min(hpMax, hp + def.hpRepair);
    }

    pushEvent({
      type: 'sfx',
      name: ship.type === 'galleon' ? 'galleon_rescue' : 'rescue',
      intensity: 1.0,
    });

    spawnParticles(ship.x, ship.y, 18, {
      color: PALETTE.guide,
      speedMin: 35,
      speedMax: 120,
      sizeMin: 2,
      sizeMax: 4.5,
    });
    spawnFloatingText(ship.x, ship.y - 24, `+${pts}`, PALETTE.guide, 1.1);
    spawnFloatingText(ship.x, ship.y - 8, `+${oilGain} ÓLEO`, PALETTE.amberBright, 0.85);
    if (def.hpRepair > 0) {
      spawnFloatingText(0, -54, `+${def.hpRepair} HP`, PALETTE.guide, 1.0);
    }

    // Fog Bell relic shockwave on rescue
    const fogBellLvl = getRelicLevel('fog_bell');
    if (fogBellLvl > 0) {
      pulses.push({
        x: ship.x,
        y: ship.y,
        startRadius: ship.radius,
        radius: ship.radius,
        maxRadius: 120,
        elapsed: 0,
        duration: 0.34,
        damage: 25 * fogBellLvl,
        knockback: 110,
        guideBonus: 0,
        color: PALETTE.guide,
        hitIds: new Set(),
        shipHitIds: new Set(),
        bossHit: false,
      });
    }
  }

  function sinkShip(ship, index) {
    ships.splice(index, 1);
    shipsLost++;
    comboStreak = 0;
    combo = COMBO.min;
    addShake(6);
    pushEvent({ type: 'sfx', name: 'ship_lost', intensity: 1.0 });
    spawnParticles(ship.x, ship.y, 20, {
      color: PALETTE.danger,
      speedMin: 25,
      speedMax: 105,
      sizeMin: 2,
      sizeMax: 4.8,
    });
    spawnFloatingText(ship.x, ship.y - 16, 'NAUFRÁGIO!', PALETTE.danger, 1.05);
  }

  function updateShips(dt, activeBeams) {
    const fogBellLvl = getRelicLevel('fog_bell');

    for (let i = ships.length - 1; i >= 0; i--) {
      const s = ships[i];
      if (s.reefHitCooldown > 0) s.reefHitCooldown -= dt;

      // Check illumination across main and twin beams
      let bestGuideMult = 0;
      for (let b = 0; b < activeBeams.length; b++) {
        if (isHitByBeam(s.x, s.y, s.radius, activeBeams[b])) {
          bestGuideMult = Math.max(bestGuideMult, activeBeams[b].guideMult);
        }
      }
      s.illuminated = bestGuideMult > 0;

      // Check wraith mist cloud
      s.inFog = false;
      for (let eIdx = 0; eIdx < enemies.length; eIdx++) {
        const e = enemies[eIdx];
        if (e.type === 'wraith' && e.fogClearedTimer <= 0) {
          if (hypot(s.x - e.x, s.y - e.y) <= e.fogRadius + s.radius) {
            s.inFog = true;
            break;
          }
        }
      }

      // Fog bell shield on illumination
      if (s.illuminated && !s.rescued && fogBellLvl > 0 && !s.shieldGranted) {
        s.shield = 1;
        s.shieldGranted = true;
      }

      // Compute steering vector
      let desiredX = s.exitX - s.x;
      let desiredY = s.exitY - s.y;
      const desiredLen = hypot(desiredX, desiredY) || 1;
      desiredX /= desiredLen;
      desiredY /= desiredLen;

      // Find nearest reef for drift (unlit) or avoidance (lit/rescued)
      let nearestReef = null;
      let nearestReefEdgeDist = Infinity;
      for (let rIdx = 0; rIdx < reefs.length; rIdx++) {
        const rf = reefs[rIdx];
        const d = hypot(s.x - rf.x, s.y - rf.y);
        const edgeDist = d - rf.radius - s.radius;
        if (edgeDist < nearestReefEdgeDist) {
          nearestReefEdgeDist = edgeDist;
          nearestReef = rf;
        }
      }

      s.nearReefDanger = 0;
      if (nearestReef && !s.rescued && nearestReefEdgeDist < 95) {
        s.nearReefDanger = clamp(1 - nearestReefEdgeDist / 95, 0.15, 1);
        s.dangerAngle = Math.atan2(nearestReef.y - s.y, nearestReef.x - s.x);
      }

      if (s.illuminated || s.rescued) {
        // Actively steer away from all nearby reefs and lighthouse
        for (let rIdx = 0; rIdx < reefs.length; rIdx++) {
          const rf = reefs[rIdx];
          const dx = s.x - rf.x;
          const dy = s.y - rf.y;
          const d = hypot(dx, dy) || 1;
          const safeDist = rf.radius + s.radius + 78;
          if (d < safeDist) {
            const weight = ((safeDist - d) / safeDist) * 2.6;
            desiredX += (dx / d) * weight;
            desiredY += (dy / d) * weight;
          }
        }
      } else if (nearestReef && nearestReefEdgeDist < 210) {
        // Lost in storm: gradually drifts toward nearby rocks
        const dx = nearestReef.x - s.x;
        const dy = nearestReef.y - s.y;
        const d = hypot(dx, dy) || 1;
        const pull = 0.65 * (1 - nearestReefEdgeDist / 210);
        desiredX += (dx / d) * pull;
        desiredY += (dy / d) * pull;
      }

      // Always keep clear of lighthouse rock
      const lhDist = hypot(s.x, s.y) || 1;
      const lhSafe = WORLD.LIGHTHOUSE_RADIUS + s.radius + 45;
      if (lhDist < lhSafe) {
        const push = ((lhSafe - lhDist) / lhSafe) * 2.2;
        desiredX += (s.x / lhDist) * push;
        desiredY += (s.y / lhDist) * push;
      }

      const targetHeading = Math.atan2(desiredY, desiredX);
      const turnRate = s.illuminated || s.rescued ? 2.8 : 1.5;
      const diff = angleDiff(targetHeading, s.angle);
      s.angle = normalizeAngle(s.angle + clamp(diff, -turnRate * dt, turnRate * dt));

      const moveSpeed = s.rescued ? s.speed * 1.45 : s.speed;
      s.x += Math.cos(s.angle) * moveSpeed * dt;
      s.y += Math.sin(s.angle) * moveSpeed * dt;

      // Wake trail
      s.wakeTimer += dt;
      if (s.wakeTimer >= 0.1) {
        s.wakeTimer = 0;
        s.wakePoints.push({ x: s.x, y: s.y, life: 1.0 });
        if (s.wakePoints.length > 12) s.wakePoints.shift();
      }
      for (let w = s.wakePoints.length - 1; w >= 0; w--) {
        s.wakePoints[w].life -= dt * 0.9;
        if (s.wakePoints[w].life <= 0) s.wakePoints.splice(w, 1);
      }

      // Guide progress
      if (!s.rescued && s.illuminated) {
        const fogMult = s.inFog ? 1 - ENEMIES.wraith.fogGuidePenalty : 1.0;
        s.guideProgress = Math.min(100, s.guideProgress + s.guideRate * bestGuideMult * fogMult * dt);
        if (s.guideProgress >= 100) {
          completeShipRescue(s);
        }
      }

      // Reef collision check (only for unrescued ships)
      if (!s.rescued && s.reefHitCooldown <= 0) {
        let sunk = false;
        for (let rIdx = 0; rIdx < reefs.length; rIdx++) {
          const rf = reefs[rIdx];
          const dx = s.x - rf.x;
          const dy = s.y - rf.y;
          const d = hypot(dx, dy);
          if (d < rf.radius + s.radius - 3) {
            const nx = d > 0.1 ? dx / d : 1;
            const ny = d > 0.1 ? dy / d : 0;
            s.x = rf.x + nx * (rf.radius + s.radius + 4);
            s.y = rf.y + ny * (rf.radius + s.radius + 4);
            s.reefHitCooldown = 0.85;

            if (s.shield > 0) {
              s.shield--;
              spawnParticles(s.x, s.y, 12, { color: PALETTE.guide, speedMin: 30, speedMax: 95 });
              spawnFloatingText(s.x, s.y - 16, 'ESCUDO!', PALETTE.guide, 0.9);
            } else {
              s.hp -= 35;
              spawnParticles(s.x, s.y, 10, { color: PALETTE.ivory, speedMin: 25, speedMax: 85 });
              if (s.hp <= 0) {
                sinkShip(s, i);
                sunk = true;
              }
            }
            break;
          }
        }
        if (sunk) continue;
      }

      // Remove ship once it has exited the archipelago
      const distFromCenter = hypot(s.x, s.y);
      if (distFromCenter > WORLD.SPAWN_RADIUS + 45) {
        ships.splice(i, 1);
      }
    }
  }

  function updateBarrels(dt, activeBeams) {
    for (let i = barrels.length - 1; i >= 0; i--) {
      const br = barrels[i];
      br.age += dt;
      br.x += br.vx * dt;
      br.y += br.vy * dt;

      // Softly keep inside playable ring
      const dist = hypot(br.x, br.y);
      if (dist > WORLD.ARENA_RADIUS - 28 && dist > 1) {
        const nx = br.x / dist;
        const ny = br.y / dist;
        br.vx -= nx * 12 * dt;
        br.vy -= ny * 12 * dt;
      }

      let lit = false;
      for (let b = 0; b < activeBeams.length; b++) {
        if (isHitByBeam(br.x, br.y, br.radius + 4, activeBeams[b])) {
          lit = true;
          break;
        }
      }
      br.illuminated = lit;

      if (lit) {
        burningTargets++;
        br.focusProgress += dt / BARREL.focusTime;
        if (rng() < 0.35) {
          spawnParticles(br.x, br.y, 1, {
            color: PALETTE.amberBright,
            speedMin: 15,
            speedMax: 45,
            targetX: 0,
            targetY: 0,
            lifeMin: 0.3,
            lifeMax: 0.55,
          });
        }
        if (br.focusProgress >= 1) {
          const oilGain = Math.round(BARREL.oilGain * getOilGainMultiplier());
          const pts = Math.round(BARREL.score * getScoreMultiplier());
          addOil(oilGain);
          score += pts;
          pushEvent({ type: 'sfx', name: 'oil_pickup', intensity: 1.0 });
          spawnParticles(br.x, br.y, 14, {
            color: PALETTE.amberBright,
            speedMin: 40,
            speedMax: 120,
            targetX: 0,
            targetY: 0,
            lifeMin: 0.35,
            lifeMax: 0.65,
          });
          spawnFloatingText(br.x, br.y - 16, `+${oilGain} ÓLEO`, PALETTE.amberBright, 1.0);
          barrels.splice(i, 1);
          continue;
        }
      } else {
        br.focusProgress = Math.max(0, br.focusProgress - dt * 0.45);
      }

      if (br.age >= br.lifetime) {
        barrels.splice(i, 1);
      }
    }
  }

  function updateEnemies(dt, activeBeams) {
    const burningList = [];

    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      if (e.hitFlash > 0) e.hitFlash -= dt;
      if (e.fogClearedTimer > 0) e.fogClearedTimer -= dt;
      if (e.whipAnim > 0) e.whipAnim = Math.max(0, e.whipAnim - dt * 2.5);

      e.burning = false;
      e.burningOverburn = false;
      e.deflecting = false;

      // Beam damage
      const canBeHit = !(e.type === 'tentacle' && e.subState === 'telegraph');
      if (canBeHit) {
        for (let b = 0; b < activeBeams.length; b++) {
          const bm = activeBeams[b];
          if (isHitByBeam(e.x, e.y, e.radius, bm)) {
            e.burning = true;
            if (bm.overburn) e.burningOverburn = true;
            const armorMult = e.armored ? bm.armorPen : 1.0;
            if (e.armored && bm.armorPen < 0.99) {
              e.deflecting = true;
            }
            e.hp -= bm.dps * armorMult * dt;
            e.hitFlash = 0.08;
            burningTargets++;
            if (rng() < (e.deflecting ? 0.35 : 0.45)) {
              spawnParticles(e.x, e.y, 1, {
                color: e.deflecting ? PALETTE.ivory : PALETTE.amber,
                speedMin: 25,
                speedMax: 75,
                sizeMin: 1.6,
                sizeMax: 3.4,
                lifeMin: 0.18,
                lifeMax: 0.4,
              });
            }
          }
        }
      }

      if (e.burning) {
        burningList.push(e);
      }

      if (e.hp <= 0) {
        killEnemy(e, i);
        continue;
      }

      // Enemy behavior by type
      const distToCenter = hypot(e.x, e.y) || 1;
      const toCenterX = -e.x / distToCenter;
      const toCenterY = -e.y / distToCenter;

      if (e.type === 'moth') {
        const perpX = -toCenterY;
        const perpY = toCenterX;
        const zig = Math.sin(time * 4.8 + e.phase) * 0.65;
        const dirX = toCenterX + perpX * zig;
        const dirY = toCenterY + perpY * zig;
        const len = hypot(dirX, dirY) || 1;
        e.vx = (dirX / len) * e.speed;
        e.vy = (dirY / len) * e.speed;
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.angle = Math.atan2(e.vy, e.vx);

        if (hypot(e.x, e.y) <= WORLD.LIGHTHOUSE_RADIUS + e.radius) {
          damageLighthouse(e.damage, e.x, e.y);
          enemies.splice(i, 1);
          continue;
        }
      } else if (e.type === 'tentacle') {
        e.angle = Math.atan2(-e.y, -e.x);
        if (e.subState === 'telegraph') {
          e.telegraphTimer -= dt;
          if (e.telegraphTimer <= 0) {
            e.subState = 'active';
            spawnParticles(e.x, e.y, 10, { color: PALETTE.danger, speedMin: 25, speedMax: 70 });
          }
        } else {
          e.attackTimer -= dt;
          if (e.attackTimer <= 0) {
            e.attackTimer = ENEMIES.tentacle.attackInterval;
            e.whipAnim = 1.0;

            // Check if a ship is within whip range (95 u)
            let hitShip = null;
            for (let sIdx = ships.length - 1; sIdx >= 0; sIdx--) {
              const s = ships[sIdx];
              if (!s.rescued && hypot(s.x - e.x, s.y - e.y) <= 95 + s.radius) {
                hitShip = { ship: s, idx: sIdx };
                break;
              }
            }
            if (hitShip) {
              const s = hitShip.ship;
              if (s.shield > 0) {
                s.shield--;
                spawnFloatingText(s.x, s.y - 16, 'ESCUDO!', PALETTE.guide, 0.9);
              } else {
                s.hp -= e.damage * 2;
                spawnParticles(s.x, s.y, 9, { color: PALETTE.danger, speedMin: 30, speedMax: 85 });
                if (s.hp <= 0) {
                  sinkShip(s, hitShip.idx);
                }
              }
            } else {
              damageLighthouse(e.damage, e.x, e.y);
            }
          }
        }
      } else if (e.type === 'wraith') {
        e.swoopTimer -= dt;
        const targetR = e.swoopTimer <= 0 ? WORLD.LIGHTHOUSE_RADIUS + 8 : e.orbitRadius;
        const radialError = distToCenter - targetR;
        const tangentX = -toCenterY * e.orbitDir;
        const tangentY = toCenterX * e.orbitDir;
        const radialWeight = clamp(radialError / 90, -1, 1);
        const moveX = tangentX * 0.78 + toCenterX * radialWeight;
        const moveY = tangentY * 0.78 + toCenterY * radialWeight;
        const len = hypot(moveX, moveY) || 1;
        e.vx = (moveX / len) * e.speed;
        e.vy = (moveY / len) * e.speed;
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.angle = Math.atan2(e.vy, e.vx);

        if (hypot(e.x, e.y) <= WORLD.LIGHTHOUSE_RADIUS + e.radius + 2) {
          damageLighthouse(e.damage, e.x, e.y);
          // Rebound back out to orbit
          const nx = e.x / (hypot(e.x, e.y) || 1);
          const ny = e.y / (hypot(e.x, e.y) || 1);
          e.x = nx * (WORLD.LIGHTHOUSE_RADIUS + 70);
          e.y = ny * (WORLD.LIGHTHOUSE_RADIUS + 70);
          e.swoopTimer = randRange(7.5, 10.5);
        }
      } else if (e.type === 'carapace') {
        if (e.attackTimer > 0) e.attackTimer -= dt;
        const slowMult = e.burningOverburn ? 1 - ENEMIES.carapace.burnSlowFactor : 1.0;
        const spd = e.speed * slowMult;
        e.vx = toCenterX * spd;
        e.vy = toCenterY * spd;
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.angle = Math.atan2(toCenterY, toCenterX);

        if (hypot(e.x, e.y) <= WORLD.LIGHTHOUSE_RADIUS + e.radius) {
          if (e.attackTimer <= 0) {
            damageLighthouse(e.damage, e.x, e.y);
            e.attackTimer = 2.0;
            // Heavy recoil after slamming lighthouse
            e.x = -toCenterX * (WORLD.LIGHTHOUSE_RADIUS + e.radius + 58);
            e.y = -toCenterY * (WORLD.LIGHTHOUSE_RADIUS + e.radius + 58);
          }
        }
      }
    }

    // Voltaic Arc relic: lightning jumps every 0.6s while burning creatures
    const voltaicLvl = getRelicLevel('voltaic_arc');
    if (voltaicLvl > 0 && (burningList.length > 0 || (boss && boss.burning))) {
      voltaicTimer += dt;
      if (voltaicTimer >= 0.6) {
        voltaicTimer -= 0.6;
        const source = burningList[0] || boss;
        if (source) {
          const maxTargets = 1 + voltaicLvl; // L1: 2, L2: 3, L3: 4
          const arcDamage = 18 + 8 * (voltaicLvl - 1);
          const candidates = [];
          for (let j = 0; j < enemies.length; j++) {
            const other = enemies[j];
            if (other.id === source.id) continue;
            if (other.type === 'tentacle' && other.subState === 'telegraph') continue;
            const d = hypot(other.x - source.x, other.y - source.y);
            if (d <= 115) {
              candidates.push({ enemy: other, dist: d });
            }
          }
          candidates.sort((a, b) => a.dist - b.dist);
          const selected = candidates.slice(0, maxTargets);
          for (let k = 0; k < selected.length; k++) {
            const target = selected[k].enemy;
            applyDamageToEnemy(target, arcDamage, true);
            arcs.push({
              x1: source.x,
              y1: source.y,
              x2: target.x,
              y2: target.y,
              life: 0.24,
              maxLife: 0.24,
            });
            spawnParticles(target.x, target.y, 4, {
              color: PALETTE.amberBright,
              speedMin: 20,
              speedMax: 70,
              sizeMin: 1.5,
              sizeMax: 3.2,
            });
          }
          // Clean up any enemies killed by voltaic arcs
          for (let idx = enemies.length - 1; idx >= 0; idx--) {
            if (enemies[idx].hp <= 0) {
              killEnemy(enemies[idx], idx);
            }
          }
        }
      }
    } else {
      voltaicTimer = Math.min(voltaicTimer, 0.35);
    }
  }

  function updateProjectiles(dt, activeBeams) {
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const pr = projectiles[i];
      pr.life -= dt;
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.burning = false;

      for (let b = 0; b < activeBeams.length; b++) {
        const bm = activeBeams[b];
        if (isHitByBeam(pr.x, pr.y, pr.radius + 4, bm)) {
          pr.burning = true;
          pr.hp -= bm.dps * 1.4 * dt;
          burningTargets++;
        }
      }

      if (pr.hp <= 0) {
        spawnParticles(pr.x, pr.y, 8, { color: PALETTE.amberBright, speedMin: 20, speedMax: 70 });
        projectiles.splice(i, 1);
        continue;
      }

      if (hypot(pr.x, pr.y) <= WORLD.LIGHTHOUSE_RADIUS + pr.radius) {
        damageLighthouse(pr.damage, pr.x, pr.y);
        projectiles.splice(i, 1);
        continue;
      }

      if (pr.life <= 0) {
        projectiles.splice(i, 1);
      }
    }
  }

  function updateBoss(dt, activeBeams) {
    if (!boss) return;

    if (boss.hitFlash > 0) boss.hitFlash -= dt;
    boss.burning = false;

    // Handle submerge in Phase 2
    if (boss.submerged) {
      boss.submergeCountdown -= dt;
      if (boss.submergeCountdown <= 0) {
        boss.submerged = false;
        boss.angle = normalizeAngle(boss.angle + Math.PI);
        boss.x = Math.cos(boss.angle) * boss.orbitRadius;
        boss.y = Math.sin(boss.angle) * boss.orbitRadius;
        updateBossSegments(boss);
        addShake(9);
        pushEvent({ type: 'sfx', name: 'boss_horn', intensity: 0.85 });
        // Summon 2 tentacles near the lighthouse
        spawnSingleEnemy('tentacle', findSafeWaterPosition(120, 180, 30), waveConfig.enemyHpScale || 1);
        spawnSingleEnemy('tentacle', findSafeWaterPosition(120, 180, 30), waveConfig.enemyHpScale || 1);
      }
      return;
    }

    // Stunned state
    if (boss.stunTimer > 0) {
      boss.stunTimer -= dt;
    } else if (boss.chargeState === 'telegraph') {
      boss.chargeTelegraphTimer -= dt;
      boss.heading = Math.atan2(-boss.y, -boss.x);
      if (boss.chargeTelegraphTimer <= 0) {
        boss.chargeState = 'charging';
        addShake(6);
      }
    } else if (boss.chargeState === 'charging') {
      const dirX = -boss.x;
      const dirY = -boss.y;
      const dist = hypot(dirX, dirY) || 1;
      boss.heading = Math.atan2(dirY, dirX);
      boss.x += (dirX / dist) * BOSS.phase3ChargeSpeed * dt;
      boss.y += (dirY / dist) * BOSS.phase3ChargeSpeed * dt;

      if (dist <= WORLD.LIGHTHOUSE_RADIUS + boss.headRadius) {
        damageLighthouse(BOSS.chargeDamage, boss.x, boss.y);
        if (!boss || state !== GAME_STATES.PLAYING) return;
        addShake(15);
        boss.chargeState = 'recovering';
        boss.chargeTimer = BOSS.phase3ChargeInterval;
        boss.chargeCancelProgress = 0;
      }
    } else if (boss.chargeState === 'recovering') {
      const dist = hypot(boss.x, boss.y) || 1;
      const outX = boss.x / dist;
      const outY = boss.y / dist;
      boss.x += outX * 195 * dt;
      boss.y += outY * 195 * dt;
      boss.heading = Math.atan2(outY, outX);
      if (hypot(boss.x, boss.y) >= boss.orbitRadius) {
        boss.angle = Math.atan2(boss.y, boss.x);
        boss.chargeState = 'none';
      }
    } else {
      // Standard circular orbit
      const orbitSpd =
        boss.phase === 1
          ? BOSS.phase1OrbitSpeed
          : boss.phase === 2
            ? BOSS.phase2OrbitSpeed
            : BOSS.phase3OrbitSpeed;
      boss.angle = normalizeAngle(boss.angle + boss.orbitDir * orbitSpd * dt);
      boss.x = Math.cos(boss.angle) * boss.orbitRadius;
      boss.y = Math.sin(boss.angle) * boss.orbitRadius;
      boss.heading = normalizeAngle(boss.angle + boss.orbitDir * Math.PI * 0.5);

      // Phase attacks
      boss.projectileTimer -= dt;
      if (boss.projectileTimer <= 0) {
        if (boss.phase === 1) {
          boss.projectileTimer = BOSS.phase1ProjectileInterval;
          spawnBossProjectile(boss.x, boss.y, 0);
        } else if (boss.phase === 2) {
          boss.projectileTimer = BOSS.phase2ProjectileInterval;
          spawnBossProjectile(boss.x, boss.y, -0.14);
          spawnBossProjectile(boss.x, boss.y, 0.14);
        } else {
          boss.projectileTimer = BOSS.phase3ProjectileInterval;
          spawnBossProjectile(boss.x, boss.y, -0.16);
          spawnBossProjectile(boss.x, boss.y, 0.16);
        }
      }

      if (boss.phase === 1) {
        boss.summonTimer -= dt;
        if (boss.summonTimer <= 0) {
          boss.summonTimer = BOSS.phase1SummonInterval;
          spawnSingleEnemy('moth', { x: boss.x + 25, y: boss.y - 18 }, waveConfig.enemyHpScale || 1);
          spawnSingleEnemy('moth', { x: boss.x - 25, y: boss.y + 18 }, waveConfig.enemyHpScale || 1);
        }
      } else if (boss.phase === 2) {
        boss.submergeTimer -= dt;
        if (boss.submergeTimer <= 0) {
          boss.submerged = true;
          boss.submergeCountdown = BOSS.phase2SubmergeDuration;
          boss.submergeTimer = BOSS.phase2SubmergeInterval;
          spawnParticles(boss.x, boss.y, 18, { color: PALETTE.ivory, speedMin: 30, speedMax: 95 });
          return;
        }
      } else if (boss.phase === 3) {
        boss.chargeTimer -= dt;
        if (boss.chargeTimer <= 0) {
          boss.chargeState = 'telegraph';
          boss.chargeTelegraphTimer = BOSS.phase3ChargeTelegraph;
          boss.chargeCancelProgress = 0;
          setAnnouncement('INVESTIDA DO LEVIATÃ — USE FOCO OU PULSO!', 'warning', 1.8);
        }
      }
    }

    updateBossSegments(boss);

    for (let w = 0; w < boss.weakPoints.length; w++) {
      boss.weakPoints[w].burning = false;
    }

    // Beam collision with weak points and boss head/segments
    for (let b = 0; b < activeBeams.length; b++) {
      const bm = activeBeams[b];
      let hitWeakPoint = false;

      for (let w = 0; w < boss.weakPoints.length; w++) {
        const wp = boss.weakPoints[w];
        if (!wp.alive) continue;
        if (isHitByBeam(wp.x, wp.y, BOSS.weakPointRadius + 4, bm)) {
          wp.burning = true;
          hitWeakPoint = true;
          boss.burning = true;
          burningTargets++;

          const wpDmg = bm.dps * (bm.overburn ? BOSS.weakPointOverburnMult : 1.0) * dt;
          wp.hp -= wpDmg;
          applyDamageToBoss(bm.dps * dt, true, bm.overburn);
          if (!boss) return;

          if (rng() < 0.45) {
            spawnParticles(wp.x, wp.y, 1, { color: PALETTE.amberBright, speedMin: 25, speedMax: 85 });
          }

          if (wp.hp <= 0) {
            wp.alive = false;
            wp.hp = 0;
            hitStop = Math.max(hitStop, 0.08);
            addShake(11);
            boss.stunTimer = Math.max(boss.stunTimer, BOSS.weakPointStunDuration);
            pushEvent({ type: 'sfx', name: 'weakpoint_break', intensity: 1.1 });
            spawnParticles(wp.x, wp.y, 22, {
              color: PALETTE.amberBright,
              speedMin: 40,
              speedMax: 150,
              sizeMin: 2.2,
              sizeMax: 5.5,
            });
            spawnFloatingText(wp.x, wp.y - 18, `CRÍTICO! -${BOSS.weakPointBreakBonus}`, PALETTE.amberBright, 1.2);
            // Guaranteed oil barrel drop
            spawnBarrel(wp.x, wp.y);
            // Direct bonus damage ignoring hull armor
            applyDamageToBoss(BOSS.weakPointBreakBonus, false, false, true);
            if (!boss) return;
          }
        }
      }

      // Check head hit (cancels phase 3 charge under Overburn, or deals 25% hull damage)
      const headLit = isHitByBeam(boss.x, boss.y, boss.headRadius, bm);
      if (headLit) {
        boss.burning = true;
        burningTargets++;
        if (bm.overburn && boss.chargeState === 'telegraph') {
          boss.chargeCancelProgress += dt / BOSS.phase3ChargeCancelTime;
          if (boss.chargeCancelProgress >= 1.0) {
            boss.chargeState = 'none';
            boss.chargeTimer = BOSS.phase3ChargeInterval;
            boss.stunTimer = 2.0;
            boss.chargeCancelProgress = 0;
            hitStop = Math.max(hitStop, 0.055);
            addShake(8);
            pushEvent({ type: 'sfx', name: 'weakpoint_break', intensity: 0.9 });
            spawnFloatingText(boss.x, boss.y - 28, 'INVESTIDA CANCELADA!', PALETTE.amberBright, 1.15);
          }
        }
        if (!hitWeakPoint) {
          applyDamageToBoss(bm.dps * dt, false, bm.overburn);
          if (!boss) return;
        }
      } else if (!hitWeakPoint) {
        // Check body segments for armored hull damage
        for (let s = 0; s < boss.segments.length; s++) {
          const seg = boss.segments[s];
          if (isHitByBeam(seg.x, seg.y, seg.radius, bm)) {
            boss.burning = true;
            burningTargets++;
            applyDamageToBoss(bm.dps * dt, false, bm.overburn);
            if (!boss) return;
            break;
          }
        }
      }
    }
  }

  function updateSpawners(dt) {
    // Enemies
    enemySpawnTimer -= dt;
    if (enemySpawnTimer <= 0) {
      enemySpawnTimer = waveConfig.enemyInterval * randRange(0.82, 1.18);
      if (enemies.length < 18) {
        spawnEnemy();
      }
    }

    // Ships
    shipSpawnTimer -= dt;
    if (shipSpawnTimer <= 0) {
      shipSpawnTimer = waveConfig.shipInterval * randRange(0.85, 1.15);
      if (ships.length < 4) {
        spawnShip();
      }
    }

    // Oil barrels (with anti-softlock emergency cadence)
    barrelSpawnTimer -= dt;
    if (lowOil && barrels.length === 0 && barrelSpawnTimer > 2.0) {
      barrelSpawnTimer = 2.0;
    } else if (oil < BARREL.emergencyOilThreshold && barrelSpawnTimer > BARREL.emergencyInterval) {
      barrelSpawnTimer = BARREL.emergencyInterval;
    }
    if (barrelSpawnTimer <= 0) {
      if (barrels.length < 4) {
        spawnBarrel();
      }
      barrelSpawnTimer =
        oil < BARREL.emergencyOilThreshold
          ? BARREL.emergencyInterval
          : randRange(BARREL.spawnMinInterval, BARREL.spawnMaxInterval);
    }
  }

  function updateVisualFX(dt) {
    if (lighthouseHurtTimer > 0) lighthouseHurtTimer = Math.max(0, lighthouseHurtTimer - dt);

    if (announcementTimer > 0) {
      announcementTimer -= dt;
      if (announcementTimer <= 0) {
        announcement = null;
      }
    }

    // Distant storm lightning in high storm intensity
    if (stormIntensity >= 0.55) {
      lightningTimer -= dt;
      if (lightningTimer <= 0) {
        lightningFlash = randRange(0.18, 0.34);
        lightningTimer = randRange(7.5, 15.0) / stormIntensity;
      }
    }
    if (lightningFlash > 0) {
      lightningFlash = Math.max(0, lightningFlash - dt * 1.4);
    }

    // Screen shake decay
    if (shake.intensity > 0.05) {
      shake.intensity *= Math.pow(0.015, dt);
      shake.x = (rng() * 2 - 1) * shake.intensity;
      shake.y = (rng() * 2 - 1) * shake.intensity;
    } else {
      shake.intensity = 0;
      shake.x = 0;
      shake.y = 0;
    }

    // Arcs
    for (let i = arcs.length - 1; i >= 0; i--) {
      arcs[i].life -= dt;
      if (arcs[i].life <= 0) arcs.splice(i, 1);
    }

    // Particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      if (pt.targetX !== null && pt.targetY !== null) {
        const dx = pt.targetX - pt.x;
        const dy = pt.targetY - pt.y;
        const d = hypot(dx, dy) || 1;
        pt.vx += (dx / d) * 380 * dt;
        pt.vy += (dy / d) * 380 * dt;
      }
      pt.vx *= Math.pow(pt.drag, dt * 60);
      pt.vy *= Math.pow(pt.drag, dt * 60);
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
    }

    // Floating texts
    for (let i = floatingTexts.length - 1; i >= 0; i--) {
      const ft = floatingTexts[i];
      ft.life -= dt;
      ft.y += ft.vy * dt;
      if (ft.life <= 0) floatingTexts.splice(i, 1);
    }
  }

  // Public API
  function startNewRun() {
    resetAllToDefaults();
    transitionState(GAME_STATES.PLAYING);
    startWave(1);
  }

  function continueEndless() {
    if (state !== GAME_STATES.VICTORY) return false;
    mode = 'endless';
    const repair = LIGHTHOUSE.endlessStartRepairHp;
    hp = Math.min(hpMax, hp + repair);
    addOil(LIGHTHOUSE.endlessStartOil);
    openRelicSelection(wave, wave + 1, repair);
    return true;
  }

  function selectRelic(relicId) {
    if (state !== GAME_STATES.RELIC_SELECT) return false;
    const def = RELICS_BY_ID[relicId];
    if (!def) return false;

    const currentLvl = getRelicLevel(relicId);
    if (currentLvl < def.maxLevel) {
      relicLevels[relicId] = currentLvl + 1;

      // Immediate permanent relic effects (capped at maxLevel)
      if (relicId === 'refined_oil') {
        oilMax += 25;
        addOil(25);
      } else if (relicId === 'reinforced_hull') {
        hpMax += 30;
        hp = Math.min(hpMax, hp + 35);
      } else if (relicId === 'solar_pulse') {
        pulseCooldownMax = getPulseStats().cooldownMax;
        pulseCooldown = Math.min(pulseCooldown, pulseCooldownMax);
      }
    }

    pendingRelicChoices = [];
    pushEvent({ type: 'sfx', name: 'relic_pick', intensity: 1.0 });
    transitionState(GAME_STATES.PLAYING);
    startWave(pendingNextWave);
    return true;
  }

  function pause() {
    if (state !== GAME_STATES.PLAYING) return false;
    overburnActive = false;
    transitionState(GAME_STATES.PAUSED);
    return true;
  }

  function resume() {
    if (state !== GAME_STATES.PAUSED) return false;
    transitionState(GAME_STATES.PLAYING);
    return true;
  }

  function returnToTitle() {
    setupTitleDemo();
  }

  function triggerPulse() {
    if (state !== GAME_STATES.PLAYING) return false;
    if (pulseCooldown > 0 || oil < PULSE.oilCost) return false;

    const stats = getPulseStats();
    oil = Math.max(0, oil - PULSE.oilCost);
    if (oil <= 0) {
      oil = 0;
      lowOil = true;
      overburnActive = false;
    }

    pulseCooldownMax = stats.cooldownMax;
    pulseCooldown = stats.cooldownMax;
    hitStop = Math.max(hitStop, 0.055);
    addShake(8.5);

    pulses.push({
      x: 0,
      y: 0,
      startRadius: WORLD.LIGHTHOUSE_RADIUS,
      radius: WORLD.LIGHTHOUSE_RADIUS,
      maxRadius: stats.radius,
      elapsed: 0,
      duration: PULSE.duration,
      damage: stats.damage,
      knockback: PULSE.knockback,
      guideBonus: PULSE.guideBonus,
      color: PALETTE.amberBright,
      hitIds: new Set(),
      shipHitIds: new Set(),
      bossHit: false,
    });

    pushEvent({ type: 'sfx', name: 'pulse', intensity: 1.0 });
    return true;
  }

  function step(rawDt, input = {}) {
    const dt = clamp(Number.isFinite(rawDt) ? rawDt : 0, 0, 0.05);
    if (dt <= 0) return;

    time += dt;

    if (state === GAME_STATES.TITLE) {
      beamAngle = normalizeAngle(beamAngle + BEAM.titleSweepSpeed * dt);
      beamState.angle = beamAngle;
      beamState.halfAngle = BEAM.normal.halfAngle;
      beamState.range = BEAM.normal.range;
      beamState.mode = 'normal';
      beamState.overburn = false;
      beamState.lowOil = false;
      beamState.active = true;
      twinBeamState = null;
      burningTargets = 0;
      updateVisualFX(dt);
      return;
    }

    if (state !== GAME_STATES.PLAYING) {
      burningTargets = 0;
      return;
    }

    runDuration += dt;
    burningTargets = 0;

    if (hitStop > 0) {
      hitStop = Math.max(0, hitStop - dt);
      updateVisualFX(dt);
      return;
    }

    if (pulseCooldown > 0) {
      pulseCooldown = Math.max(0, pulseCooldown - dt);
    }

    updateBeamParams(dt, input);
    const activeBeams = getActiveBeams();

    updatePulses(dt);
    if (state !== GAME_STATES.PLAYING) {
      updateVisualFX(dt);
      return;
    }
    updateBarrels(dt, activeBeams);
    updateShips(dt, activeBeams);
    updateEnemies(dt, activeBeams);
    if (state !== GAME_STATES.PLAYING) {
      updateVisualFX(dt);
      return;
    }
    updateProjectiles(dt, activeBeams);
    if (state !== GAME_STATES.PLAYING) {
      updateVisualFX(dt);
      return;
    }
    updateBoss(dt, activeBeams);
    if (state !== GAME_STATES.PLAYING) {
      updateVisualFX(dt);
      return;
    }

    updateSpawners(dt);

    // Wave progression
    waveElapsed += dt;
    if (waveConfig.isBossWave) {
      if (!bossSpawnedInWave) {
        bossPreludeTimer = Math.max(0, bossPreludeTimer - dt);
        waveTimeLeft = bossPreludeTimer;
        if (bossPreludeTimer <= 0) {
          waveTimeLeft = null;
          spawnBoss();
        }
      } else {
        waveTimeLeft = null;
      }
    } else {
      waveTimeLeft = Math.max(0, waveConfig.duration - waveElapsed);
      if (waveTimeLeft <= 0) {
        const repair = LIGHTHOUSE.waveRepairHp;
        hp = Math.min(hpMax, hp + repair);
        openRelicSelection(wave, wave + 1, repair);
      }
    }

    updateVisualFX(dt);
  }

  function drainEvents() {
    if (events.length === 0) return [];
    const out = events;
    events = [];
    return out;
  }

  function getHudSnapshot(muted = false) {
    const waveProgress = waveConfig.isBossWave
      ? boss
        ? clamp(1 - boss.hp / boss.hpMax, 0, 1)
        : clamp(1 - bossPreludeTimer / BOSS.preludeDuration, 0, 1)
      : clamp(waveElapsed / (waveConfig.duration || 1), 0, 1);

    const bossHud = boss
      ? {
          name: boss.name,
          hp: Math.ceil(boss.hp),
          hpMax: boss.hpMax,
          phase: boss.phase,
          weakPointsLeft: boss.weakPoints.filter((w) => w.alive).length,
        }
      : null;

    return {
      state,
      mode,
      wave,
      waveTitle: waveConfig.title,
      waveTimeLeft: waveTimeLeft === null ? null : Number(waveTimeLeft.toFixed(1)),
      waveProgress: Number(waveProgress.toFixed(3)),
      isBossWave: Boolean(waveConfig.isBossWave),
      boss: bossHud,
      hp: Math.ceil(hp),
      hpMax,
      oil: Math.round(oil),
      oilMax,
      lowOil,
      overburnActive,
      pulseCooldown: Number(pulseCooldown.toFixed(1)),
      pulseCooldownMax: Number(pulseCooldownMax.toFixed(1)),
      pulseReady: state === GAME_STATES.PLAYING && pulseCooldown <= 0 && oil >= PULSE.oilCost,
      pulseOilCost: PULSE.oilCost,
      score: Math.round(score),
      combo: Number(combo.toFixed(1)),
      comboStreak,
      shipsRescued,
      shipsLost,
      enemiesDefeated,
      relics: getActiveRelicsList(),
      muted: Boolean(muted),
      announcement: announcement ? { text: announcement.text, tone: announcement.tone } : null,
    };
  }

  function getRenderState() {
    return {
      state,
      mode,
      time,
      wave,
      stormIntensity,
      lightningFlash,
      burningTargets,
      lighthouse: {
        x: 0,
        y: 0,
        radius: WORLD.LIGHTHOUSE_RADIUS,
        hp,
        hpMax,
        oil,
        oilMax,
        lowOil,
        overburnActive,
        hurtTimer: lighthouseHurtTimer,
        angle: beamAngle,
      },
      beam: beamState,
      twinBeam: twinBeamState,
      pulses,
      reefs,
      ships,
      barrels,
      enemies,
      projectiles,
      boss,
      arcs,
      particles,
      floatingTexts,
      shake,
    };
  }

  // Initialize title demo reefs right away
  generateReefs(4);

  return {
    startNewRun,
    continueEndless,
    selectRelic,
    pause,
    resume,
    returnToTitle,
    triggerPulse,
    step,
    drainEvents,
    getHudSnapshot,
    getRenderState,
  };
}
