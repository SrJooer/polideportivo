/* Arranque: enrutador por hash, ciclo de renderizado y eventos globales */
(function () {
  'use strict';
  var PD = (window.PD = window.PD || {});
  var ROUTES = ['resumen', 'inventario', 'prestamos', 'usuarios', 'estadisticas', 'cuentas'];
  var main = document.getElementById('view');
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function current() {
    var h = location.hash.replace(/^#\/?/, '');
    if (h === 'cuentas' && !PD.can('cuenta:ver')) return 'resumen';   // panel solo para administradores
    return ROUTES.indexOf(h) !== -1 ? h : 'resumen';
  }

  /* Oculta los botones que el rol de la cuenta no puede usar. La base de datos
     rechaza igualmente cualquier intento: esto solo evita botones inútiles. */
  function applyAccess() {
    var role = PD.me.role;
    document.body.setAttribute('data-access', role || '');
    var hidden = (PD.DENIED[role] || []).map(function (a) { return '[data-action="' + a + '"]'; });
    var css = document.getElementById('accessStyle');
    if (!css) { css = document.createElement('style'); css.id = 'accessStyle'; document.head.appendChild(css); }
    css.textContent = hidden.length ? hidden.join(',') + ' { display: none !important; }' : '';
    var label = document.getElementById('account');
    if (label) label.textContent = PD.me.email ? PD.accountName(PD.me.email) + (PD.ACCESS[role] ? ' · ' + PD.ACCESS[role].label : '') : '';
  }

  function countUp(root) {
    if (reduced || PD.lite) return;
    root.querySelectorAll('[data-count]').forEach(function (el) {
      var to = parseInt(el.getAttribute('data-count'), 10) || 0;
      if (to === 0) return;
      var t0 = performance.now(), dur = 900;
      el.textContent = '0';
      (function step(t) {
        var p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3);
        el.textContent = Math.round(to * e).toLocaleString('es');
        if (p < 1) requestAnimationFrame(step);
      })(t0);
    });
  }

  function setNav(route) {
    document.querySelectorAll('.topbar [data-route]').forEach(function (a) {
      var on = a.getAttribute('data-route') === route;
      a.classList.toggle('is-active', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
  }

  var running = false; // solo se dibuja con una sesión de administrador abierta
  var drawn = null;    // versión de los datos que está en pantalla
  var countdown = false; // toca refrescar las cuentas regresivas

  /* enter: animación de entrada de la vista · charts: animar solo los gráficos */
  function render(enter, charts) {
    if (!running) return;
    drawn = PD.store.version();
    countdown = false;
    var route = current(), view = PD.views[route];
    // Quien no es administrador y abre #/cuentas ve el resumen: la dirección se corrige
    if (route === 'resumen' && /^#\/?cuentas$/.test(location.hash)) history.replaceState(null, '', '#/resumen');
    main.className = 'view' + (enter ? ' view--enter' : ' view--still');
    main.innerHTML = view.render();
    PD.hydrateIcons(main);
    PD.views.fill(enter || !!charts);
    setNav(route);
    if (enter && view.enter) view.enter();   // por ejemplo, cargar las cuentas
    if (enter) {
      document.title = view.title + ' · Polideportivo UNITEC';
      window.scrollTo(0, 0);
      countUp(main);
      // Evita que las animaciones de entrada se repitan al filtrar o buscar
      setTimeout(function () { main.classList.remove('view--enter'); }, 1600);
    } else if (charts) {
      main.querySelectorAll('.chart').forEach(function (c) { c.classList.remove('chart--static'); });
    }
  }

  PD.refresh = function (charts) { render(false, charts); };

  /* Navegación */
  window.addEventListener('hashchange', function () {
    closeNav();
    render(true);
  });

  function closeNav() {
    document.body.classList.remove('nav-open');
    var b = document.querySelector('.burger');
    if (b) b.setAttribute('aria-expanded', 'false');
  }

  /* Delegación de clics para [data-action] */
  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-action]');
    if (!el || el.disabled) return;
    var name = el.getAttribute('data-action');
    if (name === 'nav:toggle') {
      var open = document.body.classList.toggle('nav-open');
      el.setAttribute('aria-expanded', open ? 'true' : 'false');
      return;
    }
    if (!PD.can(name)) return;   // el rol de la cuenta no permite esta acción
    var fn = PD.actions[name];
    if (fn) { e.preventDefault(); fn(el, e); }
  });

  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeNav(); });

  /* Sombra de la barra al hacer scroll */
  var topbar = document.getElementById('topbar');
  function onScroll() { topbar.classList.toggle('is-stuck', window.scrollY > 6); }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* Reajuste de gráficos al cambiar el tamaño */
  var rt;
  window.addEventListener('resize', function () {
    clearTimeout(rt);
    rt = setTimeout(function () { PD.views.fill(false); }, 160);
  });

  /* Dibuja lo pendiente sin estorbar a quien está escribiendo: si no se puede
     ahora, se hace al cerrar la ventana o al salir del campo */
  function show() {
    if (!running || PD.modal.isOpen()) return;
    if (!countdown && drawn === PD.store.version()) return;
    var a = document.activeElement;
    if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) {
      if (a.hasAttribute('data-search')) PD.views.results();
      return;
    }
    var table = main.querySelector('.table-wrap'), left = table ? table.scrollLeft : 0;
    render(false, false);
    table = main.querySelector('.table-wrap');
    if (table) table.scrollLeft = left;
  }
  document.getElementById('modal').addEventListener('close', function () { setTimeout(show, 0); });
  // Con margen: el toque que sacó el cursor del campo debe llegar antes de redibujar
  document.addEventListener('focusout', function () { setTimeout(show, 300); });

  function pull() {
    return PD.store.sync().catch(function () { /* el pie de página ya avisa */ });
  }

  /* Aviso en vivo de un cambio (varios seguidos se atienden una sola vez) */
  var liveTimer;
  function onLive() {
    clearTimeout(liveTimer);
    liveTimer = setTimeout(function () { if (running) pull().then(show); }, 250);
  }

  /* Respaldo cada 30 s y al volver a la pestaña, por si se cortó la conexión en
     vivo; además refresca las cuentas regresivas */
  function tick() {
    if (!running || document.hidden) return;
    if (PD.auth) PD.auth.check();   // ¿cambió el rol de esta cuenta?
    if (current() === 'cuentas' && PD.views.cuentas.reload) PD.views.cuentas.reload();
    pull().then(function () {
      if (PD.store.openLoans().length) countdown = true;
      show();
    });
  }
  setInterval(tick, 30000);
  document.addEventListener('visibilitychange', tick);
  window.addEventListener('online', tick);
  window.addEventListener('pageshow', tick);

  /* Estado de la conexión en el pie de página */
  PD.store.onStatus(function () {
    var el = document.getElementById('syncStatus'), S = PD.store;
    if (!el) return;
    el.classList.toggle('is-bad', !!S.syncError);
    el.textContent = S.syncError
      ? 'Sin conexión' + (S.syncedAt ? ' · datos de las ' + PD.fmtTime(S.syncedAt) : '')
      : 'Actualizado a las ' + PD.fmtTime(S.syncedAt);
  });

  PD.app = {
    route: current,
    start: function (token) {
      running = true;
      document.body.classList.remove('is-locked');
      applyAccess();
      if (!location.hash) history.replaceState(null, '', '#/resumen');
      render(true);
      PD.store.watch(token, onLive);
    },
    /* Un administrador cambió el rol de esta cuenta con el panel abierto */
    setRole: function (role) {
      PD.me.role = role;
      applyAccess();
      if (!running) return;
      if (location.hash === '#/cuentas' && !PD.can('cuenta:ver')) location.hash = '#/resumen';
      else render(false);
      PD.toast('Tu rol cambió: ' + PD.ACCESS[role].label + '.', { icon: 'shield' });
    },
    stop: function () {
      running = false;
      PD.store.unwatch();
      if (PD.views.cuentas) PD.views.cuentas.reset();
      document.body.classList.add('is-locked');
      closeNav();
      PD.modal.close();
      main.innerHTML = '';
      document.getElementById('toasts').innerHTML = '';
      document.getElementById('account').textContent = '';
      document.body.removeAttribute('data-access');
      document.title = 'Polideportivo UNITEC · Inventario y préstamos';
    }
  };

  PD.hydrateIcons(document);
})();
