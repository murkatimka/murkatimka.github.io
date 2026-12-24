(function () {
  'use strict';

  var THEME_COLORS = {
    graphite: '#111214',
    paper: '#F7F7F4'
  };
  var STORAGE_KEY = 'instrument-ui-theme';

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function isSafeUrl(url) {
    if (typeof url !== 'string') return false;
    var trimmed = url.trim();
    return /^(https?:\/\/|mailto:|#)/i.test(trimmed);
  }

  function readStoredTheme() {
    try {
      var saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === 'graphite' || saved === 'paper') return saved;
    } catch (_) {}
    return null;
  }

  function writeStoredTheme(theme) {
    try {
      window.localStorage.setItem(STORAGE_KEY, theme);
    } catch (_) {}
  }

  var themeBtns = Array.from(document.querySelectorAll('[data-set-theme]'));
  var themeMeta = document.querySelector('meta[name="theme-color"]');

  function setTheme(theme, persist) {
    var next = theme === 'paper' ? 'paper' : 'graphite';
    document.documentElement.setAttribute('data-theme', next);
    if (themeMeta) {
      themeMeta.setAttribute('content', THEME_COLORS[next]);
    }
    themeBtns.forEach(function (btn) {
      var active = btn.getAttribute('data-set-theme') === next;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    if (persist !== false) {
      writeStoredTheme(next);
    }
  }

  themeBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      setTheme(btn.getAttribute('data-set-theme'), true);
    });
  });

  var initialTheme = readStoredTheme() || document.documentElement.getAttribute('data-theme') || 'graphite';
  setTheme(initialTheme, false);

  function hydrate(data) {
    if (!data || typeof data !== 'object') return;
    if (data.links && typeof data.links === 'object') {
      document.querySelectorAll('[data-link]').forEach(function (el) {
        var key = el.getAttribute('data-link');
        var url = data.links[key];
        if (isSafeUrl(url)) el.setAttribute('href', url);
      });
    }
    if (data.text && typeof data.text === 'object') {
      document.querySelectorAll('[data-text]').forEach(function (el) {
        var key = el.getAttribute('data-text');
        if (Object.prototype.hasOwnProperty.call(data.text, key)) {
          el.textContent = String(data.text[key]);
        }
      });
    }
  }

  function legacyCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    ta.style.top = '0';
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try {
      ok = document.execCommand('copy');
    } catch (_) {
      ok = false;
    }
    document.body.removeChild(ta);
    return ok;
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).catch(function () {
        return legacyCopy(text);
      });
    }
    return Promise.resolve(legacyCopy(text));
  }

  document.querySelectorAll('[data-copy]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var targetId = btn.getAttribute('data-copy');
      var el = document.getElementById(targetId);
      if (!el) return;
      Promise.resolve(copyText(el.textContent || '')).then(function () {
        if (!btn._origLabel) btn._origLabel = btn.textContent;
        btn.textContent = 'COPIED';
        btn.classList.add('copied');
        if (btn._copyTimer) clearTimeout(btn._copyTimer);
        btn._copyTimer = setTimeout(function () {
          btn.textContent = btn._origLabel;
          btn.classList.remove('copied');
          btn._copyTimer = 0;
        }, 1200);
      });
    });
  });

  function createStageStatus(el, getDefaultText) {
    var timer = 0;
    var active = false;

    function update() {
      if (!el || active) return;
      if (typeof getDefaultText === 'function') {
        el.textContent = String(getDefaultText());
      }
    }

    function flash(msg, ms) {
      if (!el) return;
      if (timer) clearTimeout(timer);
      active = true;
      el.textContent = String(msg);
      el.classList.add('is-warning');
      timer = setTimeout(function () {
        timer = 0;
        active = false;
        el.classList.remove('is-warning');
        update();
      }, typeof ms === 'number' ? ms : 2200);
    }

    return {
      update: update,
      flash: flash
    };
  }

  function bindStageHotkeys(stageEl, handler, options) {
    var opts = options || {};
    var mode = opts.mode || (stageEl && stageEl.getAttribute('data-hotkeys')) || 'viewport';
    if (mode === 'disabled' || typeof handler !== 'function') {
      return function () {};
    }

    var isVisible = true;
    var observer = null;

    if (mode === 'viewport' && stageEl && typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          isVisible = entry.isIntersecting && entry.intersectionRatio >= 0.2;
        });
      }, { threshold: [0, 0.2] });
      observer.observe(stageEl);
    }

    function onKeyDown(e) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      var t = e.target;
      if (t && (t.isContentEditable || /^(input|textarea|select)$/i.test(t.tagName || ''))) return;
      var hasFocus = Boolean(stageEl && stageEl.contains(document.activeElement));
      if (mode === 'focus' && !hasFocus) return;
      if (mode === 'viewport' && !isVisible && !hasFocus) return;
      if (handler(e) === true) {
        e.preventDefault();
      }
    }

    window.addEventListener('keydown', onKeyDown);

    return function cleanup() {
      window.removeEventListener('keydown', onKeyDown);
      if (observer) observer.disconnect();
    };
  }

  window.InstrumentUI = {
    escapeHtml: escapeHtml,
    setTheme: setTheme,
    hydrate: hydrate,
    copyText: copyText,
    createStageStatus: createStageStatus,
    bindStageHotkeys: bindStageHotkeys
  };
})();
