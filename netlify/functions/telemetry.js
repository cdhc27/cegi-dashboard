// Ponte somente de leitura: Netlify consulta os valores atuais do Blynk.
// Controles administrativos e o seletor DEMO permanecem exclusivamente no Blynk.
const REQUIRED_NUMERIC_PINS = [
  'V0', 'V1', 'V2', 'V3', 'V4', 'V8', 'V9', 'V13', 'V14', 'V16', 'V18', 'V19'
];
const OPTIONAL_NUMERIC_PINS = ['V23', 'V24', 'V25', 'V29'];
const OPTIONAL_TEXT_PINS = ['V27', 'V28'];

exports.handler = async function handler() {
  const token = process.env.BLYNK_AUTH_TOKEN;
  const baseUrl = (process.env.BLYNK_BASE_URL || 'https://blynk.cloud').replace(/\/$/, '');

  if (!token) {
    return response(503, {
      ok: false,
      message: 'A integração ainda não foi configurada.'
    });
  }

  try {
    const requiredEntries = await Promise.all(REQUIRED_NUMERIC_PINS.map(readNumericPin));
    const optionalNumericEntries = await Promise.all(
      OPTIONAL_NUMERIC_PINS.map(async (pin) => {
        try {
          return await readNumericPin(pin);
        } catch (error) {
          return [pin, null];
        }
      })
    );
    const optionalTextEntries = await Promise.all(
      OPTIONAL_TEXT_PINS.map(async (pin) => {
        try {
          return await readTextPin(pin);
        } catch (error) {
          return [pin, null];
        }
      })
    );

    const values = Object.fromEntries([
      ...requiredEntries,
      ...optionalNumericEntries,
      ...optionalTextEntries
    ]);

    return response(200, {
      ok: true,
      updatedAt: new Date().toISOString(),
      ...values
    }, { 'Cache-Control': 'no-store, max-age=0' });
  } catch (error) {
    // O detalhe fica nos logs do Netlify; a resposta pública não expõe credenciais.
    console.error('Falha na leitura obrigatória do Blynk:', error?.message || error);
    return response(502, {
      ok: false,
      message: 'Não foi possível obter os dados do Blynk.'
    });
  }

  async function fetchPin(pin) {
    const url = `${baseUrl}/external/api/get?token=${encodeURIComponent(token)}&${pin}`;
    const result = await fetch(url, { headers: { Accept: 'text/plain' } });
    const raw = (await result.text()).trim();
    if (!result.ok || isApiError(raw)) {
      throw new Error(`Blynk respondeu ${result.status} para ${pin}: ${raw.slice(0, 160)}`);
    }
    return unwrap(raw);
  }

  async function readNumericPin(pin) {
    const raw = await fetchPin(pin);
    if (raw === '') throw new Error(`O datastream ${pin} não possui valor.`);
    const value = Number(raw);
    if (!Number.isFinite(value)) throw new Error(`Valor numérico inválido em ${pin}.`);
    return [pin, value];
  }

  async function readTextPin(pin) {
    const value = await fetchPin(pin);
    if (!value) throw new Error(`O datastream ${pin} não possui valor.`);
    return [pin, value];
  }
};

function unwrap(value) {
  const raw = String(value ?? '').trim();
  if (raw.length >= 2 && ((raw.startsWith('"') && raw.endsWith('"')) || (raw.startsWith("'") && raw.endsWith("'")))) {
    return raw.slice(1, -1).trim();
  }
  return raw;
}

function isApiError(value) {
  const raw = String(value || '').trim();
  if (!raw.startsWith('{')) return false;
  try {
    const parsed = JSON.parse(raw);
    return Boolean(parsed?.error || parsed?.message);
  } catch (_) {
    return false;
  }
}

function response(statusCode, payload, extraHeaders = {}) {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, max-age=0',
      ...extraHeaders
    },
    body: JSON.stringify(payload)
  };
}
