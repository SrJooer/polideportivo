/* Vistas (Resumen, Inventario, Préstamos, Usuarios, Estadísticas), modales y acciones */
(function () {
  'use strict';
  var PD = (window.PD = window.PD || {});
  var S = PD.store, esc = PD.esc, icon = PD.icon;
  var DAY = PD.DAY, MIN = PD.MIN;

  var ui = {
    inv:   { q: '', cat: 'all' },
    loans: { q: '', status: 'all', page: 1 },
    users: { q: '', role: 'all', page: 1 },
    stats: { range: 30 }
  };

  /* ---------- Helpers ---------- */
  function sum(list, fn) { var t = 0; for (var i = 0; i < list.length; i++) t += fn(list[i]); return t; }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function arrow() { return '<span class="btn__ic">' + icon('arrow', 16) + '</span>'; }
  function catIcon(item, size) { return icon((PD.CATEGORIES[item.category] || { icon: 'box' }).icon, size || 20); }
  function matches(q, parts) {
    q = PD.strip(q).trim();
    if (!q) return true;
    var hay = PD.strip(parts.join(' '));
    return q.split(/\s+/).every(function (w) { return hay.indexOf(w) !== -1; });
  }
  function stockLevel(info) {
    if (info.usable === 0 || info.available === 0) return 'out';
    return info.available / info.usable <= 0.25 ? 'low' : 'ok';
  }
  function avatar(u, size) {
    return '<span class="avatar av--' + u.role + (size ? ' avatar--' + size : '') + '" aria-hidden="true">' + esc(PD.initials(u.name)) + '</span>';
  }
  function userSub(u) {
    return PD.ROLES[u.role].label + (u.account ? ' · ' + u.account : '');
  }

  function pageHead(eyebrow, title, lead, actions) {
    return '<header class="page-head reveal" style="--i:0"><div><p class="eyebrow">' + esc(eyebrow) + '</p><h1>' + esc(title) + '</h1>' +
      (lead ? '<p class="page-head__lead">' + esc(lead) + '</p>' : '') + '</div>' +
      (actions ? '<div class="page-head__actions">' + actions + '</div>' : '') + '</header>';
  }

  function emptyState(ic, title, text, action) {
    return '<div class="empty">' + icon(ic, 28) + '<strong>' + esc(title) + '</strong><span>' + esc(text) + '</span>' + (action || '') + '</div>';
  }

  function pager(total, page, view) {
    var pages = Math.max(1, Math.ceil(total / PD.PAGE_SIZE));
    if (total <= PD.PAGE_SIZE) return '<div class="pager"><span>' + total + ' ' + PD.plural(total, 'registro', 'registros') + '</span></div>';
    var from = (page - 1) * PD.PAGE_SIZE + 1, to = Math.min(total, page * PD.PAGE_SIZE);
    return '<div class="pager"><span>Mostrando ' + from + '–' + to + ' de ' + total.toLocaleString('es') + '</span>' +
      '<div class="pager__btns"><button type="button" class="icon-btn" data-action="page" data-view="' + view + '" data-dir="-1" aria-label="Página anterior"' + (page <= 1 ? ' disabled' : '') + '>' + icon('chevl', 18) + '</button>' +
      '<span class="pager__n">' + page + ' / ' + pages + '</span>' +
      '<button type="button" class="icon-btn" data-action="page" data-view="' + view + '" data-dir="1" aria-label="Página siguiente"' + (page >= pages ? ' disabled' : '') + '>' + icon('chevr', 18) + '</button></div></div>';
  }

  /* Gráficos que necesitan medir su contenedor */
  var slots = {};
  function slot(id, build, cls) {
    slots[id] = build;
    return '<div class="chart ' + (cls || '') + '" data-slot="' + id + '"></div>';
  }
  function fillSlots(animate) {
    $$('#view [data-slot]').forEach(function (el) {
      var build = slots[el.getAttribute('data-slot')];
      if (!build) return;
      el.innerHTML = build(Math.floor(el.clientWidth));
      el.classList.toggle('chart--static', !animate);
    });
  }

  /* =====================================================================
     RESUMEN
     ===================================================================== */
  function loanMini(l, now) {
    var it = S.item(l.itemId), u = S.user(l.userId);
    var over = l.dueAt < now;
    return '<li class="mini">' +
      '<span class="mini__ic">' + catIcon(it) + '</span>' +
      '<div class="mini__main"><strong>' + esc(it.name) + ' <em>× ' + l.qty + '</em></strong><span>' + esc(u.name) + ' · ' + PD.ROLES[u.role].label + '</span></div>' +
      '<span class="mini__time' + (over ? ' is-bad' : '') + '">' + icon('clock', 15) + PD.fmtRemaining(l.dueAt, now) + '</span>' +
      '<button type="button" class="btn btn--soft btn--xs" data-action="loan:return" data-id="' + l.id + '">Devolver</button></li>';
  }

  function viewResumen() {
    var now = Date.now(), s = S.get(), stock = S.stock();
    var open = S.openLoans().sort(function (a, b) { return a.dueAt - b.dueAt; });
    var overdue = open.filter(function (l) { return l.dueAt < now; });
    var usable = 0, avail = 0, lowItems = [];
    s.items.forEach(function (it) {
      var st = stock[it.id]; usable += st.usable; avail += st.available;
      var lv = stockLevel(st);
      if (lv !== 'ok' && st.usable > 0) lowItems.push({ it: it, st: st, lv: lv });
    });
    lowItems.sort(function (a, b) { return a.st.available - b.st.available; });
    var t0 = PD.startOfDay(now);
    var today = s.loans.filter(function (l) { return l.startAt >= t0; }).length;
    var yday = s.loans.filter(function (l) { return l.startAt >= t0 - DAY && l.startAt < t0; }).length;
    var activeUsers = s.users.filter(function (u) { return u.active; }).length;
    var students = s.users.filter(function (u) { return u.role === 'estudiante'; }).length;
    var pctAvail = usable ? Math.round((avail / usable) * 100) : 0;

    /* Mensaje de estado (informativo) y acción principal según lo que ya exista en el sistema */
    var heroLead, heroCta;
    if (!s.items.length) {
      heroLead = 'El inventario está vacío. Agrega los artículos del polideportivo para comenzar.';
      heroCta = '<button type="button" class="btn btn--primary" data-action="item:new">Agregar artículo ' + arrow() + '</button>';
    } else if (!s.users.length) {
      heroLead = 'Aún no hay usuarios registrados. Registra al primero para poder hacer préstamos.';
      heroCta = '<button type="button" class="btn btn--primary" data-action="user:new">Nuevo usuario ' + arrow() + '</button>';
    } else {
      heroLead = overdue.length ? overdue.length + ' ' + PD.plural(overdue.length, 'préstamo vencido sin devolver', 'préstamos vencidos sin devolver') + '.'
        : open.length ? 'Próxima devolución ' + PD.fmtDue(open[0].dueAt) + '.'
        : 'No hay préstamos activos en este momento.';
      heroCta = '<button type="button" class="btn btn--primary" data-action="loan:new">Nuevo préstamo ' + arrow() + '</button>';
    }

    var h = '';
    h += '<section class="hero reveal" style="--i:0">' +
      '<div class="hero__copy">' +
      '<p class="eyebrow eyebrow--light">Polideportivo · ' + esc(PD.fmtLong(now)) + '</p>' +
      '<h1>Panel de gestión</h1>' +
      '<p class="hero__lead">' + esc(heroLead) + '</p>' +
      '<div class="hero__cta">' + heroCta + '<a class="btn btn--ghost-light" href="#/inventario">Ver inventario</a></div>' +
      '<img class="hero__mark" src="assets/unitec-isotipo.png" alt="" aria-hidden="true">' +
      '</div>' +
      '<aside class="hero__panel" aria-label="Estado actual">' +
      '<div class="hstat"><span class="hstat__n" data-count="' + open.length + '">' + open.length + '</span><span class="hstat__l">' + PD.plural(open.length, 'préstamo activo', 'préstamos activos') + '</span></div>' +
      '<div class="hstat"><span class="hstat__n" data-count="' + overdue.length + '">' + overdue.length + '</span><span class="hstat__l">' + PD.plural(overdue.length, 'vencido', 'vencidos') + '</span></div>' +
      '<div class="hstat"><span class="hstat__n" data-count="' + avail + '">' + avail + '</span><span class="hstat__l">' + PD.plural(avail, 'unidad disponible', 'unidades disponibles') + '</span></div>' +
      '</aside></section>';

    h += '<section class="kpis">' +
      kpi(1, 'Disponibilidad', usable ? '<span data-count="' + pctAvail + '">' + pctAvail + '</span><small>%</small>' : '—', usable ? avail + ' de ' + usable + ' unidades listas' : s.items.length ? 'Sin unidades registradas' : 'Sin artículos registrados',usable ? '<div class="meter"><span style="width:' + pctAvail + '%"></span></div>' : '') +
      kpi(2, 'Préstamos hoy', '<span data-count="' + today + '">' + today + '</span>', yday + ' ayer') +
      kpi(3, 'Usuarios activos', '<span data-count="' + activeUsers + '">' + activeUsers + '</span>', students + ' estudiantes') +
      kpi(4, 'Con poco stock', '<span data-count="' + lowItems.length + '">' + lowItems.length + '</span>', 'de ' + s.items.length + ' artículos', '', lowItems.length ? 'kpi--warn' : '') +
      '</section>';

    // Préstamos activos
    h += '<section class="split">';
    h += '<div class="card reveal" style="--i:5"><div class="card__head"><div><h2>Préstamos activos</h2><p>Ordenados por hora de devolución</p></div>' +
      '<a class="link-btn" href="#/prestamos">Ver todos ' + arrow() + '</a></div>' +
      (open.length ? '<ul class="minis">' + open.slice(0, 7).map(function (l) { return loanMini(l, now); }).join('') + '</ul>' + (open.length > 7 ? '<p class="more">+ ' + (open.length - 7) + ' más en Préstamos</p>' : '')
        : emptyState('inbox', 'No hay préstamos activos', 'Los préstamos en curso aparecerán aquí.')) + '</div>';

    // Columna derecha
    var cats = Object.keys(PD.CATEGORIES).map(function (c) {
      var its = s.items.filter(function (i) { return i.category === c; });
      var u = sum(its, function (i) { return stock[i.id].usable; }), a = sum(its, function (i) { return stock[i.id].available; });
      var p = u ? Math.round((a / u) * 100) : 0;
      return '<li><span class="cat__ic">' + icon(PD.CATEGORIES[c].icon, 18) + '</span><div class="cat__main"><div class="cat__row"><strong>' + esc(PD.CATEGORIES[c].label) + '</strong><span>' + (u ? a + ' / ' + u : !its.length ? 'Sin artículos' : its.every(function (i) { return !i.total; }) ? 'Cantidad pendiente' : 'Sin unidades') + '</span></div>' +
        '<div class="meter meter--sm' + (u && p <= 25 ? ' meter--warn' : '') + '"><span style="width:' + p + '%"></span></div></div></li>';
    }).join('');

    var attention = '';
    overdue.slice(0, 3).forEach(function (l) {
      var it = S.item(l.itemId), u = S.user(l.userId);
      attention += '<li class="alert alert--bad"><span class="alert__ic">' + icon('clock', 18) + '</span><div><strong>' + esc(u.name) + '</strong><span>' + esc(it.name) + ' × ' + l.qty + ' · ' + PD.fmtRemaining(l.dueAt, now).toLowerCase() + '</span></div></li>';
    });
    lowItems.slice(0, 4).forEach(function (x) {
      attention += '<li class="alert alert--warn"><span class="alert__ic">' + icon('alert', 18) + '</span><div><strong>' + esc(x.it.name) + '</strong><span>' + (x.lv === 'out' ? 'Sin unidades disponibles' : 'Quedan ' + x.st.available + ' de ' + x.st.usable) + '</span></div></li>';
    });

    h += '<div class="stack">' +
      '<div class="card reveal" style="--i:6"><div class="card__head"><div><h2>Disponibilidad por categoría</h2><p>Unidades listas para prestar</p></div></div><ul class="cats">' + cats + '</ul></div>' +
      '<div class="card reveal" style="--i:7"><div class="card__head"><div><h2>Requiere atención</h2><p>Vencidos y artículos con poco stock</p></div></div>' +
      (attention ? '<ul class="alerts">' + attention + '</ul>' : '<div class="allgood">' + icon('check', 20) + '<span>Sin alertas por ahora.</span></div>') + '</div>' +
      '</div></section>';

    // Últimos 14 días
    h += '<section class="card reveal" style="--i:8"><div class="card__head"><div><h2>Préstamos de los últimos 14 días</h2><p>Un vistazo a la demanda reciente</p></div><a class="link-btn" href="#/estadisticas">Más estadísticas ' + arrow() + '</a></div>' +
      (!s.loans.length ? '<p class="empty-note">Aún no hay préstamos registrados.</p>' : slot('res14', function (w) {
        var items = [];
        for (var i = 13; i >= 0; i--) {
          var d0 = t0 - i * DAY;
          var list = s.loans.filter(function (l) { return l.startAt >= d0 && l.startAt < d0 + DAY; });
          items.push({ label: PD.fmtDay(d0), value: list.length, hot: i === 0, tip: PD.fmtWeekday(d0) + '\n' + list.length + ' ' + PD.plural(list.length, 'préstamo', 'préstamos') });
        }
        return PD.charts.bars({ items: items, width: w, height: 200, label: 'Préstamos por día, últimos 14 días' });
      })) + '</section>';
    return h;
  }

  function kpi(i, label, value, sub, extra, cls) {
    return '<article class="kpi card reveal ' + (cls || '') + '" style="--i:' + (i + 0.5) + '"><p class="kpi__l">' + esc(label) + '</p><p class="kpi__n">' + value + '</p><p class="kpi__s">' + esc(sub) + '</p>' + (extra || '') + '</article>';
  }

  /* =====================================================================
     INVENTARIO
     ===================================================================== */
  function viewInventario() {
    var s = S.get(), stock = S.stock();
    var counts = { all: s.items.length };
    Object.keys(PD.CATEGORIES).forEach(function (c) { counts[c] = s.items.filter(function (i) { return i.category === c; }).length; });
    var usable = sum(s.items, function (i) { return stock[i.id].usable; });
    var lent = sum(s.items, function (i) { return stock[i.id].lent; });
    var oos = sum(s.items, function (i) { return i.outOfService; });
    var pending = s.items.filter(function (i) { return !i.total; }).length;

    var chips = ['all'].concat(Object.keys(PD.CATEGORIES)).map(function (c) {
      var label = c === 'all' ? 'Todos' : PD.CATEGORIES[c].label;
      return '<button type="button" class="filter' + (ui.inv.cat === c ? ' is-on' : '') + '" data-action="inv:cat" data-value="' + c + '" aria-pressed="' + (ui.inv.cat === c) + '">' + esc(label) + '<b>' + counts[c] + '</b></button>';
    }).join('');

    return pageHead('Inventario', 'Material y equipo', s.items.length ? usable + ' unidades utilizables · ' + lent + ' prestadas ahora · ' + oos + ' fuera de servicio' + (pending ? ' · ' + pending + ' con cantidad pendiente' : '') : 'Aún no hay artículos registrados.',
      '<button type="button" class="btn btn--primary" data-action="item:new">Agregar artículo ' + arrow() + '</button>') +
      '<div class="toolbar reveal" style="--i:1"><div class="filters" role="group" aria-label="Filtrar por categoría">' + chips + '</div>' +
      searchBox('inv', 'Buscar artículo o código', ui.inv.q) + '</div>' +
      '<div id="results" data-view="inv" class="reveal" style="--i:2">' + invResults() + '</div>';
  }

  function searchBox(key, placeholder, value) {
    return '<label class="search"><span class="visually-hidden">Buscar</span>' + icon('search', 18) +
      '<input type="search" data-search="' + key + '" placeholder="' + esc(placeholder) + '" value="' + esc(value) + '" autocomplete="off"></label>';
  }

  function invResults() {
    var s = S.get(), stock = S.stock();
    var list = s.items.filter(function (it) {
      return (ui.inv.cat === 'all' || it.category === ui.inv.cat) && matches(ui.inv.q, [it.name, it.code, PD.CATEGORIES[it.category].label]);
    });
    if (!s.items.length) return emptyState('box', 'El inventario está vacío', 'Agrega balones, raquetas y demás material para poder prestarlo.', '<button type="button" class="btn btn--primary" data-action="item:new">Agregar artículo ' + arrow() + '</button>');
    if (!list.length) return emptyState('search', 'Sin resultados', 'Prueba con otra categoría o con otro término de búsqueda.');
    return '<div class="grid-items">' + list.map(function (it, i) {
      var tbd = !it.total; // cantidad aún sin registrar
      var st = stock[it.id], lv = tbd ? 'tbd' : stockLevel(st);
      var pct = st.usable ? Math.round((st.available / st.usable) * 100) : 0;
      var badge = tbd ? '<span class="chip chip--muted"><i class="dot"></i>Pendiente</span>' : lv === 'out' ? '<span class="chip chip--bad"><i class="dot"></i>Agotado</span>' : lv === 'low' ? '<span class="chip chip--warn"><i class="dot"></i>Pocas unidades</span>' : '<span class="chip chip--ok"><i class="dot"></i>Disponible</span>';
      return '<article class="item" style="--i:' + Math.min(i, 14) + '">' +
        '<div class="item__top"><span class="item__ic">' + catIcon(it, 24) + '</span>' +
        '<div class="item__tools"><button type="button" class="icon-btn" data-action="item:edit" data-id="' + it.id + '" aria-label="Editar ' + esc(it.name) + '">' + icon('edit', 17) + '</button>' +
        '<button type="button" class="icon-btn icon-btn--danger" data-action="item:delete" data-id="' + it.id + '" aria-label="Eliminar ' + esc(it.name) + '">' + icon('trash', 17) + '</button></div></div>' +
        '<h3>' + esc(it.name) + '</h3>' +
        '<p class="item__meta">' + esc(it.code) + ' · ' + esc(PD.CATEGORIES[it.category].label) + '</p>' +
        '<div class="item__stock"><strong>' + (tbd ? '—' : st.available) + '</strong><span>' + (tbd ? 'sin cantidad registrada' : 'de ' + st.usable + ' ' + PD.plural(st.usable, 'disponible', 'disponibles')) + '</span></div>' +
        '<div class="meter' + (lv === 'out' ? ' meter--bad' : lv === 'low' ? ' meter--warn' : '') + '"><span style="width:' + pct + '%"></span></div>' +
        '<p class="item__detail">' + (tbd ? 'No se puede prestar todavía' : st.lent + ' prestadas' + (it.outOfService ? ' · ' + it.outOfService + ' fuera de servicio' : '')) + '</p>' +
        '<div class="item__foot">' + badge +
        (tbd ? '<button type="button" class="link-btn" data-action="item:edit" data-id="' + it.id + '">Completar ' + arrow() + '</button>'
          : st.available > 0 ? '<button type="button" class="link-btn" data-action="loan:new" data-item="' + it.id + '">Prestar ' + arrow() + '</button>' : '') + '</div></article>';
    }).join('') + '</div>';
  }

  /* =====================================================================
     PRÉSTAMOS
     ===================================================================== */
  function viewPrestamos() {
    var s = S.get(), now = Date.now();
    var c = { all: s.loans.length, active: 0, overdue: 0, returned: 0 };
    s.loans.forEach(function (l) { c[S.status(l, now)]++; });
    var tabs = [['all', 'Todos'], ['active', 'Activos'], ['overdue', 'Vencidos'], ['returned', 'Devueltos']].map(function (t) {
      return '<button type="button" class="filter' + (ui.loans.status === t[0] ? ' is-on' : '') + (t[0] === 'overdue' && c.overdue ? ' filter--bad' : '') + '" data-action="loans:status" data-value="' + t[0] + '" aria-pressed="' + (ui.loans.status === t[0]) + '">' + t[1] + '<b>' + c[t[0]].toLocaleString('es') + '</b></button>';
    }).join('');

    return pageHead('Préstamos', 'Salidas y devoluciones', c.all ? c.active + ' ' + PD.plural(c.active, 'activo', 'activos') + ' · ' + c.overdue + ' ' + PD.plural(c.overdue, 'vencido', 'vencidos') + ' · ' + c.returned.toLocaleString('es') + ' ' + PD.plural(c.returned, 'devuelto', 'devueltos') : 'Aún no hay préstamos registrados.',
      '<button type="button" class="btn btn--primary" data-action="loan:new">Nuevo préstamo ' + arrow() + '</button>') +
      '<div class="toolbar reveal" style="--i:1"><div class="filters" role="group" aria-label="Filtrar por estado">' + tabs + '</div>' +
      searchBox('loans', 'Buscar usuario o artículo', ui.loans.q) + '</div>' +
      '<div id="results" data-view="loans" class="card card--flush reveal" style="--i:2">' + loanResults() + '</div>';
  }

  function loanResults() {
    var s = S.get(), now = Date.now();
    var list = s.loans.filter(function (l) {
      var st = S.status(l, now);
      if (ui.loans.status !== 'all' && st !== ui.loans.status) return false;
      var u = S.user(l.userId), it = S.item(l.itemId);
      return matches(ui.loans.q, [u.name, u.account || '', u.email || '', u.phone || '', it.name, l.id]);
    });
    // Activos y vencidos primero por hora de devolución; devueltos del más reciente al más antiguo
    list.sort(function (a, b) {
      var sa = S.status(a, now) === 'returned' ? 1 : 0, sb = S.status(b, now) === 'returned' ? 1 : 0;
      if (sa !== sb) return sa - sb;
      return sa === 0 ? a.dueAt - b.dueAt : b.startAt - a.startAt;
    });
    var pages = Math.max(1, Math.ceil(list.length / PD.PAGE_SIZE));
    ui.loans.page = Math.min(Math.max(1, ui.loans.page), pages);
    var rows = list.slice((ui.loans.page - 1) * PD.PAGE_SIZE, ui.loans.page * PD.PAGE_SIZE);
    if (!s.loans.length) return emptyState('swap', 'Aún no hay préstamos registrados', 'Cuando prestes material, el historial aparecerá aquí.', '<button type="button" class="btn btn--primary" data-action="loan:new">Nuevo préstamo ' + arrow() + '</button>');
    if (!rows.length) return emptyState('search', 'No hay préstamos que mostrar', 'Cambia el filtro o registra un nuevo préstamo.');

    return '<div class="table-wrap"><table class="table"><thead><tr><th>Código</th><th>Usuario</th><th>Artículo</th><th class="num">Cant.</th><th>Salida</th><th>Tiempo</th><th>Estado</th><th><span class="visually-hidden">Acciones</span></th></tr></thead><tbody>' +
      rows.map(function (l) {
        var u = S.user(l.userId), it = S.item(l.itemId), st = S.status(l, now), late = S.wasLate(l);
        var sub = st === 'returned' ? 'Devuelto ' + PD.fmtStamp(l.returnedAt) : PD.fmtRemaining(l.dueAt, now);
        var actions = st === 'returned' ? '' :
          '<button type="button" class="btn btn--soft btn--xs" data-action="loan:return" data-id="' + l.id + '">Devolver</button>' +
          '<button type="button" class="icon-btn" data-action="loan:extend" data-id="' + l.id + '" aria-label="Extender 30 minutos" data-tip="Extender 30 min">' + icon('plusclock', 18) + '</button>';
        return '<tr><td class="mono">' + l.id + '</td>' +
          '<td><div class="who">' + avatar(u) + '<div><strong>' + esc(u.name) + '</strong><small>' + esc(userSub(u)) + '</small></div></div></td>' +
          '<td><div class="what"><span class="what__ic">' + catIcon(it, 17) + '</span><span>' + esc(it.name) + (l.note ? '<small>' + esc(l.note) + '</small>' : '') + '</span></div></td>' +
          '<td class="num"><b>' + l.qty + '</b></td>' +
          '<td class="nw">' + esc(PD.fmtStamp(l.startAt)) + '</td>' +
          '<td class="nw">' + PD.fmtDur((l.dueAt - l.startAt) / MIN) + '</td>' +
          '<td>' + PD.statusChip(st, late) + '<small class="sub' + (st === 'overdue' ? ' is-bad' : '') + '">' + esc(sub) + '</small></td>' +
          '<td class="actions"><div>' + actions + '</div></td></tr>';
      }).join('') + '</tbody></table></div>' + pager(list.length, ui.loans.page, 'loans');
  }

  /* =====================================================================
     USUARIOS
     ===================================================================== */
  function viewUsuarios() {
    var s = S.get();
    var counts = { all: s.users.length };
    Object.keys(PD.ROLES).forEach(function (r) { counts[r] = s.users.filter(function (u) { return u.role === r; }).length; });
    var chips = ['all'].concat(Object.keys(PD.ROLES)).map(function (r) {
      var label = r === 'all' ? 'Todos' : PD.ROLES[r].plural;
      return '<button type="button" class="filter' + (ui.users.role === r ? ' is-on' : '') + '" data-action="users:role" data-value="' + r + '" aria-pressed="' + (ui.users.role === r) + '">' + esc(label) + '<b>' + counts[r] + '</b></button>';
    }).join('');

    return pageHead('Usuarios', 'Usuarios registrados', s.users.length ? s.users.length + ' ' + PD.plural(s.users.length, 'persona registrada', 'personas registradas') : 'Aún no hay usuarios registrados.',
      '<button type="button" class="btn btn--primary" data-action="user:new">Nuevo usuario ' + arrow() + '</button>') +
      '<div class="toolbar reveal" style="--i:1"><div class="filters" role="group" aria-label="Filtrar por rol">' + chips + '</div>' +
      searchBox('users', 'Buscar nombre, cuenta o teléfono', ui.users.q) + '</div>' +
      '<div id="results" data-view="users" class="card card--flush reveal" style="--i:2">' + userResults() + '</div>';
  }

  function userResults() {
    var s = S.get(), now = Date.now();
    var stats = {};
    s.loans.forEach(function (l) {
      var x = stats[l.userId] || (stats[l.userId] = { total: 0, open: 0, over: 0 });
      x.total++;
      if (!l.returnedAt) { x.open++; if (l.dueAt < now) x.over++; }
    });
    var list = s.users.filter(function (u) {
      return (ui.users.role === 'all' || u.role === ui.users.role) && matches(ui.users.q, [u.name, u.account || '', u.email || '', u.phone || '', u.career || '', PD.ROLES[u.role].label]);
    }).sort(function (a, b) { return a.name.localeCompare(b.name, 'es'); });
    var pages = Math.max(1, Math.ceil(list.length / PD.PAGE_SIZE));
    ui.users.page = Math.min(Math.max(1, ui.users.page), pages);
    var rows = list.slice((ui.users.page - 1) * PD.PAGE_SIZE, ui.users.page * PD.PAGE_SIZE);
    if (!s.users.length) return emptyState('users', 'Aún no hay usuarios registrados', 'Registra estudiantes, docentes, administrativos o personas externas para poder prestarles material.', '<button type="button" class="btn btn--primary" data-action="user:new">Nuevo usuario ' + arrow() + '</button>');
    if (!rows.length) return emptyState('users', 'No se encontraron usuarios', 'Ajusta la búsqueda o crea un usuario nuevo.');
    var dash = '<span class="na">—</span>';

    return '<div class="table-wrap"><table class="table"><thead><tr><th>Usuario</th><th>Rol</th><th>Cuenta</th><th>Correo institucional</th><th>Carrera</th><th class="num">Préstamos</th><th>Estado</th><th><span class="visually-hidden">Acciones</span></th></tr></thead><tbody>' +
      rows.map(function (u) {
        var x = stats[u.id] || { total: 0, open: 0, over: 0 };
        var loansCell = '<b>' + x.total + '</b>' + (x.open ? '<small class="sub' + (x.over ? ' is-bad' : '') + '">' + x.open + ' ' + PD.plural(x.open, 'activo', 'activos') + (x.over ? ' · ' + x.over + ' vencido' + (x.over > 1 ? 's' : '') : '') + '</small>' : '');
        return '<tr class="' + (u.active ? '' : 'is-muted') + '">' +
          '<td><div class="who">' + avatar(u) + '<div><strong>' + esc(u.name) + '</strong>' + (u.phone ? '<small>' + esc(u.phone) + '</small>' : '') + '</div></div></td>' +
          '<td>' + PD.roleChip(u.role) + '</td>' +
          '<td class="mono">' + (u.account ? esc(u.account) : dash) + '</td>' +
          '<td>' + (u.email ? esc(u.email) : '<span class="na">No aplica</span>') + '</td>' +
          '<td class="career">' + (u.career ? '<span>' + esc(u.career) + '</span>' : dash) + '</td>' +
          '<td class="num">' + loansCell + '</td>' +
          '<td>' + (u.pending ? '<span class="chip chip--info"><i class="dot"></i>Guardando…</span>' : u.active ? '<span class="chip chip--ok"><i class="dot"></i>Activo</span>' : '<span class="chip chip--muted"><i class="dot"></i>Inactivo</span>') + '</td>' +
          '<td class="actions"><div><button type="button" class="icon-btn" data-action="user:edit" data-id="' + u.id + '"' + (u.pending ? ' disabled' : '') + ' aria-label="Editar a ' + esc(u.name) + '">' + icon('edit', 17) + '</button>' +
          '<button type="button" class="icon-btn icon-btn--danger" data-action="user:delete" data-id="' + u.id + '"' + (u.pending ? ' disabled' : '') + ' aria-label="Eliminar a ' + esc(u.name) + '">' + icon('trash', 17) + '</button></div></td></tr>';
      }).join('') + '</tbody></table></div>' + pager(list.length, ui.users.page, 'users');
  }

  /* =====================================================================
     ESTADÍSTICAS
     ===================================================================== */
  function viewEstadisticas() {
    var now = Date.now(), s = S.get(), range = ui.stats.range;
    var t0 = PD.startOfDay(now);
    var from = range === 'all' ? 0 : t0 - (range - 1) * DAY;
    var loans = s.loans.filter(function (l) { return l.startAt >= from; });
    var rangeLabel = range === 'all' ? 'todo el historial' : range === 7 ? 'los últimos 7 días' : 'los últimos ' + range + ' días';

    /* KPIs */
    var uniqueUsers = {};
    loans.forEach(function (l) { uniqueUsers[l.userId] = 1; });
    var nUsers = Object.keys(uniqueUsers).length;
    var units = sum(loans, function (l) { return l.qty; });
    var returned = loans.filter(function (l) { return l.returnedAt; });
    var avgUse = returned.length ? sum(returned, function (l) { return l.returnedAt - l.startAt; }) / returned.length / MIN : 0;
    var onTime = returned.filter(function (l) { return !S.wasLate(l); }).length;
    var lateOpen = loans.filter(function (l) { return !l.returnedAt && l.dueAt < now; }).length;
    var hasPunct = returned.length + lateOpen > 0;
    var punct = hasPunct ? Math.round((onTime / (returned.length + lateOpen)) * 100) : 0;
    var noLoans = loans.length === 0;
    var noData = '<p class="empty-note">Sin datos en este periodo.</p>';

    /* Serie temporal */
    var firstTs = loans.length ? Math.min.apply(null, loans.map(function (l) { return l.startAt; })) : t0;
    var startDay = range === 'all' ? PD.startOfDay(firstTs) : from;
    var span = Math.round((t0 - startDay) / DAY) + 1;
    var weekly = span > 45;
    function bucket(ts) {
      var d = new Date(PD.startOfDay(ts));
      if (weekly) d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
      return d.getTime();
    }
    var cnt = {}, un = {};
    loans.forEach(function (l) { var b = bucket(l.startAt); cnt[b] = (cnt[b] || 0) + 1; un[b] = (un[b] || 0) + l.qty; });
    var pts = [];
    var cur = new Date(bucket(startDay)), endB = bucket(t0);
    while (cur.getTime() <= endB) {
      var tt = cur.getTime(), n = cnt[tt] || 0, uu = un[tt] || 0;
      pts.push({
        label: PD.fmtDay(tt), value: n,
        tip: (weekly ? 'Semana del ' + PD.fmtDay(tt) : PD.fmtWeekday(tt)) + '\n' + n + ' ' + PD.plural(n, 'préstamo', 'préstamos') + ' · ' + uu + ' ' + PD.plural(uu, 'unidad', 'unidades')
      });
      cur.setDate(cur.getDate() + (weekly ? 7 : 1));
    }

    /* Usuarios por rol */
    var roleKeys = Object.keys(PD.ROLES);
    var regByRole = {}, activeByRole = {}, loansByRole = {};
    roleKeys.forEach(function (r) { regByRole[r] = 0; activeByRole[r] = {}; loansByRole[r] = 0; });
    s.users.forEach(function (u) { regByRole[u.role]++; });
    loans.forEach(function (l) { var u = S.user(l.userId); if (!u) return; activeByRole[u.role][u.id] = 1; loansByRole[u.role]++; });
    var totalUsers = s.users.length;

    /* Artículos más prestados */
    var byItem = {};
    loans.forEach(function (l) { var x = byItem[l.itemId] || (byItem[l.itemId] = { loans: 0, units: 0 }); x.loans++; x.units += l.qty; });
    var topItems = Object.keys(byItem).map(function (id) { return { it: S.item(id), x: byItem[id] }; })
      .filter(function (r) { return r.it; }).sort(function (a, b) { return b.x.loans - a.x.loans; }).slice(0, 8);

    /* Rol × categoría */
    var cats = Object.keys(PD.CATEGORIES);
    var matrix = {}, rowTotal = {};
    roleKeys.forEach(function (r) { matrix[r] = {}; rowTotal[r] = 0; cats.forEach(function (c) { matrix[r][c] = 0; }); });
    loans.forEach(function (l) {
      var u = S.user(l.userId), it = S.item(l.itemId);
      if (!u || !it) return;
      matrix[u.role][it.category]++; rowTotal[u.role]++;
    });

    /* Carreras */
    var byCareer = {};
    loans.forEach(function (l) { var u = S.user(l.userId); if (u && u.role === 'estudiante' && u.career) byCareer[u.career] = (byCareer[u.career] || 0) + 1; });
    var careers = Object.keys(byCareer).map(function (k) { return { label: k, value: byCareer[k] }; })
      .sort(function (a, b) { return b.value - a.value; }).slice(0, 7);

    /* Horas */
    var hours = {};
    loans.forEach(function (l) { var h = new Date(l.startAt).getHours(); hours[h] = (hours[h] || 0) + 1; });
    var peak = 0;
    for (var hh = 6; hh <= 20; hh++) if ((hours[hh] || 0) > (hours[peak] || 0)) peak = hh;

    function hLabel(h) { return (h % 12 || 12) + (h < 12 ? 'am' : 'pm'); }

    var ranges = [[7, '7 días'], [30, '30 días'], [90, '90 días'], ['all', 'Todo']].map(function (r) {
      return '<button type="button" class="seg__btn' + (range === r[0] ? ' is-on' : '') + '" data-action="stats:range" data-value="' + r[0] + '" aria-pressed="' + (range === r[0]) + '">' + r[1] + '</button>';
    }).join('');

    var h = pageHead('Estadísticas', 'Uso del polideportivo', 'Datos de ' + rangeLabel + '.', '<div class="seg" role="group" aria-label="Periodo">' + ranges + '</div>');

    h += '<section class="kpis kpis--5">' +
      kpi(1, 'Préstamos', '<span data-count="' + loans.length + '">' + loans.length.toLocaleString('es') + '</span>', units.toLocaleString('es') + ' unidades prestadas') +
      kpi(2, 'Usuarios distintos', '<span data-count="' + nUsers + '">' + nUsers + '</span>', 'de ' + totalUsers + ' registrados') +
      kpi(3, 'Uso promedio', returned.length ? PD.fmtDur(avgUse).replace(/(\d+) h/, '$1<small>h</small>').replace(/(\d+) min/, '$1<small>min</small>') : '—', 'por préstamo devuelto') +
      kpi(4, 'Devueltos a tiempo', hasPunct ? '<span data-count="' + punct + '">' + punct + '</span><small>%</small>' : '—', returned.length + ' ' + PD.plural(returned.length, 'devolución', 'devoluciones'), hasPunct ? '<div class="meter"><span style="width:' + punct + '%"></span></div>' : '') +
      kpi(5, 'Vencidos ahora', '<span data-count="' + lateOpen + '">' + lateOpen + '</span>', 'sin devolver en este periodo', '', lateOpen ? 'kpi--warn' : '') +
      '</section>';

    h += '<section class="grid-12">';

    h += '<div class="card col-8 reveal" style="--i:6"><div class="card__head"><div><h2>Préstamos en el tiempo</h2><p>' + (weekly ? 'Agrupados por semana' : 'Un punto por día') + '</p></div></div>' +
      (noLoans ? noData : slot('line', function (w) { return PD.charts.line({ points: pts, width: w, height: 340, label: 'Préstamos en el tiempo' }); })) + '</div>';

    var roleRows = roleKeys.map(function (r) {
      var act = Object.keys(activeByRole[r]).length;
      var pct = totalUsers ? Math.round((regByRole[r] / totalUsers) * 100) : 0;
      return '<tr><td><span class="swatch" style="background:' + PD.ROLES[r].color + '"></span>' + PD.ROLES[r].plural + '</td><td class="num"><b>' + regByRole[r] + '</b> <small>' + pct + '%</small></td><td class="num">' + act + '</td><td class="num">' + loansByRole[r] + '</td></tr>';
    }).join('');
    h += '<div class="card col-4 reveal" style="--i:7"><div class="card__head"><div><h2>Usuarios por rol</h2><p>Registrados y actividad</p></div></div>' +
      (!totalUsers ? '<p class="empty-note">Aún no hay usuarios registrados.</p>' :
        '<div class="donut-wrap">' + PD.charts.donut({
          size: 150, label: 'Usuarios por rol', center: { value: totalUsers, label: 'usuarios' },
          parts: roleKeys.map(function (r) { return { value: regByRole[r], color: PD.ROLES[r].color, tip: PD.ROLES[r].plural + '\n' + regByRole[r] + ' registrados' }; })
        }) + '</div>' +
        '<table class="mini-table"><thead><tr><th>Rol</th><th class="num">Total</th><th class="num">Activos</th><th class="num">Préstamos</th></tr></thead><tbody>' + roleRows + '</tbody></table>') + '</div>';

    h += '<div class="card col-6 reveal" style="--i:8"><div class="card__head"><div><h2>Artículos más prestados</h2><p>Número de préstamos en el periodo</p></div></div>' +
      PD.charts.hbars(topItems.map(function (r) {
        return { label: r.it.name, sub: r.x.units + ' ' + PD.plural(r.x.units, 'unidad', 'unidades'), value: r.x.loans, tip: r.it.name + '\n' + r.x.loans + ' préstamos · ' + r.x.units + ' unidades' };
      })) + '</div>';

    var head = '<div class="heat__row heat__row--head"><span></span>' + cats.map(function (c) { return '<span title="' + esc(PD.CATEGORIES[c].label) + '">' + icon(PD.CATEGORIES[c].icon, 18) + '<em>' + esc(PD.CATEGORIES[c].label.split(' ')[0]) + '</em></span>'; }).join('') + '</div>';
    var body = roleKeys.map(function (r) {
      return '<div class="heat__row"><span class="heat__role"><i class="swatch" style="background:' + PD.ROLES[r].color + '"></i>' + PD.ROLES[r].label + '<small>' + rowTotal[r] + '</small></span>' +
        cats.map(function (c) {
          var v = matrix[r][c], share = rowTotal[r] ? v / rowTotal[r] : 0;
          return '<span class="heat__cell' + (share > 0.4 ? ' is-dark' : '') + '" style="--a:' + share.toFixed(3) + '" data-tip="' + esc(PD.ROLES[r].plural + ' · ' + PD.CATEGORIES[c].label + '\n' + v + ' préstamos (' + Math.round(share * 100) + '% de su actividad)') + '">' + v + '</span>';
        }).join('') + '</div>';
    }).join('');
    h += '<div class="card col-6 reveal" style="--i:9"><div class="card__head"><div><h2>Qué piden según el rol</h2><p>Préstamos por categoría; el color indica el peso dentro de cada rol</p></div></div>' + (noLoans ? noData : '<div class="heat">' + head + body + '</div>') + '</div>';

    h += '<div class="card col-6 reveal" style="--i:10"><div class="card__head"><div><h2>Préstamos por carrera</h2><p>Solo estudiantes</p></div></div>' +
      PD.charts.hbars(careers.map(function (r) { return { label: r.label, value: r.value, color: 'var(--cyan)', tip: r.label + '\n' + r.value + ' préstamos' }; })) + '</div>';

    h += '<div class="card col-6 reveal" style="--i:11"><div class="card__head"><div><h2>Horas de mayor demanda</h2><p>' + (noLoans ? 'Hora de salida del material' : 'Hora de salida del material · pico a las ' + hLabel(peak)) + '</p></div></div>' +
      (noLoans ? noData : slot('hours', function (w) {
        var items = [];
        for (var x = 7; x <= 19; x++) items.push({ label: hLabel(x), value: hours[x] || 0, hot: x === peak && (hours[x] || 0) > 0, tip: hLabel(x) + ' – ' + hLabel(x + 1) + '\n' + (hours[x] || 0) + ' préstamos' });
        return PD.charts.bars({ items: items, width: w, height: 230, label: 'Préstamos por hora del día' });
      })) + '</div>';

    return h + '</section>';
  }

  PD.views = {
    resumen:      { title: 'Resumen',      render: viewResumen },
    inventario:   { title: 'Inventario',   render: viewInventario },
    prestamos:    { title: 'Préstamos',    render: viewPrestamos },
    usuarios:     { title: 'Usuarios',     render: viewUsuarios },
    estadisticas: { title: 'Estadísticas', render: viewEstadisticas },
    fill: fillSlots,
    results: refreshResults   // solo la lista, sin tocar el buscador
  };

  function refreshResults() {
    var box = document.getElementById('results');
    if (!box) return;
    var fn = { inv: invResults, loans: loanResults, users: userResults }[box.getAttribute('data-view')];
    if (fn) box.innerHTML = fn();
  }

  /* =====================================================================
     MODAL: NUEVO PRÉSTAMO
     ===================================================================== */
  function modalHead(eyebrow, title) {
    return '<header class="modal__head"><div><p class="eyebrow">' + esc(eyebrow) + '</p><h2>' + esc(title) + '</h2></div>' +
      '<button type="button" class="icon-btn" data-close aria-label="Cerrar">' + icon('x', 20) + '</button></header>';
  }
  function setErr(root, key, msg) {
    var p = $('[data-err="' + key + '"]', root);
    if (p) { p.textContent = msg || ''; p.hidden = !msg; }
    var f = $('[data-field="' + key + '"]', root);
    if (f) f.classList.toggle('has-err', !!msg);
  }
  var formError = '<p class="err err--box" data-err="form" hidden></p>';

  /* Guarda desde un modal: bloquea el botón mientras responde la base de datos */
  function submitting(d, form, task, onOk) {
    var btn = $('button[type=submit]', form), label = btn.innerHTML;
    if (btn.disabled) return;
    btn.disabled = true;
    btn.textContent = 'Guardando…';
    setErr(d, 'form', '');
    task().then(function (res) {
      if (form.isConnected) PD.modal.close();
      onOk(res);
      PD.refresh();
    }, function (err) {
      // Si el modal ya se cerró, el error se avisa con un mensaje flotante
      if (form.isConnected) { btn.disabled = false; btn.innerHTML = label; setErr(d, 'form', err.message); }
      else PD.toast(err.message, { icon: 'alert' });
      PD.refresh();
    });
  }

  /* Acciones directas (sin modal): evita dobles clics y avisa si algo falla */
  function act(el, task, onOk) {
    if (el) el.disabled = true;
    task().then(onOk, function (err) { PD.toast(err.message, { icon: 'alert' }); })
      .then(function () { PD.refresh(); });
  }

  /* Piezas que reutiliza el panel de cuentas (js/cuentas.js) */
  PD.kit = {
    arrow: arrow, pageHead: pageHead, emptyState: emptyState, modalHead: modalHead, setErr: setErr,
    formError: formError, submitting: submitting, act: act, $: $, $$: $$
  };

  function openLoanModal(pre) {
    pre = pre || {};
    var s = S.get(), stock = S.stock();
    if (!s.items.length) {
      PD.toast('Primero agrega artículos al inventario.', { icon: 'info', action: { label: 'Agregar', fn: function () { openItemModal(); } } });
      return;
    }
    if (!s.users.some(function (u) { return u.active && !u.pending; })) {
      PD.toast('Primero registra al menos un usuario activo.', { icon: 'info', action: { label: 'Registrar', fn: function () { openUserModal(); } } });
      return;
    }
    var form = { userId: pre.userId || null, minutes: 60, custom: false };
    var itemId = pre.itemId;
    if (!itemId) {
      var first = s.items.filter(function (i) { return stock[i.id].available > 0; })[0];
      itemId = (first || s.items[0]).id;
    }

    var groups = Object.keys(PD.CATEGORIES).map(function (cat) {
      var its = s.items.filter(function (i) { return i.category === cat; });
      if (!its.length) return '';
      return '<optgroup label="' + esc(PD.CATEGORIES[cat].label) + '">' + its.map(function (i) {
        var a = stock[i.id].available;
        return '<option value="' + i.id + '"' + (i.id === itemId ? ' selected' : '') + (a === 0 ? ' disabled' : '') + '>' + esc(i.name) + ' — ' + (i.total ? a + ' disp.' : 'cantidad pendiente') + '</option>';
      }).join('') + '</optgroup>';
    }).join('');

    var presets = PD.DURATION_PRESETS.map(function (m) {
      return '<button type="button" class="seg__btn' + (m === form.minutes ? ' is-on' : '') + '" data-min="' + m + '">' + PD.fmtDur(m) + '</button>';
    }).join('') + '<button type="button" class="seg__btn" data-min="custom">Otro</button>';

    var html = '<form class="mform" novalidate autocomplete="off">' + modalHead('Nuevo préstamo', 'Registrar salida de material') +
      '<div class="modal__body">' +
      '<div class="field" data-field="user"><label>Usuario</label><div id="userPicker"></div><p class="err" data-err="user" hidden></p></div>' +
      '<div id="userWarn"></div>' +
      '<div class="grid2">' +
      '<div class="field" data-field="item"><label for="f-item">Artículo</label><select id="f-item">' + groups + '</select></div>' +
      '<div class="field" data-field="qty"><label for="f-qty">Cantidad</label><div class="stepper"><button type="button" data-step="-1" aria-label="Menos">' + icon('minus', 16) + '</button>' +
      '<input id="f-qty" type="number" inputmode="numeric" min="1" value="1"><button type="button" data-step="1" aria-label="Más">' + icon('plus', 16) + '</button></div>' +
      '<p class="hint" id="qtyHint"></p><p class="err" data-err="qty" hidden></p></div></div>' +
      '<div class="field" data-field="time"><label>Tiempo de préstamo</label><div class="seg seg--wrap" id="durSeg">' + presets + '</div>' +
      '<div class="custom-time" id="customTime" hidden><label class="visually-hidden" for="f-min">Minutos</label><input id="f-min" type="number" min="5" max="720" step="5" value="45"><span>minutos</span></div>' +
      '<p class="hint" id="dueHint"></p><p class="err" data-err="time" hidden></p></div>' +
      '<div class="field"><label for="f-note">Nota <span class="opt">(opcional)</span></label><input id="f-note" type="text" maxlength="80" placeholder="Ej. Práctica del equipo de futsal"></div>' +
      formError +
      '</div><footer class="modal__foot"><button type="button" class="btn btn--ghost" data-close>Cancelar</button>' +
      '<button type="submit" class="btn btn--primary">Registrar préstamo ' + arrow() + '</button></footer></form>';

    PD.modal.open(html, {
      onMount: function (d) {
        var f = $('form', d), picker = $('#userPicker', d), itemSel = $('#f-item', d), qty = $('#f-qty', d), minInput = $('#f-min', d);

        function minutes() { return form.custom ? parseInt(minInput.value, 10) || 0 : form.minutes; }

        function updateWarn() {
          var box = $('#userWarn', d); box.innerHTML = '';
          if (!form.userId) return;
          var now = Date.now(), mine = S.userLoans(form.userId).filter(function (l) { return !l.returnedAt; });
          var over = mine.filter(function (l) { return l.dueAt < now; });
          if (over.length) box.innerHTML = '<div class="notice notice--bad">' + icon('alert', 18) + '<span>Este usuario tiene ' + over.length + ' ' + PD.plural(over.length, 'préstamo vencido', 'préstamos vencidos') + '. Revisa la devolución antes de prestar más material.</span></div>';
          else if (mine.length) box.innerHTML = '<div class="notice">' + icon('info', 18) + '<span>Ya tiene ' + mine.length + ' ' + PD.plural(mine.length, 'préstamo activo', 'préstamos activos') + '.</span></div>';
        }

        function renderPicker() {
          if (form.userId) {
            var u = S.user(form.userId);
            picker.innerHTML = '<div class="picked">' + avatar(u, 'lg') + '<div><strong>' + esc(u.name) + '</strong><span>' + esc(userSub(u)) + '</span></div>' +
              '<button type="button" class="link-btn" data-change>Cambiar</button></div>';
            $('[data-change]', picker).addEventListener('click', function () { form.userId = null; renderPicker(); updateWarn(); });
          } else {
            picker.innerHTML = '<label class="search search--block">' + icon('search', 18) + '<input id="uq" type="search" placeholder="Buscar por nombre, cuenta o correo" autocomplete="off"></label><ul class="results" id="uresults"></ul>';
            var q = $('#uq', picker), list = $('#uresults', picker);
            var update = function () {
              var found = S.get().users.filter(function (u) { return u.active && !u.pending && matches(q.value, [u.name, u.account || '', u.email || '', u.phone || '']); }).slice(0, 5);
              list.innerHTML = found.length ? found.map(function (u) {
                return '<li><button type="button" data-uid="' + u.id + '">' + avatar(u) + '<span><strong>' + esc(u.name) + '</strong><small>' + esc(userSub(u)) + '</small></span>' + PD.roleChip(u.role) + '</button></li>';
              }).join('') : '<li class="results__none">Sin coincidencias. Puedes crear al usuario desde la pestaña Usuarios.</li>';
            };
            q.addEventListener('input', update); update();
            list.addEventListener('click', function (e) {
              var b = e.target.closest('[data-uid]'); if (!b) return;
              form.userId = b.getAttribute('data-uid'); setErr(d, 'user', ''); renderPicker(); updateWarn();
            });
            if (!pre.userId) q.focus();
          }
        }

        function updateQty() {
          var st = S.stock()[itemSel.value], max = st ? st.available : 0;
          qty.max = max;
          var v = parseInt(qty.value, 10) || 1;
          if (v > max && max > 0) qty.value = max;
          if (v < 1) qty.value = 1;
          $('#qtyHint', d).textContent = max > 0 ? 'Disponibles: ' + max : 'Sin unidades disponibles';
        }

        function updateDue() {
          var m = minutes(), hint = $('#dueHint', d);
          hint.textContent = m >= 5 && m <= 720 ? 'Devolución prevista ' + PD.fmtDue(Date.now() + m * MIN) + ' · ' + PD.fmtDur(m) : '';
        }

        renderPicker(); updateWarn(); updateQty(); updateDue();

        itemSel.addEventListener('change', function () { setErr(d, 'qty', ''); updateQty(); });
        qty.addEventListener('input', function () { setErr(d, 'qty', ''); });
        qty.addEventListener('change', updateQty);
        d.addEventListener('click', function (e) {
          var step = e.target.closest('[data-step]');
          if (step) {
            var st = S.stock()[itemSel.value], max = st ? st.available : 1;
            qty.value = Math.min(Math.max(1, (parseInt(qty.value, 10) || 1) + parseInt(step.getAttribute('data-step'), 10)), Math.max(1, max));
          }
          var seg = e.target.closest('#durSeg [data-min]');
          if (seg) {
            $$('#durSeg .seg__btn', d).forEach(function (b) { b.classList.toggle('is-on', b === seg); });
            form.custom = seg.getAttribute('data-min') === 'custom';
            if (!form.custom) form.minutes = parseInt(seg.getAttribute('data-min'), 10);
            $('#customTime', d).hidden = !form.custom;
            if (form.custom) minInput.focus();
            setErr(d, 'time', ''); updateDue();
          }
        });
        minInput.addEventListener('input', function () { setErr(d, 'time', ''); updateDue(); });

        f.addEventListener('submit', function (e) {
          e.preventDefault();
          ['user', 'qty', 'time', 'form'].forEach(function (k) { setErr(d, k, ''); });
          var item = S.item(itemSel.value), avail = item ? S.stock()[item.id].available : 0;
          var q = parseInt(qty.value, 10), m = minutes(), bad = null;
          if (!form.userId) { setErr(d, 'user', 'Selecciona a quién se le presta el material.'); bad = bad || $('#uq', d); }
          if (!q || q < 1) { setErr(d, 'qty', 'Indica una cantidad válida.'); bad = bad || qty; }
          else if (q > avail) { setErr(d, 'qty', avail ? 'Máximo disponible: ' + avail + '.' : 'No hay unidades disponibles de este artículo.'); bad = bad || qty; }
          if (m < 5 || m > 720) { setErr(d, 'time', 'Indica entre 5 minutos y 12 horas.'); bad = bad || minInput; }
          if (bad) { if (bad.focus) bad.focus(); return; }
          var userId = form.userId, note = $('#f-note', d).value;
          submitting(d, f, function () {
            return S.addLoan({ userId: userId, itemId: item.id, qty: q, minutes: m, note: note });
          }, function () {
            var u = S.user(userId);
            PD.toast('Préstamo registrado: ' + item.name + ' × ' + q + (u ? ' para ' + u.name.split(' ')[0] : '') + '.');
          });
        });
      }
    });
  }

  /* =====================================================================
     MODAL: USUARIO
     ===================================================================== */
  /* Alta de usuario: cierra el formulario al instante y guarda por detrás */
  function createUser(v) {
    var started = Date.now(), saving = S.saveUser(v);
    PD.modal.close();
    PD.refresh();
    saving.then(function (saved) {
      var secs = Math.round((Date.now() - started) / 1000);
      PD.toast('Usuario creado: ' + saved.name + ' (' + PD.ROLES[saved.role].label.toLowerCase() + ').' + (secs >= 5 ? ' La conexión tardó ' + secs + ' s en guardarlo.' : ''));
      PD.refresh();
    }, function (err) {
      PD.refresh();
      // No se pierde lo escrito: vuelve el formulario con el motivo
      if (PD.modal.isOpen()) PD.toast('No se guardó a ' + v.name + '. ' + err.message, { icon: 'alert' });
      else openUserModal(null, v, err.message);
    });
  }

  function openUserModal(id, draft, problem) {
    var u = id ? S.user(id) : null;
    var data = u || draft || { role: 'estudiante', active: true };
    var roles = Object.keys(PD.ROLES).map(function (r) {
      return '<label class="seg__opt"><input type="radio" name="role" value="' + r + '"' + (data.role === r ? ' checked' : '') + '><span>' + PD.ROLES[r].label + '</span></label>';
    }).join('');
    // Quien tenga una carrera que ya no está en la lista la conserva al editar
    var careers = data.career && PD.CAREERS.indexOf(data.career) === -1 ? [data.career].concat(PD.CAREERS) : PD.CAREERS;
    var careerOpts = '<option value="">Selecciona una carrera</option>' + careers.map(function (c) {
      return '<option' + (data.career === c ? ' selected' : '') + '>' + esc(c) + '</option>';
    }).join('');

    var html = '<form class="mform" novalidate autocomplete="off">' + modalHead(u ? 'Editar usuario' : 'Nuevo usuario', u ? u.name : 'Registrar a una persona') +
      '<div class="modal__body">' +
      '<div class="field" data-field="name"><label for="u-name">Nombre completo</label><input id="u-name" name="name" type="text" maxlength="120" value="' + esc(data.name || '') + '" placeholder="Nombre y apellidos"><p class="err" data-err="name" hidden></p></div>' +
      '<div class="field"><label id="roleLbl">Rol</label><div class="seg seg--wrap seg--radio" role="radiogroup" aria-labelledby="roleLbl">' + roles + '</div></div>' +
      '<div class="grid2">' +
      '<div class="field" data-field="account" data-roles="estudiante"><label for="u-acct">Número de cuenta</label><input id="u-acct" name="account" type="text" inputmode="numeric" maxlength="8" value="' + esc(data.account || '') + '" placeholder="8 dígitos"><p class="err" data-err="account" hidden></p></div>' +
      '<div class="field" data-field="email" data-roles="estudiante docente administrativo"><label for="u-mail">Correo institucional</label><input id="u-mail" name="email" type="email" value="' + esc(data.email || '') + '" placeholder="usuario@' + PD.EMAIL_DOMAIN + '"><p class="err" data-err="email" hidden></p></div></div>' +
      '<div class="field" data-field="career" data-roles="estudiante"><label for="u-career">Carrera</label><select id="u-career" name="career">' + careerOpts + '</select><p class="err" data-err="career" hidden></p></div>' +
      '<div class="field" data-field="phone"><label for="u-phone">Teléfono <span class="opt">(opcional)</span></label><input id="u-phone" name="phone" type="tel" inputmode="tel" maxlength="20" value="' + esc(data.phone || '') + '" placeholder="Ej. 9999-9999"><p class="err" data-err="phone" hidden></p></div>' +
      '<div class="notice" data-roles="exterior">' + icon('info', 18) + '<span>Las personas externas a UNITEC no necesitan número de cuenta, correo institucional ni carrera.</span></div>' +
      '<label class="switch"><input type="checkbox" name="active"' + (data.active !== false ? ' checked' : '') + '><span class="switch__track"></span><span>Usuario activo <small>Los usuarios inactivos no pueden recibir préstamos nuevos.</small></span></label>' +
      formError +
      '</div><footer class="modal__foot"><button type="button" class="btn btn--ghost" data-close>Cancelar</button>' +
      '<button type="submit" class="btn btn--primary">' + (u ? 'Guardar cambios' : 'Crear usuario') + ' ' + arrow() + '</button></footer></form>';

    PD.modal.open(html, {
      onMount: function (d) {
        var f = $('form', d), emailTouched = !!((u || draft) && data.email);
        if (problem) setErr(d, 'form', problem);
        function sync() {
          var role = f.elements.role.value;
          $$('[data-roles]', d).forEach(function (el) { el.hidden = el.getAttribute('data-roles').split(' ').indexOf(role) === -1; });
        }
        sync();
        $$('input[name=role]', d).forEach(function (r) { r.addEventListener('change', sync); });
        $('#u-mail', d).addEventListener('input', function () { emailTouched = true; setErr(d, 'email', ''); });
        $('#u-acct', d).addEventListener('input', function (e) {
          e.target.value = e.target.value.replace(/\D/g, '').slice(0, 8);
          setErr(d, 'account', '');
          if (!emailTouched && PD.ACCOUNT_RE.test(e.target.value)) $('#u-mail', d).value = e.target.value + '@' + PD.EMAIL_DOMAIN;
        });
        $('#u-name', d).addEventListener('input', function () { setErr(d, 'name', ''); });
        $('#u-career', d).addEventListener('change', function () { setErr(d, 'career', ''); });
        $('#u-phone', d).addEventListener('input', function () { setErr(d, 'phone', ''); });
        $('#u-name', d).focus();

        f.addEventListener('submit', function (e) {
          e.preventDefault();
          ['name', 'account', 'email', 'career', 'phone'].forEach(function (k) { setErr(d, k, ''); });
          var v = {
            id: u && u.id, name: $('#u-name', d).value.trim(), role: f.elements.role.value,
            account: $('#u-acct', d).value.trim(), email: $('#u-mail', d).value.trim().toLowerCase(),
            career: $('#u-career', d).value, phone: $('#u-phone', d).value.trim(), active: f.elements.active.checked
          };
          var errs = {}, others = S.get().users.filter(function (x) { return x.id !== v.id; });
          if (!/\S+\s+\S+/.test(v.name)) errs.name = 'Escribe el nombre y al menos un apellido.';
          if (v.role === 'estudiante') {
            if (!PD.ACCOUNT_RE.test(v.account)) errs.account = 'El número de cuenta debe tener 8 dígitos.';
            else if (others.some(function (x) { return x.account === v.account; })) errs.account = 'Ya existe un estudiante con esta cuenta.';
            if (!v.career) errs.career = 'Selecciona la carrera del estudiante.';
          }
          if (v.role !== 'exterior') {
            var re = new RegExp('^[^\\s@]+@' + PD.EMAIL_DOMAIN.replace('.', '\\.') + '$', 'i');
            if (!v.email) errs.email = 'El correo institucional es obligatorio.';
            else if (!re.test(v.email)) errs.email = 'Usa un correo institucional (@' + PD.EMAIL_DOMAIN + ').';
            else if (others.some(function (x) { return x.email === v.email; })) errs.email = 'Este correo ya está registrado.';
          }
          if (v.phone && !PD.isPhone(v.phone)) errs.phone = 'Escribe un teléfono válido, con al menos 8 dígitos.';
          var keys = Object.keys(errs);
          if (keys.length) {
            keys.forEach(function (k) { setErr(d, k, errs[k]); });
            var el = $('[data-field="' + keys[0] + '"] input, [data-field="' + keys[0] + '"] select', d);
            if (el) el.focus();
            return;
          }
          if (!u) return createUser(v);
          submitting(d, f, function () { return S.saveUser(v); }, function (saved) {
            PD.toast('Cambios guardados en ' + saved.name.split(' ')[0] + '.');
          });
        });
      }
    });
  }

  /* =====================================================================
     MODAL: ARTÍCULO
     ===================================================================== */
  function openItemModal(id) {
    var it = id ? S.item(id) : null;
    var data = it || { category: 'balones', total: 1, outOfService: 0 };
    var cats = Object.keys(PD.CATEGORIES).map(function (c) {
      return '<option value="' + c + '"' + (data.category === c ? ' selected' : '') + '>' + esc(PD.CATEGORIES[c].label) + '</option>';
    }).join('');

    var html = '<form class="mform" novalidate autocomplete="off">' + modalHead(it ? 'Editar artículo' : 'Nuevo artículo', it ? it.name : 'Agregar al inventario') +
      '<div class="modal__body">' +
      '<div class="field" data-field="name"><label for="i-name">Nombre</label><input id="i-name" type="text" maxlength="80" value="' + esc(data.name || '') + '" placeholder="Ej. Balón de fútbol #5"><p class="err" data-err="name" hidden></p></div>' +
      '<div class="grid2"><div class="field"><label for="i-cat">Categoría</label><select id="i-cat">' + cats + '</select></div>' +
      '<div class="field"><label for="i-code">Código <span class="opt">(opcional)</span></label><input id="i-code" type="text" maxlength="10" value="' + esc(data.code || '') + '" placeholder="Se genera solo"></div></div>' +
      '<div class="grid2"><div class="field" data-field="total"><label for="i-total">Cantidad total</label><input id="i-total" type="number" min="0" max="100000" value="' + data.total + '"><p class="hint">Escribe 0 si aún no se sabe.</p><p class="err" data-err="total" hidden></p></div>' +
      '<div class="field" data-field="oos"><label for="i-oos">Fuera de servicio</label><input id="i-oos" type="number" min="0" value="' + data.outOfService + '"><p class="hint">Dañadas o en reparación.</p><p class="err" data-err="oos" hidden></p></div></div>' +
      formError +
      '</div><footer class="modal__foot"><button type="button" class="btn btn--ghost" data-close>Cancelar</button>' +
      '<button type="submit" class="btn btn--primary">' + (it ? 'Guardar cambios' : 'Agregar artículo') + ' ' + arrow() + '</button></footer></form>';

    PD.modal.open(html, {
      onMount: function (d) {
        var f = $('form', d);
        $('#i-name', d).focus();
        ['i-name', 'i-total', 'i-oos'].forEach(function (k) { $('#' + k, d).addEventListener('input', function () { ['name', 'total', 'oos'].forEach(function (e) { setErr(d, e, ''); }); }); });
        f.addEventListener('submit', function (e) {
          e.preventDefault();
          ['name', 'total', 'oos'].forEach(function (k) { setErr(d, k, ''); });
          var name = $('#i-name', d).value.trim(), total = parseInt($('#i-total', d).value, 10), oos = parseInt($('#i-oos', d).value, 10) || 0;
          var lent = it ? (S.stock()[it.id] || { lent: 0 }).lent : 0, errs = {};
          if (name.length < 3) errs.name = 'Escribe el nombre del artículo.';
          if (isNaN(total) || total < 0) errs.total = 'Escribe la cantidad (0 si aún no se sabe).';
          else if (total > 100000) errs.total = 'El máximo es 100 000 unidades.';
          if (oos < 0 || (total >= 0 && oos > total)) errs.oos = 'No puede superar el total.';
          else if (total >= 0 && total - oos < lent) errs.oos = 'Hay ' + lent + ' prestadas ahora; el stock utilizable no puede ser menor.';
          var keys = Object.keys(errs);
          if (keys.length) { keys.forEach(function (k) { setErr(d, k, errs[k]); }); var el = $('[data-field="' + keys[0] + '"] input', d); if (el) el.focus(); return; }
          var v = { id: it && it.id, name: name, category: $('#i-cat', d).value, total: total, outOfService: oos, code: $('#i-code', d).value };
          submitting(d, f, function () { return S.saveItem(v); }, function (saved) {
            PD.toast(it ? 'Cambios guardados en ' + saved.name + '.' : 'Artículo agregado: ' + saved.name + '.');
          });
        });
      }
    });
  }

  /* =====================================================================
     ACCIONES
     ===================================================================== */
  PD.actions = {
    'loan:new': function (el) { openLoanModal({ itemId: el.getAttribute('data-item') || undefined }); },

    'loan:return': function (el) {
      var id = el.getAttribute('data-id'), l = S.loan(id);
      if (!l) return;
      var name = S.item(l.itemId).name, qty = l.qty;
      function undo() {
        act(null, function () { return S.undoReturn(id); }, function () { PD.toast('Devolución deshecha.', { icon: 'undo' }); });
      }
      act(el, function () { return S.returnLoan(id); }, function () {
        PD.toast('Devolución registrada: ' + name + ' × ' + qty + '.', { action: { label: 'Deshacer', fn: undo } });
      });
    },

    'loan:extend': function (el) {
      var id = el.getAttribute('data-id');
      if (!S.loan(id)) return;
      act(el, function () { return S.extendLoan(id, 30); }, function () {
        var l = S.loan(id);
        PD.toast('Se extendió 30 min.' + (l ? ' Nueva hora de devolución: ' + PD.fmtDue(l.dueAt) + '.' : ''), { icon: 'clock' });
      });
    },

    'user:new': function () { openUserModal(); },
    'user:edit': function (el) { openUserModal(el.getAttribute('data-id')); },
    'user:delete': function (el) {
      var u = S.user(el.getAttribute('data-id'));
      if (!u) return;
      PD.confirm({ title: '¿Eliminar a ' + u.name + '?', message: 'Se quitará del registro de usuarios. Esta acción no se puede deshacer.', confirmLabel: 'Eliminar', danger: true }).then(function (ok) {
        if (!ok) return;
        act(null, function () { return S.deleteUser(u.id); }, function (r) {
          PD.toast(r.ok ? 'Usuario eliminado.' : r.reason, { icon: r.ok ? 'trash' : 'alert' });
        });
      });
    },

    'item:new': function () { openItemModal(); },
    'item:edit': function (el) { openItemModal(el.getAttribute('data-id')); },
    'item:delete': function (el) {
      var it = S.item(el.getAttribute('data-id'));
      if (!it) return;
      PD.confirm({ title: '¿Eliminar ' + it.name + '?', message: 'Se quitará del inventario. Esta acción no se puede deshacer.', confirmLabel: 'Eliminar', danger: true }).then(function (ok) {
        if (!ok) return;
        act(null, function () { return S.deleteItem(it.id); }, function (r) {
          PD.toast(r.ok ? 'Artículo eliminado.' : r.reason, { icon: r.ok ? 'trash' : 'alert' });
        });
      });
    },

    'inv:cat': function (el) { ui.inv.cat = el.getAttribute('data-value'); PD.refresh(); },
    'loans:status': function (el) { ui.loans.status = el.getAttribute('data-value'); ui.loans.page = 1; PD.refresh(); },
    'users:role': function (el) { ui.users.role = el.getAttribute('data-value'); ui.users.page = 1; PD.refresh(); },
    'stats:range': function (el) { var v = el.getAttribute('data-value'); ui.stats.range = v === 'all' ? 'all' : parseInt(v, 10); PD.refresh(true); },
    'page': function (el) {
      var view = el.getAttribute('data-view'), dir = parseInt(el.getAttribute('data-dir'), 10);
      ui[view].page += dir; refreshResults();
      var box = document.getElementById('results');
      if (box) box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  };

  document.addEventListener('input', function (e) {
    var el = e.target.closest ? e.target.closest('[data-search]') : null;
    if (!el) return;
    var key = el.getAttribute('data-search');
    ui[key].q = el.value;
    if (ui[key].page !== undefined) ui[key].page = 1;
    refreshResults();
  });
})();
