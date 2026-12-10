export function createAudioEngine() {
  let ctx = null;
  let masterGain = null;
  let muted = false;
  let destroyed = false;
  let noiseBuffer = null;

  // Continuous nodes
  let windGain = null;
  let windFilter = null;
  let humOsc = null;
  let humGain = null;
  let overburnOsc = null;
  let overburnGain = null;
  let sizzleGain = null;
  let sizzleFilter = null;
  let continuousNodes = [];

  function getAudioContextCtor() {
    if (typeof window === 'undefined') return null;
    return window.AudioContext || window.webkitAudioContext || null;
  }

  function createNoiseBuffer(audioCtx) {
    const length = Math.floor(audioCtx.sampleRate * 2.5);
    const buffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.18) * 1.4));
    }
    return buffer;
  }

  function initGraph() {
    if (ctx || destroyed) return;
    const Ctor = getAudioContextCtor();
    if (!Ctor) return;
    try {
      ctx = new Ctor();
      masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(muted ? 0 : 0.42, ctx.currentTime);
      masterGain.connect(ctx.destination);

      noiseBuffer = createNoiseBuffer(ctx);

      // 1. Maritime storm ambience (filtered noise + slow LFO at 0.14 Hz)
      const windSource = ctx.createBufferSource();
      windSource.buffer = noiseBuffer;
      windSource.loop = true;

      windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.setValueAtTime(420, ctx.currentTime);
      windFilter.Q.setValueAtTime(0.9, ctx.currentTime);

      const windLfo = ctx.createOscillator();
      windLfo.type = 'sine';
      windLfo.frequency.setValueAtTime(0.14, ctx.currentTime);
      const windLfoGain = ctx.createGain();
      windLfoGain.gain.setValueAtTime(160, ctx.currentTime);
      windLfo.connect(windLfoGain);
      windLfoGain.connect(windFilter.frequency);

      windGain = ctx.createGain();
      windGain.gain.setValueAtTime(0.0, ctx.currentTime);

      windSource.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(masterGain);

      windSource.start();
      windLfo.start();
      continuousNodes.push(windSource, windLfo);

      // 2. Lens hum (110 Hz) + Overburn harmonic (240 Hz with subtle tremolo)
      humOsc = ctx.createOscillator();
      humOsc.type = 'triangle';
      humOsc.frequency.setValueAtTime(110, ctx.currentTime);

      const humFilter = ctx.createBiquadFilter();
      humFilter.type = 'lowpass';
      humFilter.frequency.setValueAtTime(320, ctx.currentTime);

      humGain = ctx.createGain();
      humGain.gain.setValueAtTime(0.0, ctx.currentTime);

      humOsc.connect(humFilter);
      humFilter.connect(humGain);
      humGain.connect(masterGain);
      humOsc.start();
      continuousNodes.push(humOsc);

      overburnOsc = ctx.createOscillator();
      overburnOsc.type = 'sawtooth';
      overburnOsc.frequency.setValueAtTime(220, ctx.currentTime);

      const overburnFilter = ctx.createBiquadFilter();
      overburnFilter.type = 'bandpass';
      overburnFilter.frequency.setValueAtTime(520, ctx.currentTime);
      overburnFilter.Q.setValueAtTime(2.0, ctx.currentTime);

      const tremoloOsc = ctx.createOscillator();
      tremoloOsc.type = 'sine';
      tremoloOsc.frequency.setValueAtTime(14, ctx.currentTime);
      const tremoloGain = ctx.createGain();
      tremoloGain.gain.setValueAtTime(14, ctx.currentTime);
      tremoloOsc.connect(tremoloGain);
      tremoloGain.connect(overburnOsc.frequency);

      overburnGain = ctx.createGain();
      overburnGain.gain.setValueAtTime(0.0, ctx.currentTime);

      overburnOsc.connect(overburnFilter);
      overburnFilter.connect(overburnGain);
      overburnGain.connect(masterGain);
      overburnOsc.start();
      tremoloOsc.start();
      continuousNodes.push(overburnOsc, tremoloOsc);

      // 3. Combustion ember sizzle (1800-3200 Hz)
      const sizzleSource = ctx.createBufferSource();
      sizzleSource.buffer = noiseBuffer;
      sizzleSource.loop = true;

      sizzleFilter = ctx.createBiquadFilter();
      sizzleFilter.type = 'bandpass';
      sizzleFilter.frequency.setValueAtTime(2400, ctx.currentTime);
      sizzleFilter.Q.setValueAtTime(1.6, ctx.currentTime);

      sizzleGain = ctx.createGain();
      sizzleGain.gain.setValueAtTime(0.0, ctx.currentTime);

      sizzleSource.connect(sizzleFilter);
      sizzleFilter.connect(sizzleGain);
      sizzleGain.connect(masterGain);
      sizzleSource.start();
      continuousNodes.push(sizzleSource);
    } catch {
      ctx = null;
      masterGain = null;
    }
  }

  function unlock() {
    if (destroyed) return;
    try {
      if (!ctx) {
        initGraph();
      }
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
    } catch {
      // Ignore audio unlock errors in restricted environments
    }
  }

  function setMuted(nextMuted) {
    muted = Boolean(nextMuted);
    try {
      if (ctx && masterGain) {
        masterGain.gain.setTargetAtTime(muted ? 0 : 0.42, ctx.currentTime, 0.04);
      }
    } catch {
      // Ignore
    }
    return muted;
  }

  function isMuted() {
    return muted;
  }

  function updateContinuous({
    playing = false,
    overburn = false,
    lowOil = false,
    burningTargets = 0,
    stormIntensity = 0.3,
  } = {}) {
    if (!ctx || destroyed || ctx.state !== 'running') return;
    try {
      const t = ctx.currentTime;
      const storm = Math.max(0.15, Math.min(1, stormIntensity));

      // Wind & rain ambience
      const targetWind = playing ? 0.06 + storm * 0.14 : 0.04;
      windGain.gain.setTargetAtTime(targetWind, t, 0.25);
      windFilter.frequency.setTargetAtTime(340 + storm * 420, t, 0.35);

      // Lens hum
      const targetHum = playing ? (lowOil ? 0.015 : overburn ? 0.06 : 0.032) : 0.0;
      const targetHumFreq = overburn ? 148 : lowOil ? 82 : 110;
      humGain.gain.setTargetAtTime(targetHum, t, 0.08);
      humOsc.frequency.setTargetAtTime(targetHumFreq, t, 0.08);

      // Overburn harmonic
      const targetOverburn = playing && overburn ? 0.075 : 0.0;
      overburnGain.gain.setTargetAtTime(targetOverburn, t, 0.06);
      overburnOsc.frequency.setTargetAtTime(overburn ? 280 : 220, t, 0.08);

      // Combustion sizzle
      const targetSizzle = playing && burningTargets > 0
        ? Math.min(0.14, 0.055 + burningTargets * 0.022)
        : 0.0;
      sizzleGain.gain.setTargetAtTime(targetSizzle, t, 0.05);
      sizzleFilter.frequency.setTargetAtTime(overburn ? 2900 : 2200, t, 0.08);
    } catch {
      // Ignore transient audio parameter errors
    }
  }

  function playBellChord(baseFreq, startOffset, duration, gainLevel) {
    const t = ctx.currentTime + startOffset;
    const partials = [1.0, 1.5, 2.0, 2.99];
    const weights = [1.0, 0.52, 0.34, 0.2];
    for (let i = 0; i < partials.length; i++) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq * partials[i], t);
      const amp = gainLevel * weights[i];
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(amp, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + duration / (1 + i * 0.35));
      osc.connect(g);
      g.connect(masterGain);
      osc.start(t);
      osc.stop(t + duration + 0.05);
    }
  }

  function playNoiseBurst(duration, filterType, startFreq, endFreq, gainLevel, startOffset = 0) {
    if (!noiseBuffer) return;
    const t = ctx.currentTime + startOffset;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(startFreq, t);
    if (endFreq !== startFreq) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t + duration);
    }
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gainLevel, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);

    src.connect(filter);
    filter.connect(g);
    g.connect(masterGain);
    src.start(t);
    src.stop(t + duration + 0.05);
  }

  function playFoghorn(freqA, freqB, duration, gainLevel) {
    const t = ctx.currentTime;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(160, t);
    filter.frequency.linearRampToValueAtTime(300, t + duration * 0.35);
    filter.frequency.exponentialRampToValueAtTime(140, t + duration);
    filter.Q.setValueAtTime(2.2, t);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gainLevel, t + 0.28);
    g.gain.setValueAtTime(gainLevel * 0.9, t + duration * 0.65);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);

    filter.connect(g);
    g.connect(masterGain);

    for (const freq of [freqA, freqB]) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.linearRampToValueAtTime(freq * 0.97, t + duration);
      osc.connect(filter);
      osc.start(t);
      osc.stop(t + duration + 0.05);
    }
  }

  function playSfx(name, intensity = 1) {
    if (!ctx || destroyed || muted || ctx.state !== 'running') return;
    const vol = Math.max(0.2, Math.min(1.5, intensity));
    const t = ctx.currentTime;

    try {
      switch (name) {
        case 'foghorn': {
          playFoghorn(73.4, 74.1, 1.45, 0.22 * vol);
          break;
        }
        case 'boss_horn': {
          playFoghorn(55.0, 55.65, 2.2, 0.3 * vol);
          playFoghorn(110.0, 110.9, 1.9, 0.12 * vol);
          break;
        }
        case 'rescue': {
          playBellChord(587.33, 0, 0.95, 0.22 * vol);
          break;
        }
        case 'galleon_rescue': {
          playBellChord(587.33, 0, 1.05, 0.22 * vol);
          playBellChord(880.0, 0.18, 1.2, 0.24 * vol);
          break;
        }
        case 'oil_pickup': {
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(330, t);
          osc.frequency.exponentialRampToValueAtTime(660, t + 0.22);
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(0.2 * vol, t + 0.025);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
          osc.connect(g);
          g.connect(masterGain);
          osc.start(t);
          osc.stop(t + 0.3);

          const harmonic = ctx.createOscillator();
          const hg = ctx.createGain();
          harmonic.type = 'triangle';
          harmonic.frequency.setValueAtTime(495, t + 0.04);
          harmonic.frequency.exponentialRampToValueAtTime(990, t + 0.22);
          hg.gain.setValueAtTime(0.0001, t + 0.04);
          hg.gain.linearRampToValueAtTime(0.09 * vol, t + 0.07);
          hg.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
          harmonic.connect(hg);
          hg.connect(masterGain);
          harmonic.start(t + 0.04);
          harmonic.stop(t + 0.28);
          break;
        }
        case 'pulse': {
          const sub = ctx.createOscillator();
          const sg = ctx.createGain();
          sub.type = 'sine';
          sub.frequency.setValueAtTime(145, t);
          sub.frequency.exponentialRampToValueAtTime(42, t + 0.45);
          sg.gain.setValueAtTime(0.0001, t);
          sg.gain.linearRampToValueAtTime(0.36 * vol, t + 0.02);
          sg.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
          sub.connect(sg);
          sg.connect(masterGain);
          sub.start(t);
          sub.stop(t + 0.55);

          playNoiseBurst(0.42, 'lowpass', 400, 3800, 0.24 * vol);
          playBellChord(440, 0.03, 0.55, 0.12 * vol);
          break;
        }
        case 'hit_lighthouse': {
          const thud = ctx.createOscillator();
          const tg = ctx.createGain();
          thud.type = 'triangle';
          thud.frequency.setValueAtTime(125, t);
          thud.frequency.exponentialRampToValueAtTime(38, t + 0.24);
          tg.gain.setValueAtTime(0.0001, t);
          tg.gain.linearRampToValueAtTime(0.34 * vol, t + 0.01);
          tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
          thud.connect(tg);
          tg.connect(masterGain);
          thud.start(t);
          thud.stop(t + 0.32);

          playNoiseBurst(0.18, 'highpass', 1400, 2600, 0.18 * vol);
          break;
        }
        case 'ship_lost': {
          playNoiseBurst(0.34, 'bandpass', 650, 220, 0.22 * vol);
          const mourn = ctx.createOscillator();
          const mg = ctx.createGain();
          mourn.type = 'triangle';
          mourn.frequency.setValueAtTime(260, t);
          mourn.frequency.exponentialRampToValueAtTime(115, t + 0.48);
          mg.gain.setValueAtTime(0.0001, t);
          mg.gain.linearRampToValueAtTime(0.16 * vol, t + 0.04);
          mg.gain.exponentialRampToValueAtTime(0.0001, t + 0.52);
          mourn.connect(mg);
          mg.connect(masterGain);
          mourn.start(t);
          mourn.stop(t + 0.56);
          break;
        }
        case 'enemy_die': {
          playNoiseBurst(0.16, 'bandpass', 1800, 620, 0.14 * vol);
          const pop = ctx.createOscillator();
          const pg = ctx.createGain();
          pop.type = 'sine';
          pop.frequency.setValueAtTime(320, t);
          pop.frequency.exponentialRampToValueAtTime(95, t + 0.14);
          pg.gain.setValueAtTime(0.0001, t);
          pg.gain.linearRampToValueAtTime(0.14 * vol, t + 0.01);
          pg.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
          pop.connect(pg);
          pg.connect(masterGain);
          pop.start(t);
          pop.stop(t + 0.18);
          break;
        }
        case 'weakpoint_break': {
          playBellChord(740, 0, 0.6, 0.18 * vol);
          playNoiseBurst(0.28, 'bandpass', 2400, 500, 0.25 * vol);
          const boom = ctx.createOscillator();
          const bg = ctx.createGain();
          boom.type = 'sine';
          boom.frequency.setValueAtTime(160, t);
          boom.frequency.exponentialRampToValueAtTime(44, t + 0.35);
          bg.gain.setValueAtTime(0.0001, t);
          bg.gain.linearRampToValueAtTime(0.32 * vol, t + 0.012);
          bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
          boom.connect(bg);
          bg.connect(masterGain);
          boom.start(t);
          boom.stop(t + 0.42);
          break;
        }
        case 'relic_pick': {
          playBellChord(587.33, 0, 0.55, 0.16 * vol);
          playBellChord(739.99, 0.09, 0.6, 0.16 * vol);
          playBellChord(880.0, 0.18, 0.85, 0.2 * vol);
          break;
        }
        case 'victory_fanfare': {
          playBellChord(587.33, 0, 0.85, 0.2 * vol);
          playBellChord(739.99, 0.18, 0.9, 0.2 * vol);
          playBellChord(880.0, 0.36, 1.0, 0.22 * vol);
          playBellChord(1174.66, 0.56, 1.5, 0.26 * vol);
          break;
        }
        case 'gameover_bell': {
          playBellChord(293.66, 0, 1.4, 0.24 * vol);
          playBellChord(220.0, 0.55, 1.8, 0.26 * vol);
          break;
        }
        default:
          break;
      }
    } catch {
      // Ignore individual SFX synthesis errors
    }
  }

  function destroy() {
    destroyed = true;
    try {
      for (const node of continuousNodes) {
        try {
          node.stop();
        } catch {
          // Already stopped
        }
      }
      continuousNodes = [];
      if (ctx) {
        ctx.close().catch(() => {});
        ctx = null;
      }
    } catch {
      // Ignore teardown errors
    }
  }

  return {
    unlock,
    setMuted,
    isMuted,
    updateContinuous,
    playSfx,
    destroy,
  };
}
