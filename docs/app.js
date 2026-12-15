/* АктОмат — финансовые расчёты и сумма прописью. Доступно в Node. */

function num(v) { var n = parseFloat(v); return isFinite(n) && n > 0 ? n : 0; }
function moneyRound(v) { return Math.round(v * 100) / 100; }

function resolveTaxRate(inp) {
  if (inp.executorType === 'manual') return num(inp.taxRatePct);
  if (inp.executorType === 'ip') return 6;
  /* самозанятый: с физлиц — 4%, с компаний и ИП — 6% */
  return inp.clientType === 'person' ? 4 : 6;
}

function calculate(inp) {
  var gross = num(inp.qty) * num(inp.unitPrice);
  var discountAmount = gross * num(inp.discountPct) / 100;
  var total = moneyRound(gross - discountAmount);
  var prepay = moneyRound(total * num(inp.prepayPct) / 100);
  var taxRate = resolveTaxRate(inp);
  var taxAmount = moneyRound(total * taxRate / 100);
  var bankFee = moneyRound(total * num(inp.bankFeePct) / 100);
  return {
    gross: moneyRound(gross),
    discountAmount: moneyRound(discountAmount),
    total: total,
    prepay: prepay,
    remain: moneyRound(total - prepay),
    taxRate: taxRate,
    taxAmount: taxAmount,
    bankFee: bankFee,
    net: moneyRound(total - taxAmount - bankFee),
    words: moneyWords(total)
  };
}

/* ---------- Сумма прописью по-русски ---------- */
var ONES_M = ['', 'один', 'два', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять'];
var ONES_F = ['', 'одна', 'две', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять'];
var TEENS = ['десять', 'одиннадцать', 'двенадцать', 'тринадцать', 'четырнадцать', 'пятнадцать', 'шестнадцать', 'семнадцать', 'восемнадцать', 'девятнадцать'];
var TENS = ['', '', 'двадцать', 'тридцать', 'сорок', 'пятьдесят', 'шестьдесят', 'семьдесят', 'восемьдесят', 'девяносто'];
var HUNDREDS = ['', 'сто', 'двести', 'триста', 'четыреста', 'пятьсот', 'шестьсот', 'семьсот', 'восемьсот', 'девятьсот'];
var SCALES = [
  { forms: ['', '', ''], gender: 'm' },
  { forms: ['тысяча', 'тысячи', 'тысяч'], gender: 'f' },
  { forms: ['миллион', 'миллиона', 'миллионов'], gender: 'm' },
  { forms: ['миллиард', 'миллиарда', 'миллиардов'], gender: 'm' }
];

function pluralForm(n, forms) {
  var n10 = n % 10, n100 = n % 100;
  if (n10 === 1 && n100 !== 11) return forms[0];
  if (n10 >= 2 && n10 <= 4 && (n100 < 10 || n100 >= 20)) return forms[1];
  return forms[2];
}

function threeDigitsWords(n, gender) {
  var ones = gender === 'f' ? ONES_F : ONES_M;
  var parts = [];
  var hundreds = Math.floor(n / 100);
  var rest = n % 100;
  if (hundreds) parts.push(HUNDREDS[hundreds]);
  if (rest >= 10 && rest < 20) {
    parts.push(TEENS[rest - 10]);
  } else {
    if (rest >= 20) parts.push(TENS[Math.floor(rest / 10)]);
    if (rest % 10) parts.push(ones[rest % 10]);
  }
  return parts.join(' ');
}

function numberToWordsRu(n, feminine) {
  n = Math.floor(Math.abs(n));
  if (n === 0) return 'ноль';
  var groups = [];
  var scaleIndex = 0;
  var tmp = n;
  while (tmp > 0) {
    var group = tmp % 1000;
    if (group > 0) {
      var gender = scaleIndex === 0 ? (feminine ? 'f' : 'm') : SCALES[scaleIndex].gender;
      var words = threeDigitsWords(group, gender);
      if (scaleIndex > 0) words += ' ' + pluralForm(group, SCALES[scaleIndex].forms);
      groups.unshift(words);
    }
    tmp = Math.floor(tmp / 1000);
    scaleIndex++;
  }
  return groups.join(' ');
}

function moneyWords(total) {
  var rubles = Math.floor(Math.abs(total));
  var kopecks = Math.round((Math.abs(total) - rubles) * 100);
  if (kopecks === 100) { rubles += 1; kopecks = 0; }
  var rubWord = pluralForm(rubles, ['рубль', 'рубля', 'рублей']);
  var kopWord = pluralForm(kopecks, ['копейка', 'копейки', 'копеек']);
  var kopWords = kopecks === 0 ? 'ноль'
    : kopecks < 10 ? 'ноль ' + numberToWordsRu(kopecks, true)
    : numberToWordsRu(kopecks, true);
  return numberToWordsRu(rubles, false) + ' ' + rubWord + ' ' + kopWords + ' ' + kopWord;
}

function journalTotals(list, monthKey) {
  var totals = { count: 0, total: 0, taxAmount: 0 };
  (list || []).forEach(function (item) {
    var date = item && item.input ? String(item.input.docDate || '') : '';
    if (date.slice(0, 7) !== monthKey || !item.result) return;
    totals.count += 1;
    totals.total += num(item.result.total);
    totals.taxAmount += num(item.result.taxAmount);
  });
  totals.total = moneyRound(totals.total);
  totals.taxAmount = moneyRound(totals.taxAmount);
  return totals;
}

var moneyFmt = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 2, minimumFractionDigits: 0 });
function fmtMoney(v) { return isFinite(v) ? moneyFmt.format(v) : '—'; }

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { calculate: calculate, moneyWords: moneyWords, numberToWordsRu: numberToWordsRu, resolveTaxRate: resolveTaxRate, journalTotals: journalTotals };
}

/* ---------- DOM ---------- */
if (typeof document !== 'undefined') {
  var FIELD_IDS = [
    'executorName', 'executorType', 'executorInn', 'executorBank',
    'clientName', 'clientType', 'clientInn', 'clientSigner',
    'docType', 'docNumber', 'docDate', 'taxRatePct',
    'qty', 'unitPrice', 'discountPct', 'prepayPct', 'bankFeePct',
    'serviceName', 'specialConditions'
  ];
  var els = {};
  FIELD_IDS.forEach(function (id) { els[id] = document.getElementById(id); });
  var lastResult = null;
  var lastInput = null;
  var STORAGE_KEY = 'aktomat-draft-v1';
  var JOURNAL_KEY = 'aktomat-journal-v1';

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

  function fmtDate(iso) {
    if (!iso) return '';
    var p = iso.split('-');
    if (p.length !== 3) return iso;
    return p[2] + '.' + p[1] + '.' + p[0];
  }

  function loadJournal() {
    try {
      var parsed = JSON.parse(localStorage.getItem(JOURNAL_KEY) || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) { return []; }
  }

  function saveJournalList(list) {
    try { localStorage.setItem(JOURNAL_KEY, JSON.stringify(list)); } catch (e) { /* ignore */ }
  }

  function docTypeLabel(type) {
    return type === 'act' ? 'Акт' : type === 'contract' ? 'Договор' : 'Счёт';
  }

  function renderJournal() {
    var list = loadJournal();
    var monthKey = String((lastInput && lastInput.docDate) || els.docDate.value || '').slice(0, 7);
    var totals = journalTotals(list, monthKey);
    var totalsEl = document.getElementById('journalTotals');
    var host = document.getElementById('journalList');
    if (!host) return;

    totalsEl.textContent = totals.count > 0
      ? 'За месяц ' + monthKey + ': документов — ' + totals.count +
        ', сумма — ' + fmtMoney(totals.total) +
        ', налог ориентировочно — ' + fmtMoney(totals.taxAmount) + '.'
      : 'За текущий месяц документов нет. Сохраняй каждый выставленный документ кнопкой слева.';

    host.innerHTML = '';
    if (!list.length) {
      host.innerHTML = '<p class="hint">Журнал пуст.</p>';
      return;
    }

    list.forEach(function (item, index) {
      var div = document.createElement('div');
      div.className = 'journal-item';
      div.innerHTML =
        '<div class="j-name">' + escapeHtml(item.name) + '</div>' +
        '<div class="j-meta">' + escapeHtml(item.input.docDate || '') + ' · ' + fmtMoney(item.result.total) + '</div>' +
        '<div class="row-actions">' +
          '<button type="button" class="small-btn" data-jload="' + index + '">Загрузить</button>' +
          '<button type="button" class="small-btn" data-jdelete="' + index + '">Удалить</button>' +
        '</div>';
      host.appendChild(div);
    });

    host.querySelectorAll('[data-jload]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var item = loadJournal()[Number(btn.getAttribute('data-jload'))];
        if (!item) return;
        Object.keys(item.input).forEach(function (k) { if (els[k]) els[k].value = item.input[k]; });
        recalc(false);
        renderJournal();
        setStatus('Документ из журнала загружен.');
      });
    });
    host.querySelectorAll('[data-jdelete]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var next = loadJournal();
        next.splice(Number(btn.getAttribute('data-jdelete')), 1);
        saveJournalList(next);
        renderJournal();
      });
    });
  }

  function exportJournalCsv() {
    var list = loadJournal();
    var lines = ['date;number;type;client;service;total_rub;prepay_rub;remain_rub;tax_rub;net_rub'];
    list.forEach(function (item) {
      var inp = item.input, r = item.result;
      function q(s) { return '"' + String(s || '').replace(/"/g, '""') + '"'; }
      lines.push([
        inp.docDate || '', inp.docNumber || '', docTypeLabel(inp.docType),
        q(inp.clientName), q(inp.serviceName),
        r.total, r.prepay, r.remain, r.taxAmount, r.net
      ].join(';'));
    });
    var blob = new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'aktomat-journal.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  function partyBlock(name, inn, extra) {
    var lines = ['<strong>' + escapeHtml(name || '—') + '</strong>'];
    if (inn) lines.push('ИНН: ' + escapeHtml(inn));
    if (extra) lines.push(escapeHtml(extra));
    return lines.join('<br>');
  }

  function docHtml(inp, r) {
    var number = escapeHtml(inp.docNumber || '01');
    var date = fmtDate(inp.docDate);
    var executorStatus = inp.executorType === 'self' ? 'Самозанятый' : inp.executorType === 'ip' ? 'ИП' : 'Исполнитель';
    var discountRow = r.discountAmount > 0
      ? '<tr><td colspan="4" class="right">Скидка: − ' + fmtMoney(r.discountAmount) + '</td></tr>' : '';
    var prepayRow = r.prepay > 0
      ? '<p>Предоплата: ' + fmtMoney(r.prepay) + '. Остаток к оплате: <strong>' + fmtMoney(r.remain) + '</strong>.</p>' : '';

    var table =
      '<table><thead><tr><th>Наименование</th><th>Кол-во</th><th>Цена, ₽</th><th>Сумма, ₽</th></tr></thead>' +
      '<tbody><tr><td>' + escapeHtml(inp.serviceName || '—') + '</td><td>' + escapeHtml(inp.qty || '0') + '</td>' +
      '<td class="right">' + fmtMoney(parseFloat(inp.unitPrice) || 0) + '</td>' +
      '<td class="right">' + fmtMoney(r.gross) + '</td></tr>' + discountRow +
      '<tr><td colspan="3"><strong>ИТОГО</strong></td><td class="right"><strong>' + fmtMoney(r.total) + '</strong></td></tr></tbody></table>';

    var signs =
      '<div class="signs"><div><strong>Исполнитель:</strong><br>' + partyBlock(inp.executorName, inp.executorInn, inp.executorBank) +
      '<div class="sign-line">Подпись / ' + escapeHtml(inp.executorName || '') + '</div></div>' +
      '<div><strong>Клиент:</strong><br>' + partyBlock(inp.clientName, inp.clientInn, '') +
      '<div class="sign-line">Подпись / ' + escapeHtml(inp.clientSigner || inp.clientName || '') + '</div></div></div>';

    if (inp.docType === 'act') {
      return '<h2>Акт выполненных работ / услуг</h2>' +
        '<div class="doc-meta">№ ' + number + ' от ' + date + '</div>' +
        '<p>Исполнитель: ' + partyBlock(inp.executorName, inp.executorInn, '') + '<br>Клиент: ' + partyBlock(inp.clientName, inp.clientInn, '') + '</p>' +
        '<p>Исполнителем выполнены, а клиентом приняты следующие работы / услуги:</p>' + table +
        '<p>Сумма акта: <strong>' + fmtMoney(r.total) + '</strong>.</p>' +
        '<p>Сумма прописью: ' + escapeHtml(r.words) + '.</p>' +
        '<p>Претензий по объёму и качеству услуг стороны не имеют.</p>' + signs;
    }

    if (inp.docType === 'contract') {
      var conditions = (inp.specialConditions || '').trim()
        ? '<p>Особые условия: ' + escapeHtml(inp.specialConditions.trim()) + '</p>'
        : '<p>Срок оказания услуг, этапы и порядок сдачи-приёмки стороны согласуют дополнительно.</p>';
      return '<h2>Договор оказания услуг</h2>' +
        '<div class="doc-meta">№ ' + number + ' от ' + date + '</div>' +
        '<p>1. Стороны. Исполнитель: ' + partyBlock(inp.executorName, inp.executorInn, '') +
        ' (статус: ' + executorStatus + '). Клиент: ' + partyBlock(inp.clientName, inp.clientInn, '') + '.</p>' +
        '<p>2. Предмет договора. Исполнитель обязуется оказать, а клиент — принять и оплатить следующие услуги:</p>' + table +
        '<p>3. Цена договора составляет ' + fmtMoney(r.total) + ' (' + escapeHtml(r.words) + '). ' + prepayRow + '</p>' +
        conditions +
        '<p>4. Расчёты производятся в рублях. Документ можно подписать любым согласованным сторонами способом.</p>' + signs;
    }

    /* invoice */
    var bankLine = inp.executorBank ? '<p>Реквизиты для оплаты: ' + escapeHtml(inp.executorBank) + '</p>' : '';
    return '<h2>Счёт на оплату</h2>' +
      '<div class="doc-meta">№ ' + number + ' от ' + date + '</div>' +
      '<p>Исполнитель: ' + partyBlock(inp.executorName, inp.executorInn, inp.executorBank) + '</p>' +
      '<p>Плательщик: ' + partyBlock(inp.clientName, inp.clientInn, '') + '</p>' + table +
      '<p>Итого к оплате: <strong>' + fmtMoney(r.total) + '</strong></p>' +
      '<p>Сумма прописью: ' + escapeHtml(r.words) + '.</p>' + prepayRow + bankLine +
      signs;
  }

  function recalc(saveState) {
    lastInput = readInput();
    lastResult = calculate(lastInput);

    /* Автоставка налога для самозанятых и ИП — покажем фактически применённую */
    if (lastInput.executorType !== 'manual') els.taxRatePct.value = lastResult.taxRate;

    document.getElementById('sumTotal').textContent = fmtMoney(lastResult.total);
    document.getElementById('sumPrepay').textContent = fmtMoney(lastResult.prepay);
    document.getElementById('sumRemain').textContent = fmtMoney(lastResult.remain);
    document.getElementById('sumTax').textContent = fmtMoney(lastResult.taxAmount) + ' (' + lastResult.taxRate + '%)';
    document.getElementById('sumBankFee').textContent = fmtMoney(lastResult.bankFee);
    document.getElementById('sumNet').textContent = fmtMoney(lastResult.net);

    var html = docHtml(lastInput, lastResult);
    document.getElementById('docPrint').innerHTML = html;
    document.getElementById('docPreview').innerHTML = html;

    if (saveState) {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(lastInput)); } catch (e) { /* ignore */ }
    }
  }

  function setStatus(t) { document.getElementById('formStatus').textContent = t; }

  function init() {
    var today = new Date();
    var iso = today.toISOString().slice(0, 10);
    if (!els.docDate.value) els.docDate.value = iso;

    try {
      var saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        var data = JSON.parse(saved);
        Object.keys(data).forEach(function (k) { if (els[k]) els[k].value = data[k]; });
      }
    } catch (e) { /* ignore */ }

    FIELD_IDS.forEach(function (id) {
      if (els[id]) els[id].addEventListener('input', function () { recalc(true); });
      if (els[id]) els[id].addEventListener('change', function () { recalc(true); });
    });

    document.getElementById('saveJournalBtn').addEventListener('click', function () {
      recalc(false);
      var name = docTypeLabel(lastInput.docType) + ' № ' + (lastInput.docNumber || '—') +
        (lastInput.clientName ? ' · ' + lastInput.clientName : '');
      var list = loadJournal();
      list.unshift({
        name: name,
        input: Object.assign({}, lastInput),
        result: {
          total: lastResult.total, prepay: lastResult.prepay, remain: lastResult.remain,
          taxAmount: lastResult.taxAmount, net: lastResult.net
        },
        savedAt: new Date().toISOString()
      });
      saveJournalList(list);
      renderJournal();
      setStatus('Документ сохранён в журнал.');
    });

    document.getElementById('exportJournalBtn').addEventListener('click', exportJournalCsv);

    document.getElementById('printBtn').addEventListener('click', function () { window.print(); });
    document.getElementById('copyBtn').addEventListener('click', function () {
      recalc(false);
      var text = document.getElementById('docPrint').innerText;
      if (navigator.clipboard) {
        navigator.clipboard.writeText(text).then(function () {
          setStatus('Текст документа скопирован.');
        }, function () { setStatus('Не удалось скопировать автоматически.'); });
      }
    });
    document.getElementById('resetBtn').addEventListener('click', function () {
      try { localStorage.removeItem(STORAGE_KEY); } catch (e) { /* ignore */ }
      window.location.reload();
    });

    recalc(false);
    renderJournal();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
}
