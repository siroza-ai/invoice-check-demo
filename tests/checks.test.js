import test from 'node:test';
import assert from 'node:assert/strict';
import { runChecks } from '../public/checks.js';

const base = {document_type:'請求書',fields:{issuer_name:{value:'サンプル社'},registration_number:{value:'T0000000000001'},invoice_number:{value:'A-1'},issue_date:{value:'2026-12-01'},due_date:{value:'2026-12-31'},subtotal:{value:1000},tax_10:{value:100},tax_8:{value:0},total:{value:1100}},line_items:[{description:'品目',quantity:1,unit_price:1000,amount:1000,tax_rate:10}]};
test('基本値はすべて検算に合格する',()=>assert.equal(runChecks(base).filter(x=>x.level==='error').length,0));
test('明細合計と小計の不一致を検出する',()=>assert.ok(runChecks({...base,fields:{...base.fields,subtotal:{value:900}}}).some(x=>x.id==='subtotal-match'&&x.level==='error')));
test('数量×単価の不一致を検出する',()=>assert.ok(runChecks({...base,line_items:[{...base.line_items[0],amount:999}]}).some(x=>x.id==='line-math'&&x.level==='error')));
test('税額の1円差は許容し2円差は検出する',()=>{assert.notEqual(runChecks({...base,fields:{...base.fields,tax_10:{value:99}}}).find(x=>x.id==='tax-10').level,'error');assert.equal(runChecks({...base,fields:{...base.fields,tax_10:{value:98}}}).find(x=>x.id==='tax-10').level,'error')});
test('合計の不一致を検出する',()=>assert.ok(runChecks({...base,fields:{...base.fields,total:{value:1200}}}).some(x=>x.id==='total-match'&&x.level==='error')));
test('登録番号の形式と欠落を警告する',()=>{assert.ok(runChecks({...base,fields:{...base.fields,registration_number:{value:'T123'}}}).some(x=>x.id==='registration-number'));assert.ok(runChecks({...base,fields:{...base.fields,registration_number:{value:null}}}).some(x=>x.id==='registration-missing'))});
test('不正日付と期限逆転を検出する',()=>{assert.ok(runChecks({...base,fields:{...base.fields,issue_date:{value:'2026-02-30'}}}).some(x=>x.id==='date-invalid'));assert.ok(runChecks({...base,fields:{...base.fields,due_date:{value:'2026-11-01'}}}).some(x=>x.id==='due-before-issue'))});
test('重複候補と不明瞭項目を警告する',()=>{const dup={...base,fields:{...base.fields,issuer_name:{value:'サンプル社'}}};assert.ok(runChecks(dup,[base]).some(x=>x.id==='duplicate'));assert.ok(runChecks({...base,fields:{...base.fields,total:{value:1100,unclear:true}}}).some(x=>x.id==='unclear'))});

import { runChecks as rc2 } from '../public/checks.js';
import t3 from 'node:test';
import a3 from 'node:assert/strict';
t3('8%の消費税が空欄でも、合計のまちがいを見つける', () => {
  const f = (v) => ({ value: v, box_2d: null, unclear: false });
  const r = { fields: { issuer_name: f('A'), registration_number: f('T0000000000001'), invoice_number: f('1'), issue_date: f('2026-12-01'), due_date: f('2026-12-31'), subtotal: f(10000), tax_10: f(1000), tax_8: f(null), total: f(12000), bank_info: f(null) }, line_items: [{ description: 'x', quantity: 1, unit_price: 10000, amount: 10000, tax_rate: 10 }] };
  a3.ok(rc2(r).some((c) => c.id === 'total-match' && c.level === 'error'));
});
