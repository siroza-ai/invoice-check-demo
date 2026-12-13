import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { samples, textBounds, renderedValue } from '../scripts/generate-sample-results.js';
import { boxToStyle } from '../public/box-geometry.js';

const results = JSON.parse(await readFile(new URL('../public/samples/results.json', import.meta.url), 'utf8'));

test('各サンプルの枠が textLength で固定した対象文字列全体を覆う', async () => {
  for (const id of samples) {
    const svg = await readFile(new URL(`../public/samples/${id}.svg`, import.meta.url), 'utf8');
    const result = results[id];
    for (const [key, field] of Object.entries(result.fields)) {
      if (field.value == null) { assert.equal(field.box_2d, null, `${id}.${key}`); continue; }
      const target = renderedValue(key, field.value);
      const bounds = textBounds(svg, target);
      if (!bounds) { assert.equal(field.box_2d, null, `${id}.${key}: 表示されていない値に枠がない`); continue; }
      assert.ok(bounds.textLength, `${id}.${key}: textLength が設定されている`);
      assert.ok(field.box_2d, `${id}.${key}: 値に枠がある`);
      const [ymin, xmin, ymax, xmax] = field.box_2d;
      const left = xmin * 595 / 1000, right = xmax * 595 / 1000;
      assert.ok(left <= bounds.x, `${id}.${key}: box left ${left} exceeds text left ${bounds.x}`);
      assert.ok(right >= bounds.x + bounds.width, `${id}.${key}: box right ${right} is before text right ${bounds.x + bounds.width}`);
      assert.ok(ymin * .842 <= bounds.y && ymax * .842 >= bounds.y + bounds.height, `${id}.${key}: box does not cover text vertically`);
    }
    for (const item of result.line_items) {
      const bounds = textBounds(svg, item.description);
      assert.ok(bounds, `${id} line item SVG text`);
      assert.ok(bounds.textLength, `${id} line item textLength`);
      const [ymin, xmin, ymax, xmax] = item.box_2d;
      assert.ok(xmin * .595 <= bounds.x && xmax * .595 >= bounds.x + bounds.width);
      assert.ok(ymin * .842 <= bounds.y && ymax * .842 >= bounds.y + bounds.height);
    }
  }
});

test('box_2d の [ymin,xmin,ymax,xmax] を画面の top,left,width,height に変換する', () => {
  assert.deepEqual(boxToStyle([100, 200, 300, 600]), { left: '20%', top: '10%', width: '40%', height: '20%' });
});

test('同じサンプル内の値の読み取り枠が互いに重ならない', () => {
  for (const id of samples) {
    const entries = [
      ...Object.entries(results[id].fields).map(([key, field]) => [`fields.${key}`, field.box_2d]),
      ...results[id].line_items.map((item, index) => [`line_items.${index}`, item.box_2d]),
    ].filter(([, box]) => Array.isArray(box));
    for (let i = 0; i < entries.length; i += 1) {
      const [aName, a] = entries[i];
      for (let j = i + 1; j < entries.length; j += 1) {
        const [bName, b] = entries[j];
        const overlap = a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
        assert.equal(overlap, false, `${id}: ${aName} and ${bName} overlap`);
      }
    }
  }
});

test('サンプル2の消費税は10%と8%を別行に表示し、同じ金額列に揃える', async () => {
  const svg = await readFile(new URL('../public/samples/sample2.svg', import.meta.url), 'utf8');
  const tax10 = textBounds(svg, '500円');
  const tax8 = textBounds(svg, '80円');
  assert.match(svg, /消費税 10%/);
  assert.match(svg, /消費税 8%/);
  assert.ok(tax10 && tax8);
  assert.ok(tax8.y > tax10.y, '8%の税額が10%の税額より下の行にある');
  assert.ok(Math.abs(tax10.x - tax8.x) < 1, '金額の左端が揃っている');
});
