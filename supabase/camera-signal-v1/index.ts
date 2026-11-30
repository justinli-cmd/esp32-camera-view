// Supabase Edge Function: camera-signal-v1
// GET: authenticated browser reads the latest cellular signal.
// GET ?role=device&csq=N&registered=0|1: device submits lightweight telemetry over HTTP GET.
// POST JSON: supported alternative for device telemetry.
// Deploy with Verify JWT OFF, because these clients use their own header tokens.
// Required function secrets:
// CAMERA_SIGNAL_VIEW_TOKEN  = value entered into the camera V5 viewer
// CAMERA_SIGNAL_DEVICE_TOKEN = device's X-Device-Token (must match firmware)
// SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY are available to hosted Edge Functions.
// Never put the service-role key or device token in HTML.
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "content-type, x-view-token, x-device-token",
  "Cache-Control": "no-store",
  "Content-Type": "application/json; charset=utf-8",
};
function respond(obj: unknown, code=200): Response {
  return new Response(JSON.stringify(obj), {status:code,headers:CORS});
}
function equalFixed(a: string | null, b: string | undefined): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i=0;i<a.length;i++) diff |= a.charCodeAt(i)^b.charCodeAt(i);
  return diff===0;
}
Deno.serve(async (request: Request) => {
  if(request.method === "OPTIONS") return new Response(null,{status:204,headers:CORS});
  if(!["GET","POST"].includes(request.method)) return respond({ok:false,error:"method_not_allowed"},405);
  const view = Deno.env.get("CAMERA_SIGNAL_VIEW_TOKEN");
  const device = Deno.env.get("CAMERA_SIGNAL_DEVICE_TOKEN");
  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!view || !device || !url || !serviceKey) return respond({ok:false,error:"server_not_configured"},503);
  const parsedUrl = new URL(request.url);
  const deviceGet = request.method === "GET" && parsedUrl.searchParams.get("role") === "device";
  const writing = request.method === "POST" || deviceGet;
  if(!writing && !equalFixed(request.headers.get("x-view-token"),view))
    return respond({ok:false,error:"unauthorized"},401);
  if(writing && !equalFixed(request.headers.get("x-device-token"),device))
    return respond({ok:false,error:"unauthorized"},401);

  const headers = {apikey:serviceKey,Authorization:`Bearer ${serviceKey}`,"Content-Type":"application/json"};
  const endpoint = `${url}/rest/v1/camera_signal_status`;
  try {
    if(!writing) {
      const response = await fetch(
        endpoint+"?device_id=eq.camera-2&select=csq,registered,measured_at&limit=1",
        {headers:{...headers,Accept:"application/json"},cache:"no-store"}
      );
      if(!response.ok) return respond({ok:false,error:"storage_read_failed"},502);
      const rows = await response.json();
      return respond({ok:true,signal:rows[0]??null});
    }
    const body = deviceGet
      ? {
          csq: Number(parsedUrl.searchParams.get("csq")),
          registered: parsedUrl.searchParams.get("registered") === "1"
        }
      : await request.json().catch(()=>null);
    // Missing registration must fail rather than silently reporting false.
    if(deviceGet && !["0","1"].includes(parsedUrl.searchParams.get("registered") ?? ""))
      return respond({ok:false,error:"invalid_signal"},400);
    if(deviceGet && !/^(?:[0-9]|[12][0-9]|3[01]|99)$/.test(parsedUrl.searchParams.get("csq") ?? ""))
      return respond({ok:false,error:"invalid_signal"},400);
    const csq = body?.csq;
    const registered = body?.registered;
    if(!Number.isInteger(csq) || (csq!==99 && (csq<0 || csq>31)) || typeof registered!=="boolean")
      return respond({ok:false,error:"invalid_signal"},400);
    const response = await fetch(endpoint+"?on_conflict=device_id",{
      method:"POST",
      headers:{...headers,Prefer:"resolution=merge-duplicates,return=minimal"},
      body:JSON.stringify({device_id:"camera-2",csq,registered,measured_at:new Date().toISOString()})
    });
    if(!response.ok) return respond({ok:false,error:"storage_write_failed"},502);
    return respond({ok:true,status:"signal_updated"});
  } catch (_) {
    return respond({ok:false,error:"request_failed"},502);
  }
});
