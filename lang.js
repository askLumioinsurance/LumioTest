/* Lumio shared language layer - one place for the language preference and for
   the few strings that appear on more than one page. Page-specific copy still
   lives next to its page; this stops the landing page and the chat from
   drifting apart (they used to store different keys and never read each other).
   Pattern taken from Yuvomi: one locale source, one stored preference. */
(function (global) {
  var KEY = 'lumioLang';
  var LEGACY = 'lumioLandingLang'; // older builds wrote this; still read it

  var SHARED = {
    en: {
      brand: 'Lumio', tagline: 'Hong Kong insurance, explained plainly',
      disclaimer: 'Education only, not personal advice.',
      privacy: 'Privacy & data', back: 'Back', remove: 'Remove', close: 'Close',
      transNote: 'AI translation of the English source. Where wording matters, the English text is authoritative.'
    },
    tc: {
      brand: 'Lumio', tagline: '香港保險，講得清楚',
      disclaimer: '只作教育用途，並非個人化建議。',
      privacy: '私隱與資料', back: '返回', remove: '移除', close: '關閉',
      transNote: '此為英文原文的 AI 翻譯。如字眼有出入，以英文原文為準。'
    },
    sc: {
      brand: 'Lumio', tagline: '香港保险，讲得清楚',
      disclaimer: '只作教育用途，并非个人化建议。',
      privacy: '隐私与数据', back: '返回', remove: '移除', close: '关闭',
      transNote: '这是英文原文的 AI 翻译。如措辞有出入，以英文原文为准。'
    }
  };

  function norm(l) { return l === 'tc' || l === 'sc' || l === 'en' ? l : null; }

  function stored() {
    try {
      var v = norm(localStorage.getItem(KEY)) || norm(localStorage.getItem(LEGACY));
      if (v) return v;
    } catch (_) {}
    return null;
  }

  function fromUrl() {
    try { return norm(new URLSearchParams(location.search).get('lang')); } catch (_) { return null; }
  }

  function fromBrowser() {
    var nav = (navigator.language || '').toLowerCase();
    if (nav.indexOf('zh') === 0) return (nav.indexOf('hans') !== -1 || nav.indexOf('cn') !== -1 || nav.indexOf('sg') !== -1) ? 'sc' : 'tc';
    return 'en';
  }

  function pick(fallback) {
    return norm(fallback) || fromUrl() || stored() || fromBrowser();
  }

  function set(lang) {
    var l = norm(lang) || 'en';
    try { localStorage.setItem(KEY, l); localStorage.setItem(LEGACY, l); } catch (_) {}
    return l;
  }

  function t(lang, key) {
    var table = SHARED[norm(lang) || 'en'] || SHARED.en;
    return table[key] != null ? table[key] : (SHARED.en[key] || '');
  }

  function clear() {
    try {
      Object.keys(localStorage).forEach(function (k) {
        if (k.indexOf('lumio') === 0) localStorage.removeItem(k);
      });
    } catch (_) {}
  }

  global.LumioLang = { pick: pick, set: set, t: t, clear: clear, SHARED: SHARED };
})(window);
