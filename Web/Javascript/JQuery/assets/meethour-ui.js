/*
 * Meet Hour examples UI kit: small helpers shared by every web example (no dependencies, no build step).
 *   MH.toast(message, 'success' | 'danger')   - show a toast for 4 s
 *   MH.json(element, data)                     - pretty-print a JSON response into a <pre class="mh-code">
 *   MH.busy(button, true | false)              - disable a button while a request runs
 *   MH.confirm(message)                        - Promise<boolean> using a <dialog>, falls back to window.confirm
 *   MH.when(dateOrIso, timeZone?)              - (API 'Y-m-d H:i:s' = UTC) { day: 'Today' | 'Tomorrow' | 'Tue, 23 Dec', time: '6:30 PM' } for meetings rows
 *   MH.length(minutesOr'H:M')                  - '1 h 30 min'
 *   MH.initials(text)                          - 'WP' for 'Weekly product sync' (the row's initials chip)
 * Declarative:
 *   [data-mh-theme-toggle]                     - cycles light / dark / system (saved in localStorage)
 *   [data-mh-menu-toggle]                      - opens the sidebar on small screens
 *   .mh-tabs [data-mh-tab="panel-id"]          - client-side tabs
 *   [data-mh-copy="text"]                      - copy to clipboard
 *   form[data-mh-confirm="Are you sure?"]      - ask before submitting
 */
(function () {
  'use strict';
  var root = document.documentElement;
  var THEMES = ['light', 'dark', 'system'];

  function applyTheme(theme) {
    root.setAttribute('data-theme', theme);
    document.querySelectorAll('[data-mh-theme-toggle]').forEach(function (b) {
      b.setAttribute('aria-label', 'Theme: ' + theme);
      b.setAttribute('title', 'Theme: ' + theme);
      b.innerHTML = '<i class="mh-ico mh-ico-' + (theme === 'dark' ? 'moon' : theme === 'light' ? 'sun' : 'contrast') + '" aria-hidden="true"></i>';
    });
  }
  try { applyTheme(localStorage.getItem('mh-theme') || 'light'); } catch (e) { applyTheme('light'); }

  function toast(message, kind) {
    var box = document.querySelector('.mh-toasts');
    if (!box) { box = document.createElement('div'); box.className = 'mh-toasts'; box.setAttribute('role', 'status'); document.body.appendChild(box); }
    var t = document.createElement('div');
    t.className = 'mh-toast' + (kind ? ' mh-toast-' + kind : '');
    t.textContent = message;
    box.appendChild(t);
    setTimeout(function () { t.remove(); }, 4000);
  }

  function json(el, data) {
    if (typeof el === 'string') el = document.querySelector(el);
    if (el) el.textContent = typeof data === 'string' ? data : JSON.stringify(data, null, 2);
  }

  // Day and time of a meeting for the "When" column, in the meeting's time zone when given.
  // The API's 'YYYY-MM-DD HH:MM:SS' strings (start_time, meeting_at) are UTC.
  function when(value, timeZone) {
    var d = value instanceof Date ? value : new Date(typeof value === 'string' && /^\d{4}-\d\d-\d\d \d/.test(value) ? value.replace(' ', 'T') + 'Z' : value);
    if (isNaN(d)) return { day: String(value || ''), time: '' };
    var opts = timeZone ? { timeZone: timeZone } : {};
    function part(o) { try { return d.toLocaleString('en-US', Object.assign({}, opts, o)); } catch (e) { return d.toLocaleString('en-US', o); } }
    function ymd(x) { try { return x.toLocaleDateString('en-CA', opts); } catch (e) { return x.toLocaleDateString('en-CA'); } }
    var now = new Date(), tomorrow = new Date(now.getTime() + 864e5);
    var day = ymd(d) === ymd(now) ? 'Today' : ymd(d) === ymd(tomorrow) ? 'Tomorrow'
      : part({ weekday: 'short' }) + ', ' + part({ day: 'numeric' }) + ' ' + part({ month: 'short' });
    return { day: day, time: part({ hour: 'numeric', minute: '2-digit' }) };
  }

  // '1:30' (the API's H:M), 90 or '90' -> '1 h 30 min'.
  function length(value) {
    var m = 0;
    if (typeof value === 'string' && value.indexOf(':') > -1) { var p = value.split(':'); m = (parseInt(p[0], 10) || 0) * 60 + (parseInt(p[1], 10) || 0); }
    else m = parseInt(value, 10) || 0;
    var h = Math.floor(m / 60), r = m % 60;
    return [h ? h + ' h' : '', r ? r + ' min' : ''].filter(Boolean).join(' ') || '0 min';
  }

  function initials(text) {
    var w = String(text || '').trim().split(/\s+/).filter(function (x) { return /[A-Za-z0-9]/.test(x); });
    return ((w[0] || '?').charAt(0) + (w[1] ? w[1].charAt(0) : '')).toUpperCase();
  }

  function busy(button, on) {
    if (!button) return;
    button.disabled = !!on;
    button.setAttribute('aria-busy', on ? 'true' : 'false');
  }

  function confirmDialog(message) {
    if (typeof HTMLDialogElement === 'undefined') return Promise.resolve(window.confirm(message));
    return new Promise(function (resolve) {
      var d = document.createElement('dialog');
      d.className = 'mh-modal';
      d.innerHTML = '<div class="mh-modal-body"></div><div class="mh-modal-footer">' +
        '<button type="button" class="mh-btn mh-btn-secondary" value="no">Cancel</button>' +
        '<button type="button" class="mh-btn mh-btn-danger" value="yes">Confirm</button></div>';
      d.querySelector('.mh-modal-body').textContent = message;
      d.addEventListener('click', function (e) {
        if (e.target.value) { d.close(); d.remove(); resolve(e.target.value === 'yes'); }
      });
      d.addEventListener('cancel', function () { d.remove(); resolve(false); });
      document.body.appendChild(d);
      d.showModal();
    });
  }

  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-mh-theme-toggle]');
    if (t) {
      var next = THEMES[(THEMES.indexOf(root.getAttribute('data-theme')) + 1) % THEMES.length];
      try { localStorage.setItem('mh-theme', next); } catch (err) { /* private mode */ }
      applyTheme(next);
      return;
    }
    if (e.target.closest('[data-mh-menu-toggle]')) {
      var app = document.querySelector('.mh-app');
      if (app) app.classList.toggle('mh-nav-open');
      return;
    }
    var tab = e.target.closest('[data-mh-tab]');
    if (tab) {
      e.preventDefault();
      var list = tab.closest('.mh-tabs');
      list.querySelectorAll('[data-mh-tab]').forEach(function (b) {
        var on = b === tab;
        b.setAttribute('aria-selected', on ? 'true' : 'false');
        var panel = document.getElementById(b.getAttribute('data-mh-tab'));
        if (panel) panel.classList.toggle('mh-hidden', !on);
      });
      return;
    }
    var copy = e.target.closest('[data-mh-copy]');
    if (copy && navigator.clipboard) {
      navigator.clipboard.writeText(copy.getAttribute('data-mh-copy')).then(function () { toast('Copied', 'success'); });
    }
  });

  document.addEventListener('submit', function (e) {
    var form = e.target;
    var question = form.getAttribute && form.getAttribute('data-mh-confirm');
    if (!question || form.dataset.mhConfirmed) return;
    e.preventDefault();
    confirmDialog(question).then(function (ok) {
      if (ok) { form.dataset.mhConfirmed = '1'; form.requestSubmit ? form.requestSubmit(e.submitter) : form.submit(); }
    });
  });

  window.MH = { toast: toast, json: json, busy: busy, confirm: confirmDialog, setTheme: applyTheme, when: when, length: length, initials: initials };
})();
