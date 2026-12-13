# ORION → NEXUS · Plano

O motor do ORION continua o mesmo (24 módulos, chat com integrações, memória em 3 camadas,
IA proativa). O NEXUS entra por cima: uma camada de jogo e um visual novo.

## Diagnóstico (antes)
- Havia **três sistemas de XP sobrepostos e desconectados**:
  `quest.service.ts` (gravava tudo em `UserPattern`), `quest-engine.service.ts` (tabelas
  `Quest/Achievement/XPEvent`, sem rota) e `gamification.service.ts` (`UserPreference` + Redis, sem rota).
  Nenhum deles recebia XP quando você concluía um hábito ou uma tarefa.
- Hábitos usavam a data em UTC: depois das 21h (horário de Brasília) o check caía no dia seguinte.
- `embeddings/openai.ts` tinha lixo no fim do arquivo, o que quebrava o `tsc` da API inteira.
  Com isso corrigido, aparecem 129 erros de tipo antigos (código × schema). O `tsx` roda sem
  checar tipos, então o app funciona, mas vale limpar depois.

## Fases
1. **Loop de quests/XP (backend)** — um motor único em `apps/api/src/game/`:
   - regras puras e testadas (curva de XP, níveis, ranks E→SSS, stats, streak, multiplicador)
   - missões diárias geradas dos hábitos e das tarefas do dia, mais a missão do Sistema
   - sincronia nos dois sentidos: marcar o hábito conclui a missão, e concluir a missão marca o hábito
     (o mesmo vale para tarefas)
   - eventos (`level_up`, `rank_up`, `achievement`, `streak`) voltam na resposta da API
2. **Loop de quests/XP (web)** — página de Missões nova, janela “[ Sistema ]” para level up e
   conquistas, Lumi (orbe dourado com anéis por rank)
3. **Visual NEXUS** — tokens de tema (Espresso Elegance, Bordeaux, Mocha Noite), Cormorant Garamond
   + Manrope, e substituição do HUD sci-fi no shell, no dashboard e nos módulos
4. **Bibliotecas** — atualizar com cuidado (minor/patch primeiro; majors uma por vez, com typecheck)
5. **Celular** — Vite exposto na rede local, layout mobile e PWA com o tema novo
6. **INICIAR.bat** — sobe Docker, banco, API e web com dois cliques

## Regras do jogo (v1)
| Rank | Níveis | Título |
|------|--------|--------|
| E | 1–9 | Aspirante |
| D | 10–19 | Combatente |
| C | 20–34 | Estrategista |
| B | 35–49 | Especialista |
| A | 50–69 | Elite |
| S | 70–84 | Lenda |
| SS | 85–99 | Ascendente |
| SSS | 100+ | Monarca |

- XP para passar do nível n: `round(40·n^1.15 + 60)`. Com uns 270 XP/dia, isso dá rank D em cerca de 11 dias,
  S em cerca de 1,8 ano e SSS em cerca de 4 anos.
- Stats: Força, Foco, Vontade, Intelecto, Vitalidade e Carisma. Cada um começa em 10 e ganha +1 a cada 150 XP
  da categoria.
- Streak: dias seguidos com pelo menos uma missão concluída. O multiplicador sobe 5% por dia, até no máximo 1,5×.
- Tarefa: prioridade 1/2/3 vale 60/40/25 XP (+10 se a energia for alta). Hábito: 20 XP. Missão do Sistema
  (3 missões no dia): 50 XP.

## Status (10/12/2026)
- [x] Fase 1: motor do jogo, sincronia com hábitos e tarefas, 27 testes novos (53/53 passando)
- [x] Fase 2: página de Missões, janela [ Sistema ], Lumi e toasts de XP
- [~] Fase 3: tokens, fontes e paletas prontos. Só a página de Missões e a camada do Sistema usam o tema;
      o shell (OrionLayout, Sidebar, TopBar), o dashboard e os 24 módulos ainda estão no HUD antigo
- [ ] Fase 4: bibliotecas (o vitest 3 entrou; os majors de React, Vite, Tailwind e Prisma ficam para depois,
      um por vez)
- [~] Fase 5: Vite na rede local + proxy prontos; falta revisar o layout mobile das outras telas
- [x] Fase 6: INICIAR.bat

Pendências conhecidas: 129 erros de `tsc` antigos na API; outros serviços (momentum, habit-intelligence)
ainda usam a data em UTC nos logs de hábito.

## Rodada "jarvis" (12/12/2026) — branch `nexus/jarvis`
Entrou (API + web, publicado no mesmo link):
1. **Portões surpresa** — em ~55% dos dias abre um portão numa hora escondida (9h–17h30), rank perto do seu;
   vermelho é raro, fecha em 90–120 min e paga o dobro. Objetivo de atributo fecha sozinho; feito real a pessoa
   confirma. Janela [ Sistema ] na abertura e no selo; push da Lumi quando abre (`gates.ts`).
2. **Mapa da vida** (`/m/mapa`) — 6 regiões × 5 territórios, conquistados em 11/15/25/40/60 do atributo.
3. **Despertar** — classe pelo comportamento real de 30 dias (ritmo + domínio + estilo), com evidência (`awakening.ts`).
4. **Lumi** — voz própria por faixa de rank e contexto (`lib/lumiVoice.ts`), frases ao tocar, formas novas por rank
   e auras da temporada.
5. **Exército de sombras** (`/m/sombras`) — hábito se ergue no 7º check-in; patentes dão +10% a +40% de XP no ritual.
6. **Chefes da vida real e duelos** (`/m/chefes`) — chefe em golpes, luta em dupla; duelo de 7 dias entre amigos.
7. **Trilha sonora viva** (WebAudio, sem arquivos) e **Replay do mês** (`/m/replay`, capa estilo manhwa, PNG).
8. **Modo foco** (`/m/foco`, dá XP), **Brasa** (pet), **temporadas** trimestrais (30 degraus), **Cofre**
   (`/m/cofre`, dias sem gasto e metas viram XP), **widget** (`/w` + atalhos no ícone do app).

Migration `4_nexus_jarvis` (Habit.shadowName, LifeBoss, Duel). Testes: 101/101.

Pendências que dependem de você:
- `ANTHROPIC_API_KEY` no Railway ainda inválida: a Lumi conversando e o recap com IA seguem no texto pronto.
- Widget de verdade na tela inicial (Android/iOS) só com app nativo (APK ficou fora desta rodada). Hoje: `/w` e
  atalhos ao segurar o ícone do PWA.
- Deploy da API é manual (`railway up` na pasta `orion-monorepo`): o serviço não está ligado ao GitHub.
  Vale ligar em Settings → Source para cada push subir sozinho.
- O Railway avisa que `railway.json` (config as code) deixa de valer em 01/01/2027: migrar com `railway config migrate`.
