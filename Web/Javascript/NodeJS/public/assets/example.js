/*
 * Page helpers for the server-rendered Meet Hour examples (Node.js and Sails.js).
 * Everything else (theme, tabs, copy, confirm, toasts) comes from meethour-ui.js.
 */
(function () {
  'use strict';
  var CONFERENCE_RELEASE = 'v2.4.6';

  // Join page: embeds the conference with the Meet Hour external API.
  function loadConference(el) {
    var apiKey = el.getAttribute('data-api-key');
    var src = 'https://api.meethour.io/libs/' + CONFERENCE_RELEASE + '/external_api.min.js?apiKey=' + encodeURIComponent(apiKey);
    function start() {
      var options = {
        roomName: el.getAttribute('data-room'),
        parentNode: el,
        apiKey: apiKey,
        width: '100%',
        height: '100%'
      };
      if (el.getAttribute('data-jwt')) options.jwt = el.getAttribute('data-jwt');
      if (el.getAttribute('data-pcode')) options.pcode = el.getAttribute('data-pcode');
      if (el.getAttribute('data-name')) options.userInfo = { displayName: el.getAttribute('data-name') };
      var api = new window.MeetHourExternalAPI('meethour.io', options);
      api.on('readyToClose', function () { window.location.href = window.location.pathname; });
    }
    if (window.MeetHourExternalAPI) return start();
    var s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.onload = start;
    s.onerror = function () {
      el.innerHTML = '<div class="mh-alert mh-alert-danger" role="alert"><strong>The conference script did not load</strong>Check MEETHOUR_API_KEY and your network.</div>';
    };
    document.head.appendChild(s);
  }

  // Schedule form: weekdays only for weekly meetings, end date / count per "Ends".
  function wireSchedule(form) {
    var rep = form.querySelector('[name="recurring_type"]');
    var endBy = form.querySelector('[name="end_by"]');
    function sync() {
      var r = rep.value;
      form.querySelector('[data-mh-weekdays]').classList.toggle('mh-hidden', r !== 'weekly');
      ['repeat_interval', 'end_by', 'end_date', 'end_times'].forEach(function (n) {
        var f = form.querySelector('[name="' + n + '"]');
        if (f) f.closest('.mh-field').classList.toggle('mh-hidden', r === 'none');
      });
      if (r !== 'none') {
        form.querySelector('[name="end_date"]').closest('.mh-field').classList.toggle('mh-hidden', endBy.value === 'count');
        form.querySelector('[name="end_times"]').closest('.mh-field').classList.toggle('mh-hidden', endBy.value !== 'count');
      }
    }
    rep.addEventListener('change', sync);
    endBy.addEventListener('change', sync);
    sync();
  }

  // Time zone selects default to the browser's zone when the server had no preference.
  function defaultTimezone(select) {
    if (select.getAttribute('data-mh-default-tz') !== 'UTC') return;
    var tz;
    try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) { return; }
    for (var i = 0; i < select.options.length; i++) {
      if (select.options[i].value === tz || select.options[i].text === tz) { select.selectedIndex = i; return; }
    }
  }

  // API Explorer: prefills the body with the endpoint's required fields.
  function wireExplorer(form) {
    var select = form.querySelector('[name="name"]');
    var body = form.querySelector('[name="body"]');
    var pathEl = form.querySelector('[data-mh-explorer-path]');
    var optEl = form.querySelector('[data-mh-explorer-optional]');
    function describe() {
      var o = select.options[select.selectedIndex];
      pathEl.textContent = o.getAttribute('data-path');
      var optional = JSON.parse(o.getAttribute('data-optional') || '[]');
      optEl.textContent = optional.length ? 'Optional: ' + optional.join(', ') : 'No optional fields.';
    }
    select.addEventListener('change', function () {
      var o = select.options[select.selectedIndex];
      var sample = {};
      JSON.parse(o.getAttribute('data-required') || '[]').forEach(function (k) { sample[k] = ''; });
      body.value = JSON.stringify(sample, null, 2);
      describe();
    });
    describe();
  }

  document.addEventListener('click', function (e) {
    var open = e.target.closest('[data-mh-open]');
    if (open) {
      var d = document.getElementById(open.getAttribute('data-mh-open'));
      if (d && d.showModal) d.showModal();
      return;
    }
    var close = e.target.closest('[data-mh-close]');
    if (close) {
      var dialog = close.closest('dialog');
      if (dialog) dialog.close();
    }
  });

  document.addEventListener('change', function (e) {
    var input = e.target.closest('[data-mh-csv-into]');
    if (!input || !input.files || !input.files[0]) return;
    var reader = new FileReader();
    reader.onload = function () { document.getElementById(input.getAttribute('data-mh-csv-into')).value = reader.result; };
    reader.readAsText(input.files[0]);
  });

  document.addEventListener('DOMContentLoaded', function () {
    document.querySelectorAll('[data-mh-conference]').forEach(loadConference);
    document.querySelectorAll('form[data-mh-schedule]').forEach(wireSchedule);
    document.querySelectorAll('form[data-mh-explorer]').forEach(wireExplorer);
    document.querySelectorAll('select[data-mh-default-tz]').forEach(defaultTimezone);
    document.querySelectorAll('dialog[data-mh-open-now]').forEach(function (d) { if (d.showModal) d.showModal(); });
  });
})();
