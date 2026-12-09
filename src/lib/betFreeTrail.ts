import { journeyDate } from "./lifeGameDates";

/**
 * Trilha sem apostas: marcos do período sem apostar, contados em dias de calendário a partir da data
 * em que a jornada do LifeGame começou. Só lê a data de início; não grava nada.
 */
export interface TrailStop {
  day: number;
  title: string;
  detail: string;
  /** Período de maior risco perto deste marco, para se preparar. */
  watch?: string;
}

export const TRAIL_STOPS: TrailStop[] = [
  { day: 1, title: "Primeiro dia", detail: "Um dia inteiro sem apostar. É o passo que abre a trilha." },
  { day: 3, title: "72 horas", detail: "Os primeiros dias costumam ser os mais difíceis. A vontade vem em ondas, e cada onda passa.", watch: "Ansiedade, tédio e irritação aparecem mais. Tenha algo para fazer nas horas em que você costumava apostar." },
  { day: 7, title: "Primeira semana", detail: "Um fim de semana inteiro passou sem aposta.", watch: "Jogos, grupos e amigos que apostam são gatilhos comuns no fim de semana." },
  { day: 14, title: "Duas semanas", detail: "O dinheiro que iria para as apostas começa a ficar na conta.", watch: "O pensamento \"só uma aposta\" costuma aparecer quando a confiança cresce." },
  { day: 21, title: "Três semanas", detail: "Outros hábitos começam a ocupar o espaço que era das apostas." },
  { day: 30, title: "Primeiro mês", detail: "Um mês inteiro sem apostar, com pelo menos um pagamento no meio.", watch: "Dia de pagamento é um dos momentos de maior tentação: deixe o dinheiro com destino antes de ele cair." },
  { day: 45, title: "45 dias", detail: "Os gatilhos perdem força quando você já sabe reconhecê-los." },
  { day: 60, title: "Dois meses", detail: "Dois meses de escolhas repetidas.", watch: "A ideia de que agora dá para controlar é uma armadilha conhecida. Controlar é não apostar." },
  { day: 90, title: "Três meses", detail: "Um trimestre livre. A base está firme para outras metas.", watch: "Lembranças da emoção das apostas podem voltar. Elas são memória, não um sinal para voltar." },
  { day: 120, title: "Quatro meses", detail: "Atividades comuns voltam a dar prazer." },
  { day: 180, title: "Seis meses", detail: "Meio ano sem apostar." },
  { day: 365, title: "Um ano", detail: "Um ano inteiro livre de apostas." },
];

export type StopStatus = "reached" | "next" | "ahead";

const DAY_MS = 86_400_000;

/** Data de calendário (AAAA-MM-DD) em que o marco é atingido. */
export function stopDate(startDate: string, day: number): string | null {
  const start = journeyDate(startDate);
  if (!start) return null;
  return new Date(Date.parse(`${start}T00:00:00Z`) + day * DAY_MS).toISOString().slice(0, 10);
}

export function trailProgress(days: number, startDate: string) {
  const nextIndex = TRAIL_STOPS.findIndex(stop => days < stop.day);
  const stops = TRAIL_STOPS.map((stop, index) => ({
    ...stop,
    index,
    date: stopDate(startDate, stop.day),
    daysLeft: Math.max(0, stop.day - days),
    status: (days >= stop.day ? "reached" : index === nextIndex ? "next" : "ahead") as StopStatus,
  }));
  /* Posição no trecho entre o marco anterior (ou o início, dia 0) e o próximo. */
  const fromDay = nextIndex > 0 ? TRAIL_STOPS[nextIndex - 1].day : nextIndex === 0 ? 0 : TRAIL_STOPS[TRAIL_STOPS.length - 1].day;
  const toDay = nextIndex === -1 ? fromDay : TRAIL_STOPS[nextIndex].day;
  const segment = nextIndex === -1 ? 1 : (days - fromDay) / (toDay - fromDay);
  return {
    stops,
    reached: stops.filter(stop => stop.status === "reached").length,
    next: nextIndex === -1 ? null : stops[nextIndex],
    /** Trecho atual: 0 = do início ao primeiro marco; 1 = do primeiro ao segundo, e assim por diante. */
    segmentIndex: nextIndex === -1 ? TRAIL_STOPS.length : nextIndex,
    segmentProgress: Math.max(0, Math.min(1, segment)),
  };
}

export function trailDateLabel(date: string | null) {
  return date ? date.split("-").reverse().join("/") : "";
}
