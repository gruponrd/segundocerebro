import type { AdvisorTag } from "@/lib/advisor";

/*
 * Ensinamentos do Consultor. São resumos escritos para o app, com as ideias centrais de cada
 * livro em palavras próprias (não são citações). Cada um tem uma ação prática ligada ao app.
 */
export interface Lesson {
  id: string;
  idea: string;
  text: string;
  action: string;
  book: string;
  author: string;
  tags: AdvisorTag[];
}

export const LESSONS: Lesson[] = [
  {
    id: "babilonia-decimo", idea: "Pague-se primeiro",
    text: "De tudo o que entra, uma parte é sua antes de ser de qualquer outra pessoa. A regra é simples: separe ao menos um décimo assim que receber, e viva com o resto.",
    action: "Guarde no dia em que o salário cair, não no fim do mês.",
    book: "O Homem Mais Rico da Babilônia", author: "George S. Clason", tags: ["constancia", "geral"],
  },
  {
    id: "babilonia-dabasir", idea: "A divisão de Dabasir",
    text: "Um homem afundado em dívidas saiu delas dividindo cada ganho em três partes: uma pequena para guardar, uma parte fixa para os credores e o restante para viver. Pagar todo mês, sem falhar, vale mais do que pagar muito de uma vez.",
    action: "Combine com cada credor um valor que caiba todo mês e cumpra.",
    book: "O Homem Mais Rico da Babilônia", author: "George S. Clason", tags: ["divida"],
  },
  {
    id: "babilonia-gastos", idea: "Controle seus gastos",
    text: "Os desejos sempre crescem até ocupar toda a renda, por maior que ela seja. Separar o que é necessário do que é vontade é o que faz sobrar.",
    action: "Olhe a maior categoria de saídas do mês e decida um teto para ela.",
    book: "O Homem Mais Rico da Babilônia", author: "George S. Clason", tags: ["aperto", "constancia"],
  },
  {
    id: "babilonia-proteger", idea: "Proteja seu tesouro",
    text: "Antes de buscar ganho alto, garanta que o que você já juntou não se perca. Promessas de retorno fácil costumam custar o principal.",
    action: "Guarde a reserva em algo seguro e de resgate rápido, não em apostas.",
    book: "O Homem Mais Rico da Babilônia", author: "George S. Clason", tags: ["reserva"],
  },
  {
    id: "babilonia-capacidade", idea: "Aumente sua capacidade de ganhar",
    text: "Quem estuda e melhora no que faz passa a ganhar mais. Cortar gastos tem limite; aprender, não.",
    action: "Veja o plano de Mudança de trabalho em Planos.",
    book: "O Homem Mais Rico da Babilônia", author: "George S. Clason", tags: ["aperto", "prazo"],
  },
  {
    id: "housel-margem", idea: "Deixe margem para o erro",
    text: "Planos dão errado com mais frequência do que esperamos. A folga entre o que você ganha e o que gasta é o que permite errar sem quebrar.",
    action: "Construa a reserva de emergência mesmo quando o mês parecer tranquilo.",
    book: "A Psicologia Financeira", author: "Morgan Housel", tags: ["reserva", "aperto", "geral"],
  },
  {
    id: "housel-invisivel", idea: "Riqueza é o que você não vê",
    text: "O carro novo e a roupa cara mostram gasto, não riqueza. Riqueza é o dinheiro que não foi gasto e continua trabalhando por você.",
    action: "Antes de uma compra grande, veja quantos meses ela atrasa seus objetivos.",
    book: "A Psicologia Financeira", author: "Morgan Housel", tags: ["consumo"],
  },
  {
    id: "housel-sem-motivo", idea: "Guarde mesmo sem um motivo",
    text: "Guardar só para um objetivo específico deixa você exposto ao que ninguém prevê. Dinheiro guardado sem destino compra opções e tranquilidade.",
    action: "Depois dos objetivos, continue separando um pouco todo mês.",
    book: "A Psicologia Financeira", author: "Morgan Housel", tags: ["reserva", "geral"],
  },
  {
    id: "housel-tempo", idea: "O maior dividendo é o tempo",
    text: "O que o dinheiro dá de mais valioso é poder decidir o que fazer com o seu dia. Uma reserva é, na prática, liberdade para dizer não.",
    action: "Calcule quantos meses de vida a sua reserva já paga.",
    book: "A Psicologia Financeira", author: "Morgan Housel", tags: ["reserva", "geral"],
  },
  {
    id: "housel-suficiente", idea: "Saiba o que é suficiente",
    text: "Quando a meta sobe toda vez que você chega perto dela, nunca há chegada. Definir o que basta é o que encerra a corrida.",
    action: "Dê a cada objetivo um valor fechado e um prazo.",
    book: "A Psicologia Financeira", author: "Morgan Housel", tags: ["prazo", "consumo"],
  },
  {
    id: "housel-razoavel", idea: "Razoável vence perfeito",
    text: "Um plano que você consegue seguir por anos vale mais do que o plano ideal que você abandona em dois meses.",
    action: "Se o prazo apertou, ajuste o prazo em vez de desistir do objetivo.",
    book: "A Psicologia Financeira", author: "Morgan Housel", tags: ["prazo", "constancia"],
  },
  {
    id: "housel-paciencia", idea: "Juros compostos pedem paciência",
    text: "Os resultados grandes vêm de somas pequenas mantidas por muito tempo. O segredo não é a melhor escolha, é não interromper.",
    action: "Mantenha o valor mensal, mesmo pequeno, sem pular meses.",
    book: "A Psicologia Financeira", author: "Morgan Housel", tags: ["constancia", "geral"],
  },
  {
    id: "kiyosaki-ativo", idea: "Ativo põe dinheiro no bolso, passivo tira",
    text: "Um bem que gera custo todo mês (seguro, combustível, manutenção) funciona como despesa, mesmo que pareça patrimônio.",
    action: "Some ao valor do veículo os custos mensais de mantê-lo antes de decidir.",
    book: "Pai Rico, Pai Pobre", author: "Robert Kiyosaki", tags: ["consumo"],
  },
  {
    id: "kiyosaki-primeiro", idea: "Você vem antes das contas",
    text: "Quem paga todo mundo primeiro e guarda o que sobrar quase nunca guarda nada. Inverter a ordem muda o resultado.",
    action: "Trate o valor do Consultor como uma conta fixa do mês.",
    book: "Pai Rico, Pai Pobre", author: "Robert Kiyosaki", tags: ["constancia"],
  },
  {
    id: "vizinho-abaixo", idea: "Viva abaixo do que ganha",
    text: "Pesquisas com milionários comuns mostraram pessoas que gastam bem menos do que poderiam, compram carros usados e evitam ostentar.",
    action: "Para o veículo, compare o preço de um seminovo com o de um zero.",
    book: "O Milionário Mora ao Lado", author: "Thomas J. Stanley e William D. Danko", tags: ["consumo", "geral"],
  },
  {
    id: "robin-horas", idea: "Dinheiro é tempo de vida",
    text: "Cada real custou horas da sua vida. Ver o preço das coisas em horas de trabalho muda a forma como você decide.",
    action: "Veja abaixo quantas horas de trabalho cada objetivo custa.",
    book: "Seu Dinheiro ou Sua Vida", author: "Vicki Robin e Joe Dominguez", tags: ["consumo", "geral"],
  },
  {
    id: "nigro-tres", idea: "Gastar bem, investir melhor, ganhar mais",
    text: "Cortar o cafezinho não muda a vida. O que muda é acertar as decisões grandes, como moradia e transporte, e trabalhar para aumentar a renda.",
    action: "Antes de cortar pequenos gastos, revise os três maiores.",
    book: "Do Mil ao Milhão", author: "Thiago Nigro", tags: ["aperto", "consumo"],
  },
  {
    id: "juros-contra", idea: "Juros trabalham nos dois sentidos",
    text: "Os mesmos juros que fazem um investimento crescer fazem uma dívida crescer, e na dívida a taxa costuma ser muito maior. Quitar uma dívida cara é o melhor rendimento garantido que existe.",
    action: "Informe a taxa de cada dívida para o Consultor ordenar certo.",
    book: "Princípio de finanças pessoais", author: "", tags: ["divida"],
  },
];

/** Ensinamentos na ordem dos assuntos do mês, sem repetir. O primeiro assunto é o mais urgente. */
export function lessonPool(tags: AdvisorTag[]): Lesson[] {
  const pool: Lesson[] = [];
  for (const tag of tags) for (const lesson of LESSONS) if (lesson.tags.includes(tag) && !pool.includes(lesson)) pool.push(lesson);
  for (const lesson of LESSONS) if (!pool.includes(lesson)) pool.push(lesson);
  return pool;
}

/** Ensinamento do dia: muda a cada dia entre os do assunto principal; o deslocamento passa para o próximo. */
export function pickLesson(tags: AdvisorTag[], day: number, shift = 0): Lesson {
  const pool = lessonPool(tags);
  const primary = Math.max(1, LESSONS.filter(lesson => tags[0] && lesson.tags.includes(tags[0])).length);
  const index = (day % primary) + shift;
  return pool[((index % pool.length) + pool.length) % pool.length];
}

export function dayNumber(now = new Date()): number {
  return Math.floor(now.getTime() / 86_400_000);
}
