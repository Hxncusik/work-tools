/* ОбъектГотов — ипотека и бюджет покупки. Модель доступна в Node. */

function num(v) { var n = parseFloat(v); return isFinite(n) && n > 0 ? n : 0; }
function round2(v) { return Math.round(v * 100) / 100; }

function monthlyPayment(principal, annualRatePct, years) {
  var months = Math.max(1, Math.round(num(years) * 12));
  var r = num(annualRatePct) / 100 / 12;
  if (principal <= 0) return 0;
  if (r === 0) return principal / months;
  return principal * r / (1 - Math.pow(1 + r, -months));
}

function calculate(inp) {
  var price = num(inp.price);
  var totalArea = num(inp.totalArea);
  var downPayment = price * num(inp.downPaymentPct) / 100;
  var subsidy = num(inp.subsidy);
  var loanPrincipal = Math.max(0, price - downPayment);
  var payment = monthlyPayment(loanPrincipal, inp.mortgageRatePct, inp.mortgageYears);
  var closingCosts = price * num(inp.closingPct) / 100;
  var agentFee = price * num(inp.agentFeePct) / 100;

  return {
    price: price,
    pricePerM2: totalArea > 0 ? round2(price / totalArea) : 0,
    downPayment: round2(downPayment),
    loanPrincipal: round2(loanPrincipal),
    monthlyPayment: round2(payment),
    cashNeeded: round2(Math.max(0, downPayment - subsidy) + closingCosts),
    closingCosts: round2(closingCosts),
    incomeNeeded: round2(payment > 0 ? payment / 0.40 : 0),
    agentFee: round2(agentFee),
    sellerNet: round2(price - agentFee)
  };
}

function splitLines(text) {
  return String(text || '').split(/\r?\n/).map(function (s) { return s.trim(); }).filter(Boolean);
}

var moneyFmt = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 });
function fmtMoney(v) { return isFinite(v) ? moneyFmt.format(v) : '—'; }

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { calculate: calculate, monthlyPayment: monthlyPayment, splitLines: splitLines };
}

/* ---------- DOM ---------- */
if (typeof document !== 'undefined') {
  var FIELD_IDS = [
    'address', 'photoUrl', 'price', 'rooms', 'totalArea', 'livingArea',
    'kitchenArea', 'floor', 'builtYear', 'agentPhone', 'advantages', 'infra',
    'downPaymentPct', 'mortgageRatePct', 'mortgageYears', 'subsidy', 'closingPct', 'agentFeePct'
  ];
  var els = {};
  FIELD_IDS.forEach(function (id) { els[id] = document.getElementById(id); });
  var lastResult = null;
  var lastInput = null;

  function escapeHtml(s) {
    return String(s || '').replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function readInput() {
    var inp = {};
    FIELD_IDS.forEach(function (id) { if (els[id]) inp[id] = els[id].value; });
    return inp;
  }

  function spec(label, value) {
    if (value === '' || value === null || value === undefined) return '';
    return '<div><span>' + label + '</span><strong>' + escapeHtml(value) + '</strong></div>';
  }

  function presentationHtml(inp, r) {
    var advantages = splitLines(inp.advantages);
    var infra = splitLines(inp.infra);
    var roomsText = num(inp.rooms) > 0 ? (num(inp.rooms) === 0 ? 'Студия' : num(inp.rooms) + '-комн.') : '';

    var photo = (inp.photoUrl || '').trim()
      ? '<img src="' + escapeHtml(inp.photoUrl.trim()) + '" alt="Фото объекта">'
      : 'Добавь ссылку на фото объекта здесь';

    var specs =
      spec('Комнаты', roomsText) +
      spec('Общая площадь', inp.totalArea ? inp.totalArea + ' м²' : '') +
      spec('Жилая', inp.livingArea ? inp.livingArea + ' м²' : '') +
      spec('Кухня', inp.kitchenArea ? inp.kitchenArea + ' м²' : '') +
      spec('Этаж', inp.floor) +
      spec('Год постройки', inp.builtYear);

    var advHtml = advantages.length
      ? '<h4>Преимущества</h4><ul>' + advantages.map(function (a) { return '<li>' + escapeHtml(a) + '</li>'; }).join('') + '</ul>' : '';
    var infraHtml = infra.length
      ? '<h4>Инфраструктура рядом</h4><ul>' + infra.map(function (a) { return '<li>' + escapeHtml(a) + '</li>'; }).join('') + '</ul>' : '';

    var mortgageHtml = r.monthlyPayment > 0
      ? '<p><strong>Ипотека:</strong> платёж ≈ ' + fmtMoney(r.monthlyPayment) + ' / мес, первоначальный взнос ' +
        fmtMoney(r.downPayment) + ' (' + escapeHtml(inp.downPaymentPct || '0') + '%), срок ' + escapeHtml(inp.mortgageYears || '—') + ' лет.</p>' : '';

    return '<div class="photo">' + photo + '</div>' +
      '<div class="body">' +
        '<h2>' + escapeHtml(roomsText ? roomsText + ' квартира' : 'Объект') + ' — ' + fmtMoney(r.price) + '</h2>' +
        '<p class="addr">' + escapeHtml(inp.address || '') + '</p>' +
        '<div class="price-line"><span class="p-price">' + fmtMoney(r.price) + '</span>' +
          '<span class="p-per">' + fmtMoney(r.pricePerM2) + ' за м²</span></div>' +
        '<div class="specs">' + specs + '</div>' +
        mortgageHtml + advHtml + infraHtml +
        (inp.agentPhone
          ? '<div class="cta">Записаться на показ: ' + escapeHtml(inp.agentPhone) + '</div>' : '') +
      '</div>';
  }

  function recalc() {
    lastInput = readInput();
    lastResult = calculate(lastInput);

    document.getElementById('pricePerM2').textContent = fmtMoney(lastResult.pricePerM2);
    document.getElementById('monthlyPayment').textContent = fmtMoney(lastResult.monthlyPayment);
    document.getElementById('loanAmount').textContent = fmtMoney(lastResult.loanPrincipal);
    document.getElementById('downPaymentValue').textContent = fmtMoney(lastResult.downPayment);
    document.getElementById('cashNeeded').textContent = fmtMoney(lastResult.cashNeeded);
    document.getElementById('closingCosts').textContent = fmtMoney(lastResult.closingCosts);
    document.getElementById('incomeNeeded').textContent = fmtMoney(lastResult.incomeNeeded);
    document.getElementById('agentFeeValue').textContent = fmtMoney(lastResult.agentFee);
    document.getElementById('sellerNet').textContent = fmtMoney(lastResult.sellerNet);

    document.getElementById('presentation').innerHTML = presentationHtml(lastInput, lastResult);
  }

  function setStatus(t) { document.getElementById('formStatus').textContent = t; }

  function summaryText() {
    var inp = lastInput, r = lastResult;
    var lines = [];
    lines.push((inp.address || 'Объект') + ' — ' + fmtMoney(r.price) + ' (' + fmtMoney(r.pricePerM2) + '/м²)');
    lines.push('Комнат: ' + (inp.rooms || '—') + ', площадь: ' + (inp.totalArea || '—') + ' м², этаж: ' + (inp.floor || '—'));
    lines.push('');
    lines.push('Ипотека: ' + fmtMoney(r.monthlyPayment) + '/мес, взнос ' + fmtMoney(r.downPayment) +
      ', кредит ' + fmtMoney(r.loanPrincipal) + ', наличными нужно ≈ ' + fmtMoney(r.cashNeeded));
    var adv = splitLines(inp.advantages);
    if (adv.length) { lines.push('', 'Преимущества:'); adv.forEach(function (a) { lines.push('• ' + a); }); }
    var infra = splitLines(inp.infra);
    if (infra.length) { lines.push('', 'Рядом:'); infra.forEach(function (a) { lines.push('• ' + a); }); }
    if (inp.agentPhone) lines.push('', 'Показ: ' + inp.agentPhone);
    return lines.join('\n');
  }

  function init() {
    FIELD_IDS.forEach(function (id) {
      if (els[id]) {
        els[id].addEventListener('input', recalc);
        els[id].addEventListener('change', recalc);
      }
    });
    document.getElementById('printBtn').addEventListener('click', function () { window.print(); });
    document.getElementById('copyBtn').addEventListener('click', function () {
      recalc();
      if (navigator.clipboard) {
        navigator.clipboard.writeText(summaryText()).then(function () {
          setStatus('Текст презентации скопирован.');
        }, function () { setStatus('Не удалось скопировать автоматически.'); });
      }
    });
    recalc();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
}
