# Farol de Âmbar

Jogo web arcade tático de defesa e resgate com feixe de luz em estética de **cartografia marítima e latão**, construído em **HTML5 Canvas 2D + Web Audio API procedural**, 100% livre de dependências externas.

## Sobre o Jogo

Você opera um farol solitário no centro de um arquipélago tempestuoso. Com um único feixe de luz giratório, equilibre três urgências simultâneas:
- **Guie navios perdidos** (Escunas, Cargueiros e Galeões Dourados) para longe dos recifes e acumule multiplicadores de combo até `×4.0`.
- **Incinerar criaturas abissais** (Mariposas Abissais, Tentáculos das Profundezas, Espectros de Névoa e Carapaças de Recife) usando o feixe normal, **Foco Intenso (Overburn)** e **Pulso Solar**.
- **Gerencie o óleo da lanterna** coletando barris flutuantes e escolha entre **9 Relíquias de Latão** ao final de cada uma das **5 Vigílias** até enfrentar **O Leviatã das Brumas** — desbloqueando o **Modo Tempestade Infinita** após a vitória.

## Controles

| Ação | Mouse / Desktop | Teclado | Toque / Mobile |
| :--- | :--- | :--- | :--- |
| **Mirar Feixe** | Mover o cursor | `A`/`D` ou `←`/`→` | Arrastar no oceano |
| **Foco Intenso (Overburn)** | Segurar botão esquerdo/direito | Segurar `Shift` | Segurar botão **FOCO** |
| **Pulso Solar** | Botão **PULSO** ou `Espaço` | `Espaço` | Toque em **PULSO** |
| **Pausar / Áudio** | Botões do HUD | `P` / `Esc` e `M` | Botões do HUD |
| **Escolher Relíquia** | Clique na carta | `1`, `2`, `3` | Toque na carta |

## Estrutura do Projeto

- [`GDD.md`](./GDD.md) — Game Design Document completo (pilares, mecânicas, números de balanceamento, direção visual e sonora).
- [`SPEC.md`](./SPEC.md) — Especificação técnica e contratos de arquitetura.
- [`index.html`](./index.html) — Ponto de entrada web (pronto para deploy estático na Vercel).
- `src/engine/` — Simulação pura desacoplada do DOM, renderizador Canvas 2D, áudio procedural Web Audio API e controlador principal.
- `src/ui/` — Design system marítimo/latão, HUD, modais e persistência em `localStorage`.
- `scripts/build-standalone.mjs` — Empacotador para versão HTML única em `dist/farol-de-ambar.html`.
- `tests/` — Testes unitários e stress test de 10.000 ticks (`node --test`).

## Executar e Testar Localmente

```bash
# Rodar os testes automatizados (Node.js 20+)
npm test

# Gerar versão standalone em arquivo único (dist/farol-de-ambar.html)
npm run build:standalone

# Servir localmente
npx serve .
```
