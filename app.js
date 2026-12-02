const REFRESH_MS = 5000;
const $ = (id) => document.getElementById(id);
const fmt = (v, d=2) => Number.isFinite(Number(v)) ? Number(v).toLocaleString('pt-BR',{minimumFractionDigits:d,maximumFractionDigits:d}) : '—';
const money = (v) => Number.isFinite(Number(v)) ? `R$ ${fmt(v)}` : '—';
let previousSnapshot = null;
let notifications = [];
let activePeriod = 'day';
let latestData = null;

function text(id, value){ const el=$(id); if(el) el.textContent=value; }
function showView(name){
  document.querySelectorAll('.view').forEach(v=>v.classList.toggle('active',v.id===`view-${name}`));
  document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===name));
  const titles={inicio:'Início',consumo:'Consumo e economia',protecao:'Proteção',notificacoes:'Notificações',ajuda:'Centro de ajuda'};
  text('pageTitle',titles[name]||'Início');
  window.scrollTo({top:0,behavior:'smooth'});
}
document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>showView(b.dataset.view)));
document.querySelectorAll('[data-go]').forEach(b=>b.addEventListener('click',()=>showView(b.dataset.go)));

const demoSeries={
 day:{labels:['06h','08h','10h','12h','14h','16h','18h','20h','22h'],values:[0.35,0.72,0.58,1.05,0.83,1.22,1.48,1.1,0.62],title:'Consumo ao longo do dia'},
 week:{labels:['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'],values:[8.4,10.2,7.8,12.6,9.7,14.1,11.3],title:'Consumo ao longo da semana'},
 month:{labels:['01','05','09','13','17','21','25','29'],values:[31,35,29,42,38,46,40,34],title:'Consumo ao longo do mês'}
};
function renderChart(period){
  const s=demoSeries[period], max=Math.max(...s.values)*1.18;
  text('chartTitle',s.title);
  const chart=$('consumptionChart');
  chart.innerHTML=s.values.map((v,i)=>`<div class="chart-column"><div class="chart-value">${fmt(v,1)}</div><div class="chart-bar-track"><div class="chart-bar" style="height:${(v/max*100).toFixed(1)}%"></div></div><span>${s.labels[i]}</span></div>`).join('');
  const total=s.values.reduce((a,b)=>a+b,0), avg=total/s.values.length, peak=Math.max(...s.values), peakIndex=s.values.indexOf(peak);
  text('periodTotal',fmt(total,1)); text('periodAverage',fmt(period==='day'?total:total/(period==='week'?7:30),1)); text('periodPeak',fmt(peak,1)); text('periodPeakLabel',`Maior registro ilustrativo · ${s.labels[peakIndex]}`);
}
document.querySelectorAll('[data-period]').forEach(b=>b.addEventListener('click',()=>{
  activePeriod=b.dataset.period; document.querySelectorAll('[data-period]').forEach(x=>x.classList.toggle('active',x===b)); renderChart(activePeriod);
}));
renderChart(activePeriod);

function addNotification(type,title,description){
  const item={id:Date.now()+Math.random(),type,title,description,date:new Date(),read:false};
  notifications.unshift(item); notifications=notifications.slice(0,80);
  renderNotifications(); showToast(item);
}
function showToast(item){
  const stack=$('toastStack'), el=document.createElement('article');
  el.className=`toast toast-${item.type}`;
  const icon=item.type==='protection'?'⬡':item.type==='economy'?'R$':item.type==='consumption'?'▥':'⌂';
  el.innerHTML=`<span class="toast-icon">${icon}</span><div><b></b><p></p><small>AGORA · CEGI</small></div><button aria-label="Fechar notificação">×</button>`;
  el.querySelector('b').textContent=item.title; el.querySelector('p').textContent=item.description;
  el.querySelector('button').addEventListener('click',()=>el.remove()); stack.prepend(el);
  setTimeout(()=>{el.classList.add('toast-leave');setTimeout(()=>el.remove(),400)},6500);
}
function renderNotifications(){
  const count=notifications.filter(n=>!n.read).length;
  text('navNotificationCount',String(count));
  $('navNotificationCount').classList.toggle('hidden',count===0);
  $('topNotificationDot').classList.toggle('visible',count>0); $('mobileNotificationDot').classList.toggle('visible',count>0);
  const home=$('homeNotifications');
  if(home){home.innerHTML=''; if(!notifications.length){home.className='empty-state small-empty';home.textContent='As notificações detectadas durante esta sessão aparecerão aqui.';}else{home.className='notification-mini-list';notifications.slice(0,3).forEach(n=>home.append(makeNotificationNode(n,true)));}}
  filterNotifications();
}
function makeNotificationNode(n,compact=false){
  const el=document.createElement('article');el.className=`notification-item ${compact?'compact':''} ${n.read?'read':''}`;
  const icon=n.type==='protection'?'⬡':n.type==='economy'?'R$':n.type==='consumption'?'▥':'⌂';
  const time=n.date.toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'});
  const left=document.createElement('span');left.className='notification-icon';left.textContent=icon;
  const body=document.createElement('div');body.className='notification-body';
  const title=document.createElement('b');title.textContent=n.title;const desc=document.createElement('p');desc.textContent=n.description;const meta=document.createElement('small');meta.textContent=`${time} · ${({protection:'PROTEÇÃO',supply:'FORNECIMENTO',economy:'ECONOMIA',consumption:'CONSUMO'})[n.type]}`;
  body.append(title,desc,meta);el.append(left,body); if(!compact){const mark=document.createElement('button');mark.className='mark-read';mark.textContent=n.read?'LIDA':'Marcar como lida';mark.addEventListener('click',()=>{n.read=true;renderNotifications()});el.append(mark);}return el;
}
function filterNotifications(){
  const list=$('notificationList');if(!list)return;const type=$('notificationType').value,date=$('notificationDate').value;
  const filtered=notifications.filter(n=>(type==='all'||n.type===type)&&(!date||n.date.toISOString().slice(0,10)===date));list.innerHTML='';
  if(!filtered.length){const empty=document.createElement('div');empty.className='empty-state';empty.textContent=notifications.length?'Nenhuma notificação corresponde aos filtros selecionados.':'Nenhuma notificação detectada nesta sessão. Quando Blynk informar uma mudança relevante, ela aparecerá aqui.';list.append(empty);return;}
  filtered.forEach(n=>list.append(makeNotificationNode(n)));
}
$('notificationType').addEventListener('change',filterNotifications);$('notificationDate').addEventListener('change',filterNotifications);
$('clearFilters').addEventListener('click',()=>{$('notificationType').value='all';$('notificationDate').value='';filterNotifications()});

function renderSupply(data){
  const cause=Number(data.V19), disconnected=Number(data.V18)===1;
  let title='Fornecimento conectado',desc='O fornecimento está habilitado e a proteção permanece em monitoramento.',pill='CONECTADO',tone='normal',protection='Condição elétrica normal';
  if(cause===1){title='Fornecimento interrompido';desc='Uma condição de sobretensão foi identificada e o fornecimento às cargas foi interrompido.';pill='PROTEÇÃO ATIVA';tone='danger';protection='Sobretensão detectada';}
  else if(cause===2){title='Fornecimento interrompido';desc='Uma condição de subtensão foi identificada e o fornecimento às cargas foi interrompido.';pill='PROTEÇÃO ATIVA';tone='danger';protection='Subtensão detectada';}
  else if(disconnected){title='Fornecimento interrompido';desc='As cargas estão desconectadas. A interrupção pode decorrer de um comando do sistema.';pill='INTERROMPIDO';tone='warning';protection='Sem falha de tensão informada';}
  ['supplyCard','protectionHero'].forEach(id=>{if($(id))$(id).dataset.state=tone});
  ['supplyTitle','protectionSupplyTitle'].forEach(id=>text(id,title));['supplyDescription','protectionSupplyDesc'].forEach(id=>text(id,desc));['supplyPill','protectionSupplyPill'].forEach(id=>text(id,pill));text('protectionSummary',protection);
  text('protectionSupplyTitle',title);text('protectionSupplyDesc',desc);
  const voltage=fmt(data.V0,1);text('voltage',voltage);text('voltageProtection',voltage);text('currentProtection',fmt(data.V1,3));text('powerProtection',fmt(data.V2,1));
}
function detectChanges(data){
  const now={cause:Number(data.V19),disconnected:Number(data.V18)===1,cost:Number(data.V4),limit:Number(data.V9),previousBill:Number(data.V23),projection:Number(data.V29),variation:Number(data.V14)};
  if(previousSnapshot){
    if(now.cause!==previousSnapshot.cause){
      if(now.cause===1)addNotification('protection','Proteção contra sobretensão ativada','Uma tensão acima do limite foi confirmada. O fornecimento às cargas foi interrompido.');
      else if(now.cause===2)addNotification('protection','Proteção contra subtensão ativada','Uma tensão abaixo do limite foi confirmada. O fornecimento às cargas foi interrompido.');
      else if(previousSnapshot.cause===1||previousSnapshot.cause===2)addNotification('protection','Condição elétrica normalizada','A condição de tensão voltou ao estado normal informado pelo dispositivo.');
    }
    if(now.disconnected!==previousSnapshot.disconnected && now.cause===0)addNotification('supply',now.disconnected?'Fornecimento interrompido':'Fornecimento restabelecido',now.disconnected?'O estado do dispositivo indica que as cargas foram desconectadas.':'O estado do dispositivo indica que o fornecimento às cargas foi restabelecido.');
    if(now.limit>0&&previousSnapshot.cost<now.limit&&now.cost>=now.limit)addNotification('economy','Limite econômico alcançado',`O custo acumulado chegou a ${money(now.cost)}, atingindo o limite configurado de ${money(now.limit)}.`);
    if(now.previousBill>0&&previousSnapshot.cost<now.previousBill&&now.cost>=now.previousBill)addNotification('economy','Valor da fatura anterior alcançado',`O custo acumulado chegou a ${money(now.cost)}, alcançando o valor da fatura anterior.`);
    if(previousSnapshot.variation<60&&now.variation>=60)addNotification('consumption','Consumo 60% acima da referência','O indicador de consumo está 60% acima da referência informada.');
    else if(previousSnapshot.variation<30&&now.variation>=30)addNotification('consumption','Consumo 30% acima da referência','O indicador de consumo está 30% acima da referência informada.');
    if(now.projection>0&&previousSnapshot.projection>0&&Math.abs(now.projection-previousSnapshot.projection)>=5)addNotification('economy','Projeção da fatura atualizada',`A projeção da próxima fatura foi atualizada para ${money(now.projection)}.`);
  }
  previousSnapshot=now;
}
function updateUI(data){
  latestData=data;
  text('todayKwh',fmt(data.V13));text('referenceKwh',fmt(data.V16));text('totalKwh',fmt(data.V3,3));text('cost',money(data.V4));text('rate',fmt(data.V8));text('limit',money(data.V9));
  text('dailyChange',`${Number(data.V14)>0?'+':''}${fmt(data.V14,1)}%`);text('economyCost',money(data.V4));text('economyRate',fmt(data.V8));text('economyLimit',money(data.V9));
  text('previousBill',money(data.V23));text('projectedBill',money(data.V29));text('billPreviousLarge',money(data.V23));text('billProjectionLarge',money(data.V29));
  const days=fmt(data.V24,0),cycle=fmt(data.V25,0);text('billingDays',`${days} / ${cycle}`);text('billingDaysCaption','Dias decorridos / duração do ciclo');text('billCycleLarge',`${days} / ${cycle}`);text('billCycleCaption','Dias decorridos / dias do ciclo de faturamento.');
  const cost=Number(data.V4),previous=Number(data.V23),ratio=previous>0?cost/previous:0;
  text('costVsPrevious',previous>0?`${fmt(ratio*100,1)}% da fatura anterior`:'Sem referência');text('billingCaption',previous>0?`Custo acumulado de ${money(cost)} em comparação com a fatura anterior de ${money(previous)}.`:'Configure o valor da fatura anterior no Blynk para habilitar esta comparação.');
  $('billingBar').style.width=`${Math.max(0,Math.min(100,ratio*100))}%`;
  text('voltage',fmt(data.V0,1));text('current',fmt(data.V1,3));text('power',fmt(data.V2,1));renderSupply(data);
  text('statusLabel','Monitoramento ativo');text('lastUpdated',new Date().toLocaleTimeString('pt-BR'));$('connectionDot').classList.add('online');$('connectionDot').classList.remove('offline');$('heroLiveDot').classList.add('online');$('heroLiveDot').classList.remove('offline');$('connectionBanner').classList.add('hidden');
  detectChanges(data);
}
async function refresh(){
  try{const response=await fetch('/.netlify/functions/telemetry',{cache:'no-store'});if(!response.ok)throw new Error('Falha ao consultar Blynk');const data=await response.json();if(!data.ok)throw new Error(data.message||'Dados indisponíveis');updateUI(data);text('connectionText','SISTEMA ONLINE');}
  catch(err){$('connectionDot').classList.add('offline');$('connectionDot').classList.remove('online');$('heroLiveDot').classList.add('offline');$('heroLiveDot').classList.remove('online');text('connectionText','SEM CONEXÃO');text('statusLabel','Aguardando conexão');$('connectionBanner').classList.remove('hidden');console.warn(err);}
}
text('todayLabel',new Date().toLocaleDateString('pt-BR',{weekday:'long',day:'2-digit',month:'long'}).toUpperCase());
refresh();setInterval(refresh,REFRESH_MS);
