/* Utilidades de interfaz: iconos, formato, toasts, modales y tooltips */
(function () {
  'use strict';
  var PD = (window.PD = window.PD || {});

  /* Sin aceleración gráfica el navegador dibuja con el procesador y las
     animaciones se traban: en ese caso se usa una versión sin efectos. */
  PD.lite = (function () {
    try {
      var gl = document.createElement('canvas').getContext('webgl', { failIfMajorPerformanceCaveat: true });
      if (!gl) return true;
      var lose = gl.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext(); // solo era para comprobar: se libera
      return false;
    } catch (e) { return true; }
  })();
  if (PD.lite) document.documentElement.classList.add('lite');

  /* ---------- Iconos (trazo, 24x24) ---------- */
  var ICONS = {
    search: '<circle cx="11" cy="11" r="7.5"/><path d="m21 21-4.3-4.3"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    clock: '<circle cx="12" cy="12" r="9.5"/><path d="M12 7v5l3 2"/>',
    alert: '<path d="m21.7 18-8-14a2 2 0 0 0-3.4 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3Z"/><path d="M12 9v4M12 17h.01"/>',
    edit: '<path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    trash: '<path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
    user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    box: '<path d="M21 8a2 2 0 0 0-1-1.7l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.7l7 4a2 2 0 0 0 2 0l7-4a2 2 0 0 0 1-1.7Z"/><path d="m3.3 7 8.7 5 8.7-5M12 22V12"/>',
    swap: '<path d="M8 3 4 7l4 4M4 7h16M16 21l4-4-4-4M20 17H4"/>',
    chart: '<path d="M3 3v18h18"/><path d="M18 17V9M13 17V5M8 17v-4"/>',
    arrow: '<path d="m7 7 10 10M17 8v9H8"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/>',
    undo: '<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/>',
    plusclock: '<circle cx="12" cy="12" r="9.5"/><path d="M12 7v5l3 2"/>',
    ball: '<circle cx="12" cy="12" r="9.5"/><path d="M12 2.5c3.6 3.2 3.6 15.8 0 19M2.5 12c3.2-3.6 15.8-3.6 19 0"/>',
    racket: '<ellipse cx="9.5" cy="9.5" rx="6.2" ry="7.4" transform="rotate(-45 9.5 9.5)"/><path d="m14.2 14.2 6.3 6.3M6.2 6.2l6.6 6.6"/>',
    dumbbell: '<path d="M6.5 6.5v11M17.5 6.5v11M3 9.5v5M21 9.5v5M6.5 12h11"/>',
    cone: '<path d="M12 3 7.5 18h9Z"/><path d="M3.5 21h17M9.4 12h5.2"/>',
    dice: '<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><circle cx="8.5" cy="8.5" r="1" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1" fill="currentColor"/><circle cx="12" cy="12" r="1" fill="currentColor"/>',
    grad: '<path d="m22 10-10-5L2 10l10 5Z"/><path d="M6 12v5c3 2 9 2 12 0v-5M22 10v6"/>',
    calendar: '<rect x="3" y="4.5" width="18" height="17" rx="2.5"/><path d="M16 2.5v4M8 2.5v4M3 10h18"/>',
    mail: '<rect x="2.5" y="4.5" width="19" height="15" rx="2.5"/><path d="m3 7 9 6 9-6"/>',
    info: '<circle cx="12" cy="12" r="9.5"/><path d="M12 11v5M12 7.5h.01"/>',
    chevl: '<path d="m15 18-6-6 6-6"/>',
    chevr: '<path d="m9 18 6-6-6-6"/>',
    minus: '<path d="M5 12h14"/>',
    key: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/>',
    shield: '<path d="M12 22s8-3.6 8-10V5l-8-3-8 3v7c0 6.4 8 10 8 10Z"/><path d="m9 12 2 2 4-4"/>',
    inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.5 5.1 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.7 4H7.3a2 2 0 0 0-1.8 1.1Z"/>'
  };

  PD.icon = function (name, size) {
    size = size || 20;
    return '<svg class="ic" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || '') + '</svg>';
  };

  /* ---------- Texto ---------- */
  PD.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };

  PD.strip = function (s) {
    return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  };

  PD.initials = function (name) {
    var p = String(name || '').trim().split(/\s+/);
    return ((p[0] || '')[0] || '').toUpperCase() + ((p.length > 1 ? p[p.length - 1] : '')[0] || '').toUpperCase();
  };

  PD.plural = function (n, one, many) { return n === 1 ? one : many; };

  /* ---------- Fechas ---------- */
  var DAY = 864e5, MIN = 6e4;
  PD.DAY = DAY; PD.MIN = MIN;

  var f = {
    day: new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short' }),
    weekday: new Intl.DateTimeFormat('es', { weekday: 'short', day: 'numeric', month: 'short' }),
    time: new Intl.DateTimeFormat('es', { hour: 'numeric', minute: '2-digit', hour12: true }),
    long: new Intl.DateTimeFormat('es', { weekday: 'long', day: 'numeric', month: 'long' })
  };
  function clean(s) { return s.replace(/ /g, ' ').replace(/\./g, '').replace(/\s+/g, ' ').replace(/ ([ap]) m/i, function (_, x) { return ' ' + x.toLowerCase() + 'm'; }); }

  PD.startOfDay = function (ts) { var d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); };
  PD.fmtDay = function (ts) { return clean(f.day.format(ts)); };
  PD.fmtWeekday = function (ts) { return clean(f.weekday.format(ts)); };
  PD.fmtTime = function (ts) { return clean(f.time.format(ts)); };
  PD.fmtLong = function (ts) { var s = f.long.format(ts); return s.charAt(0).toUpperCase() + s.slice(1); };
  PD.fmtStamp = function (ts) {
    var today = PD.startOfDay(Date.now());
    var d0 = PD.startOfDay(ts);
    var day = d0 === today ? 'Hoy' : d0 === today - DAY ? 'Ayer' : PD.fmtDay(ts);
    return day + ' · ' + PD.fmtTime(ts);
  };
  PD.fmtDue = function (ts) {
    var today = PD.startOfDay(Date.now());
    var d0 = PD.startOfDay(ts);
    var day = d0 === today ? 'hoy' : d0 === today + DAY ? 'mañana' : PD.fmtDay(ts);
    return day + ' a las ' + PD.fmtTime(ts);
  };

  PD.fmtDur = function (min) {
    min = Math.max(0, Math.round(min));
    if (min < 60) return min + ' min';
    var h = Math.floor(min / 60), m = min % 60;
    return h + ' h' + (m ? ' ' + m + ' min' : '');
  };

  /* Tiempo restante / vencido de un préstamo activo */
  PD.fmtRemaining = function (due, now) {
    var diff = due - now;
    var mins = Math.max(1, Math.round(Math.abs(diff) / MIN));
    return diff >= 0 ? 'Faltan ' + PD.fmtDur(mins) : 'Vencido hace ' + PD.fmtDur(mins);
  };

  /* ---------- Chips ---------- */
  PD.roleChip = function (role) {
    var r = PD.ROLES[role];
    return '<span class="chip chip--' + role + '">' + PD.esc(r ? r.label : role) + '</span>';
  };

  PD.statusChip = function (status, late) {
    var map = { active: ['Activo', 'info'], overdue: ['Vencido', 'bad'], returned: [late ? 'Devuelto tarde' : 'Devuelto', late ? 'warn' : 'ok'] };
    var m = map[status];
    return '<span class="chip chip--' + m[1] + '"><i class="dot"></i>' + m[0] + '</span>';
  };

  /* ---------- Toasts ---------- */
  PD.toast = function (msg, opts) {
    opts = opts || {};
    var box = document.getElementById('toasts');
    var el = document.createElement('div');
    el.className = 'toast';
    el.setAttribute('role', 'status');
    el.innerHTML = '<span class="toast__ic">' + PD.icon(opts.icon || 'check', 18) + '</span><span class="toast__msg">' + PD.esc(msg) + '</span>' +
      (opts.action ? '<button type="button" class="toast__btn">' + PD.esc(opts.action.label) + '</button>' : '');
    box.appendChild(el);
    var gone = false;
    function close() {
      if (gone) return; gone = true;
      el.classList.add('toast--out');
      setTimeout(function () { el.remove(); }, 260);
    }
    if (opts.action) {
      el.querySelector('.toast__btn').addEventListener('click', function () { opts.action.fn(); close(); });
    }
    setTimeout(close, opts.action ? 7000 : 4200);
  };

  /* ---------- Modal ---------- */
  PD.modal = {
    open: function (html, o) {
      o = o || {};
      var d = document.getElementById('modal');
      d.innerHTML = html;
      d.className = 'modal' + (o.size ? ' modal--' + o.size : '');
      if (!d.open) d.showModal();
      d.scrollTop = 0;
      d.querySelectorAll('[data-close]').forEach(function (b) { b.addEventListener('click', PD.modal.close); });
      if (o.onMount) o.onMount(d);
    },
    close: function () {
      var d = document.getElementById('modal');
      if (d.open) d.close();
    },
    isOpen: function () { return document.getElementById('modal').open; }
  };

  (function () {
    var d = document.getElementById('modal');
    var downOnBackdrop = false;
    d.addEventListener('mousedown', function (e) { downOnBackdrop = e.target === d; });
    d.addEventListener('click', function (e) { if (downOnBackdrop && e.target === d) PD.modal.close(); });
    d.addEventListener('close', function () { d.innerHTML = ''; });
  })();

  PD.confirm = function (o) {
    return new Promise(function (resolve) {
      var done = false;
      function finish(v) { if (done) return; done = true; resolve(v); PD.modal.close(); }
      PD.modal.open(
        '<div class="confirm">' +
        '<span class="confirm__ic confirm__ic--' + (o.danger ? 'bad' : 'info') + '">' + PD.icon(o.danger ? 'alert' : 'info', 24) + '</span>' +
        '<h2>' + PD.esc(o.title) + '</h2>' +
        '<p>' + PD.esc(o.message) + '</p>' +
        '<div class="confirm__actions"><button type="button" class="btn btn--ghost" data-no>Cancelar</button>' +
        '<button type="button" class="btn ' + (o.danger ? 'btn--danger' : 'btn--primary') + '" data-yes>' + PD.esc(o.confirmLabel || 'Confirmar') + '</button></div></div>',
        {
          size: 'sm',
          onMount: function (d) {
            d.querySelector('[data-yes]').addEventListener('click', function () { finish(true); });
            d.querySelector('[data-no]').addEventListener('click', function () { finish(false); });
            d.addEventListener('close', function () { finish(false); }, { once: true });
            d.querySelector('[data-no]').focus();
          }
        }
      );
    });
  };

  /* ---------- Tooltip global ---------- */
  document.addEventListener('mousemove', function (e) {
    var tip = document.getElementById('tip');
    var t = e.target.closest ? e.target.closest('[data-tip]') : null;
    if (!t) { tip.classList.remove('on'); return; }
    var txt = t.getAttribute('data-tip');
    if (tip.textContent !== txt) tip.textContent = txt;
    tip.classList.add('on');
    var w = tip.offsetWidth, h = tip.offsetHeight;
    var x = e.clientX + 16, y = e.clientY + 18;
    if (x + w > window.innerWidth - 8) x = e.clientX - w - 14;
    if (y + h > window.innerHeight - 8) y = e.clientY - h - 14;
    tip.style.transform = 'translate(' + Math.max(8, x) + 'px,' + Math.max(8, y) + 'px)';
  });
  document.addEventListener('mouseleave', function () { document.getElementById('tip').classList.remove('on'); });
  window.addEventListener('scroll', function () { document.getElementById('tip').classList.remove('on'); }, { passive: true });

  /* Inyecta iconos en elementos estáticos del HTML: <span data-ic="menu"> */
  PD.hydrateIcons = function (root) {
    (root || document).querySelectorAll('[data-ic]').forEach(function (el) {
      if (!el.firstChild) el.innerHTML = PD.icon(el.getAttribute('data-ic'), el.getAttribute('data-size') || 20);
    });
  };
})();
