import type { PersistedData } from "@/stores/financeStore";
/** Synthetic records, used only by the isolated Vite design mode. Never migrated to an account. */
export function createDesignPreviewData(): PersistedData {
 const now=new Date(); const year=now.getFullYear(); const period=year*12+now.getMonth();
 const months=["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];
 const date=(month:number,day:number,y=year)=>`${y}-${String(month+1).padStart(2,"0")}-${String(day).padStart(2,"0")}`;
 /* Do começo do ano até seis meses à frente: a renda do dia 5 conta para o mês anterior, então o mês atual precisa do seguinte. */
 const periods=Array.from({length:12+Math.max(0,now.getMonth()+7-12)},(_,offset)=>year*12+offset);
 return {
 careerPlan:null,
 banks:[
  {id:"demo-blue",name:"Cartão principal",color:"#153c73",glowClass:"",limitTotal:8000,limitUsed:2580,debtFinal:2580,status:"pendente",installments:[{id:"demo-parcel-1",description:"Notebook · demonstração",totalAmount:2580,installmentAmount:860,currentInstallment:1,totalInstallments:3,dueDate:date(now.getMonth(),17),status:"pendente",category:"eletronicos"}]},
  {id:"demo-purple",name:"Cartão roxo",color:"bank-nubank",glowClass:"glow-nubank",limitTotal:5000,limitUsed:360,debtFinal:360,status:"pendente",installments:[{id:"demo-parcel-2",description:"Curso · demonstração",totalAmount:360,installmentAmount:120,currentInstallment:1,totalInstallments:3,dueDate:date(now.getMonth(),22),status:"pendente",category:"educacao"}]},
  {id:"demo-orange",name:"Cartão laranja",color:"bank-inter",glowClass:"glow-inter",limitTotal:3000,limitUsed:0,debtFinal:0,status:"pago",installments:[]}
 ],
 cashflowMonths:periods.map(p=>({p,index:p-year*12,m:p%12,y:Math.floor(p/12)})).map(({index,m,y})=>({month:months[m],year:y,
  incomes:index<now.getMonth()-2?[]:[{id:`demo-salary-${index}`,label:"Salário",amount:5000,paid:index<=now.getMonth(),date:date(m,5,y),fixed:true},{id:`demo-extra-${index}`,label:"Projeto extra",amount:1000,paid:index<now.getMonth(),date:date(m,20,y)}],
  expenses:index<now.getMonth()-2?[]:[{id:`demo-home-${index}`,label:"Moradia",amount:1800,paid:index<=now.getMonth(),date:date(m,10,y),category:"moradia",fixed:true},{id:`demo-food-${index}`,label:"Mercado",amount:650,paid:index<=now.getMonth(),date:date(m,12,y),category:"alimentacao"},{id:`demo-net-${index}`,label:"Internet",amount:140,paid:index<now.getMonth(),date:date(m,20,y),category:"contas",fixed:true},{id:`demo-trip-${index}`,label:"Transporte",amount:330,paid:index<now.getMonth(),date:date(m,25,y),category:"transporte"}]
 })),
 creditors:[{id:"demo-creditor",name:"Empréstimo pessoal · exemplo",totalDebt:2400,amountPaid:600,interestRate:1.2,dueDate:date(now.getMonth(),28)},{id:"demo-overdraft",name:"Cheque especial · exemplo",totalDebt:900,amountPaid:0,interestRate:7.9}],
 goals:[{id:"demo-reserve",title:"Reserva de segurança",targetAmount:5000,savedAmount:2100,image:"🌱",color:"215 100% 71%",monthlyAllocation:300},{id:"demo-move",title:"Mudança",targetAmount:6000,savedAmount:1200,image:"📦",color:"265 65% 75%",priority:"alta",deadline:period+3},{id:"demo-license",title:"CNH",targetAmount:3500,savedAmount:0,image:"🚦",color:"45 100% 50%",priority:"media",deadline:period+8},{id:"demo-car",title:"Veículo",targetAmount:40000,savedAmount:0,image:"🚗",color:"200 80% 50%",priority:"baixa"}],
 incomeSources:[{id:"demo-income-1",label:"Salário",amount:5000},{id:"demo-income-2",label:"Projeto extra",amount:1000}],
 debtPlan:{monthlyExtra:0,strategy:"smallest",priorityId:""},
 annualIncomeGoals:{},
 savingsGoalMonth:500,salary:5000,monthlyHours:220,safetyMargin:500,lifeXp:120,
 lifeTasks:[{id:"demo-task-1",title:"Revisar os gastos da semana",xpReward:20,completedThisWeek:false},{id:"demo-task-2",title:"Reservar um tempo para caminhar",xpReward:15,completedThisWeek:true}],
 transportEntries:[],transportBalance:150
 };
}
