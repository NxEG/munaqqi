(function () {
  'use strict';
  var ta = document.getElementById('ta');
  var countEl = document.getElementById('count');
  var statusEl = document.getElementById('status');
  var aiStatus = document.getElementById('aiStatus');
  var optDigits = document.getElementById('optDigits');
  var optBlank = document.getElementById('optBlank');
  var optTatweel = document.getElementById('optTatweel');
  var keyEl = document.getElementById('key');

  var AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
  var FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

  function toLatinDigits(s) {
    return s.replace(/[٠-٩۰-۹]/g, function (c) {
      var i = AR_DIGITS.indexOf(c);
      if (i < 0) i = FA_DIGITS.indexOf(c);
      return i < 0 ? c : String(i);
    });
  }

  function clean(input) {
    var s = String(input);
    if (optTatweel.checked) s = s.replace(/\u0640+/g, '');
    if (optDigits.checked) s = toLatinDigits(s);
    s = s.replace(/\u00A0/g, ' ');
    s = s.replace(/[ \t]+/g, ' ');
    s = s.replace(/[ \t]+([،؛؟!.,:])/g, '$1');
    s = s.replace(/([،؛؟!])([^\s\n])/g, '$1 $2');
    s = s.replace(/[ \t]+\n/g, '\n');
    if (optBlank.checked) s = s.replace(/\n{3,}/g, '\n\n').replace(/^\n+/, '').replace(/\n+$/, '');
    return s;
  }


  // ---- حفظ اختيارات التنظيف ----
  var OPTS = { optDigits: 'munaqqi.opt.digits', optBlank: 'munaqqi.opt.blank', optTatweel: 'munaqqi.opt.tatweel' };
  Object.keys(OPTS).forEach(function (id) {
    var el = document.getElementById(id);
    try {
      var v = localStorage.getItem(OPTS[id]);
      if (v === '0') el.checked = false;
      if (v === '1') el.checked = true;
    } catch (e) {}
    el.addEventListener('change', function () {
      try { localStorage.setItem(OPTS[id], el.checked ? '1' : '0'); } catch (e) {}
      refreshCount();
    });
  });

  function counts(s) {
    var words = s.trim() ? s.trim().split(/\s+/).length : 0;
    return { words: words, chars: s.length };
  }

  function ar(n) {
    return String(n).replace(/[0-9]/g, function (d) { return AR_DIGITS[+d]; });
  }

  function refreshCount() {
    var c = counts(ta.value);
    countEl.textContent = 'الكلمات: ' + ar(c.words) + ' · الحروف: ' + ar(c.chars);
  }

  function say(el, text, kind) {
    el.textContent = text;
    el.className = 'status' + (kind ? ' ' + kind : '');
  }

  document.getElementById('clean').addEventListener('click', function () {
    var before = ta.value;
    if (!before.trim()) { say(statusEl, 'مفيش نص لتنظيفه.', 'err'); return; }
    ta.value = clean(before);
    refreshCount();
    var changed = ta.value !== before;
    say(statusEl, changed ? 'اتنظف النص. راجعه قبل النسخ.' : 'النص نضيف أصلًا، مفيش تغيير.', changed ? 'ok' : '');
  });

  document.getElementById('copy').addEventListener('click', function () {
    if (!ta.value) { say(statusEl, 'مفيش نص للنسخ.', 'err'); return; }
    var done = function () { say(statusEl, 'اتنسخ.', 'ok'); };
    var fail = function () { say(statusEl, 'النسخ مش متاح هنا — حدد النص وانسخه بإيدك.', 'err'); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(ta.value).then(done).catch(fail);
    } else { fail(); }
  });

  document.getElementById('clear').addEventListener('click', function () {
    ta.value = '';
    refreshCount();
    say(statusEl, 'اتمسح.', '');
  });

  ta.addEventListener('input', refreshCount);

  keyEl.addEventListener('change', function () {
    try {
      if (keyEl.value.trim()) localStorage.setItem('munaqqi.key', keyEl.value.trim());
      else localStorage.removeItem('munaqqi.key');
    } catch (e) {}
  });

  try {
    var saved = localStorage.getItem('munaqqi.key');
    if (saved) keyEl.value = saved;
  } catch (e) {}

  document.getElementById('fix').addEventListener('click', function () {
    var text = ta.value.trim();
    if (!text) { say(aiStatus, 'اكتب النص الأول.', 'err'); return; }
    var key = (keyEl.value || '').trim();
    if (!key) { say(aiStatus, 'الخدمة الذكية محتاجة مفتاح Gemini — الأساسي شغال بدونها.', 'err'); return; }
    if (!navigator.onLine) { say(aiStatus, 'مفيش إنترنت — الخدمة الذكية مش متاحة دلوقتي، والتنظيف الأساسي شغال عادي.', 'err'); return; }
    say(aiStatus, 'بينفّذ التصحيح…');
    var url = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent';
    var body = {
      contents: [{
        parts: [{ text: 'صحّح الأخطاء الإملائية والنحوية الواضحة في النص العربي التالي، وحافظ على المعنى والتنسيق. رجّع النص المصحّح فقط بدون أي شرح:\n\n' + text }]
      }],
      generationConfig: { temperature: 0.2 }
    };
    fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body) })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (data) {
        var out = data && data.candidates && data.candidates[0] && data.candidates[0].content &&
          data.candidates[0].content.parts && data.candidates[0].content.parts[0] && data.candidates[0].content.parts[0].text;
        if (!out) throw new Error('empty');
        ta.value = out.trim();
        refreshCount();
        say(aiStatus, 'اتصحّح النص بالخدمة الذكية. راجعه قبل الاستخدام.', 'ok');
      })
      .catch(function (e) {
        var m = String(e && e.message || '');
        if (/401|403/.test(m)) say(aiStatus, 'المفتاح مرفوض — الأساسي شغال بدون الخدمة الذكية.', 'err');
        else if (/429/.test(m)) say(aiStatus, 'الكوتة خلصت — الخدمة الذكية مش متاحة دلوقتي، والتنظيف الأساسي شغال عادي.', 'err');
        else say(aiStatus, 'الخدمة الذكية مش متاحة دلوقتي — التنظيف الأساسي شغال عادي.', 'err');
      });
  });

  window.addEventListener('offline', function () { say(aiStatus, 'مفيش إنترنت — الخدمة الذكية مش متاحة دلوقتي، والتنظيف الأساسي شغال عادي.', ''); });

  refreshCount();
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    });
  }
})();
