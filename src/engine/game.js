import { GAME_STATES } from './constants.js';
import { createAudioEngine } from './audio.js';
import { createSimulation } from './simulation.js';
import { createRenderer } from './renderer.js';

export function createGame(canvas, callbacks = {}) {
  const sim = createSimulation();
  const audio = createAudioEngine();
  const renderer = createRenderer(canvas);

  const cb = {
    onHudUpdate: typeof callbacks.onHudUpdate === 'function' ? callbacks.onHudUpdate : () => {},
    onStateChange: typeof callbacks.onStateChange === 'function' ? callbacks.onStateChange : () => {},
    onWaveComplete: typeof callbacks.onWaveComplete === 'function' ? callbacks.onWaveComplete : () => {},
    onVictory: typeof callbacks.onVictory === 'function' ? callbacks.onVictory : () => {},
    onGameOver: typeof callbacks.onGameOver === 'function' ? callbacks.onGameOver : () => {},
  };

  // Input state
  let pointerActive = false;
  let targetAngle = -Math.PI * 0.35;
  let turnLeft = false;
  let turnRight = false;
  let keyOverburn = false;
  let mouseOverburn = false;
  let externalOverburn = false;
  let activeTouchId = null;

  // Loop state
  let rafId = null;
  let lastTs = 0;
  let hudAccum = 0;
  let destroyed = false;

  function emitHud() {
    cb.onHudUpdate(sim.getHudSnapshot(audio.isMuted()));
  }

  function flushSimEvents() {
    const evs = sim.drainEvents();
    if (evs.length === 0) return false;
    let stateChanged = false;
    for (let i = 0; i < evs.length; i++) {
      const ev = evs[i];
      if (ev.type === 'sfx') {
        audio.playSfx(ev.name, ev.intensity);
      } else if (ev.type === 'state_change') {
        stateChanged = true;
        if (ev.nextState !== GAME_STATES.PLAYING) {
          mouseOverburn = false;
          keyOverburn = false;
          externalOverburn = false;
        }
        cb.onStateChange(ev.nextState, ev.prevState, sim.getHudSnapshot(audio.isMuted()));
      } else if (ev.type === 'wave_complete') {
        cb.onWaveComplete(ev.payload);
      } else if (ev.type === 'victory') {
        cb.onVictory(ev.summary);
      } else if (ev.type === 'gameover') {
        cb.onGameOver(ev.summary);
      }
    }
    if (stateChanged) {
      emitHud();
    }
    return stateChanged;
  }

  function updatePointerTarget(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const cx = clientX - rect.left;
    const cy = clientY - rect.top;
    const world = renderer.canvasToWorld(cx, cy);
    if (Math.hypot(world.x, world.y) > 4) {
      targetAngle = Math.atan2(world.y, world.x);
      pointerActive = true;
    }
  }

  function onPointerMove(e) {
    if (e.pointerType === 'touch' && activeTouchId !== null && e.pointerId !== activeTouchId) {
      return;
    }
    updatePointerTarget(e.clientX, e.clientY);
  }

  function onPointerDown(e) {
    audio.unlock();
    if (e.pointerType === 'touch') {
      activeTouchId = e.pointerId;
      updatePointerTarget(e.clientX, e.clientY);
      return;
    }
    updatePointerTarget(e.clientX, e.clientY);
    if (e.button === 0 || e.button === 2) {
      mouseOverburn = true;
    }
  }

  function onPointerUp(e) {
    if (e.pointerType === 'touch') {
      if (e.pointerId === activeTouchId) activeTouchId = null;
      return;
    }
    if ((e.buttons & 3) === 0) {
      mouseOverburn = false;
    }
  }

  function onPointerCancel(e) {
    if (e.pointerType === 'touch' && e.pointerId === activeTouchId) {
      activeTouchId = null;
    }
    mouseOverburn = false;
  }

  function onContextMenu(e) {
    e.preventDefault();
  }

  function onKeyDown(e) {
    audio.unlock();
    const code = e.code;
    if (code === 'KeyA' || code === 'ArrowLeft') {
      turnLeft = true;
      pointerActive = false;
    } else if (code === 'KeyD' || code === 'ArrowRight') {
      turnRight = true;
      pointerActive = false;
    } else if (code === 'ShiftLeft' || code === 'ShiftRight') {
      keyOverburn = true;
    } else if (code === 'Space') {
      const snap = sim.getHudSnapshot(audio.isMuted());
      if (snap.state === GAME_STATES.PLAYING) {
        e.preventDefault();
        triggerPulse();
      }
    }
  }

  function onKeyUp(e) {
    const code = e.code;
    if (code === 'KeyA' || code === 'ArrowLeft') {
      turnLeft = false;
    } else if (code === 'KeyD' || code === 'ArrowRight') {
      turnRight = false;
    } else if (code === 'ShiftLeft' || code === 'ShiftRight') {
      keyOverburn = false;
    }
  }

  function onWindowBlur() {
    turnLeft = false;
    turnRight = false;
    keyOverburn = false;
    mouseOverburn = false;
    externalOverburn = false;
    activeTouchId = null;
  }

  function onVisibilityChange() {
    if (typeof document !== 'undefined' && document.hidden) {
      const snap = sim.getHudSnapshot(audio.isMuted());
      if (snap.state === GAME_STATES.PLAYING) {
        pause();
      }
    }
  }

  function resize() {
    const parent = canvas.parentElement;
    const w = parent ? parent.clientWidth : window.innerWidth;
    const h = parent ? parent.clientHeight : window.innerHeight;
    renderer.resize(w || window.innerWidth || 800, h || window.innerHeight || 600, window.devicePixelRatio || 1);
  }

  function tick(ts) {
    if (destroyed) return;
    if (!lastTs) lastTs = ts;
    const rawDt = Math.max(0, (ts - lastTs) / 1000);
    lastTs = ts;

    const turnDir = (turnRight ? 1 : 0) - (turnLeft ? 1 : 0);
    const overburn = keyOverburn || mouseOverburn || externalOverburn;

    sim.step(rawDt, {
      pointerActive,
      targetAngle,
      turnDir,
      overburn,
    });

    const stateChanged = flushSimEvents();
    const rs = sim.getRenderState();

    audio.updateContinuous({
      playing: rs.state === GAME_STATES.PLAYING,
      overburn: rs.lighthouse.overburnActive,
      lowOil: rs.lighthouse.lowOil,
      burningTargets: rs.burningTargets,
      stormIntensity: rs.stormIntensity,
    });

    renderer.render(rs);

    hudAccum += rawDt;
    if (!stateChanged && rs.state === GAME_STATES.PLAYING && hudAccum >= 0.055) {
      hudAccum = 0;
      emitHud();
    }

    rafId = window.requestAnimationFrame(tick);
  }

  // Bind listeners
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerCancel);
  canvas.addEventListener('contextmenu', onContextMenu);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('resize', resize);
  window.addEventListener('blur', onWindowBlur);
  document.addEventListener('visibilitychange', onVisibilityChange);

  resize();
  emitHud();
  rafId = window.requestAnimationFrame(tick);

  // Public controller API
  function startNewRun() {
    audio.unlock();
    sim.startNewRun();
    flushSimEvents();
    emitHud();
  }

  function continueEndless() {
    audio.unlock();
    const ok = sim.continueEndless();
    flushSimEvents();
    emitHud();
    return ok;
  }

  function selectRelic(relicId) {
    audio.unlock();
    const ok = sim.selectRelic(relicId);
    flushSimEvents();
    emitHud();
    return ok;
  }

  function pause() {
    const ok = sim.pause();
    flushSimEvents();
    emitHud();
    return ok;
  }

  function resume() {
    audio.unlock();
    const ok = sim.resume();
    flushSimEvents();
    emitHud();
    return ok;
  }

  function togglePause() {
    const current = sim.getHudSnapshot(audio.isMuted()).state;
    if (current === GAME_STATES.PLAYING) return pause();
    if (current === GAME_STATES.PAUSED) return resume();
    return false;
  }

  function returnToTitle() {
    sim.returnToTitle();
    flushSimEvents();
    emitHud();
  }

  function setMuted(muted) {
    const next = audio.setMuted(muted);
    emitHud();
    return next;
  }

  function toggleMute() {
    const next = audio.setMuted(!audio.isMuted());
    emitHud();
    return next;
  }

  function setOverburn(active) {
    externalOverburn = Boolean(active);
    if (externalOverburn) {
      audio.unlock();
    }
  }

  function triggerPulse() {
    audio.unlock();
    const ok = sim.triggerPulse();
    flushSimEvents();
    if (ok) emitHud();
    return ok;
  }

  function getState() {
    return sim.getHudSnapshot(audio.isMuted());
  }

  function destroy() {
    destroyed = true;
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerdown', onPointerDown);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('pointercancel', onPointerCancel);
    canvas.removeEventListener('contextmenu', onContextMenu);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('resize', resize);
    window.removeEventListener('blur', onWindowBlur);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    audio.destroy();
  }

  return {
    startNewRun,
    continueEndless,
    selectRelic,
    pause,
    resume,
    togglePause,
    returnToTitle,
    setMuted,
    toggleMute,
    setOverburn,
    triggerPulse,
    getState,
    resize,
    destroy,
  };
}
