const valueOf = (fields, key) => fields?.[key]?.value;
const num = value => value === null || value === undefined || value === '' ? null : Number(value);
const dateValid = value => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === value;
};
export function runChecks(document, previousDocuments = []) {
  const fields = document?.fields ?? {};
  const items = Array.isArray(document?.line_items) ? document.line_items : [];
  const checks = [];
  const add = (id, level, message, keys = []) => checks.push({ id, level, message, fields: keys });
  const subtotal = num(valueOf(fields, 'subtotal'));
  const total = num(valueOf(fields, 'total'));
  const tax10 = num(valueOf(fields, 'tax_10'));
  const tax8 = num(valueOf(fields, 'tax_8'));
  const itemSum = items.reduce((sum, item) => sum + (num(item.amount) ?? 0), 0);
  if (subtotal !== null && items.length) add('subtotal-match', itemSum === subtotal ? 'ok' : 'error', itemSum === subtotal ? '明細の合計は小計と合っています。' : `明細合計 ${itemSum} 円と小計 ${subtotal} 円が一致しません。`, ['subtotal']);
  items.forEach((item, i) => {
    const q = num(item.quantity), price = num(item.unit_price), amount = num(item.amount);
    if (q !== null && price !== null && amount !== null) {
      const ok = q * price === amount;
      add('line-math', ok ? 'ok' : 'error', ok ? `明細「${item.description ?? ''}」の数量と単価は金額に合っています。` : `明細「${item.description ?? ''}」の数量×単価が金額と一致しません。`, ['line_items']);
    }
  });
  for (const rate of [10, 8]) {
    const base = items.filter(x => Number(x.tax_rate) === rate).reduce((sum, x) => sum + (num(x.amount) ?? 0), 0);
    const tax = num(valueOf(fields, `tax_${rate}`));
    if (tax !== null && items.some(x => Number(x.tax_rate) === rate)) {
      const expected = Math.round(base * rate / 100), ok = Math.abs(expected - tax) <= 1;
      add(`tax-${rate}`, ok ? 'ok' : 'error', ok ? `${rate}%の消費税は合っています。` : `${rate}%対象額から計算した消費税 ${expected} 円と読み取り値 ${tax} 円が一致しません。`, [`tax_${rate}`, 'line_items']);
    }
  }
  if (subtotal !== null && total !== null && (tax10 !== null || tax8 !== null)) {
    const taxSum = (tax10 ?? 0) + (tax8 ?? 0);
    const ok = subtotal + taxSum === total;
    add('total-match', ok ? 'ok' : 'error', ok ? '小計と消費税の合計は合っています。' : `小計＋消費税 ${subtotal + taxSum} 円と合計 ${total} 円が一致しません。`, ['subtotal', 'tax_10', 'tax_8', 'total']);
  }
  const registration = valueOf(fields, 'registration_number');
  if (!registration) add('registration-missing', 'warn', '登録番号が見つかりません。適格請求書かご確認ください', ['registration_number']);
  else if (!/^T\d{13}$/.test(String(registration))) add('registration-number', 'warn', '登録番号の形式が T＋13桁の数字ではありません。形式のみの確認です。', ['registration_number']);
  for (const key of ['issue_date', 'due_date']) {
    const v = valueOf(fields, key);
    if (v && !dateValid(v)) add('date-invalid', 'error', `${key === 'issue_date' ? '発行日' : '支払期限'}が正しい日付ではありません。`, [key]);
  }
  const issue = valueOf(fields, 'issue_date'), due = valueOf(fields, 'due_date');
  if (dateValid(issue) && dateValid(due) && due < issue) add('due-before-issue', 'warn', '支払期限が発行日より前です。', ['issue_date', 'due_date']);
  const issuer = String(valueOf(fields, 'issuer_name') ?? '').trim(), invoice = String(valueOf(fields, 'invoice_number') ?? '').trim();
  const duplicate = previousDocuments.some(prev => {
    const pf = prev.fields ?? {};
    return issuer && issuer === String(valueOf(pf, 'issuer_name') ?? '').trim() && ((invoice && invoice === String(valueOf(pf, 'invoice_number') ?? '').trim()) || (total !== null && total === num(valueOf(pf, 'total')) && issue && issue === valueOf(pf, 'issue_date')));
  });
  if (duplicate) add('duplicate', 'warn', '同じ発行元の請求書番号、または発行日と合計が一致する書類があります。', ['issuer_name', 'invoice_number', 'total', 'issue_date']);
  for (const [key, field] of Object.entries(fields)) if (field?.unclear) add('unclear', 'warn', '読み取りがはっきりしません。内容を画像と照らして確認してください。', [key]);
  return checks;
}
