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
