import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost, onRequestGet } from '../functions/api/extract.js';

const result = { document_type: '請求書', fields: {}, line_items: [], account_suggestion: { category: '消耗品費', reason: '備品' } };
const context = (env = {}, fetch = globalThis.fetch) => ({
  request: new Request('https://demo.example/api/extract', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ image: { mimeType: 'image/png', data: 'AQID' } }) }),
  env: { GOOGLE_API_KEY: 'test-key', ...env },
  data: {},
  waitUntil() {},
  fetch,
});

test('Cloudflare POST は環境変数のモデル名と base64 画像を Gemini に送る', async () => {
  let captured;
  const response = await onRequestPost(context({ GEMINI_MODEL: 'test-model' }, async (url, options) => {
    captured = { url, options, body: JSON.parse(options.body) };
    return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(result) }] } }] });
  }));
  assert.equal(response.status, 200);
  assert.match(captured.url, /models\/test-model:generateContent/);
  assert.deepEqual(captured.body.contents[0].parts[1].inline_data, { mime_type: 'image/png', data: 'AQID' });
});

test('Cloudflare POST はキー未設定時にサンプルでなく設定エラーを返す', async () => {
  const ctx = context();
  ctx.env.GOOGLE_API_KEY = '';
  const response = await onRequestPost(ctx);
  assert.equal(response.status, 503);
});

test('Cloudflare POST は合言葉違いを401で返す', async () => {
  const ctx = context({ DEMO_PASSCODE: 'right' });
  ctx.request = new Request(ctx.request, { headers: { 'content-type': 'application/json', 'x-demo-passcode': 'wrong' } });
  const response = await onRequestPost(ctx);
  assert.equal(response.status, 401);
  assert.equal((await response.json()).error, '合言葉が違います。');
});

test('Cloudflare POST は4MBを超える本文を413で返す', async () => {
  const ctx = context();
  ctx.request = new Request(ctx.request.url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ image: { mimeType: 'image/png', data: 'A'.repeat(5_600_000) } }) });
  const response = await onRequestPost(ctx);
  assert.equal(response.status, 413);
});

test('Cloudflare POST は許可外 origin を403で返す', async () => {
  const ctx = context({ ALLOWED_ORIGIN: 'https://allowed.example' });
  ctx.request = new Request(ctx.request, { headers: { 'content-type': 'application/json', origin: 'https://other.example' } });
  const response = await onRequestPost(ctx);
  assert.equal(response.status, 403);
});

test('Cloudflare GET は405で返す', async () => {
  const response = await onRequestGet({ request: new Request('https://demo.example/api/extract'), env: {} });
  assert.equal(response.status, 405);
});

test('Cloudflare は CF-Connecting-IP ごとの回数制限を適用する', async () => {
  const ctx = context({ GOOGLE_API_KEY: '', RATE_LIMIT_PER_MINUTE: '1' });
  const makeRequest = () => new Request('https://demo.example/api/extract', { method:'POST', headers:{ 'content-type':'application/json', 'CF-Connecting-IP':'cf-limit-test' }, body:JSON.stringify({ image:{ mimeType:'image/png', data:'AQID' } }) });
  ctx.request = makeRequest();
  assert.equal((await onRequestPost(ctx)).status, 503);
  ctx.request = makeRequest();
  assert.equal((await onRequestPost(ctx)).status, 429);
});
