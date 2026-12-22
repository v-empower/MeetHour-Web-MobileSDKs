/*
 * Meet Hour example: plain JavaScript (no framework, no build step).
 * Talks to the Node.js example's /api backend with fetch(), keeps the access token in memory only,
 * renders the pages from pages.js and embeds the conference with the Meet Hour external API.
 */
(function () {
  'use strict';
  var BACKEND = String(window.MEETHOUR_BACKEND || 'http://localhost:3000/api').replace(/\/+$/, '');
  var CONFERENCE_RELEASE = 'v2.4.6';
  var P = window.MeetHourPages.pages;
  var esc = window.MeetHourPages.esc;
  var state = { token: null, user: null, error: null, config: null, endpoints: null, calls: [] };

  // ---------- backend client ----------
  // Bodies with a File (the webinar banner) go as multipart/form-data, nested fields in bracket notation.
  function hasFile(body) { return body && typeof body === 'object' && Object.keys(body).some(function (k) { return body[k] instanceof Blob; }); }
  function toFormData(body) {
    var fd = new FormData();
    (function add(prefix, v) {
      if (v === undefined || v === null) return;
      if (v instanceof Blob) fd.append(prefix, v, v.name || 'file');
      else if (Array.isArray(v)) v.forEach(function (x, i) { add(prefix + '[' + i + ']', x); });
      else if (typeof v === 'object') Object.keys(v).forEach(function (k) { add(prefix ? prefix + '[' + k + ']' : k, v[k]); });
      else fd.append(prefix, typeof v === 'boolean' ? (v ? '1' : '0') : String(v));
    })('', body);
    return fd;
  }
  function request(method, path, body, token, asText) {
    var headers = { Accept: asText ? 'text/csv, application/json' : 'application/json' };
    var multipart = hasFile(body);
    if (body !== undefined && !multipart) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = 'Bearer ' + token;
    return fetch(BACKEND + path, { method: method, headers: headers, body: body === undefined ? undefined : multipart ? toFormData(body) : JSON.stringify(body) })
      .then(function (res) {
        return res.text().then(function (t) {
          var data;
          if (asText && res.ok) return { status: res.status, data: t };
          try { data = t ? JSON.parse(t) : {}; } catch (e) { data = { message: t }; }
          return { status: res.status, data: data };
        });
      }, function (err) {
        throw { message: 'Could not reach the Node.js backend at ' + BACKEND + ' (' + err.message + '). Start it with npm start in Web/Javascript/NodeJS.', status: 0 };
      });
  }
  function fail(r) {
    var d = r.data || {};
    return { message: d.message || d.error_description || d.error || 'Request failed with HTTP ' + r.status, errors: d.errors || {}, status: r.status, body: d };
  }

  var api = {
    backend: BACKEND,
    get connected() { return Boolean(state.token); },
    get user() { return state.user || { email: '' }; },
    get error() { return state.error; },
    loadConfig: function () {
      return request('GET', '/config').then(function (r) {
        if (r.status >= 400) throw fail(r);
        state.config = r.data;
        return r.data;
      });
    },
    loadEndpoints: function () {
      if (state.endpoints) return Promise.resolve(state.endpoints);
      return request('GET', '/endpoints').then(function (r) {
        if (r.status >= 400) throw fail(r);
        state.endpoints = r.data;
        return r.data;
      });
    },
    webhookEvents: function () { return request('GET', '/webhooks/events').then(function (r) { if (r.status >= 400) throw fail(r); return r.data; }); },
    connect: function () {
      return request('POST', '/token', {}).then(function (r) {
        if (r.status >= 400 || !r.data.access_token) {
          state.token = null;
          state.error = fail(r).message;
          throw fail(r);
        }
        state.token = r.data.access_token;
        state.user = r.data.user || { email: '' };
        state.error = null;
        updateBadge();
      });
    },
    disconnect: function () { state.token = null; state.user = null; state.error = null; updateBadge(); },
    has: function (name) { return Boolean(state.endpoints && state.endpoints.endpoints[name]); },
    pendingMessage: function (name) { return name + " isn't in the Node.js backend's Meet Hour SDK yet. It ships in the next SDK build; reinstall the SDK there and this works without code changes."; },
    download: function (filename, content, type) {
      var url = URL.createObjectURL(new Blob([content], { type: type || 'application/octet-stream' }));
      var a = document.createElement('a');
      a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    },
    // Calls an SDK endpoint by name through the backend, which runs it with the Meet Hour SDK.
    call: function (name, body) {
      return api.loadEndpoints().then(function (table) {
        var def = table.endpoints[name];
        if (!def) throw { pending: true, message: api.pendingMessage(name) };
        var path = def.versioned ? '/v1.2/' + def.path : '/' + def.path.replace(/^api\//, '');
        var entry = { method: def.http, url: BACKEND + path, body: hasFile(body) ? '(multipart form data)' : body || {}, status: 0, response: null };
        state.calls.push(entry);
        return request(def.http, path, body || {}, def.auth ? state.token : null, def.response === 'text').then(function (r) {
          entry.status = r.status;
          entry.response = r.data;
          renderCalls();
          if (r.status >= 400 || (r.data && r.data.success === false)) throw fail(r);
          return r.data;
        });
      });
    },
    mountConference: function (el, conf, apiKey) {
      function start() {
        var options = { roomName: conf.roomName, parentNode: el, apiKey: apiKey, width: '100%', height: '100%' };
        if (conf.jwt) options.jwt = conf.jwt;
        if (conf.pcode) options.pcode = conf.pcode;
        if (conf.name) options.userInfo = { displayName: conf.name };
        var meeting = new window.MeetHourExternalAPI('meethour.io', options);
        meeting.on('readyToClose', function () { window.location.hash = '#/join'; });
      }
      if (window.MeetHourExternalAPI) return start();
      var s = document.createElement('script');
      s.src = 'https://api.meethour.io/libs/' + CONFERENCE_RELEASE + '/external_api.min.js?apiKey=' + encodeURIComponent(apiKey);
      s.async = true;
      s.onload = start;
      s.onerror = function () { el.innerHTML = '<div class="mh-alert mh-alert-danger" role="alert"><strong>The conference script did not load</strong>Check MEETHOUR_API_KEY and your network.</div>'; };
      document.head.appendChild(s);
    }
  };

  // ---------- shell ----------
  var content = document.getElementById('content');
  var current = { name: 'home', params: {}, data: {} };

  function updateBadge() {
    var b = document.getElementById('connection');
    if (state.token) { b.className = 'mh-badge mh-badge-success'; b.textContent = 'Connected as ' + (state.user.email || 'your account'); b.removeAttribute('href'); }
    else { b.className = 'mh-badge mh-badge-muted'; b.textContent = 'Not connected'; b.setAttribute('href', '#/settings'); }
  }
  function parseHash() {
    var h = (window.location.hash || '#/home').replace(/^#\/?/, '');
    var q = h.indexOf('?');
    var name = (q === -1 ? h : h.slice(0, q)) || 'home';
    var params = {};
    if (q !== -1) h.slice(q + 1).split('&').forEach(function (kv) { var p = kv.split('='); if (p[0]) params[decodeURIComponent(p[0])] = decodeURIComponent((p[1] || '').replace(/\+/g, ' ')); });
    return { name: P[name] ? name : 'home', params: params };
  }
  function renderCalls() {
    var box = document.getElementById('api-calls');
    if (!box) return;
    box.innerHTML = state.calls.length ? state.calls.map(function (c) {
      return '<p class="mh-mt"><span class="mh-badge ' + (c.status >= 400 || c.status === 0 ? 'mh-badge-danger' : 'mh-badge-success') + '">' + (c.status || 'no answer') + '</span> <code>' + esc(c.method + ' ' + c.url) + '</code></p>' +
        '<pre class="mh-code">' + esc(JSON.stringify({ request: c.body, response: c.response }, null, 2)) + '</pre>';
    }).join('') : '<p class="mh-muted">No request was sent to Meet Hour for this view.</p>';
  }
  function render(flash) {
    var page = P[current.name], d = current.data;
    document.title = page.title + ' · Meet Hour · JavaScript';
    document.getElementById('topbar-title').textContent = page.title;
    document.querySelectorAll('.mh-nav a').forEach(function (a) {
      if (a.getAttribute('data-page') === page.nav || a.textContent === page.nav) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    var h = '<div class="mh-page-header"><div><h1>' + esc(page.title) + '</h1><p>' + esc(page.subtitle) + '</p></div>' +
      (page.headerLink ? '<a class="mh-btn" href="' + page.headerLink[0] + '">' + esc(page.headerLink[1]) + '</a>' : '') + '</div>';
    if (flash && flash.notice) h += '<div class="mh-alert mh-alert-success" role="status">' + esc(flash.notice) + '</div>';
    if (flash && flash.info) h += '<div class="mh-alert mh-alert-info" role="status">' + esc(flash.info) + '</div>';
    if (!api.connected && !page.noConnectWarning) {
      h += '<div class="mh-alert mh-alert-warning" role="status"><strong>Not connected</strong>' + esc(state.error || 'Connect through the Node.js backend to load data on this page.') + ' <a href="#/settings">Open Settings</a></div>';
    }
    if (d.error && d.error.message) h += '<div class="mh-alert mh-alert-danger" role="alert"><strong>Meet Hour answered with an error</strong>' + esc(d.error.message) + '</div>';
    h += page.render(d, current.params, api);
    h += '<details class="mh-card"><summary><strong>API calls on this page</strong></summary><p class="mh-muted mh-mt">SDK methods: ' +
      page.methods.map(function (m) { return '<code>' + esc(m) + '</code>'; }).join(', ') + '</p><div id="api-calls"></div></details>';
    content.innerHTML = h;
    renderCalls();
    if (page.after) page.after(content, d, api);
    var dlg = content.querySelector('dialog[data-open-now]');
    if (dlg && dlg.showModal) dlg.showModal();
    window.scrollTo(0, 0);
  }
  function load(flash) {
    var r = parseHash();
    current = { name: r.name, params: r.params, data: {} };
    state.calls = [];
    content.innerHTML = '<div class="mh-card"><span class="mh-spinner" aria-hidden="true"></span> Loading…</div>';
    document.querySelector('.mh-app').classList.remove('mh-nav-open');
    P[r.name].load(api, r.params).then(function (d) { current.data = d || {}; render(flash); }, function (e) { current.data = { error: e }; render(flash); });
  }

  // ---------- forms ----------
  function collect(form) {
    var out = {};
    new FormData(form).forEach(function (v, k) {
      // A chosen file goes to the action as a File; empty file inputs are left out.
      if (typeof v !== 'string') { if (v && v.size) out[k] = v; return; }
      if (out[k] === undefined) out[k] = v; else out[k] = [].concat(out[k], v);
    });
    return out;
  }
  document.addEventListener('submit', function (e) {
    var form = e.target;
    // meethour-ui.js asks first for forms with data-mh-confirm, then submits again.
    if (e.defaultPrevented || !form.hasAttribute('data-op') || !content.contains(form)) return;
    e.preventDefault();
    var page = P[current.name], op = form.getAttribute('data-op');
    var values = collect(form);
    if (e.submitter && e.submitter.name) values[e.submitter.name] = e.submitter.value;
    var button = e.submitter || form.querySelector('[type="submit"], button:not([type])');
    MH.busy(button, true);
    var action = page.actions && page.actions[op];
    if (!action) return;
    action(api, values, current.params, current.data).then(function (res) {
      res = res || {};
      current.data.error = null;
      if (res.notice) MH.toast(res.notice, 'success');
      if (res.go && res.go !== window.location.hash) { window.location.hash = res.go; return; }
      if (res.keep) { render(res); return; }
      load(res);
    }, function (err) {
      if (err && err.pending) { render({ info: err.message }); return; }
      current.data.error = err && err.message ? err : { message: String(err) };
      render();
    });
  });

  document.addEventListener('click', function (e) {
    var open = e.target.closest('[data-open]');
    if (open) { var d = document.getElementById(open.getAttribute('data-open')); if (d && d.showModal) d.showModal(); return; }
    var close = e.target.closest('[data-close]');
    if (close) { close.closest('dialog').close(); if (current.params.edit) window.location.hash = '#/contacts'; return; }
    var submit = e.target.closest('[data-submit]');
    if (submit) { var f = document.getElementById(submit.getAttribute('data-submit')); if (f) f.requestSubmit(); return; }
    var same = e.target.closest('a[href^="#/"]');
    if (same && same.getAttribute('href') === window.location.hash) { e.preventDefault(); load(); }
  });
  document.addEventListener('change', function (e) {
    var input = e.target.closest('[data-csv-into]');
    if (!input || !input.files || !input.files[0]) return;
    var reader = new FileReader();
    reader.onload = function () { document.getElementById(input.getAttribute('data-csv-into')).value = reader.result; };
    reader.readAsText(input.files[0]);
  });

  window.addEventListener('hashchange', function () { load(); });

  // ---------- start: get an access token if the backend has credentials ----------
  api.loadConfig().then(function (c) {
    if (!c.configured) { state.error = 'The Node.js backend has no Meet Hour credentials yet. Fill in Web/Javascript/NodeJS/.env and restart it.'; return null; }
    return api.connect().catch(function () { /* state.error explains it */ });
  }, function (e) { state.error = e.message; }).then(function () { updateBadge(); load(); });
})();
