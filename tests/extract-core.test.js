import test from 'node:test';
import assert from 'node:assert/strict';
import { createExtractHandler } from '../lib/extract-core.js';
const result={document_type:'請求書',fields:{},line_items:[],account_suggestion:{category:'消耗品費',reason:'備品購入'}};
const req=(body={},headers={})=>({method:'POST',headers:{'content-type':'application/json',...headers},body});
const response=()=>({statusCode:0,headers:{},setHeader(k,v){this.headers[k]=v},status(n){this.statusCode=n;return this},json(v){this.data=v;return this}});
test('Gemini の JSON 応答を返す',async()=>{const h=createExtractHandler({env:{GOOGLE_API_KEY:'key',GEMINI_MODEL:'model'},fetchImpl:async()=>({ok:true,json:async()=>({candidates:[{content:{parts:[{text:JSON.stringify(result)}]}}]})})});const res=response();await h(req({image:{mimeType:'image/png',data:'AA=='}}),res);assert.equal(res.statusCode,200);assert.deepEqual(res.data.result,result)});
test('AI エラー時はサンプルモードを返す',async()=>{const h=createExtractHandler({env:{GOOGLE_API_KEY:'key'},fetchImpl:async()=>{throw Error('offline')}});const res=response();await h(req({sampleId:'sample1'}),res);assert.equal(res.data.mode,'sample');assert.equal(res.statusCode,200)});
test('503 のあと200なら3回目で AI 応答を返す',async()=>{let calls=0;const h=createExtractHandler({env:{GOOGLE_API_KEY:'key'},retryDelayMs:0,fetchImpl:async()=>{calls+=1;return calls<3?{ok:false,status:503}:{ok:true,json:async()=>({candidates:[{content:{parts:[{text:JSON.stringify(result)}]}}]})}}});const res=response();await h(req({image:{mimeType:'image/png',data:'AA=='}},{'x-forwarded-for':'retry-success'}),res);assert.equal(res.data.mode,'ai');assert.equal(calls,3)});
test('503 が続くと3回送信後にサンプルまたは503へ fallback する',async()=>{let calls=0;const h=createExtractHandler({env:{GOOGLE_API_KEY:'key'},retryDelayMs:0,fetchImpl:async()=>{calls+=1;return {ok:false,status:503}}});const sampleRes=response();await h(req({image:{mimeType:'image/png',data:'AA=='},sampleId:'sample1'},{'x-forwarded-for':'retry-sample'}),sampleRes);assert.equal(sampleRes.data.mode,'sample');assert.equal(calls,3);calls=0;const noSampleRes=response();await h(req({image:{mimeType:'image/png',data:'AA=='}},{'x-forwarded-for':'retry-no-sample'}),noSampleRes);assert.equal(noSampleRes.statusCode,503);assert.equal(noSampleRes.data.mode,'sample');assert.equal(calls,3)});
test('429 は送り直さず fallback する',async()=>{let calls=0;const h=createExtractHandler({env:{GOOGLE_API_KEY:'key'},retryDelayMs:0,fetchImpl:async()=>{calls+=1;return {ok:false,status:429}}});const res=response();await h(req({image:{mimeType:'image/png',data:'AA=='},sampleId:'sample1'},{'x-forwarded-for':'retry-429'}),res);assert.equal(res.data.mode,'sample');assert.equal(calls,1)});
test('500 も送り直す',async()=>{let calls=0;const h=createExtractHandler({env:{GOOGLE_API_KEY:'key'},retryDelayMs:0,fetchImpl:async()=>{calls+=1;return calls===1?{ok:false,status:500}:{ok:true,json:async()=>({candidates:[{content:{parts:[{text:JSON.stringify(result)}]}}]})}}});const res=response();await h(req({image:{mimeType:'image/png',data:'AA=='}},{'x-forwarded-for':'retry-500'}),res);assert.equal(res.data.mode,'ai');assert.equal(calls,2)});
test('4MB 超は413',async()=>{const h=createExtractHandler({env:{}});const res=response();await h(req({image:{mimeType:'image/png',data:'A'.repeat(Math.ceil(4*1024*1024*4/3)+8)}}),res);assert.equal(res.statusCode,413)});
test('合言葉違いは401',async()=>{const h=createExtractHandler({env:{DEMO_PASSCODE:'right'}});const res=response();await h(req({sampleId:'sample1'},{'x-demo-passcode':'wrong'}),res);assert.equal(res.statusCode,401)});
test('分あたり上限超過は429',async()=>{const h=createExtractHandler({env:{RATE_LIMIT_PER_MINUTE:'1'}});const r1=response();await h(req({sampleId:'sample1'},{'x-forwarded-for':'test-ip'}),r1);const r2=response();await h(req({sampleId:'sample1'},{'x-forwarded-for':'test-ip'}),r2);assert.equal(r2.statusCode,429)});

test('1日あたり上限超過は429',async()=>{const h=createExtractHandler({env:{DAILY_LIMIT:'1'},now:()=>Date.UTC(2026,11,9)});const r1=response();await h(req({sampleId:'sample1'},{'x-forwarded-for':'daily-test'}),r1);const r2=response();await h(req({sampleId:'sample1'},{'x-forwarded-for':'daily-test'}),r2);assert.equal(r2.statusCode,429)});

test('4MB以下のバイナリー画像を inline_data として送る',async()=>{let sent;const h=createExtractHandler({env:{GOOGLE_API_KEY:'key'},fetchImpl:async(url,options)=>{sent=JSON.parse(options.body).contents[0].parts[1].inline_data;return {ok:true,json:async()=>({candidates:[{content:{parts:[{text:JSON.stringify(result)}]}}]})}}});const res=response();await h({method:'POST',headers:{'content-type':'image/png','x-image-mime-type':'image/png','x-forwarded-for':'binary-test'},body:Buffer.from([1,2,3])},res);assert.equal(res.statusCode,200);assert.equal(sent.mime_type,'image/png');assert.equal(Buffer.from(sent.data,'base64').length,3)});

import { normalizeDate } from '../lib/extract-core.js';
import assert2 from 'node:assert/strict';
import test2 from 'node:test';
test2('日付を YYYY-MM-DD にそろえる', () => {
  assert2.equal(normalizeDate('2026年12月5日'), '2026-12-05');
  assert2.equal(normalizeDate('2026/1/31'), '2026-01-31');
  assert2.equal(normalizeDate('2026-12-05'), '2026-12-05');
  assert2.equal(normalizeDate('不明'), '不明');
});
