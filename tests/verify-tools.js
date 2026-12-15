const assert = require('assert');
const path = require('path');
const root = path.join(__dirname, '..');

const mp = require(path.join(root, 'mpprofit/app.js'));
const rem = require(path.join(root, 'remont/app.js'));
const docs = require(path.join(root, 'docs/app.js'));
const clean = require(path.join(root, 'cleaning/app.js'));
const real = require(path.join(root, 'realtor/app.js'));
const tutor = require(path.join(root, 'tutor/app.js'));
const photo = require(path.join(root, 'photo/app.js'));

function approx(actual, expected, eps, label) {
  const e = eps === undefined ? 0.6 : eps;
  if (Math.abs(actual - expected) > e) throw new Error(label + ': expected ' + expected + ', got ' + actual);
  console.log('OK', label, actual);
}

// MPProfit v1.1: максимум ДРР и месячный прогноз
let inp = Object.assign({}, mp.EXAMPLES.cosmetics, { monthlyUnits: 100, monthlyFixedCosts: 5000 });
let r = mp.calculate(inp);
approx(r.profit, 413.94, 0.05, 'mp cosmetics profit');
approx(r.breakeven, 867.53, 0.05, 'mp cosmetics breakeven');
approx(r.maxAdPct, 15.78, 0.05, 'mp max ad pct');
approx(r.monthlyProfit, 36394.09, 0.1, 'mp monthly profit');

// РемонтСмета: площади, итоги и график платежей
r = rem.calculate({
  length: 4.5, width: 4.0, height: 2.7, openings: 3.2, repairType: 'capital',
  prepRate: 850, wallWorkRate: 850, floorWorkRate: 850, ceilWorkRate: 550, dismantleRate: 250,
  floorFinish: 'laminat', floorMatPrice: 650,
  wallFinish: 'oboi', wallMatPrice: 620,
  ceilFinish: 'paint', ceilMatPrice: 260,
  reservePct: 10, electroPoints: 6, electroPrice: 2500, plumbingPoints: 0, plumbingPrice: 4000,
  garbageBags: 4, garbagePrice: 800, dismantleEnabled: false,
  discountPct: 0, contingencyPct: 10, advancePct: 20, finalPct: 10
});
approx(r.floorArea, 18, 0.001, 'remont floor area');
approx(r.netWalls, 42.7, 0.001, 'remont walls area');
approx(r.worksTotal, 103673.25, 0.01, 'remont works total');
approx(r.materialsTotal, 47139.4, 0.01, 'remont materials total');
approx(r.total, 185913.92, 0.05, 'remont grand total');
approx(r.paymentStages.advanceAmount, 37182.78, 0.1, 'remont advance 20%');
approx(r.paymentStages.midStageAmount, 130139.74, 0.1, 'remont mid stage 70%');
approx(r.paymentStages.finalStageAmount, 18591.39, 0.1, 'remont final 10%');

// АктОмат: сумма прописью, налоги, журнал
const cases = [
  [0, 'ноль рублей ноль копеек'],
  [1, 'один рубль ноль копеек'],
  [21, 'двадцать один рубль ноль копеек'],
  [1000, 'одна тысяча рублей ноль копеек'],
  [21000, 'двадцать одна тысяча рублей ноль копеек'],
  [1234.56, 'одна тысяча двести тридцать четыре рубля пятьдесят шесть копеек'],
  [1234567, 'один миллион двести тридцать четыре тысячи пятьсот шестьдесят семь рублей ноль копеек']
];
for (const [n, exp] of cases) {
  assert.strictEqual(docs.moneyWords(n), exp, 'words ' + n);
  console.log('OK words', n);
}
r = docs.calculate({ qty: 1, unitPrice: 15000, discountPct: 0, prepayPct: 50, bankFeePct: 0, executorType: 'self', clientType: 'company', taxRatePct: 6 });
approx(r.taxRate, 6, 0.001, 'docs tax self->company');
approx(r.net, 14100, 0.01, 'docs net');
const jt = docs.journalTotals([
  { input: { docDate: '2026-12-03' }, result: { total: 15000, taxAmount: 900 } },
  { input: { docDate: '2026-12-10' }, result: { total: 9000, taxAmount: 360 } },
  { input: { docDate: '2026-11-10' }, result: { total: 5000, taxAmount: 300 } }
], '2026-12');
assert.strictEqual(jt.count, 2);
approx(jt.total, 24000, 0.01, 'journal december total');
approx(jt.taxAmount, 1260, 0.01, 'journal december tax');

// ЧистыйРасчёт
r = clean.calculate({
  area: 54, cleanType: 'general', baseRate: 160, dirtLevel: 'normal', furnitureLevel: 'normal',
  bathrooms: 2, bathroomPrice: 500, minOrder: 2500, windows: 4, windowPrice: 600,
  balconies: 0, balconyPrice: 1200, sofas: 0, sofaPrice: 1800,
  kitchenDegrease: true, kitchenPrice: 1500, fridgeInside: false, fridgePrice: 700,
  ovenInside: false, ovenPrice: 900, ecoChemistry: false, hasPets: false, urgent: false, discountPct: 0
});
approx(r.total, 13040, 0.05, 'cleaning total');
assert.strictEqual(r.team, 2);
console.log('OK cleaning team', r.team, 'checklist items', r.checklist.length);
const taskLabels = r.checklist.filter(i => !i.zone).map(i => i.label).slice(0, 2);
const report = clean.buildClientReport(r, taskLabels);
assert.ok(report.includes('Выполнено пунктов чек-листа: 2 из'));
assert.ok(report.includes('✓ ' + taskLabels[0]));
console.log('OK cleaning client report');

// ОбъектГотов v1.1: ипотека, переплата, долг, документы сделки
approx(real.monthlyPayment(1000000, 12, 1), 88848.79, 1.0, 'realtor annuity 1y');
r = real.calculate({
  price: 12500000, totalArea: 58.4, downPaymentPct: 20, mortgageRatePct: 17,
  mortgageYears: 25, subsidy: 0, closingPct: 1, agentFeePct: 2, monthlyIncome: 400000
});
approx(r.pricePerM2, 214041.10, 0.05, 'realtor price per m2');
approx(r.downPayment, 2500000, 0.01, 'realtor down payment');
approx(r.overpayment, 33133898, 5, 'realtor overpayment');
approx(r.incomePaymentSharePct, 35.94, 0.05, 'realtor income share pct');
if (!(r.balanceAfter5Years > 9000000 && r.balanceAfter5Years < r.loanPrincipal)) throw new Error('balance5 range: ' + r.balanceAfter5Years);
if (!(r.balanceAfter10Years < r.balanceAfter5Years)) throw new Error('balance10 should be lower');
console.log('OK realtor balances', r.balanceAfter5Years, r.balanceAfter10Years);
assert.ok(real.dealChecklist({ price: 1, downPaymentPct: 20, subsidy: 0 }).length >= 6);
assert.ok(real.dealChecklist({ price: 1, downPaymentPct: 20, subsidy: 500000 }).some(s => s.includes('материнского капитала')));
console.log('OK realtor deal checklist');

// УрокАбонемент: расписание с пропущенной датой и деньги по месяцам
const schedule = tutor.generateSchedule('2026-12-14', [1, 3, 5], 6, 1);
assert.deepStrictEqual(schedule.map(s => s.date), ['2026-12-16', '2026-12-18', '2026-12-21', '2026-12-23', '2026-12-25', '2026-12-28']);
console.log('OK tutor schedule', schedule.map(s => s.date).join(', '));
assert.strictEqual(tutor.findNextLesson(schedule, '2026-12-20').date, '2026-12-21');
assert.strictEqual(tutor.findNextLesson(schedule, '2026-12-29'), null);
console.log('OK tutor next lesson');
r = tutor.calculate({
  lessonPrice: 3000, lessonsCount: 8, discountPct: 10, startDate: '2026-12-14',
  weekdays: [1, 3, 5], holidaysCount: 1, format: 'online', travelPerLesson: 0
});
approx(r.total, 21600, 0.01, 'tutor package total');
approx(r.perLesson, 2700, 0.01, 'tutor per lesson');
assert.strictEqual(r.schedule.length, 8);
assert.ok(r.monthly.length >= 1);
console.log('OK tutor monthly', JSON.stringify(r.monthly));

// ФотоСмета
r = photo.calculate({
  hours: 8, hourRate: 5000, secondShooterHours: 0, secondShooterRate: 3000,
  extraPhotos: 0, extraPhotoPrice: 300, videoMinutes: 0, videoPricePerMin: 1500,
  extraLocations: 1, locationPrice: 3000, travelKm: 0, includedKm: 20, pricePerKm: 40,
  albumIncluded: false, albumPrice: 12000, droneIncluded: false, dronePrice: 8000,
  rushLevel: 'none', discountPct: 0, prepayPct: 30, shootDayPct: 50
});
approx(r.total, 43000, 0.01, 'photo total');
approx(r.prepay, 12900, 0.01, 'photo prepay 30%');
approx(r.perHour, 5375, 0.01, 'photo per hour');
assert.deepStrictEqual(r.paymentStages.map(s => s.amount), [12900, 21500, 8600]);
console.log('OK photo payment stages');

console.log('\nALL CHECKS PASSED');
