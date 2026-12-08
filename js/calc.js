// Чисті розрахунки: курси, баланси, зведення за період, бюджети.
// Нічого не знає про DOM чи IndexedDB, тому легко тестується в Node.

// rates: { USD: 41.5, EUR: 48.2 } — скільки одиниць базової валюти за 1 одиницю валюти.
export function convert(minor, from, to, base, rates) {
  if (from === to || !minor) return minor;
  const r = (c) => (c === base ? 1 : rates[c]);
  const rf = r(from), rt = r(to);
  if (!rf || !rt) return minor; // курс невідомий — не перераховуємо, щоб не обнулити
  return Math.round((minor * rf) / rt);
}

export function inRange(date, start, end) {
  return (!start || date >= start) && (!end || date <= end);
}

// Баланс кожного рахунку на дату `until` (включно), у валюті рахунку.
export function accountBalances(accounts, txs, until = null) {
  const bal = new Map(accounts.map((a) => [a.id, a.initialBalance || 0]));
  for (const t of txs) {
    if (until && t.date > until) continue;
    if (t.type === 'expense') add(bal, t.accountId, -t.amount);
    else if (t.type === 'income') add(bal, t.accountId, t.amount);
    else if (t.type === 'transfer') {
      add(bal, t.accountId, -t.amount);
      add(bal, t.toAccountId, t.toAmount ?? t.amount);
    }
  }
  return bal;
}

const add = (m, k, v) => { if (m.has(k)) m.set(k, m.get(k) + v); };

// Зведення для головного екрана.
// accountId = null -> усі рахунки, суми в базовій валюті; інакше — у валюті рахунку.
export function summarize({ txs, accounts, accountId, start, end, base, rates }) {
  const accCur = new Map(accounts.map((a) => [a.id, a.currency]));
  const target = accountId ? accCur.get(accountId) : base;
  const conv = (t, minor, accId = t.accountId) => convert(minor, accCur.get(accId) ?? base, target, base, rates);

  let income = 0, expense = 0, transferIn = 0, transferOut = 0;
  const byCat = new Map(); // categoryId -> {amount, count}
  const list = [];

  for (const t of txs) {
    if (!inRange(t.date, start, end)) continue;
    if (t.type === 'transfer') {
      if (!accountId) { list.push(t); continue; } // між власними рахунками — не дохід і не витрата
      if (t.accountId === accountId) { transferOut += t.amount; list.push(t); }
      else if (t.toAccountId === accountId) { transferIn += t.toAmount ?? t.amount; list.push(t); }
      continue;
    }
    if (accountId && t.accountId !== accountId) continue;
    const v = conv(t, t.amount);
    if (t.type === 'expense') expense += v; else income += v;
    const c = byCat.get(t.categoryId) ?? { amount: 0, count: 0, type: t.type };
    c.amount += v; c.count++;
    byCat.set(t.categoryId, c);
    list.push(t);
  }

  const balances = accountBalances(accounts, txs, end);
  let balance = 0;
  if (accountId) balance = balances.get(accountId) ?? 0;
  else for (const a of accounts) if (!a.excludeFromTotal) balance += convert(balances.get(a.id), a.currency, base, base, rates);

  return { currency: target, income, expense, transferIn, transferOut, net: income - expense, byCat, list, balance };
}

// Бюджети: витрати поточного місяця по категоріях (у базовій валюті) проти ліміту.
export function budgetProgress({ budgets, txs, accounts, start, end, base, rates }) {
  const accCur = new Map(accounts.map((a) => [a.id, a.currency]));
  const spentByCat = new Map();
  let total = 0;
  for (const t of txs) {
    if (t.type !== 'expense' || !inRange(t.date, start, end)) continue;
    const v = convert(t.amount, accCur.get(t.accountId) ?? base, base, base, rates);
    spentByCat.set(t.categoryId, (spentByCat.get(t.categoryId) ?? 0) + v);
    total += v;
  }
  return budgets.map((b) => {
    const spent = b.categoryId ? spentByCat.get(b.categoryId) ?? 0 : total;
    return { ...b, spent, left: b.amount - spent, ratio: b.amount ? spent / b.amount : 0 };
  });
}

// Помісячні підсумки для графіка (останні n місяців до anchor включно).
export function monthlyTotals({ txs, accounts, base, rates, anchor, n = 6 }) {
  const accCur = new Map(accounts.map((a) => [a.id, a.currency]));
  const [y, m] = anchor.split('-').map(Number);
  const keys = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(y, m - 1 - i, 1);
    keys.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  }
  const res = new Map(keys.map((k) => [k, { income: 0, expense: 0 }]));
  for (const t of txs) {
    if (t.type === 'transfer') continue;
    const r = res.get(t.date.slice(0, 7));
    if (!r) continue;
    const v = convert(t.amount, accCur.get(t.accountId) ?? base, base, base, rates);
    r[t.type] += v;
  }
  return keys.map((k) => ({ month: k, ...res.get(k) }));
}

// Порядок категорій у сітці вибору — за КІЛЬКІСТЮ операцій (не сумою) у поточному місяці.
// Поки в місяці менше 5 операцій цього типу, додаємо останні 12 місяців (поточний місяць з вагою ×3),
// щоб 1-го числа порядок не «стрибав». Рівні — у порядку з налаштувань.
export function categoryOrder(cats, txs, { type, today }) {
  const month = today.slice(0, 7);
  const from = `${+month.slice(0, 4) - 1}${month.slice(4)}`; // той самий місяць рік тому
  const cur = new Map(), past = new Map();
  let curN = 0;
  for (const t of txs) {
    if (t.type !== type || !t.categoryId) continue;
    const m = t.date.slice(0, 7);
    if (m === month) { cur.set(t.categoryId, (cur.get(t.categoryId) ?? 0) + 1); curN++; }
    else if (m >= from && m < month) past.set(t.categoryId, (past.get(t.categoryId) ?? 0) + 1);
  }
  const score = (id) => (curN >= 5 ? cur.get(id) ?? 0 : (cur.get(id) ?? 0) * 3 + (past.get(id) ?? 0));
  return cats.map((c, i) => ({ c, i, s: score(c.id) })).sort((a, b) => b.s - a.s || a.i - b.i).map((x) => x.c);
}

// Порядок сегментів на кільці: великий–малий навперемінно (1-й, останній, 2-й, передостанній…), щоб дрібні
// сегменти стояли між великими, а не «віялом» в одному місці (аудит №2, N1). Вхід — масив за спаданням.
export function ringOrder(items) {
  const out = [];
  for (let i = 0, j = items.length - 1; i <= j;) { out.push(items[i++]); if (i <= j) out.push(items[j--]); }
  return out;
}

// Розміщення іконок навколо кільця (екранні px; cx, cy — центр діаграми, ro — її радіус). values — суми сегментів
// за годинниковою стрілкою від 12-ї години. Іконки стоять на контурі «заокруглений прямокутник» (суперeліпс n=2.5, a×b)
// навпроти середини свого сегмента; сусіди розсуваються вздовж контуру, щоб центри були не ближче за gap px.
// Іконка сегмента ≥ 50% не зсувається — стоїть навпроти його середини (аудит №3, N7).
// Лінія (d — SVG path) виходить з кільця по радіусу і входить в іконку по радіусу; якщо іконка зсунута від свого
// сегмента більше ніж на arcFrom°, лінія йде в обхід по дузі біля кільця: що далі йти — то ближча до кільця дуга,
// тож лінії вкладаються одна в одну без перехрещень і ніколи не заходять усередину діаграми.
export function ringLayout(values, { cx = 195, cy = 196, ro = 74, a = 152, b = 146, n = 2.5, gap = 58, end = 22, pinShare = 0.5, arcFrom = 16 } = {}) {
  const total = values.reduce((s, v) => s + v, 0);
  if (!values.length || total <= 0) return [];
  const rad = (d) => (d * Math.PI) / 180;
  const pt = (r, d) => [cx + r * Math.sin(rad(d)), cy - r * Math.cos(rad(d))];
  const rr = (d) => 1 / Math.pow(Math.pow(Math.abs(Math.sin(rad(d))) / a, n) + Math.pow(Math.abs(Math.cos(rad(d))) / b, n), 1 / n);
  const S = [0];
  let prev = pt(rr(0), 0);
  for (let k = 1; k <= 720; k++) { const q = pt(rr(k / 2), k / 2); S.push(S[k - 1] + Math.hypot(q[0] - prev[0], q[1] - prev[1])); prev = q; }
  const P = S[720];
  const toLen = (d) => { const f = (((d % 360) + 360) % 360) * 2, k = Math.floor(f); return S[k] + (S[Math.min(k + 1, 720)] - S[k]) * (f - k); };
  const toDeg = (len) => { len = ((len % P) + P) % P; let lo = 0, hi = 720; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m] <= len) lo = m; else hi = m; } return (lo + (len - S[lo]) / ((S[hi] - S[lo]) || 1)) / 2; };
  const mids = [], pin = [];
  let acc = 0;
  for (const v of values) { mids.push(((acc + v / 2) / total) * 360); pin.push(v / total >= pinShare); acc += v; }
  // розсування вздовж контуру; іконка сегмента ≥ 50% стоїть навпроти його середини (N7)
  const cnt = mids.length, g = Math.min(gap, P / cnt);
  const idx = mids.map((_, i) => i).sort((i, j) => mids[i] - mids[j]);
  const p = idx.map((i) => toLen(mids[i]));
  const fix = idx.map((i) => pin[i]);
  for (let it = 0; it < 600 && cnt > 1; it++) {
    let moved = false;
    for (let k = 0; k < cnt; k++) {
      const j = (k + 1) % cnt, last = j === 0, d = (last ? p[0] + P : p[j]) - p[k];
      if (d >= g - 0.01 || (fix[k] && fix[j])) continue;
      const s = g - d;
      if (fix[k]) p[j] += s; else if (fix[j]) p[k] -= s; else { p[k] -= s / 2; p[j] += s / 2; }
      moved = true;
    }
    if (!moved) break;
  }
  const pos = [];
  idx.forEach((i, k) => { pos[i] = toDeg(p[k]); });
  const f = (q) => q.map((v) => v.toFixed(1)).join(',');
  const delta = (i) => ((pos[i] - mids[i] + 540) % 360) - 180; // >0 — іконка за годинниковою
  // лінії, що йдуть в обхід: що далі йти — то ближче до кільця (вкладення без перехрещень)
  const arcR = mids.map((_, i) => {
    const d = delta(i);
    if (Math.abs(d) <= arcFrom) return 0;
    const deeper = mids.filter((_, j) => j !== i && Math.sign(delta(j)) === Math.sign(d) && Math.abs(delta(j)) > arcFrom && Math.abs(delta(j)) > Math.abs(d)).length;
    return ro + 9 + 4 * deeper;
  });
  return mids.map((m, i) => {
    const [x, y] = pt(rr(pos[i]), pos[i]);
    const ti = pos[i], ri = rr(ti), p0 = pt(ro + 2, m), p3 = pt(ri - end, ti);
    let d;
    if (!arcR[i]) {
      // крива: виходить з кільця по радіусу і входить в іконку по радіусу
      const span = ri - end - ro - 2;
      d = `M${f(p0)}C${f(pt(ro + 2 + 0.45 * span, m))} ${f(pt(ro + 2 + 0.55 * span, ti))} ${f(p3)}`;
    } else {
      const R = arcR[i], s = Math.sign(delta(i)), tau = 12;
      const q1 = pt(R, m + s * tau), q2 = pt(R, ti - s * tau);
      const sweep = Math.abs(delta(i)) - 2 * tau;
      d = `M${f(p0)}C${f(pt(ro + 2 + 0.55 * (R - ro - 2), m))} ${f(pt(R, m + s * tau * 0.45))} ${f(q1)}`
        + `A${R},${R} 0 ${sweep > 180 ? 1 : 0} ${s > 0 ? 1 : 0} ${f(q2)}`
        + `C${f(pt(R, ti - s * tau * 0.45))} ${f(pt(R + 0.45 * (ri - end - R), ti))} ${f(p3)}`;
    }
    return { x, y, up: y < cy - 70, d };
  });
}

// Порівняння з минулим місяцем «на той самий день» (концепт «Скло», Огляд; ідея Copilot/Cleo).
// month — 'YYYY-MM' обраного місяця; today — 'YYYY-MM-DD'. Для поточного місяця беремо витрати з 1-го до сьогодні
// і з 1-го до того ж дня минулого місяця (день обрізається до довжини минулого місяця); для минулих місяців — весь місяць.
// Повертає null, якщо місяць у майбутньому або в минулому місяці не було жодної витрати.
export function monthPace({ txs, accounts, accountId, month, today, base, rates }) {
  const [y, m] = month.split('-').map(Number);
  const pad = (n) => String(n).padStart(2, '0');
  const days = (yy, mm) => new Date(yy, mm, 0).getDate();
  const py = m === 1 ? y - 1 : y, pm = m === 1 ? 12 : m - 1;
  const cur = today.slice(0, 7) === month;
  if (!cur && month > today.slice(0, 7)) return null;
  const day = cur ? Number(today.slice(8, 10)) : days(y, m);
  const pday = cur ? Math.min(day, days(py, pm)) : days(py, pm);
  const sum = (start, end) => summarize({ txs, accounts, accountId, start, end, base, rates }).expense;
  const prevStart = `${py}-${pad(pm)}-01`;
  if (!sum(prevStart, `${py}-${pad(pm)}-${pad(days(py, pm))}`)) return null;
  const now = sum(`${month}-01`, `${month}-${pad(day)}`), prev = sum(prevStart, `${py}-${pad(pm)}-${pad(pday)}`);
  return { now, prev, diff: now - prev, day: cur ? pday : null, prevMonth: pm - 1 };
}

// Накопичені витрати по днях місяця (для графіка «Темп витрат»): масив довжиною в кількість днів,
// [i] — сума витрат з 1-го по (i+1)-ше число, у базовій валюті. upTo — останній день, що рахується (решта — null).
export function dailyCumulative({ txs, accounts, month, base, rates, upTo = null }) {
  const [y, m] = month.split('-').map(Number);
  const n = new Date(y, m, 0).getDate();
  const accCur = new Map(accounts.map((a) => [a.id, a.currency]));
  const day = new Array(n).fill(0);
  for (const t of txs) {
    if (t.type !== 'expense' || t.date.slice(0, 7) !== month) continue;
    day[+t.date.slice(8, 10) - 1] += convert(t.amount, accCur.get(t.accountId) ?? base, base, base, rates);
  }
  let acc = 0;
  return day.map((v, i) => (upTo && i + 1 > upTo ? null : (acc += v)));
}

// «Можна витратити сьогодні» (P1, ідея Hold): денна норма бюджету на решту місяця, від сьогодні включно.
// Лише для поточного місяця (today у межах місяця monthEnd), інакше null. Округлення вниз до копійки.
export function dailyAllowance({ limit, spent, today, monthEnd }) {
  if (!today || !monthEnd || today.slice(0, 7) !== monthEnd.slice(0, 7) || today > monthEnd) return null;
  const daysLeft = Number(monthEnd.slice(8, 10)) - Number(today.slice(8, 10)) + 1;
  return { perDay: Math.floor(Math.max(0, limit - spent) / daysLeft), daysLeft };
}

// Підказка категорії за коментарем (P1): точний збіг нормалізованого коментаря серед операцій того ж типу;
// найчастіша категорія, при рівності — найсвіжіша. Коментар < 2 символів або збігів немає — null. Нічого не підставляє сама.
export const normNote = (s) => String(s ?? '').trim().toLowerCase().replace(/\s+/g, ' ').replace(/ё/g, 'е').replace(/[’ʼ`]/g, "'");
export function suggestCategory(txs, { note, type }) {
  const q = normNote(note);
  if (q.length < 2) return null;
  const st = new Map(); // categoryId -> {n, last}
  for (const t of txs) {
    if (t.type !== type || !t.categoryId || normNote(t.note) !== q) continue;
    const s = st.get(t.categoryId) ?? { n: 0, last: '' };
    s.n++;
    const when = `${t.date}|${String(t.createdAt ?? 0).padStart(15, '0')}`;
    if (when > s.last) s.last = when;
    st.set(t.categoryId, s);
  }
  let best = null;
  for (const [id, s] of st) if (!best || s.n > best.n || (s.n === best.n && s.last > best.last)) best = { id, ...s };
  return best?.id ?? null;
}

// Попередження бюджету після запису (P1): 'over' — перейшли 100 %, 'near' — перейшли 85 %, інакше null (лише при перетині).
export function budgetCrossing({ before, after, limit }) {
  if (!(limit > 0) || !(after > before)) return null;
  const b = before / limit, a = after / limit;
  if (b <= 1 && a > 1) return 'over';
  if (b < 0.85 && a >= 0.85) return 'near';
  return null;
}

// «Інші категорії» (прохання Дениса 2026-12-07): скільки лишилось загального бюджету на категорії БЕЗ власного бюджету.
// Ліміт = загальний − сума бюджетів категорій; витрачено = загальні витрати − витрати в категоріях зі своїм бюджетом.
// progress — результат budgetProgress. Немає загального або жодного категорійного — null.
export function restBudget(progress) {
  const g = progress.find((b) => !b.categoryId);
  const cats = progress.filter((b) => b.categoryId);
  if (!g || !cats.length) return null;
  const amount = g.amount - cats.reduce((s, b) => s + b.amount, 0);
  const spent = Math.max(0, g.spent - cats.reduce((s, b) => s + b.spent, 0));
  // noRoom: бюджети категорій уже забрали весь загальний (або більше) — це не перевищення, а «місця не лишилось»
  return { id: g.id, rest: true, categoryId: null, amount, spent, left: amount - spent, noRoom: amount <= 0, ratio: amount > 0 ? spent / amount : 0 };
}

// ---------- Регулярні платежі (P2-4, 2026-12-08) ----------
// item: { id, type, categoryId, amount, currency, every: 'month'|'year'|'week', day, month?, start, active, lastDate }
// day: 1–31 для month/year (29–31 у коротшому місяці → останній день), 1–7 для week (1 = понеділок).
const p2 = (n) => String(n).padStart(2, '0');
const dim = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate(); // m: 1–12
export const isoAdd = (s, n) => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
const dayDiff = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / 864e5);

// Наступна дата платежу строго після `after` (і не раніше start).
export function nextDue(item, after) {
  const startPrev = item.start ? isoAdd(item.start, -1) : null;
  const from = startPrev && startPrev > after ? startPrev : after;
  let [y, m] = from.split('-').map(Number);
  if (item.every === 'week') {
    const [yy, mm, dd] = from.split('-').map(Number);
    const wd = new Date(Date.UTC(yy, mm - 1, dd)).getUTCDay() || 7; // 1 = пн … 7 = нд
    const want = Math.min(7, Math.max(1, item.day || 1));
    return isoAdd(from, ((want - wd + 7) % 7) || 7);
  }
  for (let i = 0; i < 30; i++) {
    const mm = item.every === 'year' ? item.month || 1 : m;
    const d = `${y}-${p2(mm)}-${p2(Math.min(item.day || 1, dim(y, mm)))}`;
    if (d > from) return d;
    if (item.every === 'year') y++;
    else if (++m > 12) { m = 1; y++; }
  }
  return null;
}

// Операція, що «закриває» платіж на дату date: спершу записана з цього платежу (recurringId, ±3 дні — сума неважлива,
// бо її могли змінити), потім з monobank (bankId), потім ручні — та сама категорія й тип, сума ±5 %, дата ±3 дні.
// conv(t, item) — сума операції у валюті платежу (за замовчуванням t.amount). Повертає id або null.
export function recurringMatch(item, date, txs, conv = (t) => t.amount) {
  const near = (t) => Math.abs(dayDiff(t.date, date)) <= 3;
  const own = txs.find((t) => t.recurringId === item.id && near(t));
  if (own) return own.id;
  const ok = (t) => !t.recurringId && t.type === item.type && t.categoryId === item.categoryId && near(t)
    && Math.abs(conv(t, item) - item.amount) <= item.amount * 0.05;
  return (txs.find((t) => ok(t) && t.bankId) ?? txs.find((t) => ok(t) && !t.bankId))?.id ?? null;
}

// Що чекає на дотик на Огляді: [{ item, date, status: 'due'|'overdue' }] — по одній (найсвіжішій) даті на платіж,
// що ≤ today, ще не закрита (date > lastDate) і без операції-відповідника. Спершу прострочені, потім за сумою.
// withPaid: true — додає й закриті операцією { status: 'paid', txId } (щоб тихо оновити lastDate).
export function dueRecurring(items, txs, today, { conv, withPaid = false } = {}) {
  const res = [];
  for (const item of items) {
    if (!item.active || !(item.amount > 0)) continue;
    let d = nextDue(item, item.lastDate ?? '0000-01-01');
    if (!d || d > today) continue;
    for (let n = nextDue(item, d); n && n <= today; n = nextDue(item, d)) d = n;
    const txId = recurringMatch(item, d, txs, conv);
    if (txId) { if (withPaid) res.push({ item, date: d, status: 'paid', txId }); continue; }
    res.push({ item, date: d, status: d < today ? 'overdue' : 'due' });
  }
  const rank = (x) => (x.status === 'overdue' ? 0 : x.status === 'due' ? 1 : 2);
  return res.sort((a, b) => rank(a) - rank(b) || b.item.amount - a.item.amount);
}

// Скільки йде на регулярні витрати: { month, year } у базовій валюті (тиждень ×52/12, рік ÷12), лише активні витрати.
export function recurringTotals(items, rates, base) {
  let month = 0;
  for (const it of items) {
    if (!it.active || it.type !== 'expense') continue;
    const v = convert(it.amount, it.currency ?? base, base, base, rates);
    month += it.every === 'year' ? v / 12 : it.every === 'week' ? (v * 52) / 12 : v;
  }
  return { month: Math.round(month), year: Math.round(month * 12) };
}

// Підказка «Схоже на регулярний» (як у Copilot): однаковий коментар + категорія, одна операція на місяць
// ≥ 3 місяці поспіль (останній — поточний або минулий), сума ±5 %, день ±3. Нічого не створює саме.
export function guessRecurring(txs, today, items = []) {
  const groups = new Map();
  for (const t of txs) {
    if (t.type !== 'expense' || t.recurringId || !t.categoryId) continue;
    const n = normNote(t.note);
    if (n.length < 2) continue;
    const k = `${t.categoryId}|${n}`;
    (groups.get(k) ?? groups.set(k, []).get(k)).push(t);
  }
  const ym = (s) => { const [y, m] = s.split('-').map(Number); return y * 12 + m - 1; };
  const now = ym(today);
  const out = [];
  for (const list of groups.values()) {
    const byM = new Map();
    for (const t of list) { const k = ym(t.date); byM.set(k, byM.has(k) ? null : t); } // двічі на місяць — не щомісячний
    let end = byM.get(now) ? now : byM.get(now - 1) ? now - 1 : null;
    if (end === null) continue;
    const run = [];
    for (let k = end; byM.get(k); k--) run.push(byM.get(k));
    if (run.length < 3) continue;
    const last = run[0];
    const days = run.map((t) => +t.date.slice(8, 10));
    if (run.some((t) => Math.abs(t.amount - last.amount) > last.amount * 0.05)) continue;
    if (Math.max(...days) - Math.min(...days) > 6 || days.some((d) => Math.abs(d - days[0]) > 3)) continue;
    if (items.some((it) => it.categoryId === last.categoryId && Math.abs(it.amount - last.amount) <= last.amount * 0.05)) continue;
    out.push({ name: last.note.trim(), categoryId: last.categoryId, type: 'expense', amount: last.amount, accountId: last.accountId, day: days[0], every: 'month', months: run.length });
  }
  return out.sort((a, b) => b.amount - a.amount);
}
