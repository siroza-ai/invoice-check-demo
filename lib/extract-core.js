import samples from '../public/samples/results.json' with { type: 'json' };

const MAX_BYTES = 4 * 1024 * 1024;
const MAX_REQUEST_BYTES = 6 * 1024 * 1024;
const supported = new Set(['image/png', 'image/jpeg', 'image/webp', 'application/pdf']);
const windows = new Map();
const days = new Map();
const fieldNames = ['issuer_name','registration_number','invoice_number','issue_date','due_date','subtotal','tax_10','tax_8','total','bank_info'];
const boxSchema = { type:'ARRAY', items:{ type:'INTEGER' }, minItems:4, maxItems:4, nullable:true };
const fieldSchema = (numeric=false) => ({ type:'OBJECT', properties:{ value:{ type:numeric?'NUMBER':'STRING', nullable:true }, box_2d:boxSchema, unclear:{ type:'BOOLEAN' } }, required:['value','box_2d','unclear'] });
const schema = { type:'OBJECT', properties:{ document_type:{ type:'STRING', enum:['請求書','領収書','その他'] }, fields:{ type:'OBJECT', properties:Object.fromEntries(fieldNames.map(k=>[k,fieldSchema(['subtotal','tax_10','tax_8','total'].includes(k))])), required:fieldNames }, line_items:{ type:'ARRAY', items:{ type:'OBJECT', properties:{ description:{ type:'STRING' }, quantity:{ type:'NUMBER', nullable:true }, unit_price:{ type:'NUMBER', nullable:true }, amount:{ type:'NUMBER', nullable:true }, tax_rate:{ type:'INTEGER', description:'8 または 10' }, box_2d:boxSchema }, required:['description','quantity','unit_price','amount','tax_rate','box_2d'] } }, account_suggestion:{ type:'OBJECT', properties:{ category:{ type:'STRING' }, reason:{ type:'STRING' } }, required:['category','reason'] } }, required:['document_type','fields','line_items','account_suggestion'] };

export function normalizeDate(value) {
  if (typeof value !== 'string') return value;
  const match = value.trim().match(/^(\d{4})\s*[年/.-]\s*(\d{1,2})\s*[月/.-]\s*(\d{1,2})\s*日?$/);
  return match ? `${match[1]}-${match[2].padStart(2,'0')}-${match[3].padStart(2,'0')}` : value;
}

export function normalizeResult(result) {
  for (const key of ['issue_date','due_date']) {
    const field = result?.fields?.[key];
    if (field && field.value != null) field.value = normalizeDate(field.value);
  }
  return result;
}

function byteLengthFromBase64(data) {
  if (typeof data !== 'string') return Infinity;
  const padding = data.endsWith('==') ? 2 : data.endsWith('=') ? 1 : 0;
  return Math.floor(data.length * 3 / 4) - padding;
}

function toBase64(bytes) {
  if (globalThis.Buffer) return globalThis.Buffer.from(bytes).toString('base64');
  let binary = '';
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, Math.min(offset + chunkSize, bytes.length)));
  }
  return btoa(binary);
}

function secretMatches(candidate, expected) {
  const encoder = new TextEncoder();
  const left = encoder.encode(String(candidate));
  const right = encoder.encode(String(expected));
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let i = 0; i < left.length; i++) difference |= left[i] ^ right[i];
  return difference === 0;
}

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), { status, headers:{ 'content-type':'application/json; charset=utf-8', ...headers } });
}

async function readBody(request, contentType) {
  if (supported.has(contentType)) {
    const reader = request.body?.getReader();
    if (!reader) return { image:{ mimeType:contentType, data:'', byteLength:0 } };
    const chunks = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BYTES) { await reader.cancel(); return { tooLarge:true }; }
      chunks.push(value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    return { image:{ mimeType:contentType, data:toBase64(bytes), byteLength:size } };
  }
  const reader = request.body?.getReader();
  if (!reader) return {};
  const chunks = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_REQUEST_BYTES) { await reader.cancel(); return { tooLarge:true }; }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  try { return JSON.parse(new TextDecoder().decode(bytes)); } catch { return { invalid:true }; }
}

export async function handleExtractRequest(request, env = {}, { clientIp, fetchImpl = fetch, now = () => Date.now(), retryDelayMs: retryDelayMsOption } = {}) {
  const headers = request.headers;
  const responseHeaders = {};
  const origin = headers.get('origin');
  if (env.ALLOWED_ORIGIN && origin && origin !== env.ALLOWED_ORIGIN) return json({ error:'この接続元からは利用できません。' }, 403);
  if (env.ALLOWED_ORIGIN && origin === env.ALLOWED_ORIGIN) responseHeaders['Access-Control-Allow-Origin'] = env.ALLOWED_ORIGIN;
  if (request.method !== 'POST') return json({ error:'POSTで送信してください。' }, 405, { Allow:'POST', ...responseHeaders });
  if (env.DEMO_PASSCODE && !secretMatches(headers.get('x-demo-passcode') ?? '', env.DEMO_PASSCODE)) return json({ error:'合言葉が違います。' }, 401, responseHeaders);

  const contentType = (headers.get('x-image-mime-type') ?? headers.get('content-type') ?? '').split(';')[0].trim();
  let body = await readBody(request, contentType);
  if (body.tooLarge) return json({ error:'画像は1枚4MB以下にしてください。' }, 413, responseHeaders);
  if (body.invalid) return json({ error:'送信内容を読み取れませんでした。' }, 400, responseHeaders);
  const ip = String(clientIp ?? headers.get('cf-connecting-ip') ?? headers.get('x-forwarded-for') ?? 'local').split(',')[0].trim();
  const time = now();
  const minute = Math.floor(time / 60000);
  const day = new Date(time).toISOString().slice(0,10);
  for (const [key, value] of windows) if (minute - value.minute > 1) windows.delete(key);
  for (const [key, value] of days) if (day !== value.day) days.delete(key);
  const dailyMax = Number(env.DAILY_LIMIT) || 100;
  const minuteMax = Number(env.RATE_LIMIT_PER_MINUTE) || 3;
  const daily = days.get(ip);
  if ((daily?.count ?? 0) >= dailyMax) return json({ error:'本日の利用上限に達しました。' }, 429, responseHeaders);
  const window = windows.get(ip);
  if (window?.minute === minute && window.count >= minuteMax) return json({ error:'利用が集中しています。1分ほど待ってからお試しください。' }, 429, responseHeaders);
  windows.set(ip, { minute, count:(window?.minute === minute ? window.count : 0) + 1 });
  days.set(ip, { day, count:(daily?.count ?? 0) + 1 });

  const image = body.image;
  if (image && (typeof image.data !== 'string' || (image.byteLength ?? byteLengthFromBase64(image.data)) > MAX_BYTES)) return json({ error:'画像は1枚4MB以下にしてください。' }, 413, responseHeaders);
  if (!image && body.sampleId && samples[body.sampleId]) return json({ mode:'sample', result:samples[body.sampleId] }, 200, responseHeaders);
  if (!image || !supported.has(image.mimeType)) return json({ error:'対応する画像（PNG・JPEG・WEBP・PDF）を選んでください。' }, 400, responseHeaders);
  const fallback = () => {
    if (body.sampleId && samples[body.sampleId]) return json({ mode:'sample', result:samples[body.sampleId] }, 200, responseHeaders);
    return json({ mode:'sample', error:'いまは AI につながらないため、サンプルでお試しください' }, 503, responseHeaders);
  };
  if (!env.GOOGLE_API_KEY) return fallback();
  const model = env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const retryDelayMs = retryDelayMsOption ?? 1000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);
  try {
    const send = () => fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method:'POST', headers:{ 'content-type':'application/json', 'x-goog-api-key':env.GOOGLE_API_KEY }, signal:controller.signal,
      body:JSON.stringify({ contents:[{ parts:[{ text:'請求書・領収書を読み取ってください。書いていない項目は null。推測で埋めない。金額は数値（円・カンマなし）。各項目に value, box_2d（画像上の場所を0〜1000で [ymin,xmin,ymax,xmax]。不明なら null）, unclear（かすれ・手書き・読めない所は true）を設定。PDFのbox_2dは null。line_itemsも同じルールで出力。' }, { inline_data:{ mime_type:image.mimeType, data:image.data } }] }], generationConfig:{ temperature:0, responseMimeType:'application/json', responseSchema:schema } }),
    });
    let response = await send();
    // Gemini が混み合っている（500・503）ときだけ、少し待って最大2回まで送り直す。使い切り（429）は送り直さない。
    for (let retry = 1; retry <= 2 && [500, 503].includes(response.status); retry += 1) {
      await new Promise((resolve) => setTimeout(resolve, retryDelayMs * retry));
      response = await send();
    }
    if (!response.ok) return fallback();
    const payload = await response.json();
    const raw = payload.candidates?.[0]?.content?.parts?.map(part=>part.text ?? '').join('');
    if (!raw) return fallback();
    return json({ mode:'ai', result:normalizeResult(JSON.parse(raw)) }, 200, responseHeaders);
  } catch { return fallback(); } finally { clearTimeout(timer); }
}

export function createExtractHandler({ env = {}, fetchImpl = fetch, now = () => Date.now(), retryDelayMs } = {}) {
  return async function extractHandler(req, res) {
    const headers = new Headers();
    for (const [key, value] of Object.entries(req.headers ?? {})) if (value != null) headers.set(key, Array.isArray(value) ? value.join(',') : String(value));
    let body = req.body;
    const contentType = headers.get('content-type') ?? '';
    if (body && typeof body === 'object' && !(body instanceof Uint8Array) && !globalThis.Buffer?.isBuffer(body)) {
      body = JSON.stringify(body);
      if (!headers.has('content-type')) headers.set('content-type','application/json');
    }
    const request = new Request('http://localhost/api/extract', { method:req.method || 'POST', headers, ...(body == null ? {} : { body }) });
    const response = await handleExtractRequest(request, env, { clientIp:req.socket?.remoteAddress, fetchImpl, now, retryDelayMs });
    res.statusCode = response.status;
    response.headers.forEach((value,key)=>res.setHeader?.(key,value));
    const data = await response.json();
    if (typeof res.json === 'function') return res.json(data);
    res.end?.(JSON.stringify(data));
    return res;
  };
}

export default createExtractHandler();
