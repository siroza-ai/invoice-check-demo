import { handleExtractRequest } from '../../lib/extract-core.js';

export async function onRequestPost(context) {
  return handleExtractRequest(context.request, context.env, {
    clientIp: context.request.headers.get('CF-Connecting-IP') || 'unknown',
    fetchImpl: context.fetch ?? fetch,
  });
}

export async function onRequestOptions(context) {
  const origin = context.request.headers.get('origin');
  const headers = { 'Access-Control-Allow-Methods':'POST, OPTIONS', 'Access-Control-Allow-Headers':'content-type, x-image-mime-type, x-demo-passcode', 'Access-Control-Max-Age':'86400' };
  if (context.env.ALLOWED_ORIGIN && origin && origin !== context.env.ALLOWED_ORIGIN) {
    return new Response(JSON.stringify({ error:'この接続元からは利用できません。' }), { status:403, headers:{ ...headers, 'content-type':'application/json; charset=utf-8' } });
  }
  if (context.env.ALLOWED_ORIGIN && origin === context.env.ALLOWED_ORIGIN) headers['Access-Control-Allow-Origin'] = context.env.ALLOWED_ORIGIN;
  return new Response(null, { status:204, headers });
}

export async function onRequest(context) {
  if (context.request.method === 'POST') return onRequestPost(context);
  if (context.request.method === 'OPTIONS') return onRequestOptions(context);
  return new Response(JSON.stringify({ error:'POSTで送信してください。' }), { status:405, headers:{ 'content-type':'application/json; charset=utf-8', Allow:'POST, OPTIONS' } });
}

export const onRequestGet = onRequest;
