const REFRESH_MS = 3000;
const $ = (id) => document.getElementById(id);
const numeric = (value) => {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};
const fmt = (value, digits = 2) => {
  const n = numeric(value);
  return n === null ? '—' : n.toLocaleString('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
};
const money = (value) => {
  const n = numeric(value);
  return n === null ? '—' : `R$ ${fmt(n)}`;
};
const numberOrZero = (value) => numeric(value) ?? 0;

let previousSnapshot = null;
let notifications = [];
let activePeriod = 'day';
let lastToastKey = '';
let lastToastAt = 0;

function text(id, value, animate = false) {
  const el = $(id);
  if (!el) return;
  const next = String(value);
  if (el.textContent === next) return;
  el.textContent = next;
  if (animate) {
    el.classList.remove('value-updated');
    void el.offsetWidth;
    el.classList.add('value-updated');
    window.setTimeout(() => el.classList.remove('value-updated'), 850);
  }
}

function showView(name) {
  document.querySelectorAll('.view').forEach((view) => view.classList.toggle('active', view.id === `view-${name}`));
  document.querySelectorAll('[data-view]').forEach((button) => button.classList.toggle('active', button.dataset.view === name));
  const titles = {
    inicio: 'Início',
    consumo: 'Consumo e economia',
    protecao: 'Proteção',
    notificacoes: 'Notificações',
    ajuda: 'Guia energética'
  };
  text('pageTitle', titles[name] || 'Início');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

document.querySelectorAll('[data-view]').forEach((button) => button.addEventListener('click', () => showView(button.dataset.view)));
document.querySelectorAll('[data-go]').forEach((button) => button.addEventListener('click', () => showView(button.dataset.go)));

// Valores de consumo organizados em intervalos completos de cada período.
const monthlyValuesBase = [4.6, 5.1, 4.8, 5.4, 5.0, 5.7, 4.9, 5.3, 4.7, 5.5, 5.2, 4.6, 5.8, 5.1, 5.4, 4.9, 5.6, 5.0, 4.8, 5.7, 5.3, 4.6, 5.4, 5.0, 5.8, 4.9, 5.2, 5.6, 4.7, 5.3, 5.1];
const daysInCurrentMonth = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate();
const monthlyValues = monthlyValuesBase.slice(0, daysInCurrentMonth);
const consumptionSeries = {
  day: {
    labels: ['06h', '07h', '08h', '09h', '10h', '11h', '12h', '13h', '14h', '15h', '16h', '17h', '18h', '19h', '20h', '21h', '22h', '23h'],
    values: [0.12, 0.15, 0.20, 0.24, 0.28, 0.32, 0.36, 0.40, 0.42, 0.38, 0.35, 0.32, 0.30, 0.27, 0.24, 0.22, 0.20, 0.18],
    title: 'Consumo ao longo do dia',
    divisor: 1
  },
  week: {
    labels: ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'],
    values: [4.8, 5.3, 4.9, 5.7, 5.2, 6.0, 5.1],
    title: 'Consumo ao longo da semana',
    divisor: 7
  },
  month: {
    labels: Array.from({ length: daysInCurrentMonth }, (_, index) => String(index + 1).padStart(2, '0')),
    values: monthlyValues,
    title: 'Consumo diário ao longo do mês',
    divisor: daysInCurrentMonth
  }
};

function renderChart(period) {
  const series = consumptionSeries[period];
  const chart = $('consumptionChart');
  if (!chart) return;
  const max = Math.max(...series.values) * 1.18;
  text('chartTitle', series.title);
  chart.className = `chart-wrap${period === 'month' ? ' month-view' : ''}`;
  chart.innerHTML = series.values.map((value, index) => {
    const height = Math.max(2, (value / max) * 100).toFixed(1);
    return `<div class="chart-column${period === 'month' ? ' month-column' : ''}">
      <div class="chart-value">${fmt(value, 1)}</div>
      <div class="chart-bar-track"><div class="chart-bar" style="height:${height}%"></div></div>
      <span>${series.labels[index]}</span>
    </div>`;
  }).join('');

  const total = series.values.reduce((sum, value) => sum + value, 0);
  const average = total / series.divisor;
  const peak = Math.max(...series.values);
  const peakIndex = series.values.indexOf(peak);
  text('periodTotal', fmt(total, 1));
  text('periodAverage', fmt(average, 2));
  text('periodPeak', fmt(peak, 1));
  text('periodPeakLabel', period === 'month' ? `Maior consumo · dia ${series.labels[peakIndex]}` : `Maior consumo · ${series.labels[peakIndex]}`);
}

document.querySelectorAll('[data-period]').forEach((button) => button.addEventListener('click', () => {
  activePeriod = button.dataset.period;
  document.querySelectorAll('[data-period]').forEach((item) => item.classList.toggle('active', item === button));
  renderChart(activePeriod);
}));
renderChart(activePeriod);

function localDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function addNotification(type, title, description, highlightIds = []) {
  const now = Date.now();
  const dedupeKey = `${type}|${title}|${description}`;
  if (dedupeKey === lastToastKey && now - lastToastAt < 10000) return;
  lastToastKey = dedupeKey;
  lastToastAt = now;

  const item = { id: `${now}-${Math.random()}`, type, title, description, date: new Date(), read: false };
  notifications.unshift(item);
  notifications = notifications.slice(0, 100);
  renderNotifications();
  showToast(item);
  highlightCards(highlightIds);
}

function showToast(item) {
  const stack = $('toastStack');
  if (!stack) return;
  const element = document.createElement('article');
  element.className = `toast toast-${item.type}`;
  const icon = item.type === 'protection' ? '⬡' : item.type === 'economy' ? 'R$' : item.type === 'consumption' ? '▥' : '⌂';
  element.innerHTML = '<span class="toast-icon"></span><div><b></b><p></p><small>CEGI Energy Monitor</small></div><button type="button" aria-label="Fechar notificação">×</button>';
  element.querySelector('.toast-icon').textContent = icon;
  element.querySelector('b').textContent = item.title;
  element.querySelector('p').textContent = item.description;
  element.querySelector('button').addEventListener('click', () => element.remove());
  stack.prepend(element);
  while (stack.children.length > 3) stack.lastElementChild.remove();
  window.setTimeout(() => {
    if (!element.isConnected) return;
    element.classList.add('toast-leave');
    window.setTimeout(() => element.remove(), 400);
  }, 7000);
}

function highlightCards(ids = []) {
  ids.filter(Boolean).forEach((id) => {
    const element = $(id);
    if (!element) return;
    element.classList.remove('event-highlight');
    void element.offsetWidth;
    element.classList.add('event-highlight');
    window.setTimeout(() => element.classList.remove('event-highlight'), 2600);
  });
}

function renderNotifications() {
  const unreadCount = notifications.filter((item) => !item.read).length;
  text('navNotificationCount', String(unreadCount));
  $('navNotificationCount')?.classList.toggle('hidden', unreadCount === 0);
  $('topNotificationDot')?.classList.toggle('visible', unreadCount > 0);
  $('mobileNotificationDot')?.classList.toggle('visible', unreadCount > 0);
  const markAll = $('markAllRead');
  if (markAll) markAll.disabled = unreadCount === 0;

  const home = $('homeNotifications');
  if (home) {
    home.innerHTML = '';
    if (!notifications.length) {
      home.className = 'empty-state small-empty';
      home.textContent = 'Novos avisos aparecerão aqui.';
    } else {
      home.className = 'notification-mini-list';
      notifications.slice(0, 3).forEach((item) => home.append(makeNotificationNode(item, true)));
    }
  }
  filterNotifications();
}

function makeNotificationNode(item, compact = false) {
  const element = document.createElement('article');
  element.className = `notification-item ${compact ? 'compact' : ''} ${item.read ? 'read' : 'unread'}`;
  const icon = item.type === 'protection' ? '⬡' : item.type === 'economy' ? 'R$' : item.type === 'consumption' ? '▥' : '⌂';
  const time = item.date.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
  const left = document.createElement('span');
  left.className = 'notification-icon';
  left.textContent = icon;
  const body = document.createElement('div');
  body.className = 'notification-body';
  const title = document.createElement('b');
  title.textContent = item.title;
  const description = document.createElement('p');
  description.textContent = item.description;
  const meta = document.createElement('small');
  const categories = { protection: 'PROTEÇÃO', supply: 'CONTROLE MANUAL', economy: 'ECONOMIA', consumption: 'CONSUMO' };
  meta.textContent = `${time} · ${categories[item.type] || 'CEGI'}`;
  body.append(title, description, meta);
  element.append(left, body);
  if (!compact) {
    const mark = document.createElement('button');
    mark.className = 'mark-read';
    mark.textContent = item.read ? 'LIDA' : 'Marcar como lida';
    mark.disabled = item.read;
    mark.addEventListener('click', () => {
      item.read = true;
      renderNotifications();
    });
    element.append(mark);
  }
  return element;
}

function filterNotifications() {
  const list = $('notificationList');
  if (!list) return;
  const type = $('notificationType')?.value || 'all';
  const start = $('notificationStart')?.value || '';
  const end = $('notificationEnd')?.value || '';
  const search = ($('notificationSearch')?.value || '').trim().toLocaleLowerCase('pt-BR');
  const filtered = notifications.filter((item) => {
    const date = localDateKey(item.date);
    const categoryMatches = type === 'all' || item.type === type;
    const startMatches = !start || date >= start;
    const endMatches = !end || date <= end;
    const textMatches = !search || `${item.title} ${item.description}`.toLocaleLowerCase('pt-BR').includes(search);
    return categoryMatches && startMatches && endMatches && textMatches;
  });
  list.innerHTML = '';
  if (!filtered.length) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.textContent = notifications.length ? 'Nenhuma notificação corresponde aos filtros selecionados.' : 'Ainda não há notificações.';
    list.append(empty);
    return;
  }
  filtered.forEach((item) => list.append(makeNotificationNode(item)));
}

['notificationType', 'notificationStart', 'notificationEnd', 'notificationSearch'].forEach((id) => {
  $(id)?.addEventListener('input', filterNotifications);
  $(id)?.addEventListener('change', filterNotifications);
});
$('clearFilters')?.addEventListener('click', () => {
  $('notificationType').value = 'all';
  $('notificationStart').value = '';
  $('notificationEnd').value = '';
  $('notificationSearch').value = '';
  filterNotifications();
});
$('markAllRead')?.addEventListener('click', () => {
  notifications.forEach((item) => { item.read = true; });
  renderNotifications();
});

function formatBlynkDate(value) {
  if (typeof value !== 'string' || !value.trim()) return '';
  const match = value.trim().match(/^(\d{2})-(\d{2})-(\d{4})$/);
  return match ? `${match[1]}/${match[2]}/${match[3]}` : value.trim();
}

function renderBilling(data) {
  const previousBill = numeric(data.V23);
  const projection = numeric(data.V29);
  const cost = numeric(data.V4);
  const elapsed = numeric(data.V24);
  const cycleDays = numeric(data.V25);
  const startDate = formatBlynkDate(data.V27);
  const endDate = formatBlynkDate(data.V28);
  const dateRange = startDate && endDate ? `${startDate} — ${endDate}` : startDate ? `Início: ${startDate}` : endDate ? `Término: ${endDate}` : '';

  text('previousBill', money(previousBill), true);
  text('projectedBill', money(projection), true);
  text('billPreviousLarge', money(previousBill), true);
  text('billProjectionLarge', money(projection), true);
  text('compareCurrent', money(cost));
  text('comparePrevious', money(previousBill));
  text('homeBillingDates', dateRange);
  text('billingDateRange', dateRange);

  if (startDate && endDate && elapsed !== null && cycleDays !== null && cycleDays > 0) {
    text('billingDays', `${fmt(elapsed, 0)} / ${fmt(cycleDays, 0)}`);
    text('billingDaysCaption', 'Dias decorridos do ciclo de faturamento');
    text('billCycleLarge', `${fmt(elapsed, 0)} / ${fmt(cycleDays, 0)}`);
    text('billCycleCaption', `${fmt(elapsed, 0)} dias decorridos de ${fmt(cycleDays, 0)} dias.`);
  } else {
    text('billingDays', '—');
    text('billingDaysCaption', 'Ciclo de faturamento');
    text('billCycleLarge', dateRange ? 'Datas definidas' : '—');
    text('billCycleCaption', dateRange ? 'Aguardando o cálculo dos dias do ciclo.' : 'Configure as datas de início e término no Blynk.');
  }

  const comparison = $('comparisonPanel');
  if (previousBill !== null && previousBill > 0 && cost !== null) {
    const ratio = cost / previousBill;
    const percent = ratio * 100;
    const difference = cost - previousBill;
    text('costVsPrevious', `${fmt(percent, 1)}%`);
    text('compareDifference', `${difference > 0 ? '+' : difference < 0 ? '−' : ''}${money(Math.abs(difference))}`);
    $('billingBar').style.width = `${Math.max(0, Math.min(100, percent))}%`;
    $('billingBarTrack').classList.toggle('over-limit', percent >= 100);
    if (difference < 0) {
      text('billingCaption', `Você já utilizou ${fmt(percent, 1)}% do valor da última fatura. Faltam ${money(Math.abs(difference))} para alcançar esse valor.`);
    } else if (difference > 0) {
      text('billingCaption', `O custo atual ultrapassou a última fatura em ${money(difference)}.`);
    } else {
      text('billingCaption', 'O custo acumulado alcançou o valor da última fatura.');
    }
    comparison?.classList.toggle('comparison-over', percent >= 100);
  } else {
    text('costVsPrevious', 'Aguardando valor');
    text('compareDifference', '—');
    $('billingBar').style.width = '0%';
    $('billingBarTrack').classList.remove('over-limit');
    text('billingCaption', 'Informe o valor da fatura anterior no Blynk para comparar os custos.');
    comparison?.classList.remove('comparison-over');
  }
}

function renderSupply(data) {
  const cause = numberOrZero(data.V19);
  const disconnected = numberOrZero(data.V18) === 1;
  let title = 'Fornecimento conectado';
  let description = 'O fornecimento está habilitado e a proteção permanece em monitoramento.';
  let pill = 'CONECTADO';
  let tone = 'normal';
  let protection = 'Condição elétrica normal';

  if (cause === 1) {
    title = 'Fornecimento interrompido';
    description = 'Uma condição de sobretensão foi identificada. As cargas permanecem desligadas até a tensão se normalizar.';
    pill = 'PROTEÇÃO ATIVA';
    tone = 'danger';
    protection = 'Sobretensão detectada';
  } else if (cause === 2) {
    title = 'Fornecimento interrompido';
    description = 'Uma condição de subtensão foi identificada. As cargas permanecem desligadas até a tensão se normalizar.';
    pill = 'PROTEÇÃO ATIVA';
    tone = 'danger';
    protection = 'Subtensão detectada';
  } else if (disconnected) {
    title = 'Fornecimento interrompido';
    description = 'As cargas permanecem desligadas por comando manual. O CEGI continuará monitorando a tensão elétrica.';
    pill = 'INTERRUPÇÃO MANUAL';
    tone = 'warning';
    protection = 'Bloqueio manual ativo';
  }

  ['supplyCard', 'protectionHero'].forEach((id) => { if ($(id)) $(id).dataset.state = tone; });
  text('supplyTitle', title);
  text('supplyDescription', description);
  text('supplyPill', pill);
  text('protectionSummary', protection);
  text('protectionSupplyTitle', title);
  text('protectionSupplyDesc', description);
  text('protectionSupplyPill', pill);
  text('voltage', fmt(data.V0, 1));
  text('voltageProtection', fmt(data.V0, 1));
  text('currentProtection', fmt(data.V1, 3));
  text('powerProtection', fmt(data.V2, 1));
}

function detectChanges(data) {
  const current = {
    cause: numberOrZero(data.V19),
    disconnected: numberOrZero(data.V18) === 1,
    voltage: numeric(data.V0),
    cost: numeric(data.V4),
    limit: numeric(data.V9),
    previousBill: numeric(data.V23),
    projection: numeric(data.V29),
    dailyVariation: numeric(data.V14)
  };

  if (!previousSnapshot) {
    previousSnapshot = current;
    return;
  }

  const previous = previousSnapshot;

  // Proteção por sobretensão ou subtensão e respectivas mensagens de recuperação.
  if (current.cause !== previous.cause) {
    if (current.cause === 1) {
      const voltage = current.voltage === null ? '—' : current.voltage.toFixed(1);
      addNotification('protection', 'Proteção elétrica CEGI', `Atenção! Identificamos uma tensão acima do recomendado (${voltage} V). Para proteger seus aparelhos, o CEGI desligou automaticamente as cargas. Fique tranquilo: Avisaremos quando ela estiver estável.`, ['supplyCard', 'protectionHero']);
    } else if (current.cause === 2) {
      const voltage = current.voltage === null ? '—' : current.voltage.toFixed(1);
      addNotification('protection', 'Proteção elétrica CEGI', `Atenção! Identificamos uma queda de tensão (${voltage} V). Para evitar que seus aparelhos funcionem em condições inadequadas, o CEGI desligou automaticamente as cargas. Avisaremos quando a tensão se normalizar.`, ['supplyCard', 'protectionHero']);
    } else if (previous.cause === 1 || previous.cause === 2) {
      if (current.disconnected) {
        addNotification('protection', 'Proteção elétrica CEGI', 'Boa notícia! A tensão voltou à faixa adequada e permaneceu estável. As cargas continuam desligadas porque o bloqueio manual está ativo. Você poderá reconectá-las pelo aplicativo.', ['supplyCard', 'protectionHero']);
      } else {
        addNotification('protection', 'Proteção elétrica CEGI', 'Boa notícia! A tensão voltou à faixa adequada e permaneceu estável. O CEGI restabeleceu automaticamente a alimentação das cargas. Continuaremos monitorando a rede elétrica.', ['supplyCard', 'protectionHero']);
      }
    }
  }

  // Mudanças do estado do fornecimento sem falha de tensão correspondem ao controle manual.
  if (previous.cause === 0 && current.cause === 0 && current.disconnected !== previous.disconnected) {
    if (current.disconnected) {
      addNotification('supply', 'Controle manual', 'As cargas foram desligadas manualmente pelo aplicativo. O CEGI continuará monitorando a tensão elétrica.', ['supplyCard', 'protectionHero']);
    } else {
      addNotification('supply', 'Controle manual', 'As cargas foram religadas manualmente pelo aplicativo. O CEGI continuará monitorando a rede elétrica.', ['supplyCard', 'protectionHero']);
    }
  }

  // Alertas econômicos: mensagens espelhadas dos eventos do Blynk.
  if (current.limit !== null && current.limit > 0 && previous.cost !== null && current.cost !== null && previous.cost < current.limit && current.cost >= current.limit) {
    addNotification('economy', 'Limite econômico superado', 'Atenção! O seu consumo atingiu seu limite financeiro. O CEGI identificou a situação e continuará acompanhando seus gastos.', ['comparisonPanel', 'economicLimitCard']);
  }

  if (current.previousBill !== null && current.previousBill > 0 && previous.cost !== null && current.cost !== null && previous.cost < current.previousBill && current.cost >= current.previousBill) {
    addNotification('economy', 'Valor da conta anterior', 'Atenção! Seus gastos atuais alcançaram o valor da conta anterior. O CEGI continuará acompanhando a evolução do consumo.', ['previousBillCard', 'comparisonPanel', 'homeBillingPanel']);
  }

  // O firmware dispara a projeção quando ela supera o valor da fatura anterior.
  const wasBelowPreviousBill = previous.previousBill === null || previous.projection === null || previous.projection <= previous.previousBill;
  const isAbovePreviousBill = current.previousBill !== null && current.previousBill > 0 && current.projection !== null && current.projection > current.previousBill;
  if (wasBelowPreviousBill && isAbovePreviousBill) {
    const projected = current.projection.toFixed(2);
    addNotification('economy', 'Projeção da conta', `Atenção! Mantendo o ritmo atual de consumo, sua próxima conta poderá chegar a R$ ${projected}. O CEGI está acompanhando essa projeção.`, ['projectionBillCard', 'homeBillingPanel']);
  }

  // Daily Tracker: alerta apenas quando o indicador cruza cada patamar.
  if (current.dailyVariation !== null && previous.dailyVariation !== null) {
    if (previous.dailyVariation < 60 && current.dailyVariation >= 60) {
      addNotification('consumption', 'Daily Tracker', 'Atenção! Seu consumo já está 60% maior que o de ontem!', ['consumptionChart']);
    } else if (previous.dailyVariation < 30 && current.dailyVariation >= 30) {
      addNotification('consumption', 'Daily Tracker', 'Seu consumo já está 30% maior que o de ontem!', ['consumptionChart']);
    }
  }

  previousSnapshot = current;
}

function updateUI(data) {
  text('todayKwh', fmt(data.V13), true);
  text('referenceKwh', fmt(data.V16), true);
  text('totalKwh', fmt(data.V3, 3), true);
  text('cost', money(data.V4), true);
  text('rate', fmt(data.V8), true);
  text('limit', money(data.V9), true);
  text('dailyChange', `${numberOrZero(data.V14) > 0 ? '+' : ''}${fmt(data.V14, 1)}%`, true);
  text('economyCost', money(data.V4), true);
  text('economyRate', fmt(data.V8), true);
  text('economyLimit', money(data.V9), true);
  text('voltage', fmt(data.V0, 1), true);
  text('current', fmt(data.V1, 3), true);
  text('power', fmt(data.V2, 1), true);
  renderBilling(data);
  renderSupply(data);
  text('statusLabel', 'Monitoramento ativo');
  text('lastUpdated', new Date().toLocaleTimeString('pt-BR'));
  $('connectionDot')?.classList.add('online');
  $('connectionDot')?.classList.remove('offline');
  $('heroLiveDot')?.classList.add('online');
  $('heroLiveDot')?.classList.remove('offline');
  $('connectionBanner')?.classList.add('hidden');
  detectChanges(data);
}

async function refresh() {
  try {
    const response = await fetch('/.netlify/functions/telemetry', { cache: 'no-store' });
    if (!response.ok) throw new Error('Falha ao consultar Blynk');
    const data = await response.json();
    if (!data.ok) throw new Error(data.message || 'Dados indisponíveis');
    updateUI(data);
    text('connectionText', 'SISTEMA ONLINE');
  } catch (error) {
    $('connectionDot')?.classList.add('offline');
    $('connectionDot')?.classList.remove('online');
    $('heroLiveDot')?.classList.add('offline');
    $('heroLiveDot')?.classList.remove('online');
    text('connectionText', 'SEM CONEXÃO');
    text('statusLabel', 'Aguardando conexão');
    $('connectionBanner')?.classList.remove('hidden');
    console.warn('Falha na atualização do CEGI:', error);
  }
}

text('todayLabel', new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' }).toUpperCase());
renderNotifications();
refresh();
window.setInterval(refresh, REFRESH_MS);
