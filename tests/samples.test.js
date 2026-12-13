import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runChecks } from '../public/checks.js';
const samples=JSON.parse(await readFile(new URL('../public/samples/results.json',import.meta.url),'utf8'));
test('3つのサンプルは意図した検算結果になる',()=>{for(const id of ['sample1','sample2'])assert.equal(runChecks(samples[id]).filter(x=>x.level==='error').length,0,`${id} errors`);assert.ok(runChecks(samples.sample3).some(x=>x.level==='error'));assert.ok(runChecks(samples.sample3).some(x=>x.id==='registration-number'));assert.ok(runChecks(samples.sample3).some(x=>x.id==='due-before-issue'))});
