import { PALETTE, WORLD } from './constants.js';

const TWO_PI = Math.PI * 2;

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function normalizeAngle(a) {
  let r = a % TWO_PI;
  if (r > Math.PI) r -= TWO_PI;
  if (r < -Math.PI) r += TWO_PI;
  return r;
}

function angleDiff(a, b) {
  return normalizeAngle(a - b);
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let width = 800;
  let height = 600;
  let dpr = 1;
  let scale = 1;
  let centerX = 400;
  let centerY = 300;

  // Deterministic ambient raindrop pool (normalized screen coordinates)
  const rainDrops = [];
  for (let i = 0; i < 140; i++) {
    rainDrops.push({
      u: ((i * 73.17) % 100) / 100,
      v: ((i * 37.91) % 100) / 100,
      speed: 0.65 + ((i * 19.3) % 10) * 0.06,
      len: 12 + ((i * 11.7) % 12),
    });
  }

  function resize(cssWidth, cssHeight, devicePixelRatio = 1) {
    width = Math.max(1, Math.floor(cssWidth));
    height = Math.max(1, Math.floor(cssHeight));
    dpr = clamp(devicePixelRatio || 1, 1, 2);

    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    const minDim = Math.min(width, height);
    // Keep full tactical arena (diameter ~920 + comfortable breathing margin) visible
    scale = minDim / (WORLD.ARENA_RADIUS * 2.12);
    centerX = width * 0.5;
    centerY = height * 0.5;
  }

  function canvasToWorld(canvasX, canvasY) {
    return {
      x: (canvasX - centerX) / (scale || 1),
      y: (canvasY - centerY) / (scale || 1),
    };
  }

  function drawOceanAndChart(rs) {
    const t = rs.time;
    const maxScreenR = Math.hypot(width, height) * 0.62;

    // 1. Deep Atlantic radial ocean backdrop
    const bgGrad = ctx.createRadialGradient(centerX, centerY, 20, centerX, centerY, maxScreenR);
    bgGrad.addColorStop(0, '#142f3e');
    bgGrad.addColorStop(0.55, PALETTE.seaMid);
    bgGrad.addColorStop(1, PALETTE.seaDeep);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    // Subtle lightning illumination in deep storm
    if (rs.lightningFlash > 0.01) {
      ctx.fillStyle = `rgba(237, 230, 214, ${(rs.lightningFlash * 0.16).toFixed(3)})`;
      ctx.fillRect(0, 0, width, height);
    }

    ctx.save();
    ctx.translate(centerX + rs.shake.x * scale, centerY + rs.shake.y * scale);
    ctx.scale(scale, scale);

    // 2. Stratified animated sea swells
    ctx.strokeStyle = 'rgba(36, 69, 87, 0.24)';
    ctx.lineWidth = 1.4;
    const swellExtent = Math.max(width, height) / (scale || 1) * 0.65;
    for (let row = -520; row <= 520; row += 68) {
      ctx.beginPath();
      for (let x = -swellExtent; x <= swellExtent; x += 48) {
        const y = row + Math.sin(x * 0.012 + t * 0.85 + row * 0.03) * 7.5;
        if (x === -swellExtent) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // 3. Cartographic bathymetric rings & compass rose
    ctx.strokeStyle = 'rgba(36, 69, 87, 0.45)';
    ctx.lineWidth = 1.1;
    const rings = [140, 250, 360, WORLD.ARENA_RADIUS];
    for (let i = 0; i < rings.length; i++) {
      ctx.beginPath();
      if (i === rings.length - 1) {
        ctx.setLineDash([8, 8]);
        ctx.strokeStyle = 'rgba(201, 154, 73, 0.22)';
      } else {
        ctx.setLineDash([]);
        ctx.strokeStyle = 'rgba(36, 69, 87, 0.4)';
      }
      ctx.arc(0, 0, rings[i], 0, TWO_PI);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Rhumb lines (8 directions)
    ctx.strokeStyle = 'rgba(36, 69, 87, 0.32)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 58, Math.sin(a) * 58);
      ctx.lineTo(Math.cos(a) * WORLD.ARENA_RADIUS, Math.sin(a) * WORLD.ARENA_RADIUS);
      ctx.stroke();
    }

    // Degree tick marks along outer nautical ring
    ctx.strokeStyle = 'rgba(201, 154, 73, 0.22)';
    ctx.lineWidth = 1;
    for (let deg = 0; deg < 360; deg += 10) {
      const a = (deg * Math.PI) / 180;
      const major = deg % 30 === 0;
      const r0 = WORLD.ARENA_RADIUS - (major ? 10 : 5);
      const r1 = WORLD.ARENA_RADIUS;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ctx.stroke();
    }

    // Subtle etched compass star around center
    ctx.save();
    ctx.fillStyle = 'rgba(201, 154, 73, 0.09)';
    ctx.strokeStyle = 'rgba(201, 154, 73, 0.2)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8;
      const r = i % 4 === 0 ? 112 : i % 2 === 0 ? 78 : 48;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Cardinal letters (N, L, S, O)
    ctx.fillStyle = 'rgba(201, 154, 73, 0.35)';
    ctx.font = '600 13px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', 0, -WORLD.ARENA_RADIUS + 20);
    ctx.fillText('S', 0, WORLD.ARENA_RADIUS - 20);
    ctx.fillText('L', WORLD.ARENA_RADIUS - 20, 0);
    ctx.fillText('O', -WORLD.ARENA_RADIUS + 20, 0);
    ctx.restore();

    ctx.restore();
  }

  function drawReefs(rs) {
    const t = rs.time;
    for (let i = 0; i < rs.reefs.length; i++) {
      const rf = rs.reefs[i];
      ctx.save();
      ctx.translate(rf.x, rf.y);

      // Animated breaking surf foam rings
      for (let ring = 0; ring < 2; ring++) {
        const waveCycle = (t * 0.55 + rf.seed * 0.13 + ring * 0.5) % 1;
        const foamScale = 1.04 + waveCycle * 0.34;
        const alpha = (1 - waveCycle) * 0.32;
        ctx.strokeStyle = `rgba(237, 230, 214, ${alpha.toFixed(3)})`;
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        for (let v = 0; v < rf.vertices.length; v++) {
          const pt = rf.vertices[v];
          const px = pt.x * foamScale;
          const py = pt.y * foamScale;
          if (v === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
      }

      // Shallow water halo around rock
      const shallow = ctx.createRadialGradient(0, 0, rf.radius * 0.4, 0, 0, rf.radius * 1.45);
      shallow.addColorStop(0, 'rgba(36, 69, 87, 0.45)');
      shallow.addColorStop(1, 'rgba(11, 25, 34, 0)');
      ctx.fillStyle = shallow;
      ctx.beginPath();
      ctx.arc(0, 0, rf.radius * 1.45, 0, TWO_PI);
      ctx.fill();

      // Main jagged reef body
      ctx.beginPath();
      for (let v = 0; v < rf.vertices.length; v++) {
        const pt = rf.vertices[v];
        if (v === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.closePath();
      ctx.fillStyle = PALETTE.reef;
      ctx.fill();
      ctx.strokeStyle = PALETTE.reefHighlight;
      ctx.lineWidth = 2;
      ctx.stroke();

      // Inner rocky ridge highlight
      ctx.beginPath();
      for (let v = 0; v < rf.vertices.length; v++) {
        const pt = rf.vertices[v];
        const px = pt.x * 0.56 - 2;
        const py = pt.y * 0.56 - 2;
        if (v === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = '#294654';
      ctx.fill();

      // Subtle cartographic rock hazard cross
      ctx.strokeStyle = 'rgba(237, 230, 214, 0.25)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-4, -4);
      ctx.lineTo(4, 4);
      ctx.moveTo(4, -4);
      ctx.lineTo(-4, 4);
      ctx.stroke();

      ctx.restore();
    }
  }

  function drawWraithFog(rs) {
    const t = rs.time;
    for (let i = 0; i < rs.enemies.length; i++) {
      const e = rs.enemies[i];
      if (e.type !== 'wraith' || e.fogClearedTimer > 0) continue;
      ctx.save();
      ctx.translate(e.x, e.y);
      const r = e.fogRadius;
      const g = ctx.createRadialGradient(0, 0, 8, 0, 0, r);
      g.addColorStop(0, 'rgba(36, 69, 87, 0.42)');
      g.addColorStop(0.65, 'rgba(19, 42, 56, 0.28)');
      g.addColorStop(1, 'rgba(11, 25, 34, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TWO_PI);
      ctx.fill();

      ctx.strokeStyle = 'rgba(237, 230, 214, 0.16)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([6, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.92, t * 0.5, t * 0.5 + TWO_PI * 0.85);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
  }

  function drawBarrels(rs) {
    const t = rs.time;
    for (let i = 0; i < rs.barrels.length; i++) {
      const br = rs.barrels[i];
      const timeLeft = br.lifetime - br.age;
      if (timeLeft < 3 && Math.floor(t * 9) % 2 === 0) continue;

      const bob = Math.sin(t * 3.4 + br.bobPhase) * 2.2;
      ctx.save();
      ctx.translate(br.x, br.y + bob);

      // Amber water glow
      const glowR = br.illuminated ? 28 : 20;
      const glow = ctx.createRadialGradient(0, 0, 3, 0, 0, glowR);
      glow.addColorStop(0, br.illuminated ? 'rgba(255, 225, 148, 0.55)' : 'rgba(244, 166, 42, 0.34)');
      glow.addColorStop(1, 'rgba(244, 166, 42, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, glowR, 0, TWO_PI);
      ctx.fill();

      // Barrel silhouette (octagonal brass-bound cask)
      ctx.rotate(Math.sin(t * 1.8 + br.bobPhase) * 0.22);
      ctx.fillStyle = '#5c3c1e';
      ctx.strokeStyle = PALETTE.brass;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-9, -11, 18, 22, 5);
      ctx.fill();
      ctx.stroke();

      // Brass hoops + glowing amber bung
      ctx.strokeStyle = PALETTE.amber;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-9, -4);
      ctx.lineTo(9, -4);
      ctx.moveTo(-9, 4);
      ctx.lineTo(9, 4);
      ctx.stroke();

      ctx.fillStyle = PALETTE.amberBright;
      ctx.beginPath();
      ctx.arc(0, 0, 3.2, 0, TWO_PI);
      ctx.fill();

      ctx.restore();

      // Focus collection progress ring
      if (br.focusProgress > 0.02) {
        ctx.save();
        ctx.translate(br.x, br.y + bob);
        ctx.strokeStyle = 'rgba(255, 225, 148, 0.25)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, br.radius + 7, 0, TWO_PI);
        ctx.stroke();

        ctx.strokeStyle = PALETTE.amberBright;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(0, 0, br.radius + 7, -Math.PI * 0.5, -Math.PI * 0.5 + TWO_PI * clamp(br.focusProgress, 0, 1));
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  function drawShips(rs) {
    const t = rs.time;
    for (let i = 0; i < rs.ships.length; i++) {
      const s = rs.ships[i];

      // Wake trail foam
      if (s.wakePoints.length > 1) {
        for (let w = 1; w < s.wakePoints.length; w++) {
          const p0 = s.wakePoints[w - 1];
          const p1 = s.wakePoints[w];
          ctx.strokeStyle = s.rescued
            ? `rgba(62, 201, 167, ${(p1.life * 0.35).toFixed(3)})`
            : `rgba(237, 230, 214, ${(p1.life * 0.26).toFixed(3)})`;
          ctx.lineWidth = 2 + (w / s.wakePoints.length) * 3.5;
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
        }
      }

      ctx.save();
      ctx.translate(s.x, s.y);

      // Emerald illumination halo
      if (s.illuminated || s.rescued) {
        const halo = ctx.createRadialGradient(0, 0, 4, 0, 0, s.radius + 18);
        halo.addColorStop(0, 'rgba(62, 201, 167, 0.38)');
        halo.addColorStop(1, 'rgba(62, 201, 167, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(0, 0, s.radius + 18, 0, TWO_PI);
        ctx.fill();
      }

      // Fog Bell shield ring
      if (s.shield > 0 && !s.rescued) {
        ctx.strokeStyle = PALETTE.guide;
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.arc(0, 0, s.radius + 11, t * 1.4, t * 1.4 + TWO_PI);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Guide progress ring around unrescued ships
      if (!s.rescued) {
        const ringR = s.radius + 7;
        ctx.strokeStyle = 'rgba(237, 230, 214, 0.18)';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(0, 0, ringR, 0, TWO_PI);
        ctx.stroke();

        if (s.guideProgress > 0.5) {
          ctx.strokeStyle = s.inFog ? PALETTE.amber : PALETTE.guide;
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.arc(0, 0, ringR, -Math.PI * 0.5, -Math.PI * 0.5 + TWO_PI * (s.guideProgress / 100));
          ctx.stroke();
        }
      }

      // Ship hull & sails rotated by heading
      ctx.save();
      ctx.rotate(s.angle);

      const sailColor = s.rescued || s.illuminated ? PALETTE.guide : PALETTE.ivory;
      if (s.type === 'schooner') {
        // Sleek triangular schooner
        ctx.fillStyle = '#4e3824';
        ctx.strokeStyle = PALETTE.brass;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(16, 0);
        ctx.quadraticCurveTo(4, 8, -13, 6);
        ctx.lineTo(-15, 0);
        ctx.lineTo(-13, -6);
        ctx.quadraticCurveTo(4, -8, 16, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Single triangular sail
        ctx.fillStyle = sailColor;
        ctx.beginPath();
        ctx.moveTo(8, 0);
        ctx.lineTo(-7, -10);
        ctx.lineTo(-5, 0);
        ctx.closePath();
        ctx.fill();
      } else if (s.type === 'freighter') {
        // Wide sturdy rectangular freighter
        ctx.fillStyle = '#3f352d';
        ctx.strokeStyle = PALETTE.brass;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(20, 0);
        ctx.lineTo(13, 10);
        ctx.lineTo(-17, 10);
        ctx.lineTo(-20, 6);
        ctx.lineTo(-20, -6);
        ctx.lineTo(-17, -10);
        ctx.lineTo(13, -10);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Cargo deck holds
        ctx.fillStyle = '#6c5134';
        ctx.fillRect(-11, -6, 9, 12);
        ctx.fillRect(1, -5, 8, 10);

        // Twin wide sails
        ctx.fillStyle = sailColor;
        ctx.beginPath();
        ctx.ellipse(-4, 0, 3.5, 11, 0, 0, TWO_PI);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(8, 0, 3, 9, 0, 0, TWO_PI);
        ctx.fill();
      } else {
        // Ornate Golden Galleon
        ctx.fillStyle = '#62441b';
        ctx.strokeStyle = PALETTE.amberBright;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(24, 0);
        ctx.quadraticCurveTo(10, 12, -19, 10);
        ctx.lineTo(-22, 0);
        ctx.lineTo(-19, -10);
        ctx.quadraticCurveTo(10, -12, 24, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Golden stern lantern
        ctx.fillStyle = PALETTE.amberBright;
        ctx.beginPath();
        ctx.arc(-18, 0, 3.5, 0, TWO_PI);
        ctx.fill();

        // Triple stepped sails
        ctx.fillStyle = s.rescued || s.illuminated ? PALETTE.guide : PALETTE.amberBright;
        for (const sx of [-9, 1, 11]) {
          const halfH = sx === 1 ? 13 : 10;
          ctx.beginPath();
          ctx.ellipse(sx, 0, 3.2, halfH, 0, 0, TWO_PI);
          ctx.fill();
        }
      }

      ctx.restore();

      // Reef danger warning indicator
      if (!s.rescued && s.nearReefDanger > 0.15) {
        const pulse = 0.55 + 0.45 * Math.sin(t * 11);
        ctx.save();
        ctx.rotate(s.dangerAngle);
        ctx.fillStyle = `rgba(224, 82, 70, ${(pulse * 0.95).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(s.radius + 20, 0);
        ctx.lineTo(s.radius + 11, -6);
        ctx.lineTo(s.radius + 11, 6);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Damaged hull bar if hurt
      if (!s.rescued && s.hp < s.hpMax) {
        const bw = 28;
        ctx.fillStyle = 'rgba(11, 25, 34, 0.8)';
        ctx.fillRect(-bw * 0.5, s.radius + 12, bw, 4);
        ctx.fillStyle = PALETTE.danger;
        ctx.fillRect(-bw * 0.5, s.radius + 12, bw * clamp(s.hp / s.hpMax, 0, 1), 4);
      }

      ctx.restore();
    }
  }

  function drawEnemies(rs) {
    const t = rs.time;
    for (let i = 0; i < rs.enemies.length; i++) {
      const e = rs.enemies[i];
      ctx.save();
      ctx.translate(e.x, e.y);

      if (e.type === 'moth') {
        ctx.rotate(e.angle);
        const flap = Math.sin(t * 22 + e.phase) * 0.45;
        ctx.fillStyle = e.burning ? PALETTE.amber : '#8e2b2b';
        ctx.strokeStyle = e.burning ? PALETTE.amberBright : PALETTE.danger;
        ctx.lineWidth = 1.4;

        // Left & right jagged wings
        for (const side of [-1, 1]) {
          ctx.save();
          ctx.scale(1, side * (0.85 + flap * 0.35));
          ctx.beginPath();
          ctx.moveTo(3, 0);
          ctx.lineTo(-4, 15);
          ctx.lineTo(-11, 9);
          ctx.lineTo(-7, 2);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
        // Body + glowing eyes
        ctx.fillStyle = '#2b161b';
        ctx.beginPath();
        ctx.ellipse(0, 0, 8, 3.2, 0, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = PALETTE.amberBright;
        ctx.beginPath();
        ctx.arc(5, -1.5, 1.4, 0, TWO_PI);
        ctx.arc(5, 1.5, 1.4, 0, TWO_PI);
        ctx.fill();
      } else if (e.type === 'tentacle') {
        if (e.subState === 'telegraph') {
          // Bubbling coral-amber telegraph warning rings
          const prog = clamp(1 - e.telegraphTimer / 1.3, 0, 1);
          const r1 = 8 + prog * 18;
          ctx.strokeStyle = `rgba(224, 82, 70, ${(0.35 + prog * 0.55).toFixed(3)})`;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.arc(0, 0, r1, 0, TWO_PI);
          ctx.stroke();

          ctx.strokeStyle = 'rgba(244, 166, 42, 0.55)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(0, 0, 6 + ((t * 32) % 20), 0, TWO_PI);
          ctx.stroke();

          for (let b = 0; b < 4; b++) {
            const ba = t * 2.5 + b * 1.57;
            ctx.fillStyle = PALETTE.ivory;
            ctx.beginPath();
            ctx.arc(Math.cos(ba) * 10, Math.sin(ba) * 10, 2.2, 0, TWO_PI);
            ctx.fill();
          }
        } else {
          // Churning water base
          ctx.strokeStyle = 'rgba(237, 230, 214, 0.35)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, 16 + Math.sin(t * 5 + e.phase) * 2, 0, TWO_PI);
          ctx.stroke();

          // Sinuous undulating tentacle pointing toward lighthouse
          ctx.rotate(e.angle);
          const whipReach = e.whipAnim > 0 ? Math.sin(e.whipAnim * Math.PI) * 24 : 0;
          const sway = Math.sin(t * 4.5 + e.phase) * 9;
          ctx.strokeStyle = e.burning ? PALETTE.amber : '#6f2326';
          ctx.lineWidth = 10;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(14 + whipReach * 0.5, sway, 26 + whipReach, -sway * 0.5);
          ctx.stroke();

          ctx.strokeStyle = e.burning ? PALETTE.amberBright : PALETTE.danger;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(2, 0);
          ctx.quadraticCurveTo(14 + whipReach * 0.5, sway, 26 + whipReach, -sway * 0.5);
          ctx.stroke();
        }
      } else if (e.type === 'wraith') {
        ctx.rotate(e.angle);
        const pulse = 1 + Math.sin(t * 6 + e.phase) * 0.08;
        ctx.scale(pulse, pulse);

        // Spectral cloak ribbons
        ctx.fillStyle = e.burning ? 'rgba(244, 166, 42, 0.85)' : 'rgba(28, 56, 68, 0.9)';
        ctx.strokeStyle = e.burning ? PALETTE.amberBright : PALETTE.danger;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(15, 0);
        ctx.quadraticCurveTo(2, 13, -16, 8);
        ctx.lineTo(-10, 0);
        ctx.lineTo(-16, -8);
        ctx.quadraticCurveTo(2, -13, 15, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Inner ghostly ember eye
        ctx.fillStyle = PALETTE.danger;
        ctx.beginPath();
        ctx.arc(4, 0, 4.2, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = PALETTE.ivory;
        ctx.beginPath();
        ctx.arc(5, 0, 1.8, 0, TWO_PI);
        ctx.fill();
      } else if (e.type === 'carapace') {
        ctx.rotate(e.angle);

        // Heavy hexagonal armored reef shell
        ctx.fillStyle = e.burningOverburn ? '#8c3b20' : '#1b2a33';
        ctx.strokeStyle = e.burningOverburn
          ? PALETTE.amberBright
          : e.deflecting
            ? PALETTE.ivory
            : PALETTE.danger;
        ctx.lineWidth = e.deflecting ? 3 : 2.2;
        ctx.beginPath();
        for (let side = 0; side < 6; side++) {
          const a = (side * Math.PI) / 3;
          const r = side === 0 ? 24 : 21;
          const px = Math.cos(a) * r;
          const py = Math.sin(a) * r;
          if (side === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Coral dorsal spikes & faceted ribs
        ctx.strokeStyle = e.burningOverburn ? PALETTE.amber : '#465e6b';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-14, 0);
        ctx.lineTo(16, 0);
        ctx.moveTo(-6, -13);
        ctx.lineTo(6, 13);
        ctx.moveTo(-6, 13);
        ctx.lineTo(6, -13);
        ctx.stroke();

        // Glowing crimson core slit
        ctx.fillStyle = e.burningOverburn ? PALETTE.amberBright : PALETTE.danger;
        ctx.beginPath();
        ctx.arc(8, 0, 4.2, 0, TWO_PI);
        ctx.fill();

        // Metallic deflection glint when hit without Overburn
        if (e.deflecting) {
          ctx.strokeStyle = PALETTE.ivory;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(10, 0, 14 + Math.sin(t * 36) * 2, -0.7, 0.7);
          ctx.stroke();
        }
      }

      // Enemy HP bar when damaged
      if (e.hp < e.hpMax && !(e.type === 'tentacle' && e.subState === 'telegraph')) {
        const bw = e.radius * 1.9;
        const by = e.radius + 9;
        ctx.fillStyle = 'rgba(11, 25, 34, 0.8)';
        ctx.fillRect(-bw * 0.5, by, bw, 3.6);
        ctx.fillStyle = e.armored && !e.burningOverburn ? PALETTE.brass : PALETTE.danger;
        ctx.fillRect(-bw * 0.5, by, bw * clamp(e.hp / e.hpMax, 0, 1), 3.6);
      }

      ctx.restore();
    }
  }

  function drawBossAndProjectiles(rs) {
    const t = rs.time;

    // Mist projectiles
    for (let i = 0; i < rs.projectiles.length; i++) {
      const pr = rs.projectiles[i];
      ctx.save();
      ctx.translate(pr.x, pr.y);
      const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, pr.radius + 6);
      grad.addColorStop(0, pr.burning ? PALETTE.amberBright : PALETTE.danger);
      grad.addColorStop(0.6, 'rgba(224, 82, 70, 0.5)');
      grad.addColorStop(1, 'rgba(11, 25, 34, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, pr.radius + 6, 0, TWO_PI);
      ctx.fill();

      ctx.fillStyle = pr.burning ? PALETTE.amber : '#241418';
      ctx.strokeStyle = PALETTE.danger;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, pr.radius * 0.72, 0, TWO_PI);
      ctx.stroke();
      ctx.fill();
      ctx.restore();
    }

    const b = rs.boss;
    if (!b) return;

    // Submerged ripple indicator
    if (b.submerged) {
      ctx.save();
      ctx.strokeStyle = 'rgba(224, 82, 70, 0.45)';
      ctx.lineWidth = 3;
      const r = 24 + ((t * 48) % 36);
      ctx.beginPath();
      ctx.arc(b.x, b.y, r, 0, TWO_PI);
      ctx.stroke();
      ctx.restore();
      return;
    }

    // Phase 3 charge telegraph line
    if (b.chargeState === 'telegraph') {
      ctx.save();
      const pulse = 0.45 + 0.55 * Math.sin(t * 18);
      ctx.strokeStyle = `rgba(224, 82, 70, ${pulse.toFixed(3)})`;
      ctx.lineWidth = 4;
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(0, 0);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // Body segments (back to front)
    for (let i = b.segments.length - 1; i >= 0; i--) {
      const seg = b.segments[i];
      ctx.save();
      ctx.translate(seg.x, seg.y);

      // Sea mist wake around segment
      ctx.fillStyle = 'rgba(19, 42, 56, 0.55)';
      ctx.beginPath();
      ctx.arc(0, 0, seg.radius + 7, 0, TWO_PI);
      ctx.fill();

      // Armored scale segment
      ctx.fillStyle = b.stunTimer > 0 ? '#2b3d47' : '#182b36';
      ctx.strokeStyle = PALETTE.reefHighlight;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, seg.radius, 0, TWO_PI);
      ctx.fill();
      ctx.stroke();

      // Brass/coral dorsal ridge
      ctx.fillStyle = '#334d5b';
      ctx.beginPath();
      ctx.arc(0, 0, seg.radius * 0.55, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
    }

    // Glowing bioluminescent weak points
    for (let w = 0; w < b.weakPoints.length; w++) {
      const wp = b.weakPoints[w];
      if (!wp.alive) continue;
      ctx.save();
      ctx.translate(wp.x, wp.y);
      const pulse = 1 + Math.sin(t * 8 + w * 2) * 0.14;

      const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 26 * pulse);
      glow.addColorStop(0, wp.burning ? 'rgba(255, 225, 148, 0.9)' : 'rgba(224, 82, 70, 0.8)');
      glow.addColorStop(0.55, 'rgba(244, 166, 42, 0.35)');
      glow.addColorStop(1, 'rgba(224, 82, 70, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, 26 * pulse, 0, TWO_PI);
      ctx.fill();

      ctx.fillStyle = wp.burning ? PALETTE.amberBright : PALETTE.danger;
      ctx.strokeStyle = PALETTE.amberBright;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 10 * pulse, 0, TWO_PI);
      ctx.fill();
      ctx.stroke();

      // Weak point HP arc
      ctx.strokeStyle = PALETTE.amberBright;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, 16, -Math.PI * 0.5, -Math.PI * 0.5 + TWO_PI * clamp(wp.hp / wp.hpMax, 0, 1));
      ctx.stroke();
      ctx.restore();
    }

    // Leviathan armored head
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.heading);

    ctx.fillStyle = b.hitFlash > 0 ? '#5c342b' : '#13242e';
    ctx.strokeStyle = b.chargeState === 'telegraph' ? PALETTE.danger : PALETTE.brass;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(38, 0);
    ctx.lineTo(14, 26);
    ctx.lineTo(-22, 22);
    ctx.lineTo(-30, 0);
    ctx.lineTo(-22, -22);
    ctx.lineTo(14, -26);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Curved abyssal horns
    ctx.strokeStyle = PALETTE.ivory;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-4, -20);
    ctx.quadraticCurveTo(-20, -34, -34, -24);
    ctx.moveTo(-4, 20);
    ctx.quadraticCurveTo(-20, 34, -34, 24);
    ctx.stroke();

    // Glowing fierce eyes
    ctx.fillStyle = b.stunTimer > 0 ? PALETTE.amber : PALETTE.danger;
    ctx.beginPath();
    ctx.ellipse(12, -10, 5.5, 3, -0.2, 0, TWO_PI);
    ctx.ellipse(12, 10, 5.5, 3, 0.2, 0, TWO_PI);
    ctx.fill();

    ctx.restore();

    // Charge cancel progress bar during Phase 3 telegraph
    if (b.chargeState === 'telegraph' && b.chargeCancelProgress > 0.02) {
      ctx.save();
      ctx.translate(b.x, b.y - 44);
      const bw = 64;
      ctx.fillStyle = 'rgba(11, 25, 34, 0.85)';
      ctx.fillRect(-bw * 0.5, 0, bw, 7);
      ctx.fillStyle = PALETTE.amberBright;
      ctx.fillRect(-bw * 0.5, 0, bw * clamp(b.chargeCancelProgress, 0, 1), 7);
      ctx.strokeStyle = PALETTE.brass;
      ctx.lineWidth = 1;
      ctx.strokeRect(-bw * 0.5, 0, bw, 7);
      ctx.restore();
    }
  }

  function drawSingleBeam(bm, t, isTwin = false) {
    if (!bm || !bm.active) return;

    const flicker = bm.lowOil ? 0.62 + Math.sin(t * 26) * 0.18 + Math.sin(t * 11) * 0.1 : 1.0;
    const baseAlpha = (isTwin ? 0.72 : 1.0) * flicker;
    const r = bm.range;
    const ha = bm.halfAngle;

    ctx.save();
    ctx.rotate(bm.angle);
    ctx.globalCompositeOperation = 'lighter';

    // Layer 1: Wide atmospheric haze cone
    const outerGrad = ctx.createRadialGradient(0, 0, 18, 0, 0, r * 1.04);
    if (bm.overburn) {
      outerGrad.addColorStop(0, `rgba(255, 225, 148, ${(0.42 * baseAlpha).toFixed(3)})`);
      outerGrad.addColorStop(0.55, `rgba(244, 166, 42, ${(0.24 * baseAlpha).toFixed(3)})`);
      outerGrad.addColorStop(1, 'rgba(244, 166, 42, 0)');
    } else if (bm.lowOil) {
      outerGrad.addColorStop(0, `rgba(244, 166, 42, ${(0.24 * baseAlpha).toFixed(3)})`);
      outerGrad.addColorStop(0.65, `rgba(201, 154, 73, ${(0.1 * baseAlpha).toFixed(3)})`);
      outerGrad.addColorStop(1, 'rgba(244, 166, 42, 0)');
    } else {
      outerGrad.addColorStop(0, `rgba(255, 225, 148, ${(0.34 * baseAlpha).toFixed(3)})`);
      outerGrad.addColorStop(0.6, `rgba(244, 166, 42, ${(0.17 * baseAlpha).toFixed(3)})`);
      outerGrad.addColorStop(1, 'rgba(244, 166, 42, 0)');
    }

    ctx.fillStyle = outerGrad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, r * 1.04, -ha * 1.15, ha * 1.15);
    ctx.closePath();
    ctx.fill();

    // Layer 2: Primary sharp tactical cone
    const midGrad = ctx.createRadialGradient(0, 0, 14, 0, 0, r);
    midGrad.addColorStop(0, `rgba(255, 225, 148, ${(bm.overburn ? 0.62 : 0.42) * baseAlpha})`);
    midGrad.addColorStop(0.55, `rgba(244, 166, 42, ${(bm.overburn ? 0.34 : 0.2) * baseAlpha})`);
    midGrad.addColorStop(1, 'rgba(244, 166, 42, 0.02)');
    ctx.fillStyle = midGrad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, r, -ha, ha);
    ctx.closePath();
    ctx.fill();

    // Layer 3: Incandescent inner core
    const coreGrad = ctx.createRadialGradient(0, 0, 8, 0, 0, r * (bm.overburn ? 0.96 : 0.78));
    coreGrad.addColorStop(0, `rgba(255, 245, 210, ${(bm.overburn ? 0.7 : 0.34) * baseAlpha})`);
    coreGrad.addColorStop(0.5, `rgba(255, 225, 148, ${(bm.overburn ? 0.35 : 0.12) * baseAlpha})`);
    coreGrad.addColorStop(1, 'rgba(255, 225, 148, 0)');
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, r * (bm.overburn ? 0.96 : 0.78), -ha * 0.45, ha * 0.45);
    ctx.closePath();
    ctx.fill();

    // Crisp edge ray lines
    ctx.strokeStyle = bm.overburn
      ? `rgba(255, 225, 148, ${(0.55 * baseAlpha).toFixed(3)})`
      : `rgba(244, 166, 42, ${(0.24 * baseAlpha).toFixed(3)})`;
    ctx.lineWidth = bm.overburn ? 2.0 : 1.2;
    ctx.beginPath();
    ctx.moveTo(20, 0);
    ctx.lineTo(Math.cos(-ha) * r, Math.sin(-ha) * r);
    ctx.moveTo(20, 0);
    ctx.lineTo(Math.cos(ha) * r, Math.sin(ha) * r);
    ctx.stroke();

    // Subtle animated Fresnel refraction arcs inside beam
    ctx.strokeStyle = `rgba(255, 225, 148, ${(0.14 * baseAlpha).toFixed(3)})`;
    ctx.lineWidth = 1.2;
    for (let k = 1; k <= 3; k++) {
      const arcR = ((t * (bm.overburn ? 180 : 95) + k * (r / 3)) % (r - 45)) + 40;
      ctx.beginPath();
      ctx.arc(0, 0, arcR, -ha * 0.85, ha * 0.85);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawPulsesAndArcs(rs) {
    // Solar Pulses & Fog Bell Waves
    for (let i = 0; i < rs.pulses.length; i++) {
      const p = rs.pulses[i];
      const prog = clamp(p.elapsed / p.duration, 0, 1);
      const alpha = 1 - prog;
      const isEmerald = p.color === PALETTE.guide;

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.globalCompositeOperation = 'lighter';

      const ringGrad = ctx.createRadialGradient(0, 0, Math.max(1, p.radius - 36), 0, 0, p.radius + 6);
      if (isEmerald) {
        ringGrad.addColorStop(0, 'rgba(62, 201, 167, 0)');
        ringGrad.addColorStop(0.75, `rgba(62, 201, 167, ${(alpha * 0.38).toFixed(3)})`);
        ringGrad.addColorStop(1, 'rgba(62, 201, 167, 0)');
      } else {
        ringGrad.addColorStop(0, 'rgba(244, 166, 42, 0)');
        ringGrad.addColorStop(0.72, `rgba(255, 225, 148, ${(alpha * 0.5).toFixed(3)})`);
        ringGrad.addColorStop(1, 'rgba(244, 166, 42, 0)');
      }
      ctx.fillStyle = ringGrad;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius + 6, 0, TWO_PI);
      ctx.fill();

      ctx.strokeStyle = isEmerald
        ? `rgba(62, 201, 167, ${(alpha * 0.9).toFixed(3)})`
        : `rgba(255, 225, 148, ${(alpha * 0.95).toFixed(3)})`;
      ctx.lineWidth = 4.5 * alpha + 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius, 0, TWO_PI);
      ctx.stroke();

      ctx.strokeStyle = isEmerald
        ? `rgba(237, 230, 214, ${(alpha * 0.5).toFixed(3)})`
        : `rgba(244, 166, 42, ${(alpha * 0.65).toFixed(3)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(4, p.radius * 0.84), 0, TWO_PI);
      ctx.stroke();
      ctx.restore();
    }

    // Voltaic Arcs (amber-emerald electric bolts)
    for (let i = 0; i < rs.arcs.length; i++) {
      const a = rs.arcs[i];
      const alpha = clamp(a.life / a.maxLife, 0, 1);
      const dx = a.x2 - a.x1;
      const dy = a.y2 - a.y1;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      const segs = 5;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.beginPath();
      ctx.moveTo(a.x1, a.y1);
      for (let s = 1; s < segs; s++) {
        const f = s / segs;
        const jitter = Math.sin(rs.time * 60 + i * 7 + s * 4.3) * 11;
        ctx.lineTo(a.x1 + dx * f + nx * jitter, a.y1 + dy * f + ny * jitter);
      }
      ctx.lineTo(a.x2, a.y2);

      ctx.strokeStyle = `rgba(62, 201, 167, ${(alpha * 0.65).toFixed(3)})`;
      ctx.lineWidth = 5;
      ctx.stroke();

      ctx.strokeStyle = `rgba(255, 225, 148, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 2.1;
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawLighthouse(rs) {
    const lh = rs.lighthouse;
    const t = rs.time;
    const oilRatio = clamp(lh.oil / (lh.oilMax || 1), 0, 1);
    const hpRatio = clamp(lh.hp / (lh.hpMax || 1), 0, 1);

    ctx.save();

    // Surf foam around central island
    const foamR = lh.radius + 4 + Math.sin(t * 2.6) * 2.5;
    ctx.strokeStyle = 'rgba(237, 230, 214, 0.34)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, foamR, 0, TWO_PI);
    ctx.stroke();

    // Rocky foundation island
    ctx.fillStyle = PALETTE.reef;
    ctx.strokeStyle = PALETTE.reefHighlight;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, lh.radius, 0, TWO_PI);
    ctx.fill();
    ctx.stroke();

    // Stone tower base ring
    ctx.fillStyle = '#2d414b';
    ctx.strokeStyle = PALETTE.brassDark;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, TWO_PI);
    ctx.fill();
    ctx.stroke();

    // Brass gallery ring
    ctx.fillStyle = '#1e2f38';
    ctx.strokeStyle = lh.hurtTimer > 0 ? PALETTE.danger : PALETTE.brass;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, TWO_PI);
    ctx.fill();
    ctx.stroke();

    // Subtle HP arc around base when damaged
    if (hpRatio < 0.999) {
      ctx.strokeStyle = hpRatio > 0.35 ? PALETTE.brass : PALETTE.danger;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, lh.radius - 3, -Math.PI * 0.5, -Math.PI * 0.5 + TWO_PI * hpRatio);
      ctx.stroke();
    }

    // Rotating lens cupola & brass housing
    ctx.save();
    ctx.rotate(lh.angle);

    // Back brass reflector hood
    ctx.fillStyle = PALETTE.brassDark;
    ctx.strokeStyle = PALETTE.brass;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 12.5, Math.PI * 0.42, Math.PI * 1.58);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing lantern flame core
    const flamePulse = lh.lowOil
      ? 0.55 + Math.sin(t * 28) * 0.25
      : lh.overburnActive
        ? 1.2 + Math.sin(t * 18) * 0.1
        : 0.9 + oilRatio * 0.18 + Math.sin(t * 6) * 0.05;

    const glowR = 24 * flamePulse;
    const lampGlow = ctx.createRadialGradient(3, 0, 2, 0, 0, glowR);
    lampGlow.addColorStop(0, lh.overburnActive ? '#ffffff' : PALETTE.amberBright);
    lampGlow.addColorStop(0.45, PALETTE.amber);
    lampGlow.addColorStop(1, 'rgba(244, 166, 42, 0)');
    ctx.fillStyle = lampGlow;
    ctx.beginPath();
    ctx.arc(0, 0, glowR, 0, TWO_PI);
    ctx.fill();

    // Glass lens aperture
    ctx.fillStyle = lh.overburnActive ? '#fff7dc' : PALETTE.amberBright;
    ctx.beginPath();
    ctx.arc(3, 0, lh.lowOil ? 5.5 : 8, 0, TWO_PI);
    ctx.fill();

    // Twin beacon secondary rear aperture if active
    if (rs.twinBeam) {
      ctx.fillStyle = PALETTE.amber;
      ctx.beginPath();
      ctx.arc(-9, 0, 4.5, 0, TWO_PI);
      ctx.fill();
    }

    ctx.restore();
    ctx.restore();
  }

  function drawParticlesAndTexts(rs) {
    // Particles
    for (let i = 0; i < rs.particles.length; i++) {
      const pt = rs.particles[i];
      const alpha = clamp(pt.life / pt.maxLife, 0, 1);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * (0.5 + alpha * 0.5), 0, TWO_PI);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Floating combat & rescue texts
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < rs.floatingTexts.length; i++) {
      const ft = rs.floatingTexts[i];
      const alpha = clamp(ft.life / ft.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      const fontSize = Math.round(13 * ft.scale);
      ctx.font = `700 ${fontSize}px system-ui, -apple-system, sans-serif`;
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = 'rgba(11, 25, 34, 0.88)';
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
  }

  function isScreenDropInBeam(sx, sy, bm) {
    if (!bm || !bm.active) return false;
    const wx = (sx - centerX) / (scale || 1);
    const wy = (sy - centerY) / (scale || 1);
    const dist = Math.hypot(wx, wy);
    if (dist > bm.range || dist < WORLD.LIGHTHOUSE_RADIUS) return false;
    const ang = Math.atan2(wy, wx);
    return Math.abs(angleDiff(ang, bm.angle)) <= bm.halfAngle;
  }

  function drawStormRain(rs) {
    const t = rs.time;
    const density = Math.floor(38 + rs.stormIntensity * 96);
    const windDx = -5 - rs.stormIntensity * 7;
    const windDy = 15 + rs.stormIntensity * 9;

    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < density && i < rainDrops.length; i++) {
      const d = rainDrops[i];
      const x = (((d.u - t * d.speed * 0.24) % 1) + 1) % 1 * width;
      const y = (((d.v + t * d.speed * 0.72) % 1) + 1) % 1 * height;

      const lit =
        isScreenDropInBeam(x, y, rs.beam) ||
        (rs.twinBeam && isScreenDropInBeam(x, y, rs.twinBeam));

      if (lit) {
        ctx.strokeStyle = rs.beam.overburn
          ? 'rgba(255, 225, 148, 0.58)'
          : 'rgba(244, 166, 42, 0.42)';
        ctx.lineWidth = 1.6;
      } else {
        ctx.strokeStyle = `rgba(237, 230, 214, ${(0.07 + rs.stormIntensity * 0.08).toFixed(3)})`;
        ctx.lineWidth = 1.0;
      }
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + windDx * (d.len / 18), y + windDy * (d.len / 18));
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawVignette(rs) {
    const outerR = Math.hypot(width, height) * 0.58;
    const vig = ctx.createRadialGradient(centerX, centerY, outerR * 0.55, centerX, centerY, outerR);
    vig.addColorStop(0, 'rgba(11, 25, 34, 0)');
    vig.addColorStop(1, `rgba(6, 15, 21, ${(0.38 + rs.stormIntensity * 0.22).toFixed(3)})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);

    // Subtle coral vignette pulse on lighthouse hurt
    if (rs.lighthouse.hurtTimer > 0) {
      const hurtAlpha = (rs.lighthouse.hurtTimer / 0.45) * 0.28;
      const hurtGrad = ctx.createRadialGradient(centerX, centerY, outerR * 0.45, centerX, centerY, outerR);
      hurtGrad.addColorStop(0, 'rgba(224, 82, 70, 0)');
      hurtGrad.addColorStop(1, `rgba(224, 82, 70, ${hurtAlpha.toFixed(3)})`);
      ctx.fillStyle = hurtGrad;
      ctx.fillRect(0, 0, width, height);
    }
  }

  function render(renderState) {
    if (!ctx || !renderState) return;
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Background ocean + nautical chart
    drawOceanAndChart(renderState);

    // World space pass
    ctx.save();
    ctx.translate(centerX + renderState.shake.x * scale, centerY + renderState.shake.y * scale);
    ctx.scale(scale, scale);

    drawReefs(renderState);
    drawWraithFog(renderState);
    drawBarrels(renderState);
    drawShips(renderState);
    drawEnemies(renderState);
    drawBossAndProjectiles(renderState);

    // Volumetric beam cones
    drawSingleBeam(renderState.beam, renderState.time, false);
    if (renderState.twinBeam) {
      drawSingleBeam(renderState.twinBeam, renderState.time, true);
    }

    drawPulsesAndArcs(renderState);
    drawLighthouse(renderState);
    drawParticlesAndTexts(renderState);

    ctx.restore();

    // Screen space storm rain (illuminated inside cone!) & cinematic vignette
    drawStormRain(renderState);
    drawVignette(renderState);

    ctx.restore();
  }

  return {
    resize,
    render,
    canvasToWorld,
  };
}
