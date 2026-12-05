// Read-only bridge: Netlify reads current telemetry from Blynk. No DEMO selector or admin controls are exposed.
const REQUIRED_PINS = ["V0","V1","V2","V3","V4","V8","V9","V13","V14","V16","V18","V19"];
const OPTIONAL_PINS = ["V23","V24","V25","V29"];

exports.handler = async function () {
  const token = process.env.BLYNK_AUTH_TOKEN;
  const region = process.env.BLYNK_BASE_URL || "https://blynk.cloud";
  if (!token) return { statusCode:503, headers:cors(), body:JSON.stringify({ok:false,message:"A integração ainda não foi configurada."}) };
  try {
    const readPin = async (pin) => {
      const url = `${region}/external/api/get?token=${encodeURIComponent(token)}&${pin}`;
      const response = await fetch(url,{headers:{Accept:"text/plain"}});
      if (!response.ok) throw new Error(`Blynk respondeu ${response.status} para ${pin}`);
      const raw = (await response.text()).trim();
      const value = Number(raw.replace(/^['"]|['"]$/g,""));
      if (!Number.isFinite(value)) throw new Error(`Valor inválido recebido em ${pin}`);
      return [pin,value];
    };

    // Required pins must be available. Optional billing pins may not have
    // values configured yet; in that case return null and keep telemetry online.
    const requiredValues = await Promise.all(REQUIRED_PINS.map(readPin));
    const optionalValues = await Promise.all(OPTIONAL_PINS.map(async (pin) => {
      try { return await readPin(pin); }
      catch (_) { return [pin,null]; }
    }));

    return {statusCode:200,headers:{...cors(),"Cache-Control":"no-store"},body:JSON.stringify({ok:true,updatedAt:new Date().toISOString(),...Object.fromEntries([...requiredValues,...optionalValues])})};
  } catch (error) {
    return {statusCode:502,headers:cors(),body:JSON.stringify({ok:false,message:"Não foi possível obter os dados do Blynk."})};
  }
};
function cors(){return {"Content-Type":"application/json","Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"Content-Type"};}
