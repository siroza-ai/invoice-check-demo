import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [css, app] = await Promise.all([
  readFile(new URL('../public/style.css', import.meta.url), 'utf8'),
  readFile(new URL('../public/app.js', import.meta.url), 'utf8'),
]);

test('hidden属性がdisplay指定より優先され、選択後に空状態を隠せる', () => {
  assert.match(css, /\[hidden\]\s*\{\s*display\s*:\s*none\s*!important\s*;?\s*\}/);
});

test('サンプル名と説明を2行で左寄せに表示する', () => {
  assert.match(css, /\.sample-actions\s+\.button\s+span\s*,\s*\.sample-actions\s+\.button\s+small\s*\{[^}]*display\s*:\s*block[^}]*\}/);
  assert.match(css, /\.sample-actions\s+\.button\s*\{[^}]*text-align\s*:\s*left[^}]*\}/);
});

test('合言葉入力をラベル・入力・保存ボタンの縦並びにする', () => {
  assert.match(css, /\.passcode-row\s*\{[^}]*display\s*:\s*grid[^}]*grid-template-columns\s*:\s*1fr[^}]*\}/);
  assert.match(css, /\.passcode-row\s+input\s*\{[^}]*height\s*:\s*44px[^}]*\}/);
  assert.match(css, /\.passcode-row\s+\.button\s*\{[^}]*width\s*:\s*100%[^}]*\}/);
});

test('明細の数量・単価・金額のラベルを入力と一緒に描画する', () => {
  assert.match(app, /box\.append\(qty\.parentElement,price\.parentElement,amount\.parentElement,rate\)/);
  assert.match(app, /lab\.htmlFor=id/);
  assert.match(app, /el\.id=id/);
});

test('選択した元画像を読み取り前にプレビューへ設定し、長辺2000px超はJPEGに縮小する', () => {
  assert.match(app, /const previewUrl=URL\.createObjectURL\(file\);const idoc=addDoc\([^;]*previewUrl/s);
  assert.match(app, /async function resizeImage\(file\)/);
  assert.match(app, /longest<=2000/);
  assert.match(app, /canvas\.toBlob\(blob=>blob\?resolve\(blob\):reject\(new Error\('画像を縮小できませんでした。'\)\),'image\/jpeg',0\.85\)/);
});

test('読み取り失敗は通常の確認結果を出さず、エラー案内だけを表示する', () => {
  assert.match(app, /error:doc\.mode==='error'/);
  assert.match(app, /if\(doc\.mode==='error'\)\{const n=\$\('#ai-notice'\)[\s\S]*renderList\(\);return\}/);
  assert.match(app, /getExportableDocuments\(state\.docs\)/);
});
