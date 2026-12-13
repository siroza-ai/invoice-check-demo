import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

export const samples = ['sample1', 'sample2', 'sample3'];

function attrs(tag) {
  return Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
}

function widthOf(text, size) {
  return [...text].reduce((sum, char) => sum + (/^[\x00-\xff]$/.test(char) ? size * 0.62 : size), 0);
}

function targetIndex(raw, target) {
  let at = raw.indexOf(target);
  const numeric = /^\d[\d,]*円$/.test(target);
  while (at >= 0 && numeric) {
    const before = raw[at - 1] ?? '';
    const after = raw[at + target.length] ?? '';
    if (!/[\d,]/.test(before) && !/[\d,]/.test(after)) break;
    at = raw.indexOf(target, at + 1);
  }
  return at;
}

function textContent(inner) {
  return inner.replace(/<[^>]+>/g, '').replaceAll('&amp;', '&');
}

export function textBounds(svg, target) {
  for (const match of svg.matchAll(/<text\b([^>]*)>([\s\S]*?)<\/text>/g)) {
    const a = attrs(match[1]);
    const inner = match[2];
    const raw = textContent(inner);
    const at = targetIndex(raw, String(target));
    if (at < 0) continue;
    const size = Number(a['font-size'] ?? 16);
    const before = raw.slice(0, at), after = raw.slice(at + String(target).length);
    const targetSpan = [...inner.matchAll(/<tspan\b([^>]*)>([\s\S]*?)<\/tspan>/g)]
      .find((span) => textContent(span[2]) === String(target) && Number(attrs(span[1]).textLength) > 0);
    const targetWidth = targetSpan ? Number(attrs(targetSpan[1]).textLength) : widthOf(String(target), size);
    const totalWidth = widthOf(before, size) + targetWidth + widthOf(after, size);
    let x = Number(a.x) + widthOf(before, size);
    if (a['text-anchor'] === 'middle') x -= totalWidth / 2;
    if (a['text-anchor'] === 'end') x -= totalWidth;
    const margin = size * .25;
    return {
      x: x - margin,
      y: Number(a.y) - size * .8 - margin,
      width: targetWidth + margin * 2,
      height: size + margin * 2,
      textLength: targetSpan ? targetWidth : null,
    };
  }
  return null;
}

export function renderedValue(key, value) {
  if (key === 'issue_date' || key === 'due_date') {
    const [year, month, day] = String(value).split('-');
    return `${year}年${Number(month)}月${Number(day)}日`;
  }
  if (key === 'subtotal' || key === 'tax_10' || key === 'tax_8' || key === 'total') return `${Number(value).toLocaleString('en-US')}円`;
  return String(value);
}

function addTextLength(svg, target) {
  return svg.replace(/<text\b([^>]*)>([\s\S]*?)<\/text>/g, (element, tagAttrs, inner) => {
    const raw = textContent(inner);
    const at = targetIndex(raw, target);
    if (at < 0) return element;
    const currentSpan = [...inner.matchAll(/<tspan\b([^>]*)>([\s\S]*?)<\/tspan>/g)]
      .find((span) => textContent(span[2]) === target && Number(attrs(span[1]).textLength) > 0);
    if (currentSpan) return element;
    const size = Number(attrs(tagAttrs)['font-size'] ?? 16);
    const length = widthOf(target, size);
    const before = raw.slice(0, at);
    const after = raw.slice(at + target.length);
    const escaped = target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const replaced = inner.replace(new RegExp(escaped), `<tspan textLength="${length.toFixed(2)}" lengthAdjust="spacingAndGlyphs">${target}</tspan>`);
    return `<text${tagAttrs}>${replaced}</text>`;
  });
}

function toBox(bounds, viewBox) {
  if (!bounds) return null;
  const start = (value, extent) => Math.max(0, Math.min(1000, Math.floor(value / extent * 1000)));
  const end = (value, extent) => Math.max(0, Math.min(1000, Math.ceil(value / extent * 1000)));
  return [start(bounds.y, viewBox.height), start(bounds.x, viewBox.width), end(bounds.y + bounds.height, viewBox.height), end(bounds.x + bounds.width, viewBox.width)];
}

export async function generate() {
  const resultsPath = new URL('../public/samples/results.json', import.meta.url);
  const results = JSON.parse(await readFile(resultsPath, 'utf8'));
  for (const id of samples) {
    const svgPath = new URL(`../public/samples/${id}.svg`, import.meta.url);
    let svg = await readFile(svgPath, 'utf8');
    const viewBoxMatch = svg.match(/\bviewBox="[\d.\-]+ [\d.\-]+ ([\d.]+) ([\d.]+)"/);
    if (!viewBoxMatch) throw new Error(`${id}.svg に viewBox がありません`);
    const viewBox = { width: Number(viewBoxMatch[1]), height: Number(viewBoxMatch[2]) };
    const result = results[id];
    for (const [key, field] of Object.entries(result.fields)) {
      if (field.value == null) { field.box_2d = null; continue; }
      const target = renderedValue(key, field.value);
      svg = addTextLength(svg, target);
      field.box_2d = toBox(textBounds(svg, target), viewBox);
    }
    for (const item of result.line_items) {
      svg = addTextLength(svg, item.description);
      item.box_2d = toBox(textBounds(svg, item.description), viewBox);
    }
    await writeFile(svgPath, svg);
  }
  await writeFile(resultsPath, `${JSON.stringify(results, null, 2)}\n`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await generate();
