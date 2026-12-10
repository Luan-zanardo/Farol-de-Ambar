# Farol de Âmbar — Game Design Document (GDD)

> **Versão:** 1.0  
> **Gênero:** Arcade Tático de Defesa e Resgate (Twin-Focus / Beam-Action Top-Down)  
> **Plataforma:** Web (HTML5 Canvas 2D + Web Audio API — Desktop e Mobile, 100% offline/autocontido)  
> **Idioma:** Português (Brasil)  
> **Duração Média de Sessão:** 4,5 a 6 minutos (Campanha de 5 Vigílias) + Modo Tempestade Infinita pós-vitória

---

## 1. Visão Geral & High Concept

### Elevator Pitch
Em **Farol de Âmbar**, você é o guardião de um farol solitário de latão no centro de um arquipélago tempestuoso. Controlando um único feixe de luz giratório, você precisa equilibrar três urgências simultâneas: **guiar navios perdidos** para longe dos recifes afiados, **queimar criaturas abissais** atraídas pela chama e **gerenciar o óleo da lanterna** usando rajadas cirúrgicas de *Foco Intenso (Overburn)* e *Pulsos Solares* — culminando no confronto contra **O Leviatã das Brumas** na 5ª Vigília.

### Fantasia Central
*"Uma única lâmpada contra o oceano inteiro."* O jogador sente o peso mecânico da lente de latão cortando a chuva e a névoa espessa, o alívio imediato ao ouvir o sino de um galeão resgatado e a tensão elétrica de apertar o *Foco Intenso* para rachar uma criatura blindada enquanto o reservatório de óleo pisca em alerta.

### Público-Alvo e Formato
- Jogadores de arcade tático, roguelites curtos e experiências web imediatas (fãs de jogos de foco/defesa como *Vampire Survivors*, *Dome Keeper* e *Missile Command* reimaginados com direção de arte náutica cartográfica).
- **Zero atrito:** abre instantaneamente no navegador, sem downloads, sem dependência de internet ou servidores, responsivo de monitores ultrawide a telas estreitas de celular.

---

## 2. Pilares de Design

1. **Luz como Ferramenta Única, Decisão Constante (Dualidade Tática)**  
   O mesmo feixe salva navios, coleta barris de óleo e incinera monstros. Iluminar um Cargueiro significa deixar o flanco oposto no escuro. Cada segundo de atenção tem custo de oportunidade real.
2. **Risco-Recompensa no Óleo e no Foco Intenso**  
   O modo *Overburn* transforma a lanterna num raio concentrado que perfura armaduras e alcança as bordas do mapa, mas drena óleo 5× mais rápido. A lanterna nunca trava o jogador em *soft-lock* (no óleo zero entra em *Chama Fraca*), mas força decisões agressivas por barris e resgates.
3. **Leitura Imediata em Meio à Tempestade**  
   Contraste rigoroso entre o oceano Atlântico profundo e três assinaturas de cor funcionais: **âmbar quente** (seu poder e óleo), **esmeralda-marinho** (navios e guia) e **coral-carmesim** (ameaças, recifes perigosos e pontos fracos). Toda ameaça é telegrafada visual e sonoramente.
4. **Escalamento Satisfatório via Relíquias de Latão**  
   Entre cada vigília, escolher 1 entre 3 Relíquias transforma o estilo de jogo (feixe duplo traseiro, arcos elétricos saltando entre monstros, sinos protetores de navios, lentes amplas), garantindo alta rejogabilidade na campanha e no Modo Tempestade Infinita.

---

## 3. Loop Principal (Core Loop)

O jogador opera em dois ciclos aninhados: o **Micro-Loop (segundo a segundo)** de varredura luminosa e o **Macro-Loop (vigília a vigília)** de construção de sinergias com Relíquias de Latão.

```mermaid
flowchart LR
    A["Varredura com Feixe de Luz"] --> B{"Prioridade Imediata?"}
    B -->|"Navio Perdido"| C["Iluminar para Carregar Guia e Desviar Recifes"]
    B -->|"Criatura Abissal"| D["Queimar no Feixe Normal ou Foco Intenso"]
    B -->|"Barril Flutuante"| E["Focar 0,55s para Drenar Óleo"]
    C --> F["Resgate: Pontos x Combo + Óleo + Reparo"]
    D --> G["Abate: Pontos x Combo + Chance de Barril"]
    E --> H["Reabastece Lanterna e Permite Overburn / Pulso"]
    F --> I["Sobreviver à Vigília / Derrotar Leviatã"]
    G --> I
    H --> I
    I --> J["Escolher 1 de 3 Relíquias de Latão"]
    J --> K["Próxima Vigília ou Tempestade Infinita"]
    K --> A
```

### Cadência Emocional de uma Partida
- **0:00 – 0:45 (Vigília I):** Aprendizado intuitivo — varrer Mariposas e salvar Escunas constrói confiança e ritmo.
- **0:45 – 2:30 (Vigílias II–III):** Sobrecarga tática — Tentáculos emergem perto do farol enquanto Espectros obscurecem Cargueiros e Galeões Dourados.
- **2:30 – 3:30 (Vigília IV):** Teste de maestria — Carapaças de Recife blindadas exigem alternância afiada entre feixe amplo e *Foco Intenso*.
- **3:30 – 5:00 (Vigília V):** Clímax cinematográfico — **O Leviatã das Brumas** exige leitura de fases, destruição de pontos fracos e uso oportuno do *Pulso Solar*.
- **5:00+ (Tempestade Infinita):** Expressão máxima da build de Relíquias em busca de recorde global local.

---

## 4. Controles e Sensação de Jogo (Game Feel)

### Mapeamento de Controles

| Ação | Mouse / Desktop | Teclado Alternativo | Toque / Mobile |
| :--- | :--- | :--- | :--- |
| **Mirar Feixe de Luz** | Movimento contínuo do cursor sobre o canvas | `A`/`D` ou `←`/`→` (rotação contínua) | Arrastar/tocar em qualquer ponto do oceano |
| **Foco Intenso (Overburn)** | Segurar **Botão Direito** (ou Botão Esquerdo opcional se preferir, com Direito sempre ativo) | Segurar `Shift` | Segurar botão tátil **FOCO** no canto inferior |
| **Pulso Solar** | Clique no botão HUD ou `Espaço` | `Espaço` | Toque no botão tátil **PULSO** |
| **Pausar / Retomar** | Botão HUD `Pausa` | `P` ou `Esc` | Botão HUD `Pausa` |
| **Silenciar Áudio** | Botão HUD `Áudio` | `M` | Botão HUD `Áudio` |

> **Nota de Ergonomia no Mouse:** O botão esquerdo do mouse também pode acionar *Foco Intenso* quando pressionado diretamente sobre o canvas (além do botão direito e `Shift`), garantindo acesso confortável em trackpads de notebook sem botão direito físico. O menu de contexto (`contextmenu`) é suprimido sobre o canvas.

### Sensação de Jogo (Game Feel & Juice)
- **Inércia da Lente de Latão:** No mouse/toque, o feixe rastreia o ângulo-alvo com velocidade angular máxima de `7,5 rad/s` — responsivo o bastante para reflexos imediatos, porém com micro-peso óptico que faz o cone varrer a chuva com majestade. No teclado, gira a `3,4 rad/s` (`2,4 rad/s` em Overburn para precisão cirúrgica).
- **Hit-Stop (Micro-Pausa de Impacto):**
  - `30 ms` ao estilhaçar uma Carapaça de Recife ou dissipar um Espectro;
  - `55 ms` ao detonar o *Pulso Solar*;
  - `80 ms` ao destruir um Ponto Fraco do Leviatã ou derrotar o Chefe.
- **Screen Shake (Tremor de Câmera com Decaimento Exponencial):**
  - Sutil (`2–3 px`) durante *Overburn* sustentado;
  - Médio (`6–9 px`) ao sofrer dano na lanterna ou disparar *Pulso Solar*;
  - Forte (`12–16 px`) na investida ou queda do Leviatã.
- **Partículas & Atmosfera:**
  - Brasas âmbar desprendendo de criaturas em combustão;
  - Espuma marfim em anéis concêntricos nos recifes e na esteira (wake) de cada navio;
  - Raios volumétricos em camadas (`lighter`/aditivo suave) com poeira de chuva iluminada apenas dentro do cone de luz;
  - Anéis de borbulhamento coral-âmbar `1,3 s` antes de um Tentáculo emergir;
  - Textos flutuantes nítidos (`+400`, `+28 ÓLEO`, `GUIA COMPLETA!`, `CRÍTICO!`).

---

## 5. Mecânicas e Sistemas com Números Balanceados

### 5.1. Geometria do Arquipélago
- Espaço lógico circular com origem `(0, 0)` no centro do farol e raio tático **`ARENA_RADIUS = 460`** unidades (escala responsiva que mantém proporção justa em qualquer tela, estendendo o oceano até as bordas do viewport).
- **Farol:** raio de colisão `34` unidades; torre de pedra e cúpula de latão rotativa no centro.
- **Recifes:** `4` a `6` formações rochosas por vigília, posicionadas entre raios `165` e `345` unidades com canais navegáveis garantidos (`distância mínima de 95 unidades` entre recifes).

### 5.2. Feixe de Luz e Modos de Operação

| Parâmetro | Feixe Normal | Foco Intenso (Overburn) | Chama Fraca (`Óleo = 0`) |
| :--- | :---: | :---: | :---: |
| **Meio-Ângulo do Cone** (`halfAngle`) | `0,28 rad` (~32° total) | `0,13 rad` (~15° total) | `0,21 rad` (~24° total) |
| **Alcance** (`range`) | `360 u` | `465 u` | `198 u` (55%) |
| **Dano por Segundo (DPS)** | `38 DPS` | `95 DPS` (2,5×) | `17 DPS` (45%) |
| **Perfuração de Armadura** | Não (`20%` vs Carapaça) | **Sim (`100%` vs Carapaça)** | Não (`20%`) |
| **Multiplicador de Guia de Navios** | `1,0×` | `1,35×` | `0,65×` |
| **Consumo de Óleo** | `2,2 / s` | `11,5 / s` | `0 / s` (regenera `+1,0 / s`) |
| **Pré-requisito** | `Óleo > 0` | `Óleo > 8` para ativar | Automático ao zerar óleo |

> **Design Anti-Softlock:** Se o jogador drenar completamente o óleo, o farol entra em *Chama Fraca* com piscar visual e alerta no HUD; o pavio acumula `+1,0 óleo/s` e um barril de emergência surge rapidamente se não houver nenhum no mapa. Assim o jogador sente forte penalidade tática sem jamais ficar impotente.

### 5.3. Pulso Solar (Habilidade Ativa)
- **Ativação:** `Espaço` ou botão HUD.
- **Custo:** `18` de Óleo | **Recarga Base:** `14,0 s`.
- **Efeito:** Onda radial dourada que se expande de `r = 34` até **`r = 250`** em `0,45 s`:
  - Causa **`55` de dano** imediato (ignora armadura) em todas as criaturas no raio;
  - Aplica repulsão (**knockback `135 u`**) em criaturas móveis e **interrompe** Tentáculos e a investida da Fase 3 do Leviatã;
  - Dissipa instantaneamente nuvens de névoa de Espectros e destrói projéteis de bruma;
  - Concede **`+35%` de progresso de Guia** imediato a todos os navios dentro do raio.

### 5.4. Integridade da Lanterna & Economia de Óleo
- **Integridade da Lanterna (HP):** Base `100 / 100`.
  - Ao concluir uma vigília, a manutenção da torre restaura automaticamente **`+15 HP`** (até o máximo).
  - Se `HP <= 0`, a lanterna se apaga e ocorre *Derrota (Game Over)*.
- **Reservatório de Óleo:** Base `100 / 100` (inicia cheio em `100`).
- **Barris de Óleo / Âmbar Flutuantes:**
  - Surgem naturalmente a cada `9–12 s` (ou em `4 s` se o óleo cair abaixo de `32`) derivando entre `r = 140` e `360`.
  - Também podem cair de criaturas abatidas (Tentáculo `25%`, Espectro `35%`, Carapaça `50%`, Ponto Fraco do Leviatã `100%`).
  - **Coleta:** Manter o feixe sobre o barril por **`0,55 s`** puxa a essência âmbar para o farol, concedendo **`+24` Óleo** e **`+50` pontos**.
  - Tempo de vida na água: `16 s` (pisca nos últimos `3 s` antes de afundar).

### 5.5. Resgate de Navios Perdidos e Sistema de Combo

Navios surgem no perímetro externo (`r = 495`) tentando cruzar o arquipélago. Sem luz, derivam gradualmente em direção aos recifes próximos. Enquanto iluminados pelo feixe, sua vela brilha em esmeralda-marinho (`#3ec9a7`), seu leme corrige a rota para longe das rochas e a barra de **Guia** (`0% → 100%`) sobe. Ao atingir `100%`, o resgate é concluído instantaneamente com toque de sino, sinalizador luminoso e recompensa, enquanto o navio segue ileso para fora do mapa.

| Arquétipo | ID | Aparição | Velocidade | HP | Tempo de Guia (Normal) | Pontos Base | Óleo | Bônus Extra |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **Escuna Veloz** | `schooner` | Vigília I+ | `48 u/s` | `35` | `1,6 s` (`62,5%/s`) | `+200` | `+16` | `+1` Sequência de Combo |
| **Cargueiro Pesado** | `freighter` | Vigília II+ | `30 u/s` | `70` | `2,8 s` (`35,7%/s`) | `+400` | `+28` | `+1` Sequência de Combo |
| **Galeão Dourado** | `galleon` | Vigília III+ | `26 u/s` | `90` | `3,6 s` (`27,8%/s`) | `+750` | `+35` | `+12 HP` Lanterna · `+2` Combo |

- **Multiplicador de Combo:** Começa em `×1,0`. Cada ponto de sequência de resgate soma `+0,5` ao multiplicador até o teto de **`×4,0`** (`1,0 → 1,5 → 2,0 → 2,5 → 3,0 → 3,5 → 4,0`). Aplica-se tanto a resgates quanto a abates de criaturas.
- **Quebra de Combo:** Ocorre apenas se um navio afundar (por recife ou ataque abissal) ou se o farol sofrer golpe pesado (`>= 18` de dano único).

### 5.6. Criaturas Abissais (4 Arquétipos)

| Criatura | ID | Aparição | HP | Velocidade | Dano | Raio | Pontos Base | Comportamento & Contra-Jogo |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **Mariposa Abissal** | `moth` | Vigília I+ | `26` | `78 u/s` | `8` | `13 u` | `+60` | Vem em grupos de 2–4 em ziguezague direto ao farol. Queima rápido no feixe normal (`~0,7 s`). |
| **Tentáculo das Profundezas** | `tentacle` | Vigília II+ | `58` | `0` (fixo) | `12` / `2,4 s` | `18 u` | `+120` | Telegrafado por `1,3 s` de borbulhas entre `r = 95..185`. Chicoteia o farol ou navios adjacentes até ser queimado (`~1,5 s` normal). |
| **Espectro de Névoa** | `wraith` | Vigília III+ | `65` | `46 u/s` | `10` | `17 u` | `+150` | Orbita em espiral a `r = 160..240` projetando névoa (`r = 85`) que reduz em `45%` a velocidade de guia de navios e enfraquece a visibilidade. Pulso Solar limpa a névoa na hora. |
| **Carapaça de Recife** | `carapace` | Vigília IV+ | `140` | `31 u/s` | `22` | `24 u` | `+240` | Blindado em coral negro: recebe apenas **`20%` de dano** do feixe normal. Exige **Foco Intenso (Overburn)** para receber `100%` de dano (`~1,5 s`) e sofrer `35%` de lentidão ao queimar. |

### 5.7. Chefe Final da Vigília V: O Leviatã das Brumas (`leviathan`)

Uma serpente marinha ancestral composta por cabeça blindada e 5 segmentos bioluminescentes que emerge sob buzina grave de nevoeiro após `12 s` de prelúdio tempestuoso na Vigília V.

- **HP Total:** `900` (escalado em `+25%` por aparição no Modo Tempestade Infinita).
- **Mecânica de Pontos Fracos:** O casco recebe apenas `25%` de dano. **3 Nódulos/Olhos Bioluminescentes** brilham em coral-âmbar nos segmentos ativos; iluminá-los causa `100%` de dano (`1,4×` em *Overburn*). Cada nódulo tem `130 HP` próprios: destruí-lo causa **`120` de dano bônus** ao Leviatã, `80 ms` de hit-stop, atordoamento de `1,8 s` e derruba **1 Barril de Óleo** garantido! Nódulos regeneram na mudança de fase.
- **Fases de Combate:**
  1. **Fase 1 — Caçada Circular (`100% – 66% HP`):** Circula o farol a `r = 285` (`0,42 rad/s`), dispara 1 esfera de bruma destrutível a cada `4,5 s` (causa `10` de dano ao farol se não for incinerada) e invoca 2 Mariposas Abissais a cada `9 s`. 2 nódulos ativos.
  2. **Fase 2 — Maré de Tentáculos (`66% – 33% HP`):** Acelera para `0,58 rad/s`, submerge por `1,5 s` e reemerge no quadrante oposto; invoca 2 Tentáculos próximos (`r = 120..180`) e dispara pares de esferas de bruma a cada `4,0 s`. 3 nódulos ativos.
  3. **Fase 3 — Fúria Abissal (`33% – 0% HP`):** A cada `8,5 s`, telegrafa por `1,8 s` (linha coral pulsante) uma **Investida Direta** contra a torre (`26` de dano). O jogador pode **cancelar a investida** queimando a cabeça por `1,0 s` com *Foco Intenso* OU disparando um *Pulso Solar*! Durante a batalha, Escunas de suprimento continuam cruzando o mar para fornecer óleo e tensão.

### 5.8. Progressão das 5 Vigílias & Modo Tempestade Infinita

| Vigília | Título | Duração | Ameaças Principais | Navios | Recifes |
| :---: | :--- | :---: | :--- | :--- | :---: |
| **I** | Crepúsculo na Barra | `45 s` | Mariposas Abissais | Escunas | 4 |
| **II** | Maré Alta | `50 s` | Mariposas + Tentáculos | Escunas, Cargueiros | 4 |
| **III** | Banco de Névoa | `55 s` | Mariposas, Tentáculos, Espectros | Escunas, Cargueiros, Galeão Dourado | 5 |
| **IV** | Recife Vivo | `60 s` | Todos + Carapaças de Recife | Todos os 3 tipos | 6 |
| **V** | O Despertar do Leviatã | Prelúdio `12 s` + Chefe | **O Leviatã das Brumas** + lacaios | Escunas & Galeão de apoio | 5 |
| **VI+** | Tempestade Infinita | `55 s` / vigília | Escalamento contínuo (`+14%` HP e `+10%` frequência por vigília); Leviatã Ancestral nas vigílias `VIII, XI, XIV...` | Todos com maior densidade | 6 |

### 5.9. Sistema de Relíquias de Latão (9 Relíquias Balanceadas)

Ao final de cada vigília, o jogo pausa em um modal elegante apresentando **3 Relíquias sorteadas** (sem repetição no mesmo sorteio; cada relíquia acumula até **Nível 3**).

| # | ID | Nome | Categoria | Efeito por Nível (Valores Exatos) |
| :-: | :--- | :--- | :--- | :--- |
| 1 | `fresnel_lens` | **Lente Fresnel** | Óptica | `+25%` alcance do feixe (Normal e Overburn) e `+15%` DPS do feixe por nível. |
| 2 | `prismatic_mirror` | **Espelho Prismático** | Óptica | `+28%` largura do cone de luz e `+20%` velocidade de guia em navios por nível. |
| 3 | `refined_oil` | **Óleo Refinado** | Combustível | `-22%` consumo de óleo (multiplicativo, mínimo 40%) e `+25` óleo máximo (recarrega `+25` óleo imediatamente). |
| 4 | `solar_pulse` | **Condensador Solar** | Tática | `-25%` recarga do Pulso Solar (mínimo `5 s`), `+30%` raio do Pulso e `+30` dano do Pulso por nível. |
| 5 | `fog_bell` | **Sino de Névoa** | Defesa | `+35%` velocidade de guia; navios iluminados ganham `1` escudo contra colisão/ataque e, ao serem resgatados, disparam onda repulsora (`r = 120`, `25` dano) ao redor. |
| 6 | `voltaic_arc` | **Arco Voltaico** | Óptica | Enquanto o feixe queima uma criatura, dispara a cada `0,6 s` um arco âmbar para até `2` criaturas (`+1` por nível) num raio de `115 u`, causando `18` de dano (`+8`/nível). |
| 7 | `reinforced_hull` | **Casco Reforçado** | Defesa | `+30` HP Máximo da Lanterna, repara `+35 HP` imediatamente e concede `15%` de redução de dano recebido (teto `40%`). |
| 8 | `golden_compass` | **Bússola de Ouro** | Combustível | `+35%` pontos em resgates/abates, `+30%` óleo obtido de barris e navios, e dobra (`+100%`) a chance de aparição de Galeões Dourados. |
| 9 | `twin_beacon` | **Farol Duplo** | Tática | Ativa um **contra-feixe traseiro** (`180°` oposto) sem custo extra de óleo com `55%` do alcance, `60%` do DPS e `70%` da taxa de guia (+15% alcance/DPS por nível extra). |

---

## 6. Direção Visual e Sonora

### 6.1. Estética Cartográfica Marítima & Latão
A direção de arte evita clichês neon/roxo-violeta e adota o visual de **cartas náuticas noturnas, instrumentos de bronze/latão envelhecido e pintura tempestuosa a óleo**:
- Rosa-dos-ventos sutil e anéis de distância gravados em linhas finas sob a água profunda;
- Ondas senoidais estratificadas, riscos diagonais de chuva que brilham em dourado apenas ao atravessar o cone de luz, e relâmpagos distantes ocasionais em tempestades mais altas;
- Farol central desenhado com base rochosa, torre cilíndrica sombreada, cúpula de latão rotativa e lente incandescente que pulsa conforme o nível de óleo.

### 6.2. Paleta Oficial (Proibido Roxo/Violeta Neon)

| Papel Visual | Nome | Hex | Uso Principal |
| :--- | :--- | :---: | :--- |
| **Fundo Profundo** | Mar Atlântico Profundo | `#0b1922` | Abismo oceânico, fundo de tela e modais |
| **Água Média** | Mar de Tempestade | `#132a38` | Ondas, profundidade próxima aos recifes, painéis HUD |
| **Linhas Cartográficas** | Ardósia Náutica | `#244557` | Bússola no mar, bordas discretas, grade de carta náutica |
| **Luz Principal** | Âmbar Quente | `#f4a62a` | Feixe normal, óleo, barris, foco de UI, alertas de vigília |
| **Luz Intensa** | Âmbar Incandescente | `#ffe194` | Núcleo do *Overburn*, Pulso Solar, brilhos e textos de destaque |
| **Espuma & Texto** | Espuma Marfim | `#ede6d6` | Tipografia principal, ondas em recifes, velas de navios |
| **Acabamento UI** | Latão Envelhecido | `#c99a49` | Molduras, relíquias, ícones náuticos, botões primários |
| **Perigo & Inimigos** | Coral-Carmesim | `#e05246` | Criaturas, dano, pontos fracos do Leviatã, alerta de óleo baixo |
| **Guia & Resgate** | Esmeralda-Marinho | `#3ec9a7` | Barra de guia, navios resgatados, cura/escudo do Sino de Névoa |

### 6.3. Áudio Procedural (100% Web Audio API, Zero Assets Externos)
Todo o som é sintetizado em tempo real com `AudioContext` (desbloqueado no primeiro clique/tecla) e master gain controlável via botão `M`:
1. **Ambiência Marítima Contínua:** Ruído branco/rosa filtrado (`BiquadFilterNode` passa-banda com LFO lento a `0,14 Hz`) simulando vento uivante e chuva constante; ganha intensidade nas Vigílias IV e V.
2. **Zumbido de Lente & Foco Intenso:** Oscilador senoidal/triangular grave (`110 Hz` suave) que sobe em harmônico metálico (`220–340 Hz`) com leve tremolo durante o *Overburn*.
3. **Chiado de Brasa (Combustão):** Ruído filtrado em alta frequência (`1800–3200 Hz`) modulado enquanto o feixe queima criaturas ou barris.
4. **Sino de Resgate:** Acorde inarmônico de sino naval (parciais senoidais em `587 Hz`, `880 Hz`, `1174 Hz`, `1760 Hz`) com decaimento cristalino; Galeão Dourado toca sino duplo em quinta justa.
5. **Coleta de Óleo:** Glissando ascendente cálido (`330 Hz → 660 Hz`) com timbre líquido/borbulhante.
6. **Pulso Solar:** Sub-grave rápido (`140 Hz → 42 Hz`) combinado com varredura brilhante passa-baixa abrindo de `400 Hz` a `4000 Hz`.
7. **Buzina de Nevoeiro (Foghorn):** Dois osciladores dente-de-serra desafinados (`73,4 Hz` e `74,1 Hz` — Ré grave) com filtro passa-baixa lento (`280 Hz`), disparado no início de cada vigília e em tom ainda mais profundo na entrada do Leviatã.
8. **Dano na Lanterna / Naufrágio:** Impacto grave percussivo + estalo agudo de vidro/madeira.

---

## 7. UI/UX, Telas e Acessibilidade

### 7.1. Fluxo de Telas
1. **Tela Inicial (`#screen-title`):** Sobreposta ao canvas já animado (mar tempestuoso e farol girando suavemente ao fundo). Contém título estilizado em tipografia serifada náutica, subtítulo evocativo, melhor pontuação salva em `localStorage`, botão principal **"Acender o Farol"** e painel retrátil/visível **"Como Jogar"** com ícones claros de controles.
2. **HUD de Jogo (`#hud`):** Limpo, periférico e não-intrusivo (`pointer-events: none` no contêiner, ativo apenas nos botões):
   - **Topo Esquerdo:** Barras de **Lanterna (HP)** em coral/latão e **Óleo** em âmbar (com pulso visual e rótulo `CHAMA FRACA` se zerar).
   - **Topo Centro:** **Vigília atual** (`VIGÍLIA I — CREPÚSCULO NA BARRA`), temporizador regressivo (ou barra de HP do **O Leviatã das Brumas** com indicador de Fase I/II/III durante o chefe) e banner transitório de anúncios.
   - **Topo Direito:** **Pontuação**, **Combo (`×2.5`)**, contagem de **Navios Resgatados**, botões compactos de **Áudio (`M`)** e **Pausa (`P`)**.
   - **Base Esquerda:** Faixa discreta de **Relíquias de Latão** ativas (ícone + nível `Nv.2`).
   - **Base Direita:** Botões táteis interativos para **Pulso Solar (`Espaço`)** com anel/preenchimento de recarga e **Foco Intenso (`Shift`)** utilizáveis tanto por mouse/toque quanto como indicadores visuais no desktop.
3. **Modal de Relíquias (`#modal-relics`):** Surge entre vigílias sobre o oceano pausado; exibe mensagem de reparo (`+15 HP Lanterna`) e 3 cartas de latão clicáveis (e selecionáveis via teclas `1`, `2`, `3`) com categoria, ícone SVG inline, nível atual/próximo e resumo objetivo de números.
4. **Modal de Pausa (`#modal-pause`):** Retomar, Reiniciar Vigília I, Alternar Áudio e Voltar ao Título.
5. **Tela de Vitória / Derrota (`#screen-end`):** Resumo completo da partida (Pontuação, selo **NOVO RECORDE** se superado, Vigília alcançada, Navios Resgatados/Perdidos, Criaturas Abatidas, Maior Combo, Duração e Relíquias coletadas). Na Vitória, destaca o botão **"Continuar na Tempestade Infinita"** ao lado de **"Jogar Novamente"**.

### 7.2. Persistência (`localStorage`)
- Salva automaticamente sob chave dedicada: maior pontuação (`bestScore`), maior vigília alcançada (`bestWave`), total de vitórias (`victories`) e preferência de áudio silenciado (`muted`).

### 7.3. Responsividade e Acessibilidade
- **Telas Estreitas / Mobile (`<= 768px`):** HUD reagrupa de forma compacta sem obstruir o centro tático; botões de *Foco Intenso* e *Pulso Solar* têm área mínima de toque de `48×48 px`; arrastar o dedo no canvas mira o feixe sem disparar scroll/zoom (`touch-action: none`).
- **Acessibilidade Visual e Motora:**
  - Contraste mínimo WCAG AA em todos os textos (`#ede6d6` sobre `#0b1922`/`#132a38`);
  - Diferenciação por **forma + cor** (Escuna triangular, Cargueiro retangular largo, Galeão ornamentado; Mariposa alada, Carapaça hexagonal com espinhos; Espectro com anéis de névoa), garantindo legibilidade para daltônicos;
  - Suporte completo a teclado (sem exigir mouse) e seleção de relíquias por `1`/`2`/`3`.
