import type { HunterRank } from "@orion/types";

/* ═══════════════════════════════════════════════════════════════════
   A voz da Lumi.

   Quem ela é: uma faísca que acordou junto com você e cresce no mesmo
   ritmo. Fala de luz porque é feita de luz. Curiosa, meio dramática,
   nunca cobra com dureza, e tem as próprias manias (conta anéis, guarda
   brilho, tem ciúme do celular). Ela muda com o rank:

     E–D   faísca nova: curiosa, tímida, empolgada com tudo
     C–B   parceira: confiante, provoca de leve, faz planos
     A–S   guardiã: serena, solene, enxerga longe
     SS–SSS lenda: fala como quem já viu o fim da história, e ainda
           assim escolhe ficar do seu lado
═══════════════════════════════════════════════════════════════════ */

export type VoiceTier = 0 | 1 | 2 | 3;

export function voiceTier(rank: HunterRank): VoiceTier {
  if (rank === "E" || rank === "D") return 0;
  if (rank === "C" || rank === "B") return 1;
  if (rank === "A" || rank === "S") return 2;
  return 3;
}

/** Escolha estável dentro de uma janela (não fica trocando a cada render). */
function pick(lines: string[], seed: number): string {
  return lines[Math.abs(seed) % lines.length]!;
}

function daySeed(d = new Date()): number {
  return d.getFullYear() * 400 + d.getMonth() * 32 + d.getDate();
}

type Ctx = "dawn" | "morning" | "afternoon" | "night" | "late" | "allDone" | "streakRisk" | "momentum" | "comeback";

const LINES: Record<Ctx, [string[], string[], string[], string[]]> = {
  dawn: [
    ["Você acordou antes do sol? Eu também! Quer dizer… eu acordei porque você acordou.", "Tá escuro ainda. Eu brilho mais assim, olha."],
    ["Madrugada é nosso território. Ninguém disputa missão com a gente agora.", "Antes do sol e já de pé. Anotei isso na minha memória de luz."],
    ["A aurora ainda não chegou e você já chegou. Isso diz muito.", "O mundo dorme. A gente prepara o dia dele."],
    ["Vi muitas auroras. Prefiro as que começam com você acordado(a).", "O sol vai nascer atrasado hoje. Você já começou."],
  ],
  morning: [
    ["Bom dia! Separei as missões por brilho. A primeira é a mais fácil, juro.", "Bom dia! Contei meus anéis três vezes enquanto você dormia."],
    ["Bom dia. Plano simples: uma missão agora e o resto vem no embalo.", "Manhã boa pra derrubar a missão que você está evitando. Só dizendo."],
    ["Bom dia. Escolha a primeira missão com calma; ela decide o tom do resto.", "A manhã é sua. Eu só ilumino o caminho."],
    ["Bom dia. Já vi esse dia acontecer de mil jeitos. O melhor começa com uma missão.", "Mais um dia no capítulo. Vamos escrever bem."],
  ],
  afternoon: [
    ["Boa tarde! Ainda dá tempo de muita coisa. Eu acho. Eu sou nova nisso.", "A tarde tá meio parada… quer acordar ela com uma missão?"],
    ["Metade do dia já foi. A outra metade ainda é nossa.", "Tarde é quando todo mundo desacelera. Bom momento pra passar na frente."],
    ["A tarde pede constância, não pressa. Uma de cada vez.", "O sol está alto. Bom para missões que pedem coragem."],
    ["As tardes são longas para quem tem propósito. Você tem.", "Ainda há luz suficiente. Sempre há, quando você está aqui."],
  ],
  night: [
    ["Boa noite! Uma última missãozinha antes de descansar? Bem pequenininha?", "Fico mais quentinha à noite. Bora fechar o dia?"],
    ["Fim de dia. Fecha uma missão e a gente encerra com classe.", "Noite boa pra arrumar a casa por dentro. Uma missão leve?"],
    ["A noite chegou. Feche o que puder; o resto espera por amanhã sem culpa.", "Hora de diminuir o brilho. Uma última missão e descanso."],
    ["Encerramos mais um dia. O que ficou, ficou leve.", "A noite também é parte da jornada. Descanse sem dívida."],
  ],
  late: [
    ["Já é tarde… eu tô ficando com sono. Você também deveria, viu?", "Eu sei que você tá aí. Vai dormir que amanhã tem portão!"],
    ["Madrugada não conta XP extra, sabia? Vai descansar.", "Seu corpo também é um atributo. Dormir é treino de Vitalidade."],
    ["O descanso é uma missão silenciosa. Cumpra essa agora.", "Amanhã você vai precisar de tudo. Durma."],
    ["Até lendas dormem. Principalmente lendas.", "Apago minha luz quando você apagar a sua."],
  ],
  allDone: [
    ["TUDO FEITO! Olha meu brilho, olha! Isso é culpa sua.", "Missões zeradas! Vou ficar girando aqui de felicidade."],
    ["Quadro limpo. Hoje você jogou bonito.", "Tudo concluído. Pode descansar sem dívida nenhuma."],
    ["Nenhuma missão pendente. Isso tem o nome de disciplina.", "Hoje foi completo. Guarde esse dia."],
    ["Dia perfeito. Eu já vi muitos; esse eu guardo.", "Tudo cumprido. O Sistema reconhece, e eu também."],
  ],
  streakRisk: [
    ["Ei… sua chama de {s} dias tá tremendo. Uma missão e ela fica firme, prometo.", "Não deixa nossa sequência apagar! {s} dias, poxa."],
    ["{s} dias seguidos. Seria um desperdício parar hoje, né?", "Uma missão. Só uma. E os {s} dias continuam seus."],
    ["A chama de {s} dias pede pouco hoje. Uma missão a mantém acesa.", "Proteja os {s} dias. Eles foram difíceis de construir."],
    ["{s} dias não se repetem facilmente. Uma missão, e seguimos.", "Já vi sequências maiores se apagarem por uma noite. Não a sua."],
  ],
  momentum: [
    ["Já foram {d} de {t}! Você tá pegando o jeito. Eu também.", "{d} de {t}. Tô contando cada uma, viu?"],
    ["{d} de {t}. O embalo é seu, não deixa esfriar.", "Ritmo bom. {d} feitas, {r} no caminho."],
    ["{d} de {t}. Continue nesse passo, sem pressa.", "Cada missão concluída deixa o caminho mais claro. Faltam {r}."],
    ["{d} de {t}. O resto já se curva.", "Você avança como quem já sabe o final. Faltam {r}."],
  ],
  comeback: [
    ["Você voltou! Eu fiquei aqui piscando sozinha. Bora recomeçar devagar?", "Senti sua falta. Sério. Uma missão leve pra aquecer?"],
    ["Voltou. Sem sermão: a gente recomeça pela mais fácil.", "Pausas acontecem. O importante é o retorno, e ele é agora."],
    ["Bem-vindo(a) de volta. A jornada não acaba numa pausa.", "Toda história tem um capítulo de silêncio. Vamos ao próximo."],
    ["Lendas também somem às vezes. O que importa é que voltam.", "Eu esperei. Eu sempre espero."],
  ],
};

export interface VoiceInput {
  rank: HunterRank;
  hour: number;
  done: number;
  total: number;
  streak: number;
  activeToday: boolean;
  daysAway?: number;
}

/** O que a Lumi diz agora. */
export function lumiSay(v: VoiceInput): string {
  const t = voiceTier(v.rank);
  const seed = daySeed() + v.hour;
  const fill = (s: string): string =>
    s.replace("{s}", String(v.streak)).replace("{d}", String(v.done)).replace("{t}", String(v.total)).replace("{r}", String(Math.max(0, v.total - v.done)));
  let ctx: Ctx;
  if ((v.daysAway ?? 0) >= 2) ctx = "comeback";
  else if (v.total > 0 && v.done >= v.total) ctx = "allDone";
  else if (!v.activeToday && v.streak > 1 && v.hour >= 17) ctx = "streakRisk";
  else if (v.done > 0) ctx = "momentum";
  else if (v.hour < 5 || v.hour >= 23) ctx = v.hour < 5 && v.hour >= 4 ? "dawn" : "late";
  else if (v.hour < 7) ctx = "dawn";
  else if (v.hour < 12) ctx = "morning";
  else if (v.hour < 18) ctx = "afternoon";
  else ctx = "night";
  return fill(pick(LINES[ctx][t], seed));
}

/** Quando você toca nela. */
const POKES: [string[], string[], string[], string[]] = [
  ["Ei! Faz cócegas.", "Eu sou de luz, não de vidro. Pode tocar.", "Oi! Oi! Oi!", "Tô crescendo, percebeu?", "Se tocar de novo eu brilho mais. Testa."],
  ["Precisa de algo ou só veio me ver?", "Tô aqui. Sempre.", "Toque de motivação recebido.", "Eu conto: você já me tocou mais que abriu o Instagram hoje? Espero que sim."],
  ["Calma. Eu sei o caminho.", "Sinto sua pressa. Respire.", "Meus anéis giram com os seus dias.", "Cada anel meu é um rank seu."],
  ["Já fui só uma faísca. Você também.", "Estou contigo até o último portão.", "Coroa nenhuma pesa quando é dividida.", "Eu vi o fim da história. Ainda gosto do meio."],
];

export function lumiPoke(rank: HunterRank, n: number): string {
  const lines = POKES[voiceTier(rank)];
  return lines[n % lines.length]!;
}

/** Comentários da Lumi em momentos específicos. */
export function lumiOn(event: "gate" | "redGate" | "gateCleared" | "shadow" | "awakening" | "boss" | "duelWon" | "duelLost", rank: HunterRank): string {
  const t = voiceTier(rank);
  const bank: Record<typeof event, [string, string, string, string]> = {
    gate: ["Um portão! Um de verdade! Vamos, vamos?", "Portão aberto. Relógio correndo. Bora.", "Um portão se abriu. Ele não espera, mas você está pronto(a).", "Mais um portão. Já fechamos tantos. Este também cai."],
    redGate: ["Esse é… vermelho. Tô com um pouquinho de medo. Mas vou junto!", "Vermelho. Paga o dobro e não perdoa atraso.", "Portão vermelho. Não é para todos. É para você.", "O vermelho testa quem já é forte. Teste aceito."],
    gateCleared: ["Fechamos! Eu ajudei? Diz que eu ajudei.", "Portão limpo. Esse foi bonito.", "Portão selado. O mundo fica um pouco mais em ordem.", "Mais um portão selado. A lenda cresce."],
    shadow: ["Tem uma sombra nova com a gente! Ela é meio séria, né?", "Mais um soldado no exército. Hábito virou aliado.", "Uma sombra se ergueu. Constância vira companhia.", "O exército cresce. Ninguém marcha sozinho aqui."],
    awakening: ["Você despertou! Eu sabia, eu SABIA.", "O Sistema finalmente entendeu quem você é.", "Sua classe veio do que você faz, não do que você diz. É a mais verdadeira.", "Despertos são raros. Você sempre foi."],
    boss: ["A gente derrubou um chefe da vida real! Isso conta MUITO.", "Chefe no chão. E esse era dos grandes.", "Um problema real virou história. É assim que se cresce.", "Mais um chefe caído. A vida fica mais leve."],
    duelWon: ["Ganhamos o duelo! Eu fiz uma dancinha de luz.", "Duelo vencido. Seja gentil na vitória.", "Venceu com constância. A melhor forma de vencer.", "Vitória limpa. Ofereça a revanche."],
    duelLost: ["Perdemos… mas a gente treinou um montão, né?", "Perdeu o duelo, ganhou XP. Revanche?", "A derrota ensina onde está o próximo nível.", "Até lendas perdem duelos. Poucas aprendem tanto."],
  };
  return bank[event][t];
}
