import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ArrowUpRight, Brain, Zap, Shield, Sparkles, RotateCcw, Calendar, Skull, Building2, BookOpen, TreePine, Check, Clock, Compass, Flag, FlaskConical, Gauge, Moon, Target, Trophy, Waves, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/useAuth";
import { useLifeGameState } from "@/hooks/useLifeGameState";
import { journeyToday, journeyDays, journeyDateLabel, journeyElapsed, journeyStartInstant, validJourneyDate, validJourneyTime } from "@/lib/lifeGameDates";
import { BrainCity } from "./lifegame/BrainCity";
import "@/styles/pages/cards-preview.css";
import "./lifegame/lifegame.css";

// ============ DATA ============

type StatKey = "dopamina" | "impulso" | "energia" | "clareza" | "sono" | "ansiedade";

const BASE_STATS: Record<StatKey, { label: string; icon: LucideIcon; start: number; inverted?: boolean; ratePerDay: number }> = {
  dopamina:  { label: "Dopamina",         icon: FlaskConical, start: 20, ratePerDay: 0.45 },
  impulso:   { label: "Controle Impulso", icon: Target, start: 15, ratePerDay: 0.50 },
  energia:   { label: "Energia",          icon: Zap, start: 30, ratePerDay: 0.40 },
  clareza:   { label: "Clareza Mental",   icon: Brain, start: 25, ratePerDay: 0.50 },
  sono:      { label: "Sono",             icon: Moon, start: 40, ratePerDay: 0.35 },
  ansiedade: { label: "Ansiedade",        icon: Waves, start: 90, inverted: true, ratePerDay: 0.40 },
};

const LEVELS = [
  { level: 1, days: 0 },
  { level: 2, days: 7 },
  { level: 3, days: 14 },
  { level: 4, days: 21 },
  { level: 5, days: 30 },
  { level: 6, days: 45 },
  { level: 7, days: 60 },
  { level: 8, days: 90 },
  { level: 9, days: 120 },
  { level: 10, days: 180 },
  { level: 11, days: 365, label: "Prestige" },
];

const BRAIN_REGIONS = [
  { day: 7,   name: "Córtex Pré-frontal",   effect: "+5% autocontrole",                       district: "Centro de Comando" },
  { day: 14,  name: "Sistema Dopaminérgico", effect: "Receptores começam recuperação",         district: "Usina de Energia" },
  { day: 21,  name: "Neuroplasticidade",    effect: "Novas conexões se fortalecem",           district: "Rede de Trilhos" },
  { day: 30,  name: "Estriado",             effect: "Menor compulsão",                        district: "Fábrica de Hábitos" },
  { day: 45,  name: "Amígdala",             effect: "Menor resposta emocional aos gatilhos",  district: "Fortaleza Emocional" },
  { day: 60,  name: "Hipocampo",            effect: "Memória e aprendizado melhores",         district: "Biblioteca da Memória" },
  { day: 90,  name: "Ínsula",               effect: "Redução da sensação física da fissura",  district: "Muralha Sensorial" },
  { day: 120, name: "Rede de Recompensa",   effect: "Prazer em atividades normais aumenta",   district: "Parque das Recompensas" },
  { day: 180, name: "Integração Cerebral",  effect: "Circuitos mais equilibrados",            district: "Cidade Reconstruída" },
];

const BUFFS = [
  { day: 3,   text: "+2 Energia" },
  { day: 7,   text: "+5 Foco" },
  { day: 14,  text: "+5 Humor" },
  { day: 21,  text: "+10 Resistência" },
  { day: 30,  text: "+10 Clareza Mental" },
  { day: 45,  text: "+5 Motivação" },
  { day: 60,  text: "+10 Energia" },
  { day: 90,  text: "+15 Autocontrole" },
  { day: 120, text: "+15 Disciplina" },
  { day: 180, text: "+20 Estabilidade" },
];

const BOSSES = [
  { id: "b1", day: 3,   name: "Abstinência Inicial",   desc: "Ataques: ansiedade, tédio, irritação" },
  { id: "b2", day: 7,   name: "Primeiro Final de Semana", desc: "Ataques: vontade de apostar, gatilhos sociais" },
  { id: "b3", day: 15,  name: "Confiança Excessiva",   desc: "O cérebro sussurra: 'só uma aposta'" },
  { id: "b4", day: 30,  name: "Primeiro Salário",      desc: "Dinheiro na mão, tentação alta" },
  { id: "b5", day: 60,  name: "Falsa Cura",            desc: "'Agora consigo controlar' — cuidado" },
  { id: "b6", day: 90,  name: "Memória da Recompensa", desc: "Lembranças da adrenalina reaparecem" },
  { id: "bf", day: 365, name: "Mestre da Neuroplasticidade", desc: "Chefe final: um ano livre" },
];

// ============ JOURNEY MILESTONES ============

type Milestone = {
  day: number;
  eyebrow: string;
  title: string;
  detail: string;
  icon: LucideIcon;
  tone: "teal" | "amber" | "violet";
};

const MILESTONES: Milestone[] = [
  { day: 1,   eyebrow: "começo",       title: "Ponto de virada",  detail: "Você escolheu começar a reconstrução.", icon: Sparkles, tone: "teal" },
  { day: 3,   eyebrow: "72 horas",     title: "Primeiro fôlego",  detail: "O impulso deixa de comandar cada decisão.", icon: Gauge, tone: "teal" },
  { day: 7,   eyebrow: "uma semana",   title: "Primeira semana",  detail: "O centro de comando começa a recuperar espaço.", icon: Calendar, tone: "amber" },
  { day: 14,  eyebrow: "duas semanas", title: "Ritmo próprio",    detail: "Recompensas naturais começam a voltar ao radar.", icon: Compass, tone: "amber" },
  { day: 21,  eyebrow: "três semanas", title: "Nova rota",         detail: "A neuroplasticidade transforma repetição em caminho.", icon: ArrowUpRight, tone: "violet" },
  { day: 30,  eyebrow: "primeiro mês", title: "Base construída",   detail: "Um mês de escolhas cria uma estrutura mais firme.", icon: Building2, tone: "violet" },
  { day: 45,  eyebrow: "45 dias",      title: "Mais resiliência",  detail: "Gatilhos perdem força quando você pratica presença.", icon: Shield, tone: "violet" },
  { day: 60,  eyebrow: "60 dias",      title: "Memória em favor",  detail: "Aprendizado e autocontrole trabalham juntos.", icon: BookOpen, tone: "teal" },
  { day: 90,  eyebrow: "90 dias",      title: "Novo equilíbrio",   detail: "O prazer começa a morar em atividades comuns.", icon: Brain, tone: "teal" },
  { day: 120, eyebrow: "120 dias",     title: "Vida em expansão",  detail: "A rede de recompensa floresce fora do risco.", icon: TreePine, tone: "amber" },
  { day: 180, eyebrow: "seis meses",   title: "Integração",        detail: "Novos circuitos já sustentam uma vida mais estável.", icon: Flag, tone: "amber" },
  { day: 365, eyebrow: "um ano",       title: "Autoria da jornada", detail: "Você não está apenas resistindo: está escolhendo.", icon: Sparkles, tone: "violet" },
];

// ============ HELPERS ============

function computeLevel(days: number) {
  let current = LEVELS[0];
  let next: typeof LEVELS[number] | null = null;
  for (let i = 0; i < LEVELS.length; i++) {
    if (days >= LEVELS[i].days) current = LEVELS[i];
    else { next = LEVELS[i]; break; }
  }
  return { current, next };
}

function computeStat(key: StatKey, days: number): number {
  const cfg = BASE_STATS[key];
  const raw = cfg.inverted
    ? cfg.start - days * cfg.ratePerDay
    : cfg.start + days * cfg.ratePerDay;
  return Math.max(0, Math.min(100, Math.round(raw)));
}

// ============ COMPONENT ============

export default function NeuroRecoveryPage() {
  const { user } = useAuth();
  const userId = user?.id ?? "";
  const [state, setState] = useLifeGameState(userId);
  const [now, setNow] = useState(() => new Date());
  const [pickerDate, setPickerDate] = useState<string>(() => journeyToday());
  const [pickerTime, setPickerTime] = useState("00:00");
  const [timeOpen, setTimeOpen] = useState(false);
  const [editTime, setEditTime] = useState("00:00");
  const [resetOpen, setResetOpen] = useState(false);
  const [celebrateMilestone, setCelebrateMilestone] = useState<Milestone | null>(null);

  // Refresh from the actual clock, including after the device resumes from sleep.
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);


  const days = state.startDate ? journeyDays(state.startDate, now) : 0;
  const elapsed = state.startDate ? journeyElapsed(state.startDate, state.startTime ?? "00:00", now) : null;
  const totalXP = days * 100;
  const { current: currentLevel, next: nextLevel } = computeLevel(days);
  const progressPct = nextLevel
    ? ((days - currentLevel.days) / (nextLevel.days - currentLevel.days)) * 100
    : 100;

  useEffect(() => {
    if (days > state.bestStreakDays) {
      setState((s) => s.startDate === state.startDate ? { ...s, bestStreakDays: Math.max(s.bestStreakDays, days) } : s);
    }
  }, [days]); // eslint-disable-line

  // Detect newly-unlocked milestones and trigger a small celebration
  useEffect(() => {
    if (!state.startDate) return;
    const claimed = state.claimedCoins ?? [];
    // Reopening the section must not present an old unclaimed milestone as today.
    const newly = MILESTONES.find((milestone) => days === milestone.day && !claimed.includes(milestone.day));
    if (newly) {
      setCelebrateMilestone(newly);
      setState((s) => s.startDate === state.startDate && !(s.claimedCoins ?? []).includes(newly.day) ? { ...s, claimedCoins: [...(s.claimedCoins ?? []), newly.day] } : s);
    }
  }, [days, state.startDate]); // eslint-disable-line

  const unlockedMilestonesCount = MILESTONES.filter((milestone) => days >= milestone.day).length;
  const nextMilestoneIndex = MILESTONES.findIndex((milestone) => days < milestone.day);
  const nextMilestone = nextMilestoneIndex === -1 ? null : MILESTONES[nextMilestoneIndex];
  const previousMilestoneDay = nextMilestoneIndex > 0 ? MILESTONES[nextMilestoneIndex - 1].day : 0;
  const milestoneProgress = nextMilestone
    ? ((days - previousMilestoneDay) / (nextMilestone.day - previousMilestoneDay)) * 100
    : 100;
  const CelebrateIcon = celebrateMilestone?.icon;

  const startJourney = () => {
    const instant = journeyStartInstant(pickerDate, pickerTime);
    if (instant === null || instant > Date.now()) return;
    // A new journey starts from zero days, but the personal record survives it.
    setState((s) => ({ startDate: pickerDate, startTime: pickerTime, defeatedBosses: [], bestStreakDays: s.bestStreakDays, claimedCoins: [] }));
  };

  const saveTime = () => {
    if (!state.startDate) return;
    const instant = journeyStartInstant(state.startDate, editTime);
    if (instant === null || instant > Date.now()) return;
    setState(s => s.startDate === state.startDate ? { ...s, startTime: editTime } : s);
    setTimeOpen(false);
  };

  const resetJourney = () => {
    setState(s => ({ startDate: null, defeatedBosses: [], bestStreakDays: s.bestStreakDays, claimedCoins: [] }));
    setResetOpen(false);
  };

  const defeatBoss = (id: string) => {
    setState((s) => s.defeatedBosses.includes(id) ? s : { ...s, defeatedBosses: [...s.defeatedBosses, id] });
  };

  // -------------- EMPTY STATE ----------------
  if (!state.startDate) {
    return (
      <main className="cz-page life-game">
        <section className="cz-panel life-start">
          <div className="life-start-text">
            <h2 className="sr-only">Começar a jornada</h2>
            <p>
              Uma jornada de reconstrução pessoal. Cada dia offline reconstrói regiões cerebrais e sistemas químicos.
              Os marcos abaixo são <strong>aproximados</strong> e baseados em tendências
              da neurociência — não é um cronograma exato.
            </p>
          </div>
          <div className="life-start-form">
            <div>
              <label htmlFor="journey-start-date">Data em que você parou</label>
              <Input id="journey-start-date" type="date" value={pickerDate} onChange={(e) => setPickerDate(e.target.value)} max={journeyToday()} />
            </div>
            <div>
              <label htmlFor="journey-start-time">Hora em que você parou</label>
              <Input id="journey-start-time" type="time" value={pickerTime} onChange={(e) => setPickerTime(e.target.value)} />
              <p className="life-hint">Horário de Brasília.</p>
            </div>
            <button type="button" className="life-accent-pill" onClick={startJourney} disabled={!validJourneyDate(pickerDate) || !validJourneyTime(pickerTime) || journeyStartInstant(pickerDate, pickerTime) === null || (journeyStartInstant(pickerDate, pickerTime) ?? Infinity) > now.getTime()}>
              Iniciar Reconstrução
            </button>
          </div>
        </section>
        <section className="cz-panel life-city-panel" aria-labelledby="life-city-title">
          <header className="life-head"><div><h2 id="life-city-title">Cidade Cerebral em Reconstrução</h2><p>Cada distrito representa uma região do seu cérebro voltando à vida.</p></div></header>
          <BrainCity regions={BRAIN_REGIONS} days={0} />
        </section>
      </main>
    );
  }

  // -------------- MAIN ----------------
  return (
    <>
      <main className="cz-page life-game">
        <h2 className="sr-only">Minha jornada</h2>

        <section className="cz-hero">
          <div>
            <p className="cz-eyebrow">Início em {journeyDateLabel(state.startDate)} · Horário de Brasília. Os marcos seguem dias de calendário.</p>
            <strong className="cz-total life-days">{days} dias offline</strong>
            {elapsed && <div className="life-clock">
              <span>Tempo decorrido</span>
              <p aria-label={`${elapsed.days} dias, ${elapsed.hours} horas, ${elapsed.minutes} minutos e ${elapsed.seconds} segundos`}>
                <span><strong>{elapsed.days}</strong> dias</span>
                <span><strong>{String(elapsed.hours).padStart(2, "0")}</strong> h</span>
                <span><strong>{String(elapsed.minutes).padStart(2, "0")}</strong> min</span>
                <span><strong>{String(elapsed.seconds).padStart(2, "0")}</strong> s</span>
              </p>
              <span>{state.startTime ? `Desde ${state.startTime}` : "Horário não informado: contando desde 00:00"}</span>
            </div>}
          </div>
          <div className="life-actions">
            <button type="button" className="cz-pill-link" onClick={() => { setEditTime(state.startTime ?? "00:00"); setTimeOpen(true); }}><Clock aria-hidden /> Ajustar horário</button>
            <button type="button" className="cz-pill-link" onClick={() => setResetOpen(true)}><RotateCcw aria-hidden /> Reiniciar</button>
          </div>
        </section>

        <section className="cz-panel life-city-panel" aria-labelledby="life-city-title">
          <header className="life-head">
            <div><h2 id="life-city-title">Cidade Cerebral em Reconstrução</h2><p>Cada distrito representa uma região do seu cérebro voltando à vida.</p></div>
            <span>{BRAIN_REGIONS.filter(r => days >= r.day).length} de {BRAIN_REGIONS.length}</span>
          </header>
          <BrainCity regions={BRAIN_REGIONS} days={days} />
        </section>

        <div className="life-now">
          <section className="life-chapter" aria-labelledby="life-rhythm-title">
            <h2 id="life-rhythm-title">Ritmo da jornada</h2>
            <div className="life-chapter-main">
              <div>
                <p>{nextMilestone ? "Próximo capítulo" : "Jornada completa"}</p>
                <strong>{nextMilestone ? nextMilestone.title : "Você chegou ao seu marco mais alto"}</strong>
                <p>{nextMilestone ? nextMilestone.detail : "O próximo passo agora é cuidar da continuidade."}</p>
              </div>
              <span className="life-chapter-day"><strong>{nextMilestone ? nextMilestone.day : 365}</strong> dias</span>
            </div>
            <div className="life-bar"><i style={{ width: `${milestoneProgress}%` }} /></div>
            <div className="life-chapter-foot">
              <span>{days} dias percorridos</span>
              <span>{nextMilestone ? `${Math.max(0, nextMilestone.day - days)} restantes` : "marco alcançado"}</span>
              <span>{unlockedMilestonesCount} de {MILESTONES.length} capítulos já atravessados</span>
            </div>
          </section>

          <section className="life-tile" aria-label="Nível">
            <span className="cz-tile-icon"><Zap size={18} aria-hidden /></span>
            <strong>Nível {currentLevel.level}{currentLevel.label ? ` ${currentLevel.label}` : ""}</strong>
            <div className="life-bar"><i style={{ width: `${progressPct}%` }} /></div>
            <p>{nextLevel
              ? <>Faltam <b>{nextLevel.days - days} dias</b> para o Nível {nextLevel.level}{nextLevel.label ? ` (${nextLevel.label})` : ""}</>
              : <>Nível máximo atingido</>}</p>
            <p>XP total <b>{totalXP.toLocaleString("pt-BR")}</b></p>
          </section>

          <section className="life-tile is-record">
            <span className="cz-tile-icon is-alt"><Trophy size={18} aria-hidden /></span>
            <p>Recorde pessoal <strong>{state.bestStreakDays} dias</strong></p>
          </section>
        </div>

        <div className="cz-grid">
          <div className="life-column">
            <section className="cz-panel" aria-labelledby="life-chem-title">
              <header className="life-head"><div><h2 id="life-chem-title">Sistemas Químicos</h2><p>Estimativas — recuperam gradualmente com o tempo offline.</p></div></header>
              <ul className="life-chem">
                {(Object.keys(BASE_STATS) as StatKey[]).map((key) => {
                  const cfg = BASE_STATS[key];
                  const value = computeStat(key, days);
                  const Icon = cfg.icon;
                  return (
                    <li key={key}>
                      <div><Icon size={16} aria-hidden /><span>{cfg.label}{cfg.inverted && <small> (menor é melhor)</small>}</span><strong>{value}/100</strong></div>
                      <div className={cn("life-bar", cfg.inverted && "is-inverted")}><i style={{ width: `${value}%` }} /><b style={{ left: `${cfg.start}%` }} /></div>
                    </li>
                  );
                })}
              </ul>
              <p className="life-hint">O traço em cada barra marca onde você começou.</p>
            </section>

            <section className="cz-panel" aria-labelledby="life-buffs-title">
              <header className="life-head"><div><h2 id="life-buffs-title">Buffs Ativos</h2><p>Bônus que você acumula ao longo da jornada.</p></div>
                <span>{BUFFS.filter(b => days >= b.day).length} de {BUFFS.length}</span></header>
              <ul className="life-buffs">
                {BUFFS.map((b) => {
                  const active = days >= b.day;
                  return <li key={b.day} className={active ? "is-active" : undefined}>
                    {active && <Check size={15} aria-hidden />}<strong>{b.text}</strong><small>Dia ~{b.day}</small>
                    <span className="sr-only">{active ? "ativo" : "ainda não"}</span>
                  </li>;
                })}
              </ul>
            </section>
          </div>

          <section className="cz-sheet life-bosses" aria-labelledby="life-bosses-title">
            <span className="cz-grabber" aria-hidden />
            <header className="life-head"><div><h2 id="life-bosses-title">Chefes</h2><p>Períodos aproximados de maior vulnerabilidade. Marque como derrotado quando passar.</p></div></header>
            <ul>
              {BOSSES.map((b) => {
                const reached = days >= b.day;
                const defeated = state.defeatedBosses.includes(b.id);
                return (
                  <li key={b.id} className={defeated ? "is-defeated" : reached ? "is-reached" : undefined}>
                    <span className="cz-avatar" aria-hidden>{defeated ? <Check size={18} /> : <Skull size={18} />}</span>
                    <div><strong>{b.name}</strong><p>{b.desc}</p></div>
                    <div className="life-boss-state">
                      <small>Dia ~{b.day}</small>
                      {reached && !defeated && <button type="button" onClick={() => defeatBoss(b.id)} aria-label={`Derrotei: ${b.name}`}>Derrotei</button>}
                      {defeated && <span>Derrotado</span>}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>

        <p className="life-disclaimer">
          Aviso: este app é uma ferramenta motivacional. Não substitui acompanhamento profissional. Se precisar de ajuda: CVV 188.
        </p>
      </main>

      <Dialog open={resetOpen} onOpenChange={setResetOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reiniciar jornada?</DialogTitle>
            <DialogDescription>
              Recaídas fazem parte. Seu recorde ({state.bestStreakDays} dias) fica salvo.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setResetOpen(false)}>Cancelar</Button>
            <Button variant="destructive" onClick={resetJourney}>Reiniciar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={timeOpen} onOpenChange={setTimeOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Ajustar horário de início</DialogTitle>
            <DialogDescription>A data de {journeyDateLabel(state.startDate)} e suas conquistas serão mantidas. Use o horário de Brasília.</DialogDescription>
          </DialogHeader>
          <div><label htmlFor="journey-edit-time" className="text-sm font-medium">Horário de início</label><Input id="journey-edit-time" type="time" className="mt-2" value={editTime} onChange={e => setEditTime(e.target.value)} /></div>
          <DialogFooter><Button variant="ghost" onClick={() => setTimeOpen(false)}>Cancelar</Button><Button onClick={saveTime} disabled={!validJourneyTime(editTime) || journeyStartInstant(state.startDate, editTime) === null || (journeyStartInstant(state.startDate, editTime) ?? Infinity) > now.getTime()}>Salvar horário</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Celebration modal — new milestone unlocked */}
      <Dialog open={!!celebrateMilestone} onOpenChange={(o) => !o && setCelebrateMilestone(null)}>
        <DialogContent className="sm:max-w-md overflow-hidden">
          {celebrateMilestone && (
            <>
              <DialogHeader className="text-center items-center relative z-10">
                <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-primary/25 bg-primary/10 text-primary">
                  {CelebrateIcon && <CelebrateIcon className="h-7 w-7" />}
                </div>
                <div className="text-xs font-bold uppercase tracking-widest text-primary mb-1">Novo capítulo</div>
                <DialogTitle className="text-2xl">{celebrateMilestone.title}</DialogTitle>
                <DialogDescription>{celebrateMilestone.detail}</DialogDescription>
              </DialogHeader>
              <div className="relative z-10 py-4 text-center">
                <span className="font-mono text-4xl font-bold tracking-[-0.06em] text-primary">Dia {celebrateMilestone.day}</span>
                <p className="mt-2 text-xs text-muted-foreground">Mais um trecho da sua história já ficou para trás.</p>
              </div>
              <DialogFooter className="relative z-10">
                <Button className="w-full gap-2" onClick={() => setCelebrateMilestone(null)}>
                  <Sparkles className="w-4 h-4" /> Continuar a jornada
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
