/* Estado de la aplicación: copia en memoria de la base de datos (Supabase).
   Las lecturas son inmediatas; las escrituras devuelven una promesa y, al
   terminar, vuelven a leer lo que haya cambiado. Las reglas de stock se
   aplican en la base de datos (supabase/01_crear_base.sql). */
(function () {
  'use strict';
  var PD = (window.PD = window.PD || {});
  var PAGE = 1000;            // filas por petición
  var LAST_PAGE = 100;        // menos filas que esto: ya no hay más que pedir
  var OVERLAP = 5 * 60000;    // margen al pedir préstamos modificados
  var LOAN_COLS = 'id, person_id, item_id, qty, start_at, due_at, returned_at, note, updated_at';

  var S = (PD.store = {});
  var db = null;
  var generation = 0;         // cambia al cerrar sesión: descarta respuestas viejas
  var queue = Promise.resolve();
  var statusListener = null;
  var state, maps, rawLoans, version, epoch, since;
  var pending;                // usuarios que ya se muestran pero aún se están guardando

  function noop() {}

  S.connect = function (client) { db = client; S.reset(); };

  /* ---------- Avisos en vivo ----------
     Cada cambio en la base avanza la fila de sync_state; Supabase Realtime
     la envía a los paneles abiertos (solo a quien tiene permiso de leerla).
     Se activa con supabase/06_tiempo_real.sql. */
  var channel = null, watching = 0;
  S.watch = function (token, onChange) {
    S.unwatch();
    if (!db || !db.channel) return;
    var mine = ++watching;
    // El token va antes de suscribirse: sin él la base no envía ningún aviso
    var auth = token && db.realtime ? db.realtime.setAuth(token) : null;
    Promise.resolve(auth).then(function () {
      if (mine !== watching) return;
      channel = db.channel('cambios')
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'sync_state' }, onChange)
        // Al conectar o reconectar se revisa lo que pudo cambiar mientras tanto
        .subscribe(function (status) { if (status === 'SUBSCRIBED') onChange(); });
    }).catch(noop);   // sin avisos en vivo queda la revisión periódica
  };
  S.unwatch = function () {
    watching += 1;
    if (channel) db.removeChannel(channel);
    channel = null;
  };

  S.reset = function () {
    generation += 1;
    state = { items: [], users: [], loans: [] };
    maps = { items: {}, users: {}, loans: {} };
    rawLoans = {};
    pending = {};
    version = epoch = since = null;
    S.syncedAt = null;
    S.syncError = null;
  };
  S.reset();

  S.onStatus = function (fn) { statusListener = fn; };
  function notify() { if (statusListener) statusListener(); }

  /* ---------- Errores en lenguaje claro ---------- */
  S.friendly = function (e) {
    var code = (e && e.code) || '', msg = (e && e.message) || '', text;
    if (/failed to fetch|networkerror|network request|load failed|fetch failed/i.test(msg)) text = 'Sin conexión con la base de datos. Revisa tu internet e inténtalo de nuevo.';
    else if (code === 'P0001') text = msg;
    else if (code === '23505') {
      text = /account/.test(msg) ? 'Ya existe un estudiante con esta cuenta.'
        : /email/.test(msg) ? 'Este correo ya está registrado.'
        : /code/.test(msg) ? 'Ya existe un artículo con ese código.' : 'Ese registro ya existe.';
    }
    else if (code === '23503' || code === '23001') text = 'Tiene préstamos asociados.';
    else if (code === '23514') text = 'La base de datos rechazó el dato. Revisa los campos.';
    else if (code === '42501') text = 'Tu cuenta no tiene permiso para esta acción.';
    else if (code === '42P01' || code === 'PGRST202' || code === 'PGRST205') text = 'La base de datos aún no está preparada: ejecuta supabase/01_crear_base.sql.';
    else if (code === 'PGRST116') text = 'El registro ya no existe.';
    else if (code === 'PGRST301' || code === 'PGRST303' || /jwt/i.test(msg)) text = 'Tu sesión expiró. Vuelve a iniciar sesión.';
    else text = 'No se pudo completar la operación' + (msg ? ': ' + msg : '.');
    var err = new Error(text);
    err.code = code;
    return err;
  };

  function run(query) {
    return Promise.resolve(query).then(
      function (res) { if (res.error) throw S.friendly(res.error); return res.data; },
      function (e) { throw S.friendly(e); }
    );
  }

  /* Lee todas las filas por tandas (la API limita cuántas entrega por petición) */
  function fetchAll(build) {
    var rows = [];
    function page(from) {
      return run(build().range(from, from + PAGE - 1)).then(function (data) {
        rows = rows.concat(data);
        // El límite de filas del proyecto nunca es menor que LAST_PAGE
        if (data.length < LAST_PAGE) return rows;
        return page(from + data.length);
      });
    }
    return page(0);
  }

  /* ---------- Conversión de filas ---------- */
  function loanCode(id) { return 'P-' + String(id).padStart(4, '0'); }
  function toItem(r) {
    return { id: r.id, code: r.code, name: r.name, category: r.category, total: r.total, outOfService: r.out_of_service };
  }
  function toUser(r) {
    var u = { id: r.id, name: r.name, role: r.role, active: r.active };
    if (r.account) u.account = r.account;
    if (r.email) u.email = r.email;
    if (r.career) u.career = r.career;
    if (r.phone) u.phone = r.phone;
    return u;
  }
  function toLoan(r) {
    return {
      id: loanCode(r.id), dbId: r.id, userId: r.person_id, itemId: r.item_id, qty: r.qty,
      startAt: Date.parse(r.start_at), dueAt: Date.parse(r.due_at),
      returnedAt: r.returned_at ? Date.parse(r.returned_at) : null, note: r.note || ''
    };
  }
  function index(list) {
    var m = {};
    list.forEach(function (x) { m[x.id] = x; });
    return m;
  }

  /* ---------- Sincronización ---------- */
  function apply(itemRows, peopleRows, loanRows, full) {
    var items = itemRows.map(toItem), users = peopleRows.map(toUser);
    maps.items = index(items);
    maps.users = index(users);
    Object.keys(pending).forEach(function (id) {
      if (!maps.users[id]) { maps.users[id] = pending[id]; users.push(pending[id]); }
    });
    if (full) { rawLoans = {}; since = null; }
    loanRows.forEach(function (r) {
      rawLoans[r.id] = toLoan(r);
      var t = Date.parse(r.updated_at);
      if (since === null || t > since) since = t;
    });
    var loans = Object.keys(rawLoans).map(function (k) { return rawLoans[k]; })
      .filter(function (l) { return maps.items[l.itemId] && maps.users[l.userId]; })
      .sort(function (a, b) { return a.dbId - b.dbId; });
    maps.loans = index(loans);
    state = { items: items, users: users, loans: loans };
  }

  function pull(gen) {
    if (!db || gen !== generation) return Promise.resolve(false);
    return run(db.from('sync_state').select('version, loans_epoch').eq('id', 1).maybeSingle()).then(function (st) {
      if (gen !== generation) return false;
      if (!st) throw new Error('No se pudo leer la base de datos. Comprueba que tu cuenta tenga acceso.');
      if (version === st.version) return false;

      var full = since === null || epoch !== st.loans_epoch;
      var from = full ? null : new Date(since - OVERLAP).toISOString();
      // Las tres a la vez para esperar menos. Si algo cambia mientras se leen, la
      // versión leída arriba queda atrás y la siguiente sincronización lo recoge.
      return Promise.all([
        fetchAll(function () {
          var q = db.from('loans').select(LOAN_COLS);
          if (from) q = q.gte('updated_at', from);
          return q.order('id');
        }),
        fetchAll(function () { return db.from('items').select('*').order('created_at').order('id'); }),
        fetchAll(function () { return db.from('people').select('*').order('created_at').order('id'); })
      ]).then(function (res) {
        if (gen !== generation) return false;
        apply(res[1], res[2], res[0], full);
        version = st.version;
        epoch = st.loans_epoch;
        return true;
      });
    });
  }

  /* Resuelve con true si hubo cambios. Las sincronizaciones no se solapan. */
  S.sync = function () {
    var gen = generation;
    var next = queue.then(function () { return pull(gen); }).then(function (changed) {
      if (gen === generation) { S.syncError = null; S.syncedAt = Date.now(); notify(); }
      return changed;
    }, function (err) {
      if (gen === generation) { S.syncError = err; notify(); }
      throw err;
    });
    queue = next.catch(noop);
    return next;
  };

  /* Escribe y vuelve a leer. Si la escritura funcionó, un fallo al releer no
     la convierte en error (el pie de página avisa que no hay conexión). */
  function write(query) {
    return run(query).then(
      function (data) { return S.sync().catch(noop).then(function () { return data; }); },
      function (err) { return S.sync().catch(noop).then(function () { throw err; }); }
    );
  }

  /* ---------- Lecturas ---------- */
  S.get = function () { return state; };
  S.version = function () { return version; };   // cambia cuando llegan datos nuevos
  S.item = function (id) { return maps.items[id] || null; };
  S.user = function (id) { return maps.users[id] || null; };
  S.loan = function (id) { return maps.loans[id] || null; };

  /* Estado derivado de un préstamo */
  S.status = function (loan, now) {
    now = now || Date.now();
    if (loan.returnedAt) return 'returned';
    return loan.dueAt < now ? 'overdue' : 'active';
  };
  S.wasLate = function (loan) { return !!loan.returnedAt && loan.returnedAt > loan.dueAt + 60000; };

  /* Disponibilidad por artículo: { usable, lent, available } */
  S.stock = function () {
    var lent = {}, map = {};
    state.loans.forEach(function (l) { if (!l.returnedAt) lent[l.itemId] = (lent[l.itemId] || 0) + l.qty; });
    state.items.forEach(function (it) {
      var usable = Math.max(0, it.total - it.outOfService);
      var out = lent[it.id] || 0;
      map[it.id] = { usable: usable, lent: out, available: Math.max(0, usable - out) };
    });
    return map;
  };

  S.openLoans = function () { return state.loans.filter(function (l) { return !l.returnedAt; }); };
  S.userLoans = function (userId) { return state.loans.filter(function (l) { return l.userId === userId; }); };

  /* ---------- Préstamos ---------- */
  S.addLoan = function (d) {
    return write(db.rpc('create_loan', {
      p_person: d.userId, p_item: d.itemId, p_qty: d.qty, p_minutes: d.minutes, p_note: (d.note || '').trim()
    }));
  };

  function loanCall(fn, id, extra) {
    var l = S.loan(id);
    if (!l) return Promise.reject(new Error('El préstamo ya no existe.'));
    return write(db.rpc(fn, Object.assign({ p_loan: l.dbId }, extra)));
  }
  S.returnLoan = function (id) { return loanCall('return_loan', id); };
  S.undoReturn = function (id) { return loanCall('undo_return', id); };
  S.extendLoan = function (id, minutes) { return loanCall('extend_loan', id, { p_minutes: minutes }); };

  /* ---------- Usuarios ---------- */
  S.saveUser = function (d) {
    var row = {
      name: d.name.trim(), role: d.role, active: d.active !== false,
      account: d.role === 'estudiante' ? d.account : null,
      career: d.role === 'estudiante' ? d.career : null,
      email: d.role === 'exterior' ? null : d.email.trim().toLowerCase(),
      phone: (d.phone || '').trim() || null
    };
    if (d.id) return write(db.from('people').update(row).eq('id', d.id).select().single()).then(toUser);

    // Alta: se muestra enseguida y se guarda por detrás, para que la página no
    // se quede esperando a la red. El id lo pone el navegador.
    var id = window.crypto && crypto.randomUUID ? crypto.randomUUID() : null;
    if (!id) return write(db.from('people').insert(row).select().single()).then(toUser);
    row.id = id;
    var gen = generation;
    var temp = toUser(row);
    temp.pending = true;
    pending[id] = temp;
    putUser(id, temp);

    function settle(user) {
      if (gen !== generation) return;   // se cerró la sesión mientras tanto
      delete pending[id];
      putUser(id, user);
      S.sync().catch(noop);
    }
    return run(db.from('people').insert(row).select().single()).then(
      function (saved) { var user = toUser(saved); settle(user); return user; },
      function (err) { settle(null); throw err; }
    );
  };

  /* Pone, cambia o quita (user = null) un usuario en la copia en memoria */
  function putUser(id, user) {
    var rest = state.users.filter(function (u) { return u.id !== id; });
    if (user) { maps.users[id] = user; rest.push(user); } else delete maps.users[id];
    state = { items: state.items, users: rest, loans: state.loans };
  }

  /* ---------- Cuentas de acceso (solo administradores) ----------
     Las contraseñas viajan una sola vez, cifradas por HTTPS, hacia funciones de
     la base de datos que las guardan con bcrypt; la página nunca las vuelve a leer. */
  S.listAccounts = function () { return run(db.rpc('cuentas_listar')); };
  S.createAccount = function (d) {
    return run(db.rpc('cuenta_crear', { p_email: d.email, p_password: d.password, p_rol: d.rol }));
  };
  S.setAccountPassword = function (id, password) {
    return run(db.rpc('cuenta_cambiar_clave', { p_id: id, p_password: password }));
  };
  S.setAccountEmail = function (id, email) {
    return run(db.rpc('cuenta_cambiar_correo', { p_id: id, p_email: email }));
  };
  S.setAccountRole = function (id, rol) {
    return run(db.rpc('cuenta_cambiar_rol', { p_id: id, p_rol: rol }));
  };
  S.deleteAccount = function (id) { return run(db.rpc('cuenta_eliminar', { p_id: id })); };

  /* ---------- Inventario ---------- */
  S.saveItem = function (d) {
    var row = {
      name: d.name.trim(), category: d.category, total: d.total, out_of_service: d.outOfService,
      code: (d.code || '').trim().toUpperCase()   // vacío: la base de datos lo genera
    };
    var q = d.id ? db.from('items').update(row).eq('id', d.id) : db.from('items').insert(row);
    return write(q.select().single()).then(toItem);
  };

  /* Eliminar: resuelve { ok } o { ok:false, reason } */
  function remove(table, id, reason) {
    return write(db.from(table).delete().eq('id', id)).then(
      function () { return { ok: true }; },
      function (err) { return { ok: false, reason: err.code === '23503' || err.code === '23001' ? reason : err.message }; }
    );
  }
  S.deleteUser = function (id) {
    return remove('people', id, 'Tiene historial de préstamos. Márcalo como inactivo en lugar de eliminarlo.');
  };
  S.deleteItem = function (id) {
    return remove('items', id, 'Tiene historial de préstamos. Ponlo fuera de servicio en lugar de eliminarlo.');
  };
})();
