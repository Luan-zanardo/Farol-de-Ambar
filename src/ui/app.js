import { createGame } from '../engine/game.js';
import { GAME_STATES, STORAGE_KEYS } from '../engine/constants.js';

const SAVE_KEY = (STORAGE_KEYS && STORAGE_KEYS.SAVE_DATA) || 'farol_de_ambar_save_v1';

const STATES = GAME_STATES || {
  TITLE: 'title',
  PLAYING: 'playing',
  PAUSED: 'paused',
  RELIC_SELECT: 'relic_select',
  VICTORY: 'victory',
  GAMEOVER: 'gameover',
};

const DEFAULT_SAVE = {
  bestScore: 0,
  bestWave: 0,
  victories: 0,
  muted: false,
};

/**
 * Ícones SVG inline exclusivos para cada uma das 9 Relíquias de Latão.
 */
const RELIC_ICONS = {
  lens: `<svg viewBox="0 0 28 28" width="SIZE" height="SIZE" fill="none" aria-hidden="true">
    <circle cx="14" cy="14" r="10.5" stroke="currentColor" stroke-width="1.5" />
    <circle cx="14" cy="14" r="7" stroke="currentColor" stroke-width="1.3" stroke-dasharray="3 2" />
    <circle cx="14" cy="14" r="3.4" fill="currentColor" />
    <path d="M14 1.5 V4.2 M14 23.8 V26.5 M1.5 14 H4.2 M23.8 14 H26.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
  </svg>`,
  prism: `<svg viewBox="0 0 28 28" width="SIZE" height="SIZE" fill="none" aria-hidden="true">
    <path d="M14 4 L24 22 H4 L14 4 Z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" />
    <path d="M14 4 L14 22" stroke="currentColor" stroke-width="1.2" stroke-opacity="0.7" />
    <path d="M3 13 L10 13 M18 11 L25 8 M19 15 L26 16" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />
  </svg>`,
  oil: `<svg viewBox="0 0 28 28" width="SIZE" height="SIZE" fill="none" aria-hidden="true">
    <path d="M14 3.5 C14 3.5 7 11.4 7 16.8 A7 7 0 0 0 21 16.8 C21 11.4 14 3.5 14 3.5 Z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" />
    <path d="M11 17.2 A3.2 3.2 0 0 0 14.5 20.2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
    <circle cx="14" cy="14.5" r="1.6" fill="currentColor" />
  </svg>`,
  pulse: `<svg viewBox="0 0 28 28" width="SIZE" height="SIZE" fill="none" aria-hidden="true">
    <circle cx="14" cy="14" r="3.6" fill="currentColor" />
    <circle cx="14" cy="14" r="7.5" stroke="currentColor" stroke-width="1.5" />
    <circle cx="14" cy="14" r="11.2" stroke="currentColor" stroke-width="1.3" stroke-dasharray="3.2 2.5" />
    <path d="M14 1.5 L15.2 4.5 H12.8 Z M14 26.5 L15.2 23.5 H12.8 Z M1.5 14 L4.5 12.8 V15.2 Z M26.5 14 L23.5 12.8 V15.2 Z" fill="currentColor" />
  </svg>`,
  bell: `<svg viewBox="0 0 28 28" width="SIZE" height="SIZE" fill="none" aria-hidden="true">
    <path d="M14 4.5 V6.5 M9 13 C9 9.6 11.2 7 14 7 C16.8 7 19 9.6 19 13 V17.5 L21.5 20.5 H6.5 L9 17.5 V13 Z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" />
    <path d="M11.6 20.5 A2.4 2.4 0 0 0 16.4 20.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
    <path d="M4.5 11.5 A10 10 0 0 1 6.5 8 M23.5 11.5 A10 10 0 0 0 21.5 8" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />
  </svg>`,
  bolt: `<svg viewBox="0 0 28 28" width="SIZE" height="SIZE" fill="none" aria-hidden="true">
    <path d="M16 3 L7.5 15 H14 L12 25 L20.5 13 H14 L16 3 Z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" fill="currentColor" fill-opacity="0.18" />
  </svg>`,
  shield: `<svg viewBox="0 0 28 28" width="SIZE" height="SIZE" fill="none" aria-hidden="true">
    <path d="M14 3.5 L22.5 7 V13.8 C22.5 19.2 18.8 22.9 14 24.8 C9.2 22.9 5.5 19.2 5.5 13.8 V7 L14 3.5 Z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" />
    <path d="M14 7.5 V20.8 M8.8 12.2 H19.2" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />
  </svg>`,
  compass: `<svg viewBox="0 0 28 28" width="SIZE" height="SIZE" fill="none" aria-hidden="true">
    <circle cx="14" cy="14" r="10.5" stroke="currentColor" stroke-width="1.6" />
    <path d="M14 6 L16.6 14 L14 22 L11.4 14 Z" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" />
    <path d="M14 6 L16.6 14 H11.4 Z" fill="currentColor" />
    <circle cx="14" cy="14" r="1.4" fill="#0b1922" />
  </svg>`,
  twin: `<svg viewBox="0 0 28 28" width="SIZE" height="SIZE" fill="none" aria-hidden="true">
    <path d="M12 14 L3 9 V19 L12 14 Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" fill="currentColor" fill-opacity="0.2" />
    <path d="M16 14 L25 9 V19 L16 14 Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" fill="currentColor" fill-opacity="0.2" />
    <circle cx="14" cy="14" r="3" fill="currentColor" />
  </svg>`,
};

function getRelicIconSvg(iconKey, size = 24) {
  const tpl = RELIC_ICONS[iconKey] || RELIC_ICONS.lens;
  return tpl.replaceAll('SIZE', String(size));
}

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function toRoman(num) {
  const n = Math.max(1, Math.floor(Number(num) || 1));
  const table = [
    [100, 'C'],
    [90, 'XC'],
    [50, 'L'],
    [40, 'XL'],
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ];
  let rem = n;
  let out = '';
  for (const [val, sym] of table) {
    while (rem >= val) {
      out += sym;
      rem -= val;
    }
  }
  return out;
}

function formatNumber(n) {
  const val = Math.round(Number(n) || 0);
  try {
    return val.toLocaleString('pt-BR');
  } catch {
    return String(val);
  }
}

function formatTimer(seconds) {
  const s = Math.max(0, Math.ceil(Number(seconds) || 0));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function formatDuration(seconds) {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  const m = Math.floor(total / 60);
  const s = total % 60;
  if (m === 0) return `${s}s`;
  return `${m}m ${String(s).padStart(2, '0')}s`;
}

function loadSaveData() {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return { ...DEFAULT_SAVE };
    const parsed = JSON.parse(raw);
    return {
      bestScore: Math.max(0, Number(parsed.bestScore) || 0),
      bestWave: Math.max(0, Number(parsed.bestWave) || 0),
      victories: Math.max(0, Number(parsed.victories) || 0),
      muted: Boolean(parsed.muted),
    };
  } catch {
    return { ...DEFAULT_SAVE };
  }
}

function persistSaveData(data) {
  try {
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch {
    // Storage indisponível (iframe privado ou quota bloqueada): segue sem erro.
  }
}

function initApp() {
  const appEl = document.getElementById('app');
  const canvas = document.getElementById('game-canvas');
  if (!appEl || !canvas) return;

  // Tela inicial
  const titleHighscoreEl = document.getElementById('title-highscore');
  const btnPlay = document.getElementById('btn-play');
  const btnHowToPlay = document.getElementById('btn-how-to-play');
  const panelControls = document.getElementById('panel-controls');

  // HUD
  const hudHpBar = document.getElementById('hud-hp-bar');
  const hudHpValue = document.getElementById('hud-hp-value');
  const hudOilBar = document.getElementById('hud-oil-bar');
  const hudOilValue = document.getElementById('hud-oil-value');
  const hudLowOilBadge = document.getElementById('hud-low-oil-badge');

  const hudWave = document.getElementById('hud-wave');
  const hudWaveTitle = document.getElementById('hud-wave-title');
  const hudWaveTimer = document.getElementById('hud-wave-timer');

  const hudBossWrap = document.getElementById('hud-boss-bar-wrap');
  const hudBossName = document.getElementById('hud-boss-name');
  const hudBossPhase = document.getElementById('hud-boss-phase');
  const hudBossHpBar = document.getElementById('hud-boss-hp-bar');
  const hudAnnouncement = document.getElementById('hud-announcement');

  const hudScore = document.getElementById('hud-score');
  const hudCombo = document.getElementById('hud-combo');
  const hudRescued = document.getElementById('hud-rescued');
  const btnMute = document.getElementById('btn-mute');
  const btnPause = document.getElementById('btn-pause');

  const hudRelics = document.getElementById('hud-relics');
  const btnOverburn = document.getElementById('btn-overburn');
  const btnPulse = document.getElementById('btn-pulse');
  const hudPulseCooldown = document.getElementById('hud-pulse-cooldown');

  // Modal de Relíquias
  const relicsSubtitle = document.getElementById('relics-subtitle');
  const relicsGrid = document.getElementById('relics-grid');

  // Modal de Pausa
  const btnResume = document.getElementById('btn-resume');
  const btnRestartPause = document.getElementById('btn-restart-pause');
  const btnMutePause = document.getElementById('btn-mute-pause');
  const btnQuitTitle = document.getElementById('btn-quit-title');

  // Tela Final
  const endBadge = document.getElementById('end-badge');
  const endTitle = document.getElementById('end-title');
  const endSubtitle = document.getElementById('end-subtitle');
  const endHighscoreBadge = document.getElementById('end-highscore-badge');
  const endStats = document.getElementById('end-stats');
  const endRelics = document.getElementById('end-relics');
  const btnContinueEndless = document.getElementById('btn-continue-endless');
  const btnPlayAgain = document.getElementById('btn-play-again');
  const btnEndTitle = document.getElementById('btn-end-title');

  let saveData = loadSaveData();
  let currentState = STATES.TITLE;
  let activeRelicChoices = [];
  let lastRelicSignature = '';
  let lastAnnouncementSignature = '';
  let overburnPointerActive = false;

  function renderTitleHighscore() {
    if (!titleHighscoreEl) return;
    if (saveData.bestScore > 0 || saveData.bestWave > 0) {
      const parts = [
        `<span>Recorde: <strong>${formatNumber(saveData.bestScore)} pts</strong></span>`,
        `<span class="record-sep" aria-hidden="true">•</span>`,
        `<span>Maior Vigília: <strong>Vigília ${toRoman(saveData.bestWave || 1)}</strong></span>`,
      ];
      if (saveData.victories > 0) {
        parts.push(`<span class="record-sep" aria-hidden="true">•</span>`);
        const label = saveData.victories === 1 ? '1 vitória' : `${saveData.victories} vitórias`;
        parts.push(`<span><strong>${label}</strong></span>`);
      }
      titleHighscoreEl.innerHTML = parts.join('');
    } else {
      titleHighscoreEl.textContent = 'Nenhum registro na carta náutica ainda';
    }
  }

  function syncMuteUI(muted) {
    const isMuted = Boolean(muted);
    if (btnMute) {
      btnMute.setAttribute('aria-pressed', String(isMuted));
      btnMute.setAttribute('title', isMuted ? 'Ativar áudio (M)' : 'Silenciar áudio (M)');
    }
    if (btnMutePause) {
      btnMutePause.setAttribute('aria-pressed', String(isMuted));
      btnMutePause.textContent = isMuted ? 'Áudio: Silenciado' : 'Áudio: Ligado';
    }
  }

  function releaseActiveFocus() {
    const active = document.activeElement;
    if (active && active instanceof HTMLElement && active !== document.body) {
      active.blur();
    }
  }

  function renderHudRelics(relics) {
    if (!hudRelics) return;
    const list = Array.isArray(relics) ? relics : [];
    const signature = list.map((r) => `${r.id}:${r.level}`).join('|');
    if (signature === lastRelicSignature) return;
    lastRelicSignature = signature;

    if (list.length === 0) {
      hudRelics.innerHTML = '';
      return;
    }

    hudRelics.innerHTML = list
      .map(
        (relic) => `
          <div class="relic-pill" title="${escapeHtml(relic.name)} — Nível ${relic.level}">
            <span class="relic-pill-icon">${getRelicIconSvg(relic.icon, 14)}</span>
            <span class="relic-pill-name">${escapeHtml(relic.name)}</span>
            <span class="relic-pill-lvl">Nv.${relic.level}</span>
          </div>
        `
      )
      .join('');
  }

  function updateHud(hud) {
    if (!hud) return;

    // Integridade (HP)
    const hp = Math.max(0, Math.round(hud.hp ?? 0));
    const hpMax = Math.max(1, Math.round(hud.hpMax ?? 100));
    const hpPct = Math.max(0, Math.min(100, (hp / hpMax) * 100));
    if (hudHpBar) {
      hudHpBar.style.width = `${hpPct.toFixed(1)}%`;
      hudHpBar.classList.toggle('is-healthy', hpPct > 45);
      if (hudHpBar.parentElement) {
        hudHpBar.parentElement.setAttribute('aria-valuenow', String(hp));
        hudHpBar.parentElement.setAttribute('aria-valuemax', String(hpMax));
      }
    }
    if (hudHpValue) {
      hudHpValue.textContent = `${hp} / ${hpMax}`;
    }

    // Óleo
    const oil = Math.max(0, Math.round(hud.oil ?? 0));
    const oilMax = Math.max(1, Math.round(hud.oilMax ?? 100));
    const oilPct = Math.max(0, Math.min(100, (oil / oilMax) * 100));
    const lowOil = Boolean(hud.lowOil);
    if (hudOilBar) {
      hudOilBar.style.width = `${oilPct.toFixed(1)}%`;
      hudOilBar.classList.toggle('is-low', lowOil || oilPct <= 20);
      if (hudOilBar.parentElement) {
        hudOilBar.parentElement.setAttribute('aria-valuenow', String(oil));
        hudOilBar.parentElement.setAttribute('aria-valuemax', String(oilMax));
      }
    }
    if (hudOilValue) {
      hudOilValue.textContent = `${oil} / ${oilMax}`;
    }
    if (hudLowOilBadge) {
      hudLowOilBadge.hidden = !lowOil;
    }

    // Vigília & Timer
    if (hudWave) {
      const modePrefix = hud.mode === 'endless' ? 'TEMPESTADE ' : 'VIGÍLIA ';
      hudWave.textContent = `${modePrefix}${toRoman(hud.wave || 1)}`;
    }
    if (hudWaveTitle) {
      hudWaveTitle.textContent = hud.waveTitle || '';
    }
    if (hudWaveTimer) {
      const isBossNow = hud.waveTimeLeft === null || hud.waveTimeLeft === undefined;
      hudWaveTimer.textContent = isBossNow ? 'CHEFE' : formatTimer(hud.waveTimeLeft);
      hudWaveTimer.classList.toggle('is-boss', isBossNow);
    }

    // Barra do Chefe
    if (hudBossWrap) {
      if (hud.boss) {
        hudBossWrap.hidden = false;
        const bossHp = Math.max(0, hud.boss.hp ?? 0);
        const bossHpMax = Math.max(1, hud.boss.hpMax ?? 900);
        const bossPct = Math.max(0, Math.min(100, (bossHp / bossHpMax) * 100));
        if (hudBossName) hudBossName.textContent = hud.boss.name || 'O Leviatã das Brumas';
        if (hudBossPhase) hudBossPhase.textContent = `FASE ${toRoman(hud.boss.phase || 1)}`;
        if (hudBossHpBar) hudBossHpBar.style.width = `${bossPct.toFixed(1)}%`;
      } else {
        hudBossWrap.hidden = true;
      }
    }

    // Anúncios transitórios
    if (hudAnnouncement) {
      const ann = hud.announcement;
      const annSig = ann && ann.text ? `${ann.tone || 'info'}|${ann.text}` : '';
      if (annSig !== lastAnnouncementSignature) {
        lastAnnouncementSignature = annSig;
        if (ann && ann.text) {
          hudAnnouncement.textContent = ann.text;
          hudAnnouncement.className = `hud-announcement tone-${ann.tone || 'info'}`;
          hudAnnouncement.hidden = false;
        } else {
          hudAnnouncement.hidden = true;
          hudAnnouncement.textContent = '';
        }
      }
    }

    // Placar, Combo e Navios
    if (hudScore) {
      hudScore.textContent = formatNumber(hud.score);
    }
    if (hudCombo) {
      const comboVal = Number(hud.combo ?? 1);
      hudCombo.textContent = `×${comboVal.toFixed(1)}`;
      hudCombo.classList.toggle('is-hot', comboVal >= 2.5);
    }
    if (hudRescued) {
      hudRescued.textContent = formatNumber(hud.shipsRescued);
    }

    // Mute
    if (typeof hud.muted === 'boolean') {
      syncMuteUI(hud.muted);
    }

    // Overburn
    if (btnOverburn) {
      btnOverburn.classList.toggle('is-active', Boolean(hud.overburnActive));
    }

    // Pulso Solar
    if (btnPulse && hudPulseCooldown) {
      const cd = Math.max(0, Number(hud.pulseCooldown ?? 0));
      const cdMax = Math.max(0.1, Number(hud.pulseCooldownMax ?? 14));
      const oilCost = Number(hud.pulseOilCost ?? 18);
      const hasOil = (hud.oil ?? 0) >= oilCost;
      const ready = Boolean(hud.pulseReady);

      const progressPct = cd <= 0 ? 100 : Math.max(0, Math.min(100, ((cdMax - cd) / cdMax) * 100));
      btnPulse.style.setProperty('--pulse-progress', `${progressPct.toFixed(1)}%`);
      btnPulse.classList.toggle('is-ready', ready);
      btnPulse.classList.toggle('is-no-oil', cd <= 0 && !hasOil);

      if (ready) {
        hudPulseCooldown.textContent = 'PRONTO';
      } else if (cd > 0) {
        hudPulseCooldown.textContent = `${cd.toFixed(1)}s`;
      } else {
        hudPulseCooldown.textContent = `${oilCost} ÓLEO`;
      }
    }

    // Relíquias ativas
    renderHudRelics(hud.relics);
  }

  function renderRelicModal(payload) {
    activeRelicChoices = Array.isArray(payload?.choices) ? payload.choices : [];

    if (relicsSubtitle) {
      const completed = payload?.completedWave ? `Vigília ${toRoman(payload.completedWave)} concluída` : 'Vigília concluída';
      const repair = payload?.repairAmount > 0 ? ` · +${payload.repairAmount} HP na lanterna` : '';
      const next = payload?.nextWave
        ? ` · Próxima: Vigília ${toRoman(payload.nextWave)}${payload.nextWaveTitle ? ` (${payload.nextWaveTitle})` : ''}`
        : '';
      relicsSubtitle.textContent = `${completed}${repair}${next}`;
    }

    if (!relicsGrid) return;
    relicsGrid.innerHTML = '';

    activeRelicChoices.forEach((choice, index) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'relic-card';
      btn.dataset.relicId = choice.id;

      const lvlLabel =
        choice.currentLevel > 0
          ? `Nv. ${choice.currentLevel} → ${choice.nextLevel}`
          : `Nv. ${choice.nextLevel}`;

      btn.innerHTML = `
        <div class="relic-card-top">
          <div class="relic-icon-wrap">${getRelicIconSvg(choice.icon, 26)}</div>
          <div class="relic-meta-right">
            <span class="relic-key" aria-label="Atalho ${index + 1}">${index + 1}</span>
            <span class="relic-level-badge">${escapeHtml(lvlLabel)}</span>
          </div>
        </div>
        <div>
          <div class="relic-category" data-cat="${escapeHtml(choice.category || '')}">${escapeHtml(choice.category || 'relíquia')}</div>
          <h3 class="relic-name">${escapeHtml(choice.name)}</h3>
        </div>
        <div class="relic-effect">${escapeHtml(choice.shortEffect)}</div>
        <p class="relic-desc">${escapeHtml(choice.description)}</p>
      `;

      btn.addEventListener('click', () => {
        pickRelic(choice.id);
      });

      relicsGrid.appendChild(btn);
    });
  }

  function renderEndScreen(summary) {
    if (!summary) return;
    const isVictory = summary.outcome === 'victory';
    const score = Math.max(0, Math.round(Number(summary.score) || 0));
    const waveReached = Math.max(1, Math.round(Number(summary.waveReached) || 1));

    const isNewRecord = score > saveData.bestScore && score > 0;
    saveData = {
      bestScore: Math.max(saveData.bestScore, score),
      bestWave: Math.max(saveData.bestWave, waveReached),
      victories: saveData.victories + (isVictory ? 1 : 0),
      muted: saveData.muted,
    };
    persistSaveData(saveData);
    renderTitleHighscore();

    if (endBadge) {
      endBadge.textContent = isVictory ? 'VITÓRIA NA TEMPESTADE' : 'LANTERNA APAGADA';
      endBadge.classList.toggle('is-victory', isVictory);
      endBadge.classList.toggle('is-gameover', !isVictory);
    }

    if (endTitle) {
      endTitle.textContent = isVictory ? 'A Barra Está Segura' : 'O Farol Cedeu ao Abismo';
    }

    if (endSubtitle) {
      endSubtitle.textContent =
        summary.cause ||
        (isVictory
          ? 'O Leviatã das Brumas foi dissipado!'
          : 'A lanterna cedeu à tempestade abissal.');
    }

    if (endHighscoreBadge) {
      endHighscoreBadge.hidden = !isNewRecord;
    }

    if (endStats) {
      const items = [
        { label: 'Pontuação', value: formatNumber(score), cls: 'is-accent' },
        { label: 'Recorde', value: formatNumber(saveData.bestScore), cls: 'is-accent' },
        { label: 'Vigília', value: `Vigília ${toRoman(waveReached)}`, cls: '' },
        { label: 'Resgatados', value: formatNumber(summary.shipsRescued), cls: 'is-guide' },
        { label: 'Naufrágios', value: formatNumber(summary.shipsLost), cls: summary.shipsLost > 0 ? 'is-danger' : '' },
        { label: 'Abatidas', value: formatNumber(summary.enemiesDefeated), cls: '' },
        { label: 'Maior Combo', value: `×${Number(summary.maxCombo || 1).toFixed(1)}`, cls: 'is-accent' },
        { label: 'Duração', value: formatDuration(summary.durationSec), cls: '' },
      ];

      endStats.innerHTML = items
        .map(
          (item) => `
            <div class="end-stat-box ${item.cls}">
              <span class="end-stat-label">${escapeHtml(item.label)}</span>
              <span class="end-stat-value">${escapeHtml(item.value)}</span>
            </div>
          `
        )
        .join('');
    }

    if (endRelics) {
      const relics = Array.isArray(summary.relics) ? summary.relics : [];
      if (relics.length === 0) {
        endRelics.innerHTML = '<span class="end-relics-empty">Nenhuma relíquia equipada nesta vigília.</span>';
      } else {
        endRelics.innerHTML = relics
          .map(
            (relic) => `
              <div class="relic-pill" title="${escapeHtml(relic.name)} — Nível ${relic.level}">
                <span class="relic-pill-icon">${getRelicIconSvg(relic.icon, 14)}</span>
                <span>${escapeHtml(relic.name)}</span>
                <span class="relic-pill-lvl">Nv.${relic.level}</span>
              </div>
            `
          )
          .join('');
      }
    }

    if (btnContinueEndless) {
      btnContinueEndless.hidden = !isVictory;
    }
    if (btnPlayAgain) {
      btnPlayAgain.classList.toggle('btn-primary', !isVictory);
      btnPlayAgain.classList.toggle('btn-secondary', isVictory);
    }
  }

  // Instancia o motor principal
  const game = createGame(canvas, {
    onHudUpdate(hudSnapshot) {
      updateHud(hudSnapshot);
    },
    onStateChange(nextState, _prevState, hudSnapshot) {
      currentState = nextState;
      appEl.dataset.state = nextState;

      if (nextState !== STATES.PLAYING) {
        setOverburnHeld(false);
      } else {
        activeRelicChoices = [];
        releaseActiveFocus();
      }

      if (hudSnapshot) {
        updateHud(hudSnapshot);
      }
    },
    onWaveComplete(payload) {
      renderRelicModal(payload);
    },
    onVictory(summary) {
      renderEndScreen(summary);
    },
    onGameOver(summary) {
      renderEndScreen(summary);
    },
  });

  function setOverburnHeld(active) {
    if (overburnPointerActive === active) return;
    overburnPointerActive = active;
    game.setOverburn(active);
  }

  function pickRelic(relicId) {
    if (currentState !== STATES.RELIC_SELECT || !relicId) return;
    activeRelicChoices = [];
    game.selectRelic(relicId);
  }

  function handleToggleMute() {
    const nextMuted = game.toggleMute();
    saveData = { ...saveData, muted: Boolean(nextMuted) };
    persistSaveData(saveData);
    syncMuteUI(nextMuted);
  }

  // Aplica estado salvo inicial
  renderTitleHighscore();
  const appliedMute = game.setMuted(saveData.muted);
  syncMuteUI(appliedMute);

  const initialHud = game.getState();
  if (initialHud) {
    currentState = initialHud.state || STATES.TITLE;
    appEl.dataset.state = currentState;
    updateHud(initialHud);
  }

  // --- Eventos de Tela Inicial ---
  if (btnPlay) {
    btnPlay.addEventListener('click', () => {
      releaseActiveFocus();
      game.startNewRun();
    });
  }

  if (btnHowToPlay && panelControls) {
    btnHowToPlay.addEventListener('click', () => {
      const nextHidden = !panelControls.hidden;
      panelControls.hidden = nextHidden;
      btnHowToPlay.setAttribute('aria-expanded', String(!nextHidden));
    });
  }

  // --- Eventos de HUD ---
  if (btnMute) {
    btnMute.addEventListener('click', () => {
      handleToggleMute();
      btnMute.blur();
    });
  }

  if (btnPause) {
    btnPause.addEventListener('click', () => {
      game.togglePause();
      btnPause.blur();
    });
  }

  if (btnOverburn) {
    btnOverburn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      setOverburnHeld(true);
      btnOverburn.blur();
    });

    const stopOverburn = (e) => {
      if (e) e.stopPropagation();
      setOverburnHeld(false);
    };

    btnOverburn.addEventListener('pointerup', stopOverburn);
    btnOverburn.addEventListener('pointercancel', stopOverburn);
    btnOverburn.addEventListener('pointerleave', stopOverburn);
    btnOverburn.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  if (btnPulse) {
    let lastTouchPulseAt = 0;
    btnPulse.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') {
        e.preventDefault();
        e.stopPropagation();
        lastTouchPulseAt = Date.now();
        game.triggerPulse();
        btnPulse.blur();
      }
    });
    btnPulse.addEventListener('click', (e) => {
      e.stopPropagation();
      if (Date.now() - lastTouchPulseAt < 450) return;
      game.triggerPulse();
      btnPulse.blur();
    });
    btnPulse.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  // --- Eventos do Modal de Pausa ---
  if (btnResume) {
    btnResume.addEventListener('click', () => {
      releaseActiveFocus();
      game.resume();
    });
  }

  if (btnRestartPause) {
    btnRestartPause.addEventListener('click', () => {
      releaseActiveFocus();
      game.startNewRun();
    });
  }

  if (btnMutePause) {
    btnMutePause.addEventListener('click', () => {
      handleToggleMute();
    });
  }

  if (btnQuitTitle) {
    btnQuitTitle.addEventListener('click', () => {
      releaseActiveFocus();
      game.returnToTitle();
    });
  }

  // --- Eventos da Tela Final ---
  if (btnContinueEndless) {
    btnContinueEndless.addEventListener('click', () => {
      releaseActiveFocus();
      game.continueEndless();
    });
  }

  if (btnPlayAgain) {
    btnPlayAgain.addEventListener('click', () => {
      releaseActiveFocus();
      game.startNewRun();
    });
  }

  if (btnEndTitle) {
    btnEndTitle.addEventListener('click', () => {
      releaseActiveFocus();
      game.returnToTitle();
    });
  }

  // --- Atalhos de Teclado de UI ---
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;

    const code = e.code;

    if (code === 'KeyP' || code === 'Escape') {
      if (currentState === STATES.PLAYING || currentState === STATES.PAUSED) {
        e.preventDefault();
        game.togglePause();
      } else if (code === 'Escape' && currentState === STATES.TITLE && panelControls && !panelControls.hidden) {
        panelControls.hidden = true;
        if (btnHowToPlay) btnHowToPlay.setAttribute('aria-expanded', 'false');
      }
      return;
    }

    if (code === 'KeyM') {
      e.preventDefault();
      handleToggleMute();
      return;
    }

    if (currentState === STATES.RELIC_SELECT && activeRelicChoices.length > 0) {
      let idx = -1;
      if (code === 'Digit1' || code === 'Numpad1') idx = 0;
      else if (code === 'Digit2' || code === 'Numpad2') idx = 1;
      else if (code === 'Digit3' || code === 'Numpad3') idx = 2;

      if (idx >= 0 && activeRelicChoices[idx]) {
        e.preventDefault();
        pickRelic(activeRelicChoices[idx].id);
      }
    }
  });

  window.addEventListener('blur', () => {
    setOverburnHeld(false);
  });

  window.addEventListener('beforeunload', () => {
    game.destroy();
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp, { once: true });
} else {
  initApp();
}
