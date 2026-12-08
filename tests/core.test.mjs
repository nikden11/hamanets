import test from 'node:test';
import assert from 'node:assert/strict';
import { calcExpr, periodRange, shiftAnchor, fmtMoney } from '../js/util.js';
import { convert, accountBalances, summarize, budgetProgress, categoryOrder } from '../js/calc.js';
import { parseMonefy, buildImport, parseAmount, parseDate, parseTransferCategory } from '../js/monefy.js';

test('калькулятор', () => {
  assert.equal(calcExpr('12,5+7,5'), 20);
  assert.equal(calcExpr('100−20×2'), 60);
  assert.equal(calcExpr('10÷4'), 2.5);
  assert.equal(calcExpr('15+'), 15);
  assert.ok(Number.isNaN(calcExpr('')));
  assert.ok(Number.isNaN(calcExpr('abc')));
  assert.ok(Number.isNaN(calcExpr('5÷0')));
});

test('періоди', () => {
  assert.deepEqual([periodRange('month', '2026-02-15').start, periodRange('month', '2026-02-15').end], ['2026-02-01', '2026-02-28']);
  const w = periodRange('week', '2026-11-02'); // понеділок
  assert.deepEqual([w.start, w.end], ['2026-11-02', '2026-11-08']);
  assert.equal(shiftAnchor('month', '2026-01-31', 1), '2026-02-01');
  assert.equal(shiftAnchor('year', '2026-05-05', -1), '2025-05-05');
});

test('формат грошей', () => {
  assert.equal(fmtMoney(123456, 'UAH').replace(/\s/g, ' '), '1 234,56 ₴');
  assert.equal(fmtMoney(-500, 'USD').replace(/\s/g, ' '), '−5,00 $');
  // дизайн-система: суми без копійок (округлення лише при показі)
  assert.equal(fmtMoney(128550, 'UAH', { whole: true }).replace(/\s/g, ' '), '1 286 ₴');
  assert.equal(fmtMoney(-49, 'UAH', { whole: true }).replace(/\s/g, ' '), '0 ₴');
  assert.equal(fmtMoney(500000, 'UAH', { whole: true, sign: true }).replace(/\s/g, ' '), '+5 000 ₴');
});

test('конвертація і баланси', () => {
  const rates = { USD: 40 };
  assert.equal(convert(1000, 'USD', 'UAH', 'UAH', rates), 40000);
  assert.equal(convert(40000, 'UAH', 'USD', 'UAH', rates), 1000);
  const accounts = [{ id: 'a', currency: 'UAH', initialBalance: 10000 }, { id: 'b', currency: 'USD', initialBalance: 0 }];
  const txs = [
    { type: 'expense', amount: 2000, accountId: 'a', categoryId: 'c1', date: '2026-11-01' },
    { type: 'income', amount: 5000, accountId: 'a', categoryId: 'i1', date: '2026-11-02' },
    { type: 'transfer', amount: 4000, accountId: 'a', toAccountId: 'b', toAmount: 100, date: '2026-11-03' },
    { type: 'expense', amount: 50, accountId: 'b', categoryId: 'c1', date: '2026-12-01' },
  ];
  const bal = accountBalances(accounts, txs);
  assert.equal(bal.get('a'), 9000);
  assert.equal(bal.get('b'), 50);
  const s = summarize({ txs, accounts, accountId: null, start: '2026-11-01', end: '2026-11-30', base: 'UAH', rates });
  assert.equal(s.expense, 2000);
  assert.equal(s.income, 5000);
  assert.equal(s.balance, 9000 + 100 * 40); // переказ не є витратою
  const sb = summarize({ txs, accounts, accountId: 'b', start: '2026-12-01', end: '2026-12-31', base: 'UAH', rates });
  assert.equal(sb.expense, 50);
  assert.equal(sb.currency, 'USD');
  const bp = budgetProgress({ budgets: [{ id: 'x', categoryId: 'c1', amount: 3000 }, { id: 'y', categoryId: null, amount: 10000 }], txs, accounts, start: '2026-12-01', end: '2026-12-31', base: 'UAH', rates });
  assert.equal(bp[0].spent, 2000);
  assert.equal(bp[1].spent, 2000);
});

test('розбір чисел і дат Monefy', () => {
  assert.equal(parseAmount('-1 234,56'), -1234.56);
  assert.equal(parseAmount('1,234.56'), 1234.56);
  assert.equal(parseAmount('-50'), -50);
  assert.equal(parseAmount('1.234,5'), 1234.5);
  assert.equal(parseAmount('12,000'), 12000);
  assert.equal(parseDate('25/03/2024'), '2024-03-25');
  assert.equal(parseDate('3.4.2024'), '2024-04-03');
  assert.equal(parseDate('2024-03-25'), '2024-03-25');
  assert.equal(parseDate('03/25/2024', 'mdy'), '2024-03-25');
  assert.deepEqual(parseTransferCategory("To 'Картка'"), { dir: 'out', other: 'Картка' });
  assert.deepEqual(parseTransferCategory('From “Cash”'), { dir: 'in', other: 'Cash' });
  assert.equal(parseTransferCategory('Food'), null);
});

const CSV = `date,account,category,amount,currency,converted amount,currency,description
01/10/2026,Cash,Food,-150.50,UAH,-150.50,UAH,"Сільпо, хліб"
01/10/2026,Cash,Food,-150.50,UAH,-150.50,UAH,"Сільпо, хліб"
02/10/2026,Card,Salary,30000,UAH,30000,UAH,
03/10/2026,Card,To 'Cash',-1000,UAH,-1000,UAH,
03/10/2026,Cash,From 'Card',1000,UAH,1000,UAH,
04/10/2026,USD,Initial balance,500,USD,20000,UAH,
05/10/2026,Card,Таксі,-250,UAH,-250,UAH,Bolt
`;

test('імпорт Monefy CSV', () => {
  const { records, errors } = parseMonefy(CSV);
  assert.equal(errors.length, 0);
  assert.equal(records.length, 7);
  assert.equal(records[0].description, 'Сільпо, хліб');
  const res = buildImport(records, { accounts: [], categories: [], txs: [] });
  assert.equal(res.stats.expense, 3);
  assert.equal(res.stats.income, 1);
  assert.equal(res.stats.transfer, 1);
  assert.equal(res.stats.unmatchedTransfers, 0);
  assert.equal(res.stats.initial, 1);
  assert.deepEqual(res.accounts.map((a) => a.name).sort(), ['Card', 'Cash', 'USD']);
  assert.equal(res.accounts.find((a) => a.name === 'USD').currency, 'USD');
  assert.equal(res.accountInitial.get(res.accounts.find((a) => a.name === 'USD').id), 50000);
  const t = res.txs.find((x) => x.type === 'transfer');
  assert.equal(t.amount, 100000);
  assert.equal(res.categories.find((c) => c.name === 'Таксі').icon, '🚕');

  // Повторний імпорт того самого файлу нічого не додає
  const again = buildImport(records, { accounts: res.accounts, categories: res.categories, txs: res.txs, importKeys: res.extraKeys });
  assert.equal(again.txs.length, 0);
  assert.equal(again.stats.duplicates, 7);
});

test('CSV з крапкою з комою і десятковою комою', () => {
  const csv = 'date;account;category;amount;currency;description\n15.10.2026;Готівка;Продукти;-99,90;UAH;\n';
  const { records } = parseMonefy(csv);
  assert.equal(records[0].amount, -99.9);
  assert.equal(records[0].date, '2026-10-15');
});

test('регресії з рев\'ю', () => {
  assert.equal(parseAmount('1.234'), 1234);
  assert.equal(parseAmount('12.50'), 12.5);
  // небезпечна валюта не проходить
  const x = parseMonefy('date,account,category,amount,currency\n01/02/2026,A,B,-1,<img src=x onerror=alert(1)>\n');
  assert.equal(x.records[0].currency, null);
  // неоднозначні дати
  const amb = parseMonefy('date,account,category,amount\n03/04/2026,A,B,-1\n');
  assert.equal(amb.dateAmbiguous, true);
  assert.equal(parseMonefy('date,account,category,amount\n03/04/2026,A,B,-1\n', { dateOrder: 'mdy' }).records[0].date, '2026-03-04');
  // вихід переказу імпортовано раніше, потім прийшла вся пара — дубля немає
  const one = parseMonefy("date,account,category,amount,currency\n03/10/2026,Card,To 'Cash',-1000,UAH\n03/10/2026,Cash,Food,-5,UAH\n").records;
  const r1 = buildImport(one, { accounts: [], categories: [], txs: [] });
  const both = parseMonefy("date,account,category,amount,currency\n03/10/2026,Card,To 'Cash',-1000,UAH\n03/10/2026,Cash,From 'Card',1000,UAH\n03/10/2026,Cash,Food,-5,UAH\n").records;
  const r2 = buildImport(both, { accounts: r1.accounts, categories: r1.categories, txs: r1.txs, importKeys: r1.extraKeys });
  assert.equal(r2.txs.length, 0);
  // непарний переказ між валютами конвертується
  const fx = parseMonefy("date,account,category,amount,currency\n03/10/2026,Card,To 'Usd',-4000,UAH\n").records;
  const usd = { id: 'u', name: 'Usd', currency: 'USD', initialBalance: 0 };
  const r3 = buildImport(fx, { accounts: [usd], categories: [], txs: [] }, { baseCurrency: 'UAH', rates: { USD: 40 } });
  assert.equal(r3.txs[0].toAmount, 10000);
});

test('версії синхронні (app.js ↔ version.json)', async () => {
  const { readFile } = await import('node:fs/promises');
  const app = await readFile(new URL('../js/app.js', import.meta.url), 'utf8');
  const v = JSON.parse(await readFile(new URL('../version.json', import.meta.url), 'utf8')).version;
  assert.equal(app.match(/APP_VERSION = '([^']+)'/)[1], v);
});

test('порядок категорій за частотою', () => {
  const cats = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  const tx = (categoryId, date, type = 'expense') => ({ type, categoryId, date, amount: 100 });
  const ids = (arr) => arr.map((c) => c.id).join('');
  const opts = { type: 'expense', today: '2026-11-02' };
  // початок місяця (<5 операцій): поточний місяць ×3 + 12 попередніх; старші за рік і доходи не рахуються
  const early = [tx('c', '2026-10-05'), tx('c', '2026-09-01'), tx('c', '2026-08-01'), tx('c', '2026-07-01'),
    tx('b', '2026-11-01'), tx('a', '2025-10-01'), tx('a', '2026-10-01', 'income')];
  assert.equal(ids(categoryOrder(cats, early, opts)), 'cba'); // c=4, b=1×3, a=0
  // ≥5 операцій у місяці — лише поточний місяць
  const full = [...early, tx('a', '2026-11-01'), tx('a', '2026-11-02'), tx('a', '2026-11-02'), tx('b', '2026-11-02')];
  assert.equal(ids(categoryOrder(cats, full, opts)), 'abc'); // a=3, b=2, c=0
  // рівні — порядок з налаштувань
  assert.equal(ids(categoryOrder(cats, [], opts)), 'abc');
});

test('ringLayout: іконки не накладаються, лінії не заходять у кільце, домінуюча стоїть навпроти сегмента', async () => {
  const { ringLayout } = await import('../js/calc.js');
  assert.deepEqual(ringLayout([]), []);
  const sets = [[5920, 2470, 1480], [8420, 3280, 2360, 1900, 1150, 1120, 780], [8420, 3280, 2360, 1900, 1150, 1120, 780, 640, 450, 380, 260, 190, 120, 90],
    [8000, 300, 250, 200, 180, 150, 120, 100, 90, 80, 70, 60]];
  for (const vals of sets) {
    const L = ringLayout(vals);
    assert.equal(L.length, vals.length);
    for (let i = 0; i < L.length; i++) {
      assert.ok(L[i].x >= 30 && L[i].x <= 360 && L[i].y >= 44 && L[i].y <= 348, `межі ${i}`);
      for (let j = i + 1; j < L.length; j++) assert.ok(Math.hypot(L[i].x - L[j].x, L[i].y - L[j].y) > 56, `відстань ${i}-${j}`);
      // усі точки шляху (кінці відрізків, контрольні точки, дуги) — не ближче ro до центру
      const nums = L[i].d.match(/-?\d+(\.\d+)?/g).map(Number);
      const xy = L[i].d.replace(/A[^A-Z]*?(?=C)/g, '').match(/-?\d+(\.\d+)?,-?\d+(\.\d+)?/g).map((q) => q.split(',').map(Number));
      assert.ok(nums.length > 4 && xy.every(([x, y]) => Math.hypot(x - 195, y - 196) >= 74), `лінія ${i} не всередині кільця`);
    }
  }
  // сегмент 80% — іконка навпроти середини (150°)
  const [big] = ringLayout([8000, 300, 250, 200, 180, 150, 120, 100, 90, 80, 70, 60]);
  const ang = (Math.atan2(big.x - 195, -(big.y - 196)) * 180) / Math.PI;
  assert.ok(Math.abs(ang - 150) < 0.5, `кут ${ang}`);
});

test('ringOrder: великий–малий навперемінно', async () => {
  const { ringOrder } = await import('../js/calc.js');
  assert.deepEqual(ringOrder([9, 7, 5, 3, 1]), [9, 1, 7, 3, 5]);
  assert.deepEqual(ringOrder([4, 2]), [4, 2]);
  assert.deepEqual(ringOrder([]), []);
});

test('monthPace: витрати до того ж дня минулого місяця', async () => {
  const { monthPace } = await import('../js/calc.js');
  const accounts = [{ id: 'a', currency: 'UAH' }];
  const tx = (date, amount) => ({ id: date + amount, type: 'expense', amount, accountId: 'a', date });
  const txs = [tx('2026-10-05', 1000), tx('2026-10-20', 500), tx('2026-10-25', 9000), tx('2026-11-03', 700), tx('2026-11-21', 100)];
  const o = { txs, accounts, accountId: null, base: 'UAH', rates: {} };
  // поточний місяць: 1–22 листопада (800) проти 1–22 жовтня (1500)
  assert.deepEqual(monthPace({ ...o, month: '2026-11', today: '2026-11-22' }), { now: 800, prev: 1500, diff: -700, day: 22, prevMonth: 9 });
  // минулий місяць цілком: жовтень (10500) проти вересня — у вересні витрат немає → null
  assert.equal(monthPace({ ...o, month: '2026-10', today: '2026-11-22' }), null);
  // 31 березня → лютий обрізається до 28
  const t2 = [tx('2026-02-28', 300), tx('2026-03-30', 200)];
  assert.equal(monthPace({ ...o, txs: t2, month: '2026-03', today: '2026-03-31' }).day, 28);
  // майбутній місяць
  assert.equal(monthPace({ ...o, month: '2026-12', today: '2026-11-22' }), null);
});

test('dailyCumulative: накопичені витрати по днях', async () => {
  const { dailyCumulative } = await import('../js/calc.js');
  const accounts = [{ id: 'a', currency: 'UAH' }];
  const txs = [
    { type: 'expense', amount: 100, accountId: 'a', date: '2026-02-01' },
    { type: 'expense', amount: 50, accountId: 'a', date: '2026-02-03' },
    { type: 'income', amount: 999, accountId: 'a', date: '2026-02-02' },
    { type: 'expense', amount: 7, accountId: 'a', date: '2026-03-01' },
  ];
  const d = dailyCumulative({ txs, accounts, month: '2026-02', base: 'UAH', rates: {} });
  assert.equal(d.length, 28);
  assert.deepEqual(d.slice(0, 4), [100, 100, 150, 150]);
  assert.equal(d[27], 150);
  const u = dailyCumulative({ txs, accounts, month: '2026-02', base: 'UAH', rates: {}, upTo: 2 });
  assert.deepEqual(u.slice(0, 3), [100, 100, null]);
});

test('dailyAllowance: денна норма до кінця місяця', async () => {
  const { dailyAllowance } = await import('../js/calc.js');
  assert.deepEqual(dailyAllowance({ limit: 100000, spent: 64900, today: '2026-11-23', monthEnd: '2026-11-30' }), { perDay: 4387, daysLeft: 8 });
  assert.deepEqual(dailyAllowance({ limit: 5000, spent: 1000, today: '2026-11-30', monthEnd: '2026-11-30' }), { perDay: 4000, daysLeft: 1 });
  assert.equal(dailyAllowance({ limit: 5000, spent: 9000, today: '2026-11-10', monthEnd: '2026-11-30' }).perDay, 0);
  assert.equal(dailyAllowance({ limit: 5000, spent: 0, today: '2026-12-01', monthEnd: '2026-11-30' }), null);
  assert.equal(dailyAllowance({ limit: 5000, spent: 0, today: '2026-10-31', monthEnd: '2026-11-30' }), null);
});

test('suggestCategory: за коментарем, найчастіша, при рівності — найсвіжіша', async () => {
  const { suggestCategory } = await import('../js/calc.js');
  const tx = (cat, note, date, type = 'expense') => ({ type, categoryId: cat, note, date, createdAt: 1 });
  const txs = [tx('food', 'Сільпо', '2026-11-01'), tx('food', ' сільпо ', '2026-11-02'), tx('home', 'Сільпо', '2026-11-20'),
    tx('cafe', 'Кава з Олею', '2026-11-03'), tx('gifts', "Кава  з  Олею", '2026-11-05'), tx('sal', 'сільпо', '2026-11-25', 'income')];
  assert.equal(suggestCategory(txs, { note: 'СІЛЬПО', type: 'expense' }), 'food');        // 2 проти 1
  assert.equal(suggestCategory(txs, { note: 'кава з олею', type: 'expense' }), 'gifts');  // 1:1 → свіжіша
  assert.equal(suggestCategory(txs, { note: 'сільпо', type: 'income' }), 'sal');
  assert.equal(suggestCategory(txs, { note: 'с', type: 'expense' }), null);
  assert.equal(suggestCategory(txs, { note: 'АТБ', type: 'expense' }), null);
  assert.equal(suggestCategory([tx('x', "Мак’с", '2026-11-01')], { note: "мак'с", type: 'expense' }), 'x');
});

test('budgetCrossing: лише при перетині порогів 85 % і 100 %', async () => {
  const { budgetCrossing } = await import('../js/calc.js');
  assert.equal(budgetCrossing({ before: 800, after: 860, limit: 1000 }), 'near');
  assert.equal(budgetCrossing({ before: 900, after: 950, limit: 1000 }), null);
  assert.equal(budgetCrossing({ before: 900, after: 1100, limit: 1000 }), 'over');
  assert.equal(budgetCrossing({ before: 500, after: 1200, limit: 1000 }), 'over');
  assert.equal(budgetCrossing({ before: 1000, after: 1001, limit: 1000 }), 'over');
  assert.equal(budgetCrossing({ before: 1100, after: 1200, limit: 1000 }), null);
  assert.equal(budgetCrossing({ before: 100, after: 200, limit: 0 }), null);
});

test('restBudget: решта загального бюджету на категорії без свого бюджету', async () => {
  const { restBudget } = await import('../js/calc.js');
  const g = { id: 'g', categoryId: null, amount: 30000, spent: 18000 };
  const a = { id: 'a', categoryId: 'food', amount: 10000, spent: 9000 };
  const b = { id: 'b', categoryId: 'cafe', amount: 5000, spent: 6000 };
  const r = restBudget([g, a, b]);
  assert.equal(r.amount, 15000);   // 30 000 − 10 000 − 5 000
  assert.equal(r.spent, 3000);     // 18 000 − 9 000 − 6 000
  assert.equal(r.left, 12000);
  assert.ok(r.rest && r.id === 'g');
  assert.equal(restBudget([g]), null);
  assert.equal(restBudget([a, b]), null);
  const full = restBudget([{ ...g, amount: 12000 }, a, b]); // категорії «з'їли» весь загальний — не перевищення
  assert.ok(full.noRoom && full.ratio === 0 && full.amount === -3000);
});

test('fmtMoney: «Сховати суми» — маска без знака, валюта лишається', async () => {
  const U = await import('../js/util.js');
  assert.equal(U.fmtMoney(-24500, 'UAH', { whole: true, hide: true }), '••• ₴');
  assert.equal(U.fmtMoney(169408, 'USD', { sign: true, hide: true }), '••• $');
  assert.match(U.fmtMoney(-24500, 'UAH', { whole: true }), /^−245\s₴$/);
});

test('mono: шматки ≤ 31 доби, перетворення, MCC, перекази, дублі', async () => {
  const M = await import('../js/mono.js');
  const D = 86400;
  assert.deepEqual(M.monoRanges(0, 40 * D), [[0, 31 * D], [31 * D, 40 * D]]);
  assert.deepEqual(M.monoRanges(0, 10), [[0, 10]]);
  const cats = [
    { id: 'food', type: 'expense', icon: 'groceries' }, { id: 'cafe', type: 'expense', icon: 'cafe' },
    { id: 'car', type: 'expense', icon: 'car' }, { id: 'sal', type: 'income', icon: 'salary' },
  ];
  const t = (h) => Math.floor(Date.parse(`2026-12-0${h}T10:00:00`) / 1000);
  const items = [
    { id: 'a1', time: t(5), description: 'Сільпо', mcc: 5411, amount: -74000, currencyCode: 980 },
    { id: 'a2', time: t(6), description: 'Aroma Kava', mcc: 5814, amount: -24500, currencyCode: 980 },
    { id: 'a3', time: t(6), description: 'Паркування', mcc: 7523, amount: -3000, currencyCode: 980 },
    { id: 'a4', time: t(6), description: 'З чорної картки', mcc: 4829, amount: -100000, currencyCode: 980 },
    { id: 'a5', time: t(7), description: 'Зарплата', mcc: 4829, amount: 3000000, currencyCode: 980 },
    { id: 'a6', time: t(7), description: 'Amazon', mcc: 5999, amount: -1500, currencyCode: 840 },
    { id: 'a7', time: t(7), description: 'X', mcc: 5999, amount: -100, currencyCode: 999 },
  ];
  const txs = [
    { id: 'm1', type: 'expense', amount: 24500, categoryId: 'cafe', date: '2026-12-05', note: 'кава' },   // ручна — схожа на a2
    { id: 'm2', type: 'expense', amount: 74000, categoryId: 'food', date: '2026-12-05', note: 'Сільпо', bankId: 'mono:a1' },
    { id: 'm3', type: 'income', amount: 3000000, categoryId: 'sal', date: '2026-11-01', note: 'Зарплата' },
  ];
  const conv = items.map((it) => M.monoToTx(it, { accountId: 'acc', currency: 'UAH', cats, txs }));
  assert.equal(conv[0].tx.categoryId, 'food');            // за історією «Сільпо»
  assert.equal(conv[0].tx.bankId, 'mono:a1');
  assert.equal(conv[0].tx.amount, 74000);
  assert.equal(conv[0].tx.date, '2026-12-05');
  assert.equal(conv[1].tx.categoryId, 'cafe');            // MCC 5814
  assert.equal(conv[2].tx.categoryId, 'car');             // 7523 → parking → немає → car
  assert.ok(conv[3].transfer);                             // переказ між своїми
  assert.equal(conv[4].tx.type, 'income');
  assert.equal(conv[4].tx.categoryId, 'sal');             // дохід за історією
  assert.equal(conv[5].curMismatch, 'USD');
  assert.ok(conv[6].skip);
  const r = M.monoMatch(conv.filter((c) => !c.skip), txs);
  assert.deepEqual(r.existing.map((c) => c.tx.bankId), ['mono:a1']);
  assert.deepEqual(r.similar.map((c) => [c.tx.bankId, c.txId]), [['mono:a2', 'm1']]);
  assert.equal(r.fresh.length, 4);
});

test('регулярні платежі: nextDue — кінець місяця, 29 лютого, тиждень, start', async () => {
  const { nextDue } = await import('../js/calc.js');
  const m31 = { every: 'month', day: 31, start: '2026-01-01' };
  assert.equal(nextDue(m31, '2026-01-31'), '2026-02-28');
  assert.equal(nextDue(m31, '2028-01-31'), '2028-02-29');
  assert.equal(nextDue(m31, '2026-04-01'), '2026-04-30');
  assert.equal(nextDue({ every: 'month', day: 12, start: '2026-12-20' }, '2026-01-01'), '2027-01-12');
  assert.equal(nextDue({ every: 'month', day: 12, start: '2026-12-12' }, '2026-01-01'), '2026-12-12');
  const feb29 = { every: 'year', day: 29, month: 2, start: '2024-01-01' };
  assert.equal(nextDue(feb29, '2024-03-01'), '2025-02-28');
  assert.equal(nextDue(feb29, '2027-12-31'), '2028-02-29');
  const mon = { every: 'week', day: 1, start: '2026-12-01' }; // 2026-12-07 — понеділок
  assert.equal(nextDue(mon, '2026-12-06'), '2026-12-07');
  assert.equal(nextDue(mon, '2026-12-07'), '2026-12-14');
});

test('регулярні платежі: dueRecurring і recurringMatch (±5 %, ±3 дні, mono, прострочка — одна картка)', async () => {
  const { dueRecurring, recurringMatch } = await import('../js/calc.js');
  const net = { id: 'r1', type: 'expense', categoryId: 'phone', amount: 25000, every: 'month', day: 12, start: '2026-09-01', active: true, lastDate: '2026-10-12' };
  // прострочено на 2 періоди (11 і 12) → одна картка з найсвіжішою датою
  let d = dueRecurring([net], [], '2026-12-15');
  assert.equal(d.length, 1);
  assert.deepEqual([d[0].date, d[0].status], ['2026-12-12', 'overdue']);
  assert.equal(dueRecurring([net], [], '2026-12-12')[0].status, 'due');
  assert.equal(dueRecurring([net], [], '2026-11-11').length, 0); // ще не настав
  assert.equal(dueRecurring([{ ...net, active: false }], [], '2026-12-15').length, 0);
  assert.equal(dueRecurring([{ ...net, lastDate: '2026-12-12' }], [], '2026-12-15').length, 0);
  // відповідник з monobank: сума +4 %, дата +2 дні → картки немає
  const mono = { id: 'm', type: 'expense', categoryId: 'phone', amount: 26000, date: '2026-12-14', bankId: 'mono:x' };
  assert.equal(dueRecurring([net], [mono], '2026-12-15').length, 0);
  assert.equal(dueRecurring([net], [mono], '2026-12-15', { withPaid: true })[0].txId, 'm');
  // сума +6 % — не той платіж; інша категорія — теж ні; 4 дні — ні
  assert.equal(recurringMatch(net, '2026-12-12', [{ ...mono, amount: 26500 }]), null);
  assert.equal(recurringMatch(net, '2026-12-12', [{ ...mono, categoryId: 'x' }]), null);
  assert.equal(recurringMatch(net, '2026-12-12', [{ ...mono, date: '2026-12-16' }]), null);
  // mono має перевагу над ручною; записана з платежу — за recurringId навіть з іншою сумою
  const manual = { id: 'h', type: 'expense', categoryId: 'phone', amount: 25000, date: '2026-12-12' };
  assert.equal(recurringMatch(net, '2026-12-12', [manual, mono]), 'm');
  assert.equal(recurringMatch(net, '2026-12-12', [manual, { id: 'own', recurringId: 'r1', amount: 99, date: '2026-12-11' }]), 'own');
  // операція іншого платежу не закриває цей
  assert.equal(recurringMatch(net, '2026-12-12', [{ ...manual, recurringId: 'r2' }]), null);
  // сортування: прострочені першими, далі за сумою
  const gym = { ...net, id: 'r3', amount: 90000, day: 15, lastDate: '2026-11-15' };
  const tv = { ...net, id: 'r4', amount: 30000, day: 15, lastDate: '2026-11-15' };
  assert.deepEqual(dueRecurring([tv, gym, net], [], '2026-12-15').map((x) => x.item.id), ['r1', 'r3', 'r4']);
});

test('регулярні платежі: recurringTotals і guessRecurring', async () => {
  const { recurringTotals, guessRecurring } = await import('../js/calc.js');
  const items = [
    { type: 'expense', amount: 25000, currency: 'UAH', every: 'month', active: true },
    { type: 'expense', amount: 1000, currency: 'USD', every: 'month', active: true }, // 10 $ × 40
    { type: 'expense', amount: 120000, currency: 'UAH', every: 'year', active: true },
    { type: 'expense', amount: 12000, currency: 'UAH', every: 'week', active: true },
    { type: 'expense', amount: 99999, currency: 'UAH', every: 'month', active: false },
    { type: 'income', amount: 5000000, currency: 'UAH', every: 'month', active: true },
  ];
  const t = recurringTotals(items, { USD: 40 }, 'UAH');
  assert.equal(t.month, 25000 + 40000 + 10000 + 52000);
  assert.equal(t.year, t.month * 12);
  const tx = (date, amount, note = 'Kyivstar', categoryId = 'phone') => ({ id: date + note, type: 'expense', date, amount, note, categoryId, accountId: 'a' });
  const txs = [tx('2026-09-12', 25000), tx('2026-10-13', 25000), tx('2026-11-11', 25500), tx('2026-12-12', 25000),
    tx('2026-10-05', 5000, 'Кава'), tx('2026-11-20', 5000, 'Кава'), tx('2026-12-01', 5000, 'Кава')];
  const g = guessRecurring(txs, '2026-12-15');
  assert.equal(g.length, 1);
  assert.deepEqual([g[0].name, g[0].amount, g[0].day, g[0].months], ['Kyivstar', 25000, 12, 4]);
  assert.equal(guessRecurring(txs, '2026-12-15', [{ categoryId: 'phone', amount: 25000 }]).length, 0); // уже є такий платіж
  assert.equal(guessRecurring(txs.slice(1, 3), '2026-12-15').length, 0); // лише 2 місяці
});
