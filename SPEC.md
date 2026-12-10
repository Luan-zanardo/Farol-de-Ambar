# Farol de Âmbar — Especificação Técnica e Contrato de Arquitetura (SPEC)

> **Objetivo:** Definir a arquitetura exata, estrutura de arquivos, convenções de módulos, contratos de dados e IDs de DOM para que `engine-dev` e `ui-dev` trabalhem em paralelo sem conflitos e o empacotamento standalone (`dist/farol-de-ambar.html`) funcione na primeira integração.

---

## 1. Estrutura de Diretórios e Propriedade de Arquivos

```text
farol-de-ambar/
├── GDD.md                        # [gdd-designer] Documento de Game Design
├── SPEC.md                       # [gdd-designer] Contrato técnico (este arquivo)
├── index.html                    # [ui-dev] Entrada HTML modular para dev
├── src/
│   ├── engine/                   # [engine-dev] Tudo relacionado à simulação, canvas e áudio
│   │   ├── constants.js          # Paleta, constantes de balanceamento, tabelas de entidades/relíquias/vigílias
│   │   ├── audio.js              # Sintetizador Web Audio API (zero assets externos)
│   │   ├── simulation.js         # Simulação pura (ZERO dependência de DOM/Canvas/window — testável em Node.js)
│   │   ├── renderer.js           # Renderizador HTML5 Canvas 2D
│   │   └── game.js               # Controlador principal: expõe createGame(canvas, callbacks)
│   └── ui/                       # [ui-dev] Design system, DOM, HUD, modais e persistência
│       ├── styles.css            # Design system cartográfico marítimo & latão (zero CDN/frameworks)
│       └── app.js                # Liga DOM/HUD/modais/localStorage ao createGame
├── scripts/
│   └── build-standalone.mjs      # [ui-dev] Empacota tudo em dist/farol-de-ambar.html autocontido
├── tests/
│   └── simulation.test.mjs       # [engine-dev] Testes unitários em Node.js (node --test)
└── dist/
    └── farol-de-ambar.html       # Gerado pelo build-standalone.mjs
```

### Regra de Isolamento de Arquivos
- `engine-dev` **NÃO** edita `index.html`, `src/ui/*` nem `scripts/build-standalone.mjs`.
- `ui-dev` **NÃO** edita `src/engine/*` nem `tests/simulation.test.mjs`.
- Qualquer alteração de contrato deve ser acordada no mural antes de mudar a interface.

---

## 2. Convenções de Módulos (Compatibilidade com Dev ESM e Bundler Standalone)

Para que o jogo rode nativamente em servidor HTTP local (ES Modules) **e** seja empacotado facilmente por `scripts/build-standalone.mjs` sem dependências `npm`:

1. Use apenas **ES Modules padrão** com caminhos relativos explícitos incluindo extensão `.js` (ex.: `import { PALETTE, BEAM } from './constants.js';`).
2. **NÃO** utilize `import()` dinâmico, `top-level await`, nem dependências circulares.
3. **NÃO** importe bibliotecas externas nem fontes/CDN via rede — o produto final deve ser 100% offline/autocontido.
4. Ordem topológica garantida dos módulos JS:
   1. `src/engine/constants.js` (sem imports)
   2. `src/engine/audio.js` (sem imports ou importa apenas `constants.js`)
   3. `src/engine/simulation.js` (importa apenas `constants.js`)
   4. `src/engine/renderer.js` (importa apenas `constants.js`)
   5. `src/engine/game.js` (importa `constants.js`, `audio.js`, `simulation.js`, `renderer.js`)
   6. `src/ui/app.js` (importa `../engine/game.js` e opcionalmente `../engine/constants.js`)
5. **Estratégia recomendada para `scripts/build-standalone.mjs`:**
   - Lê `index.html`, `src/ui/styles.css` e os 6 arquivos JS na ordem topológica acima.
   - Embute o CSS em `<style>...</style>` no `<head>`.
   - Empacota os módulos JS em um único `<script>` usando um pequeno registro síncrono de módulos em memória (ou reescrita limpa de `import`/`export` por módulo envolvido em função `(exports, require) => { ... }`), evitando conflitos de nomes de variáveis locais entre arquivos e funcionando tanto em `file://` quanto em `<iframe>` de preview sem CORS.
   - Garante saída em `dist/farol-de-ambar.html` e valida sintaxe (ex.: extraindo o `<script>` e checando com `new Function(...)` ou `node --check`).

---

## 3. Contrato de `src/engine/constants.js`

Deve exportar como named exports todas as constantes canônicas alinhadas ao `GDD.md`:

```js
export const GAME_STATES = {
  TITLE: 'title',
  PLAYING: 'playing',
  PAUSED: 'paused',
  RELIC_SELECT: 'relic_select',
  VICTORY: 'victory',
  GAMEOVER: 'gameover',
};

export const STORAGE_KEYS = {
  SAVE_DATA: 'farol_de_ambar_save_v1',
};

export const PALETTE = {
  seaDeep: '#0b1922',
  seaMid: '#132a38',
  chartLine: '#244557',
  amber: '#f4a62a',
  amberBright: '#ffe194',
  ivory: '#ede6d6',
  brass: '#c99a49',
  brassDark: '#7a5923',
  danger: '#e05246',
  guide: '#3ec9a7',
  reef: '#1c333f',
  reefHighlight: '#365463',
};

export const WORLD = {
  SIZE: 1000,            // espaço lógico base 1000x1000 centrado em (0, 0)
  ARENA_RADIUS: 460,     // raio tático principal
  SPAWN_RADIUS: 495,     // raio de entrada de navios e inimigos
  LIGHTHOUSE_RADIUS: 34, // raio de colisão da ilha/torre central
};
```

Deve também exportar:
- `LIGHTHOUSE`: `{ maxHp: 100, maxOil: 100, waveRepairHp: 15, endlessStartRepairHp: 25, endlessStartOil: 35 }`
- `BEAM`:
  - `normal`: `{ halfAngle: 0.28, range: 360, dps: 38, oilPerSec: 2.2, guideMult: 1.0, armorPen: 0.2 }`
  - `overburn`: `{ halfAngle: 0.13, range: 465, dps: 95, oilPerSec: 11.5, guideMult: 1.35, armorPen: 1.0, minOilToStart: 8 }`
  - `lowOil`: `{ halfAngle: 0.21, range: 198, dps: 17, oilRegenPerSec: 1.0, guideMult: 0.65, armorPen: 0.2 }`
  - `turnSpeedPointer: 7.5`, `turnSpeedKey: 3.4`, `turnSpeedKeyOverburn: 2.4`
- `PULSE`: `{ radius: 250, duration: 0.45, damage: 55, knockback: 135, guideBonus: 35, oilCost: 18, cooldown: 14 }`
- `BARREL`: `{ oilGain: 24, score: 50, focusTime: 0.55, lifetime: 16, radius: 14 }`
- `SHIPS`: definições para `schooner`, `freighter`, `galleon` com exatamente os valores do `GDD.md`.
- `ENEMIES`: definições para `moth`, `tentacle`, `wraith`, `carapace` com exatamente os valores do `GDD.md`.
- `BOSS`: definições do `leviathan` (`maxHp: 900`, fases `0.66` / `0.33`, `weakPointHp: 130`, `weakPointBreakBonus: 120`, `chargeDamage: 26`, etc.).
- `RELICS`: array/mapa com as **9 relíquias** (`fresnel_lens`, `prismatic_mirror`, `refined_oil`, `solar_pulse`, `fog_bell`, `voltaic_arc`, `reinforced_hull`, `golden_compass`, `twin_beacon`), cada uma contendo:
  ```js
  {
    id: 'fresnel_lens',
    name: 'Lente Fresnel',
    category: 'óptica', // 'óptica' | 'combustível' | 'defesa' | 'tática'
    icon: 'lens',       // 'lens' | 'prism' | 'oil' | 'pulse' | 'bell' | 'bolt' | 'shield' | 'compass' | 'twin'
    maxLevel: 3,
    shortEffect: '+25% alcance · +15% dano do feixe',
    description: 'Anéis concêntricos de cristal amplificam o foco luminoso através da tempestade.',
  }
  ```
- `WAVES`: array com as 5 vigílias da campanha (`number`, `title`, `duration`, `reefCount`, `isBossWave`, taxas de spawn) + função auxiliar ou config de escalamento para `wave >= 6` (Modo Tempestade Infinita).

---

## 4. Contrato da Simulação Pura (`src/engine/simulation.js`)

**Regra absoluta:** `simulation.js` NÃO pode referenciar `window`, `document`, `performance`, `requestAnimationFrame` nem APIs de Canvas/Audio. Isso permite rodar testes automatizados diretamente em Node.js (`node --test tests/simulation.test.mjs`).

### Assinatura
```js
export function createSimulation(options = {})
// options: { rng?: () => number } — padrão Math.random; permite RNG determinístico em testes!
```

### Métodos Obrigatórios da Instância `sim`
- `sim.startNewRun()` — inicializa campanha na Vigília 1 (`state = 'playing'`, `mode = 'campaign'`).
- `sim.continueEndless()` — válido a partir de `'victory'`; aplica reparo `+25 HP` e `+35 Óleo`, muda `mode = 'endless'`, sorteia 3 relíquias e entra em `state = 'relic_select'` preparando a Vigília 6 (emite evento `wave_complete`).
- `sim.selectRelic(relicId)` — aplica a relíquia escolhida (incrementa nível até `maxLevel`, aplica efeitos imediatos como `+25` óleo ou `+35` HP) e inicia a próxima vigília (`state = 'playing'`). Retorna `true` se válida, `false` caso contrário.
- `sim.pause()` / `sim.resume()` — alterna entre `'playing'` e `'paused'`.
- `sim.returnToTitle()` — reinicia em modo demonstração/fundo animado (`state = 'title'`).
- `sim.triggerPulse()` — dispara o Pulso Solar se `state === 'playing'`, `pulseCooldown <= 0` e `oil >= PULSE.oilCost`. Retorna `boolean`.
- `sim.step(dt, input)` — avança a simulação em `dt` segundos (clamp interno `Math.min(dt, 0.05)` para estabilidade):
  ```js
  // Formato do objeto input:
  {
    pointerActive: boolean,   // true se mouse/toque controla o ângulo-alvo
    targetAngle: number,      // radianos (atan2(wy, wx))
    turnDir: -1 | 0 | 1,      // rotação por teclado A/D ou ←/→
    overburn: boolean,        // true se Shift / botão direito / botão tátil ativo
  }
  ```
  - Em `state === 'title'`, `step(dt)` ainda anima ondas/tempo/rotação suave do feixe ambiente (`0.35 rad/s`) e partículas de chuva para manter o fundo vivo.
  - Em `state === 'playing'`, processa física, feixe (e contra-feixe se `twin_beacon`), arco voltaico, navios, recifes, barris, inimigos, chefe, partículas, hit-stop, screen shake, textos flutuantes e transições de estado.
- `sim.drainEvents()` — retorna e limpa a fila de eventos emitidos desde a última chamada para alimentar áudio e callbacks no `game.js`:
  - Tipos de eventos:
    - `{ type: 'state_change', nextState, prevState }`
    - `{ type: 'wave_complete', payload }` (mesmo formato do callback `onWaveComplete`)
    - `{ type: 'victory', summary }` (mesmo formato do callback `onVictory`)
    - `{ type: 'gameover', summary }` (mesmo formato do callback `onGameOver`)
    - `{ type: 'sfx', name, intensity? }` — nomes: `'foghorn'`, `'boss_horn'`, `'rescue'`, `'galleon_rescue'`, `'oil_pickup'`, `'pulse'`, `'hit_lighthouse'`, `'ship_lost'`, `'enemy_die'`, `'weakpoint_break'`, `'relic_pick'`, `'victory_fanfare'`, `'gameover_bell'`
- `sim.getHudSnapshot()` — retorna o objeto de HUD padronizado (Seção 5.2).
- `sim.getRenderState()` — retorna referência/objeto de leitura com todas as entidades (`lighthouse`, `beam`, `twinBeam`, `pulses`, `reefs`, `ships`, `barrels`, `enemies`, `projectiles`, `boss`, `arcs`, `particles`, `floatingTexts`, `shake`, `stormIntensity`, `time`, `state`) para o `renderer.js`.

---

## 5. Contrato Principal do Controlador (`src/engine/game.js`)

`ui-dev` interage **exclusivamente** com `createGame(canvas, callbacks)` (além de constantes estáticas de `constants.js` se precisar).

### 5.1. Assinatura
```js
import { createGame } from '../engine/game.js';

const game = createGame(canvas, {
  onHudUpdate(hudSnapshot) {},
  onStateChange(nextState, prevState, hudSnapshot) {},
  onWaveComplete(payload) {},
  onVictory(summary) {},
  onGameOver(summary) {},
});
```

### 5.2. Payloads dos Callbacks

#### `onHudUpdate(hudSnapshot)`
Disparado a ~15–20 Hz durante `'playing'` e imediatamente em qualquer mudança de estado ou ação discreta (pulso, relíquia, mudo).
```js
{
  state: 'title' | 'playing' | 'paused' | 'relic_select' | 'victory' | 'gameover',
  mode: 'campaign' | 'endless',
  wave: 1,
  waveTitle: 'Crepúsculo na Barra',
  waveTimeLeft: 42.3,          // number (segundos) ou null na luta ativa do Leviatã
  waveProgress: 0.15,          // 0..1
  isBossWave: false,
  boss: null | {
    name: 'O Leviatã das Brumas',
    hp: 620,
    hpMax: 900,
    phase: 2,                  // 1 | 2 | 3
    weakPointsLeft: 2,
  },
  hp: 88,
  hpMax: 100,
  oil: 74,
  oilMax: 100,
  lowOil: false,
  overburnActive: false,
  pulseCooldown: 0,
  pulseCooldownMax: 14,
  pulseReady: true,
  pulseOilCost: 18,
  score: 1450,
  combo: 2.0,
  comboStreak: 2,
  shipsRescued: 4,
  shipsLost: 0,
  enemiesDefeated: 12,
  relics: [
    { id: 'fresnel_lens', name: 'Lente Fresnel', level: 1, icon: 'lens' },
  ],
  muted: false,
  announcement: null | {
    text: 'VIGÍLIA II — MARÉ ALTA',
    tone: 'info' | 'warning' | 'boss' | 'gold',
  },
}
```

#### `onWaveComplete(payload)`
```js
{
  completedWave: 1,
  nextWave: 2,
  nextWaveTitle: 'Maré Alta',
  mode: 'campaign' | 'endless',
  repairAmount: 15,
  choices: [
    {
      id: 'fresnel_lens',
      name: 'Lente Fresnel',
      category: 'óptica',
      icon: 'lens',
      currentLevel: 0,
      nextLevel: 1,
      maxLevel: 3,
      shortEffect: '+25% alcance · +15% dano do feixe',
      description: 'Anéis concêntricos de cristal amplificam o foco luminoso através da tempestade.',
    },
    // ... exatamente 3 opções distintas
  ],
}
```

#### `onVictory(summary)` e `onGameOver(summary)`
```js
{
  outcome: 'victory' | 'gameover',
  mode: 'campaign' | 'endless',
  score: 12450,
  waveReached: 5,
  shipsRescued: 18,
  shipsLost: 2,
  enemiesDefeated: 74,
  maxCombo: 3.5,
  durationSec: 294,
  cause: 'O Leviatã das Brumas foi dissipado!' | 'A lanterna cedeu à tempestade abissal.',
  relics: [
    { id: 'fresnel_lens', name: 'Lente Fresnel', level: 2, icon: 'lens' },
  ],
}
```

### 5.3. Métodos da Instância Retornada (`game`)

| Método | Comportamento |
| :--- | :--- |
| `game.startNewRun()` | Desbloqueia áudio, inicia Vigília 1 (`playing`), emite `onStateChange` e `onHudUpdate`. |
| `game.continueEndless()` | A partir de `'victory'`, prepara Vigília 6 no modo infinito (abre seleção de relíquia via `onWaveComplete`). |
| `game.selectRelic(relicId)` | Aplica a relíquia escolhida e retoma o jogo na próxima vigília (`playing`). |
| `game.pause()` | Pausa a partida se estiver em `'playing'` (`paused`). |
| `game.resume()` | Retoma a partida se estiver em `'paused'` (`playing`). |
| `game.togglePause()` | Alterna entre `'playing'` e `'paused'`. |
| `game.returnToTitle()` | Encerra a partida atual e volta ao fundo animado da tela inicial (`title`). |
| `game.setMuted(muted)` | Define estado de mudo no motor de áudio; retorna boolean final. |
| `game.toggleMute()` | Alterna mudo; retorna novo boolean `muted`. |
| `game.setOverburn(active)` | Permite controle externo de *Overburn* (botão tátil mobile/HUD). |
| `game.triggerPulse()` | Aciona o *Pulso Solar* (retorna `boolean` indicando sucesso). |
| `game.getState()` | Retorna `hudSnapshot` atual de forma síncrona. |
| `game.resize()` | Recalcula dimensões CSS e `devicePixelRatio` do canvas. |
| `game.destroy()` | Encerra loop `requestAnimationFrame`, remove todos os listeners e silencia áudio. |

### 5.4. Responsabilidade de Inputs no `game.js` vs `app.js`
- **`game.js` captura diretamente:**
  - Ponteiro no `canvas` (`pointermove`, `pointerdown`, `pointerup`, `pointercancel`, `contextmenu` prevenido): atualiza `targetAngle` convertendo coordenadas do canvas para o espaço do mundo centrado no farol; botão esquerdo ou direito pressionado no canvas ativa *Overburn* (no desktop `pointerType === 'mouse'`; no toque `pointerType === 'touch'`, arrastar apenas mira, enquanto o botão `#btn-overburn` controla Overburn para evitar dreno acidental de óleo ao mirar!).
  - Teclado de gameplay (`KeyA`/`ArrowLeft`, `KeyD`/`ArrowRight`, `ShiftLeft`/`ShiftRight`, `Space`).
  - `window.resize` para ajustar canvas automaticamente.
  - Auto-pause quando a aba perde foco (`visibilitychange` com `document.hidden` durante `'playing'`).
- **`app.js` captura diretamente:**
  - Cliques/toques em todos os botões do HUD e modais (`#btn-play`, `#btn-pause`, `#btn-mute`, `#btn-pulse`, `#btn-overburn`, cartas de relíquia, etc.).
  - Atalhos de interface: `P` / `Escape` (chama `game.togglePause()`), `M` (chama `game.toggleMute()` e persiste), `1`/`2`/`3` quando `state === 'relic_select'` para escolher rapidamente uma das 3 relíquias.

---

## 6. Contrato de Áudio (`src/engine/audio.js`)

```js
export function createAudioEngine()
```
Retorna:
- `unlock()` — cria ou retoma `AudioContext` com segurança (capturando erros em ambientes sem suporte de áudio).
- `setMuted(muted)` / `isMuted()` — aplica ganho suave (`setTargetAtTime`) no master gain.
- `updateContinuous({ playing, overburn, lowOil, burningTargets, stormIntensity })` — atualiza a cada frame a ambiência de vento/chuva, zumbido da lente/Overburn e chiado de combustão.
- `playSfx(name, intensity = 1)` — sintetiza os efeitos listados na Seção 4 (`foghorn`, `boss_horn`, `rescue`, `galleon_rescue`, `oil_pickup`, `pulse`, `hit_lighthouse`, `ship_lost`, `enemy_die`, `weakpoint_break`, `relic_pick`, `victory_fanfare`, `gameover_bell`).
- `destroy()` — fecha/desconecta nós de áudio com segurança.

---

## 7. Contrato de DOM e IDs (`index.html`, `src/ui/styles.css`, `src/ui/app.js`)

Todos os elementos abaixo **devem existir** com os IDs exatos em `index.html`:

### Contêiner Raiz e Canvas
- `#app` — contêiner principal em viewport inteira (`100vw × 100dvh`), recebe atributo `data-state="title|playing|paused|relic_select|victory|gameover"`.
- `#game-canvas` — `<canvas>` ocupando 100% do `#app` (`touch-action: none`).

### Tela Inicial (`#screen-title`)
- `#screen-title` — overlay da tela inicial (visível quando `data-state="title"`).
- `#title-highscore` — exibe melhor pontuação e vigília recorde salvas em `localStorage`.
- `#btn-play` — botão principal ("Acender o Farol").
- `#btn-how-to-play` — alterna visibilidade/destaque do guia `#panel-controls`.
- `#panel-controls` — resumo compacto de controles (Mouse/Toque, Teclado, Overburn, Pulso Solar).

### HUD de Jogo (`#hud`)
Visível durante `playing`, `paused` e `relic_select`:
- **Medidores (Topo Esquerdo):**
  - `#hud-hp-bar` (preenchimento `width: X%`), `#hud-hp-value` (`88 / 100`)
  - `#hud-oil-bar` (preenchimento `width: X%`), `#hud-oil-value` (`74 / 100`), `#hud-low-oil-badge` (visível quando `lowOil === true`)
- **Vigília e Chefe (Topo Centro):**
  - `#hud-wave` (`VIGÍLIA I`), `#hud-wave-title` (`Crepúsculo na Barra`), `#hud-wave-timer` (`00:42` ou `CHEFE`)
  - `#hud-boss-bar-wrap` (oculto fora da luta do chefe), `#hud-boss-name`, `#hud-boss-phase` (`FASE I`), `#hud-boss-hp-bar`
  - `#hud-announcement` (faixa transitória para anúncios de vigília, Galeão Dourado ou Leviatã)
- **Placar e Controles Rápidos (Topo Direito):**
  - `#hud-score`, `#hud-combo` (`×1.0`), `#hud-rescued` (`0`)
  - `#btn-mute` (alterna áudio, reflete `aria-pressed`), `#btn-pause`
- **Ações Táteis & Relíquias (Rodapé):**
  - `#hud-relics` (lista de medalhões das relíquias ativas)
  - `#btn-overburn` (botão segurável `pointerdown`/`pointerup`/`pointerleave` para Foco Intenso; exibe classe `.is-active` quando `overburnActive`)
  - `#btn-pulse` (aciona Pulso Solar; exibe `#hud-pulse-cooldown` e classe `.is-ready` quando `pulseReady`)

### Modal de Relíquias (`#modal-relics`)
Visível quando `data-state="relic_select"`:
- `#relics-subtitle` — informa a vigília concluída, reparo da lanterna (`+15 HP`) e próxima vigília.
- `#relics-grid` — preenchido dinamicamente com 3 cards `<button class="relic-card" data-relic-id="...">`, cada um exibindo ícone SVG inline, nome, categoria, badge de nível (`Nv. 1`), efeito resumido em destaque, descrição e dica de atalho `[1]`, `[2]`, `[3]`.

### Modal de Pausa (`#modal-pause`)
Visível quando `data-state="paused"`:
- `#btn-resume` — retoma a partida.
- `#btn-restart-pause` — reinicia uma nova campanha.
- `#btn-mute-pause` — alterna mudo.
- `#btn-quit-title` — retorna à tela inicial.

### Tela Final (`#screen-end`)
Visível quando `data-state="victory"` ou `data-state="gameover"`:
- `#end-badge` — selo (`VITÓRIA NA TEMPESTADE` ou `LANTERNA APAGADA`).
- `#end-title` — título principal.
- `#end-subtitle` — causa / mensagem narrativa.
- `#end-highscore-badge` — visível apenas quando a pontuação bate o recorde salvo.
- `#end-stats` — grade com Pontuação, Recorde, Vigília Alcançada, Navios Resgatados, Navios Perdidos, Criaturas Abatidas, Maior Combo e Tempo de Vigília.
- `#end-relics` — resumo visual das Relíquias utilizadas na partida.
- `#btn-continue-endless` — exibido apenas em `'victory'` (chama `game.continueEndless()`).
- `#btn-play-again` — inicia nova campanha (`game.startNewRun()`).
- `#btn-end-title` — retorna ao título (`game.returnToTitle()`).

---

## 8. Persistência (`localStorage`)

Chave: `farol_de_ambar_save_v1` (definida em `STORAGE_KEYS.SAVE_DATA`).  
Estrutura JSON (sempre lida/escrita com `try/catch` para resiliência em contextos restritos):
```json
{
  "bestScore": 0,
  "bestWave": 0,
  "victories": 0,
  "muted": false
}
```

---

## 9. Critérios de Aceite & Verificação

1. **Testes Unitários (`node --test tests/simulation.test.mjs`):**
   - Simulação pura roda em Node sem DOM;
   - Verifica dano do feixe normal vs Overburn em `carapace` (armadura 80% reduzida vs 100% perfuração);
   - Verifica drenagem de óleo, entrada em `lowOil` (sem travamento) e coleta de barril;
   - Verifica resgate de navio, ganho de pontos/óleo/combo e quebra de combo em naufrágio;
   - Verifica disparo e recarga do Pulso Solar;
   - Verifica transição de vigília → seleção de relíquia (`selectRelic`) → próxima vigília, além da derrota do Leviatã → `victory` → `continueEndless()`.
2. **Build Standalone (`node scripts/build-standalone.mjs`):**
   - Gera `/home/antigravity/farol-de-ambar/dist/farol-de-ambar.html` autocontido, sem referências a arquivos externos (`<script src=` / `<link href=`) nem chamadas de rede.
3. **Qualidade Visual e Funcional no Navegador:**
   - Canvas responsivo em desktop (`1280×720`) e mobile (`390×844`), zero erros no console, paleta estritamente marítima/âmbar/latão (sem roxo/violeta neon), todos os fluxos de tela e controles testáveis.
