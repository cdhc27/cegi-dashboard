const REFRESH_MS = 5000;
const $ = (id) => document.getElementById(id);
const format = (value, digits=2) => {
  const n = Number(value);
  return Number.isFinite(n) ? n.toLocaleString("pt-BR", {minimumFractionDigits:digits, maximumFractionDigits:digits}) : "—";
};
function setText(id, value) { const el = $(id); if (el) el.textContent = value; }
function money(value) {
  const n = Number(value);
  return Number.isFinite(n) ? "R$ " + format(n, 2) : "—";
}
function setStateCard(cardId, pillId, state, title, description, tone) {
  const card = $(cardId);
  const pill = $(pillId);
  if (card) card.dataset.state = tone || "neutral";
  if (pill) pill.textContent = state;
  setText(cardId === "protectionCard" ? "protectionTitle" : cardId === "relayCard" ? "relayTitle" : "scenarioTitle", title);
  setText(cardId === "protectionCard" ? "protectionDescription" : cardId === "relayCard" ? "relayDescription" : "scenarioDescription", description);
}
function renderProtection(data) {
  const cause = Number(data.V19);
  const relayOff = Number(data.V18) === 1;
  let state = "NORMAL", title = "Tensão dentro da condição monitorada", desc = "Nenhuma causa de proteção informada.", tone = "normal";
  if (cause === 1) {
    state = "SOBRETENSÃO"; title = "Proteção por sobretensão"; desc = "O sistema identificou tensão acima do limite."; tone = "danger";
  } else if (cause === 2) {
    state = "SUBTENSÃO"; title = "Proteção por subtensão"; desc = "O sistema identificou tensão abaixo do limite."; tone = "danger";
  }
  if (relayOff && cause === 0) {
    state = "DESLIGADO"; title = "Cargas desconectadas"; desc = "O relé informa que as cargas estão desligadas. A causa pode ser comando manual ou proteção."; tone = "warning";
  }
  setText("protectionPill", state);
  setText("protectionTitle", title);
  setText("protectionDescription", desc);
  if ($("protectionCard")) $("protectionCard").dataset.state = tone;

  setText("relayPill", relayOff ? "DESLIGADO" : "CONECTADO");
  setText("relayTitle", relayOff ? "Cargas desconectadas" : "Cargas conectadas");
  setText("relayDescription", relayOff ? "O dispositivo informa que o relé está em estado desligado." : "O dispositivo informa que o relé está em estado conectado.");
  if ($("relayCard")) $("relayCard").dataset.state = relayOff ? "warning" : "normal";
}
async function refresh() {
  try {
    const response = await fetch("/.netlify/functions/telemetry", {cache:"no-store"});
    if (!response.ok) throw new Error("Não foi possível consultar os dados.");
    const data = await response.json();
    if (!data.ok) throw new Error(data.message || "Dados indisponíveis.");

    setText("voltage", format(data.V0, 1));
    setText("current", format(data.V1, 3));
    setText("power", format(data.V2, 1));
    setText("totalKwh", format(data.V3, 3));
    setText("cost", money(data.V4));
    setText("rate", format(data.V8, 2));
    setText("limit", money(data.V9));
    setText("todayKwh", format(data.V13, 2));
    setText("dailyChange", (Number(data.V14) > 0 ? "+" : "") + format(data.V14, 1) + "%");
    setText("referenceKwh", format(data.V16, 2));

    const pct = Number(data.V14);
    const width = Number.isFinite(pct) ? Math.max(0, Math.min(100, Math.abs(pct))) : 0;
    if ($("comparisonBar")) $("comparisonBar").style.width = width + "%";
    setText("comparisonCaption", Number.isFinite(pct) ? (pct > 0 ? "Consumo acima da referência" : pct < 0 ? "Consumo abaixo da referência" : "Consumo igual à referência") : "Aguardando leitura");

    renderProtection(data);

    setText("previousBill", money(data.V23));
    setText("projectedBill", money(data.V29));
    setText("billingDays", `${format(data.V24,0)} / ${format(data.V25,0)}`);
    setText("billingDaysCaption", "Dias decorridos / dias do ciclo");

    const cost = Number(data.V4), previous = Number(data.V23);
    const ratio = previous > 0 && Number.isFinite(cost) ? cost / previous : 0;
    if ($("billingBar")) $("billingBar").style.width = `${Math.max(0, Math.min(100, ratio * 100))}%`;
    setText("costVsPrevious", previous > 0 ? `${format(ratio * 100, 1)}% da conta anterior` : "Conta anterior não configurada");
    setText("billingCaption", previous > 0
      ? `Custo acumulado de ${money(cost)} em comparação com a conta anterior de ${money(previous)}.`
      : "Configure o valor da conta anterior no Blynk para habilitar esta comparação.");

    $("connectionDot").className = "live-dot online";
    setText("connectionText", "SISTEMA ONLINE");
    setText("statusLabel", "Monitoramento ativo");
    setText("lastUpdated", new Date().toLocaleTimeString("pt-BR"));
    $("disclaimer").textContent = "Atualização automática a cada 5 segundos · Dados fornecidos pelo dispositivo CEGI.";
  } catch (error) {
    $("connectionDot").className = "live-dot offline";
    setText("connectionText", "SEM CONEXÃO");
    setText("statusLabel", "Aguardando conexão com o dispositivo");
    $("disclaimer").textContent = "Não foi possível atualizar os dados. A página tentará novamente automaticamente.";
    console.warn(error);
  }
}
refresh();
setInterval(refresh, REFRESH_MS);
