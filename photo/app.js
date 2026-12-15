/* ФотоСмета — смета съёмки. Модель доступна в Node. */

var SHOOT_TYPES = {
  wedding: { hourRate: 5000, label: 'Свадебная съёмка' },
  family: { hourRate: 3500, label: 'Семейная / портретная съёмка' },
  business: { hourRate: 6000, label: 'Бизнес / предметная съёмка' },
  reportage: { hourRate: 3000, label: 'Репортажная съёмка' }
};

var RUSH_MULTIPLIERS = { none: 1, week: 1.25, express: 1.5 };

function num(v) { var n = parseFloat(v); return isFinite(n) && n > 0 ? n : 0; }
function isOn(v) { return v === true || v === 'on' || v === 'true'; }
function round2(v) { return Math.round(v * 100) / 100; }

function calculate(inp) {
  var lines = [];
  function add(label, amount) {
    var a = round2(amount);
    if (a > 0) lines.push({ label: label, amount: a });
  }

  add('Съёмка: ' + num(inp.hours) + ' ч × ' + num(inp.hourRate) + ' ₽', num(inp.hours) * num(inp.hourRate));
  if (num(inp.secondShooterHours) > 0) {
    add('Второй фотограф: ' + num(inp.secondShooterHours) + ' ч', num(inp.secondShooterHours) * num(inp.secondShooterRate));
  }
  if (num(inp.extraPhotos) > 0) {
    add('Дополнительная ретушь: ' + num(inp.extraPhotos) + ' фото', num(inp.extraPhotos) * num(inp.extraPhotoPrice));
  }
  if (num(inp.videoMinutes) > 0) {
    add('Видео: ' + num(inp.videoMinutes) + ' мин', num(inp.videoMinutes) * num(inp.videoPricePerMin));
  }
  if (num(inp.extraLocations) > 0) {
    add('Дополнительные локации: ' + num(inp.extraLocations), num(inp.extraLocations) * num(inp.locationPrice));
  }
  var billableKm = Math.max(0, num(inp.travelKm) - num(inp.includedKm));
  if (billableKm > 0) add('Выезд сверх лимита: ' + billableKm + ' км', billableKm * num(inp.pricePerKm));
  if (isOn(inp.albumIncluded)) add('Фотокнига', num(inp.albumPrice));
  if (isOn(inp.droneIncluded)) add('Съёмка с дрона', num(inp.dronePrice));

  var subtotal = lines.reduce(function (s, l) { return s + l.amount; }, 0);
  var rushMultiplier = RUSH_MULTIPLIERS[inp.rushLevel] || 1;
  var rushFee = round2(subtotal * (rushMultiplier - 1));
  if (rushFee > 0) lines.push({ label: 'Срочная обработка (×' + rushMultiplier + ')', amount: rushFee });

  var afterRush = subtotal + rushFee;
  var discountAmount = round2(afterRush * num(inp.discountPct) / 100);
  if (discountAmount > 0) lines.push({ label: 'Скидка', amount: -discountAmount });

  var total = round2(afterRush - discountAmount);
  var prepayPct = Math.min(100, num(inp.prepayPct));
  var prepay = round2(total * prepayPct / 100);
  var shootDayPct = Math.min(num(inp.shootDayPct), Math.max(0, 100 - prepayPct));
  var deliveryPct = Math.max(0, 100 - prepayPct - shootDayPct);
  var shootDayAmount = round2(total * shootDayPct / 100);
  var paymentStages = [
    { label: 'Предоплата за бронь даты (' + prepayPct + '%)', amount: prepay },
    { label: 'В день съёмки (' + shootDayPct + '%)', amount: shootDayAmount },
    { label: 'При передаче готового материала (' + deliveryPct + '%)', amount: round2(total - prepay - shootDayAmount) }
  ].filter(function (s) { return s.amount > 0 || total === 0; });

  return {
    lines: lines,
    subtotal: round2(subtotal),
    rushFee: rushFee,
    discountAmount: discountAmount,
    total: total,
    prepay: prepay,
    remain: round2(total - prepay),
    perHour: num(inp.hours) > 0 ? round2(total / num(inp.hours)) : 0,
    billableKm: billableKm, paymentStages: paymentStages
  };
}

var moneyFmt = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 });
function fmtMoney(v) { return isFinite(v) ? moneyFmt.format(v) : '—'; }

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { calculate: calculate, SHOOT_TYPES: SHOOT_TYPES, RUSH_MULTIPLIERS: RUSH_MULTIPLIERS };
}

/* ---------- DOM ---------- */
if (typeof document !== 'undefined') {
  var FIELD_IDS = [
    'eventName', 'eventDate', 'shootType', 'hours', 'hourRate', 'deliveryDays',
    'includedPhotos', 'extraPhotos', 'extraPhotoPrice', 'videoMinutes', 'videoPricePerMin',
    'extraLocations', 'locationPrice', 'secondShooterHours', 'secondShooterRate',
    'travelKm', 'includedKm', 'pricePerKm', 'rushLevel', 'discountPct', 'prepayPct', 'shootDayPct',
    'albumIncluded', 'droneIncluded', 'albumPrice', 'dronePrice'
  ];
  var els = {};
  FIELD_IDS.forEach(function (id) { els[id] = document.getElementById(id); });
  var lastResult = null;
  var lastInput = null;

  function readInput() {
    var inp = {};
    FIELD_IDS.forEach(function (id) {
      if (!els[id]) return;
      inp[id] = els[id].type === 'checkbox' ? els[id].checked : els[id].value;
    });
    return inp;
  }

  function fmtDateRu(iso) {
    if (!iso) return '—';
    var p = String(iso).split('-');
    return p.length === 3 ? p[2] + '.' + p[1] + '.' + p[0] : iso;
  }

  function recalc() {
    lastInput = readInput();
    lastResult = calculate(lastInput);

    document.getElementById('grandTotal').textContent = fmtMoney(lastResult.total);
    document.getElementById('perHourValue').textContent = lastResult.perHour > 0
      ? '≈ ' + fmtMoney(lastResult.perHour) + ' за час съёмки' : '';
    document.getElementById('prepayValue').textContent = fmtMoney(lastResult.prepay);
    document.getElementById('remainValue').textContent = fmtMoney(lastResult.remain);
    document.getElementById('deliveryValue').textContent = (lastInput.deliveryDays || '—') + ' дн.';
    document.getElementById('includedNote').textContent =
      'В пакет включено: ' + (lastInput.includedPhotos || 0) + ' обработанных фотографий' +
      (num(lastInput.includedKm) > 0 ? ', выезд до ' + lastInput.includedKm + ' км' : '') + '.';

    var body = document.getElementById('linesBody');
    body.innerHTML = '';
    lastResult.lines.forEach(function (l) {
      var tr = document.createElement('tr');
      tr.innerHTML = '<td></td><td>' + (l.amount < 0 ? '− ' : '') + fmtMoney(Math.abs(l.amount)) + '</td>';
      tr.children[0].textContent = l.label;
      body.appendChild(tr);
    });
    var stagesBody = document.getElementById('stagesBody');
    stagesBody.innerHTML = '';
    lastResult.paymentStages.forEach(function (s) {
      var tr = document.createElement('tr');
      tr.innerHTML = '<td></td><td>' + fmtMoney(s.amount) + '</td>';
      tr.children[0].textContent = s.label;
      stagesBody.appendChild(tr);
    });

    var totalTr = document.createElement('tr');
    totalTr.className = 'total-row';
    totalTr.innerHTML = '<td><strong>Итого</strong></td><td><strong>' + fmtMoney(lastResult.total) + '</strong></td>';
    body.appendChild(totalTr);
  }

  function setStatus(t) { document.getElementById('formStatus').textContent = t; }

  function summaryText() {
    var inp = lastInput, r = lastResult;
    var lines = [];
    lines.push('КОММЕРЧЕСКОЕ ПРЕДЛОЖЕНИЕ — ' + (inp.eventName || 'съёмка'));
    lines.push('Дата: ' + fmtDateRu(inp.eventDate) + ' · тип: ' + ((SHOOT_TYPES[inp.shootType] || {}).label || '') +
      ' · ' + (inp.hours || '—') + ' ч · готовность: ' + (inp.deliveryDays || '—') + ' дн.');
    lines.push('');
    lines.push('В стоимость включено: ' + (inp.includedPhotos || 0) + ' обработанных фотографий' +
      (num(inp.includedKm) > 0 ? ', выезд до ' + inp.includedKm + ' км' : '') + '.');
    lines.push('');
    lines.push('СМЕТА');
    r.lines.forEach(function (l) { lines.push('• ' + l.label + ' — ' + fmtMoney(l.amount)); });
    lines.push('');
    lines.push('Итого: ' + fmtMoney(r.total));
    lines.push('Предоплата для брони даты (' + (inp.prepayPct || 0) + '%): ' + fmtMoney(r.prepay));
    lines.push('Остаток в день съёмки: ' + fmtMoney(r.remain));
    lines.push('');
    lines.push('ЭТАПЫ ОПЛАТЫ');
    r.paymentStages.forEach(function (s) { lines.push('• ' + s.label + ' — ' + fmtMoney(s.amount)); });
    return lines.join('\n');
  }

  function init() {
    if (window.workToolsShare) {
      var sharedState = window.workToolsShare.stateFromHash();
      if (sharedState) {
        Object.keys(sharedState).forEach(function (k) {
          if (!els[k]) return;
          if (els[k].type === 'checkbox') els[k].checked = !!sharedState[k];
          else els[k].value = sharedState[k];
        });
      }
    }

    FIELD_IDS.forEach(function (id) {
      if (els[id]) {
        els[id].addEventListener('input', recalc);
        els[id].addEventListener('change', recalc);
      }
    });

    els.shootType.addEventListener('change', function () {
      var st = SHOOT_TYPES[els.shootType.value];
      if (st) els.hourRate.value = st.hourRate;
      recalc();
    });

    document.getElementById('shareBtn').addEventListener('click', function () {
      recalc();
      if (!window.workToolsShare) return;
      window.workToolsShare.copyShareLink(lastInput).then(function () {
        setStatus('Ссылка на эту смету скопирована — отправь её клиенту.');
      }, function () { setStatus('Не удалось скопировать ссылку автоматически.'); });
    });

    document.getElementById('copyBtn').addEventListener('click', function () {
      recalc();
      if (navigator.clipboard) {
        navigator.clipboard.writeText(summaryText()).then(function () {
          setStatus('Коммерческое предложение скопировано.');
        }, function () { setStatus('Не удалось скопировать автоматически.'); });
      }
    });
    document.getElementById('printBtn').addEventListener('click', function () { window.print(); });

    recalc();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
}
