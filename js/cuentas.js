/* Panel "Cuentas": quién puede entrar al panel y qué puede hacer (solo administradores).
   Las cuentas y los roles viven en Supabase; aquí solo se muestran y se piden los
   cambios. Las reglas (quién puede hacer qué, mantener un administrador) las
   aplica la base de datos: supabase/01_crear_base.sql. */
(function () {
  'use strict';
  var PD = window.PD, S = PD.store, K = PD.kit, esc = PD.esc, icon = PD.icon;
  var $ = K.$, $$ = K.$$;
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  var list = null;     // cuentas cargadas (null: todavía no)
  var failed = '';     // motivo si la última carga falló
  var seq = 0;         // descarta respuestas viejas
  var stale = false;   // llegaron cambios mientras había una ventana abierta

  function find(id) { return (list || []).filter(function (a) { return a.id === id; })[0] || null; }
  function nameOf(a) { return PD.accountName(a.email); }
  function roleChip(rol) { return '<span class="chip chip--acc-' + rol + '">' + esc(PD.ACCESS[rol].label) + '</span>'; }

  /* ---------- Carga ---------- */
  function redraw() {
    if (PD.app.route() !== 'cuentas') return;
    if (PD.modal.isOpen()) { stale = true; return; }
    PD.refresh();
  }

  /* Nunca falla: si no se pudo leer, queda el motivo en pantalla */
  function reload() {
    var mine = ++seq;
    return S.listAccounts().then(function (rows) {
      if (mine !== seq) return;
      var same = !failed && JSON.stringify(rows) === JSON.stringify(list);
      list = rows;
      failed = '';
      if (!same) redraw();
    }, function (err) {
      if (mine !== seq) return;
      var changed = failed !== err.message;
      failed = err.message;
      if (changed) redraw();
    });
  }

  /* Al cerrar sesión no se conserva la lista en memoria */
  function reset() { list = null; failed = ''; stale = false; seq += 1; }

  document.getElementById('modal').addEventListener('close', function () {
    if (!stale) return;
    stale = false;
    setTimeout(function () { if (PD.app.route() === 'cuentas') PD.refresh(); }, 0);
  });

  /* ---------- Vista ---------- */
  function table() {
    if (!list) {
      return failed
        ? K.emptyState('alert', 'No se pudieron cargar las cuentas', failed, '<button type="button" class="btn btn--primary" data-action="cuenta:recargar">Reintentar ' + K.arrow() + '</button>')
        : '<p class="empty-note">Cargando cuentas…</p>';
    }
    var me = PD.me.id;
    var warn = failed ? '<div class="notice notice--bad notice--flush">' + icon('alert', 18) + '<span>No se pudo actualizar la lista: ' + esc(failed) + '</span></div>' : '';
    return warn + '<div class="table-wrap"><table class="table table--accounts"><thead><tr><th>Cuenta</th><th>Rol</th><th>Último acceso</th><th>Creada</th><th><span class="visually-hidden">Acciones</span></th></tr></thead><tbody>' +
      list.map(function (a) {
        var self = a.id === me, name = nameOf(a);
        var opts = PD.ACCESS_ORDER.map(function (r) {
          return '<option value="' + r + '"' + (a.rol === r ? ' selected' : '') + '>' + esc(PD.ACCESS[r].label) + '</option>';
        }).join('');
        return '<tr><td><div class="who"><span class="avatar av--acc-' + a.rol + '" aria-hidden="true">' + esc(name.slice(0, 2).toUpperCase()) + '</span>' +
          '<div><strong>' + esc(name) + (self ? ' <span class="chip chip--muted chip--tag">Tú</span>' : '') + '</strong></div></div></td>' +
          '<td><label class="visually-hidden" for="rol-' + esc(a.id) + '">Rol de ' + esc(name) + '</label>' +
          '<select class="rolesel" id="rol-' + esc(a.id) + '" data-account-role data-id="' + esc(a.id) + '"' + (self ? ' disabled title="No puedes cambiar tu propio rol"' : '') + '>' + opts + '</select></td>' +
          '<td class="nw">' + (a.last_sign_in_at ? esc(PD.fmtStamp(Date.parse(a.last_sign_in_at))) : '<span class="na">Nunca</span>') + '</td>' +
          '<td class="nw">' + esc(PD.fmtDay(Date.parse(a.created_at))) + '</td>' +
          '<td class="actions"><div>' +
          '<button type="button" class="icon-btn" data-action="cuenta:clave" data-id="' + esc(a.id) + '" aria-label="Cambiar la contraseña de ' + esc(name) + '" data-tip="Cambiar contraseña">' + icon('key', 18) + '</button>' +
          '<button type="button" class="icon-btn" data-action="cuenta:correo" data-id="' + esc(a.id) + '" aria-label="Cambiar el correo de ' + esc(name) + '" data-tip="Cambiar correo">' + icon('mail', 18) + '</button>' +
          '<button type="button" class="icon-btn icon-btn--danger" data-action="cuenta:eliminar" data-id="' + esc(a.id) + '"' + (self ? ' disabled' : '') + ' aria-label="Eliminar la cuenta de ' + esc(name) + '"' + (self ? '' : ' data-tip="Eliminar cuenta"') + '>' + icon('trash', 18) + '</button>' +
          '</div></td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  function view() {
    var n = list ? list.length : 0;
    var lead = list ? n + ' ' + PD.plural(n, 'cuenta con acceso', 'cuentas con acceso') + ' al panel.' : 'Quién puede entrar al panel y qué puede hacer.';
    return K.pageHead('Cuentas', 'Acceso al panel', lead,
      '<button type="button" class="btn btn--primary" data-action="cuenta:nueva">Agregar cuenta ' + K.arrow() + '</button>') +
      '<section class="card roles reveal" style="--i:1" aria-label="Roles disponibles"><p class="eyebrow">Qué puede hacer cada rol</p><ul class="roles__list">' +
      PD.ACCESS_ORDER.map(function (r) { return '<li>' + roleChip(r) + '<p>' + esc(PD.ACCESS[r].desc) + '</p></li>'; }).join('') +
      '</ul></section>' +
      '<div id="accounts" class="card card--flush reveal" style="--i:2">' + table() + '</div>';
  }

  /* ---------- Formularios ---------- */
  function passField(id, label) {
    return '<div class="field" data-field="pass"><label for="' + id + '">' + label + '</label>' +
      '<div class="pass"><input id="' + id + '" type="password" autocomplete="new-password" autocapitalize="none" spellcheck="false" maxlength="72">' +
      '<button type="button" class="link-btn pass__toggle" data-toggle aria-controls="' + id + '">Mostrar</button></div>' +
      '<p class="hint">Entre 8 y 72 caracteres.</p><p class="err" data-err="pass" hidden></p></div>';
  }
  function wirePass(d) {
    var btn = $('[data-toggle]', d), input = $('.pass input', d);
    btn.addEventListener('click', function () {
      var show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      btn.textContent = show ? 'Ocultar' : 'Mostrar';
    });
    input.addEventListener('input', function () { K.setErr(d, 'pass', ''); });
  }
  function passError(pass) {
    if (pass.length < 8) return 'La contraseña debe tener al menos 8 caracteres.';
    if (new TextEncoder().encode(pass).length > 72) return 'La contraseña es demasiado larga (máximo 72 caracteres).';
    return '';
  }
  function mailField(value) {
    return '<div class="field" data-field="mail"><label for="c-mail">Correo o usuario</label>' +
      '<input id="c-mail" type="text" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="120" value="' + esc(value || '') + '" placeholder="nombre@correo.com">' +
      '<p class="hint">Con un correo real no hace falta más. Si solo escribes un usuario (por ejemplo beca5), la persona entrará con ese nombre.</p>' +
      '<p class="err" data-err="mail" hidden></p></div>';
  }
  function mailError(text, except) {
    var email = PD.toLoginEmail(text);
    if (!text.trim()) return 'Escribe el correo o el usuario.';
    if (!EMAIL_RE.test(email) || email.length > 120) return 'Escribe un correo válido, o solo un usuario sin espacios.';
    if ((list || []).some(function (a) { return a.id !== except && a.email.toLowerCase() === email; })) return 'Ya existe una cuenta con ese correo.';
    return '';
  }
  function foot(label) {
    return '</div><footer class="modal__foot"><button type="button" class="btn btn--ghost" data-close>Cancelar</button>' +
      '<button type="submit" class="btn btn--primary">' + label + ' ' + K.arrow() + '</button></footer></form>';
  }

  function openCreate() {
    var roles = PD.ACCESS_ORDER.map(function (r) {
      return '<label class="seg__opt"><input type="radio" name="rol" value="' + r + '"' + (r === 'visor' ? ' checked' : '') + '><span>' + esc(PD.ACCESS[r].label) + '</span></label>';
    }).join('');
    PD.modal.open('<form class="mform" novalidate autocomplete="off">' + K.modalHead('Nueva cuenta', 'Dar acceso al panel') +
      '<div class="modal__body">' + mailField('') + passField('c-pass', 'Contraseña') +
      '<div class="field"><label id="rolLbl">Rol</label><div class="seg seg--wrap seg--radio" role="radiogroup" aria-labelledby="rolLbl">' + roles + '</div>' +
      '<p class="hint" id="rolDesc"></p></div>' + K.formError + foot('Crear cuenta'), {
      onMount: function (d) {
        var f = $('form', d);
        wirePass(d);
        function desc() { $('#rolDesc', d).textContent = PD.ACCESS[f.elements.rol.value].desc; }
        $$('input[name=rol]', d).forEach(function (r) { r.addEventListener('change', desc); });
        desc();
        $('#c-mail', d).addEventListener('input', function () { K.setErr(d, 'mail', ''); });
        $('#c-mail', d).focus();
        f.addEventListener('submit', function (e) {
          e.preventDefault();
          ['mail', 'pass'].forEach(function (k) { K.setErr(d, k, ''); });
          var text = $('#c-mail', d).value, pass = $('#c-pass', d).value, rol = f.elements.rol.value;
          var errs = {}, m = mailError(text), p = passError(pass);
          if (m) errs.mail = m;
          if (p) errs.pass = p;
          var keys = Object.keys(errs);
          if (keys.length) {
            keys.forEach(function (k) { K.setErr(d, k, errs[k]); });
            $('[data-field="' + keys[0] + '"] input', d).focus();
            return;
          }
          var email = PD.toLoginEmail(text);
          K.submitting(d, f, function () {
            return S.createAccount({ email: email, password: pass, rol: rol }).then(reload);
          }, function () {
            PD.toast('Cuenta creada: ' + PD.accountName(email) + ' (' + PD.ACCESS[rol].label + ').');
          });
        });
      }
    });
  }

  function openPassword(a) {
    var self = a.id === PD.me.id;
    PD.modal.open('<form class="mform" novalidate autocomplete="off">' + K.modalHead('Contraseña', nameOf(a)) +
      '<div class="modal__body"><div class="notice">' + icon('info', 18) + '<span>' + (self
        ? 'Tu sesión actual sigue abierta.'
        : 'La sesión de esta cuenta se cerrará en todos los equipos y tendrá que entrar con la contraseña nueva.') + '</span></div>' +
      passField('c-pass', 'Contraseña nueva') + K.formError + foot('Guardar contraseña'), {
      onMount: function (d) {
        var f = $('form', d);
        wirePass(d);
        $('#c-pass', d).focus();
        f.addEventListener('submit', function (e) {
          e.preventDefault();
          K.setErr(d, 'pass', '');
          var pass = $('#c-pass', d).value, p = passError(pass);
          if (p) { K.setErr(d, 'pass', p); $('#c-pass', d).focus(); return; }
          K.submitting(d, f, function () { return S.setAccountPassword(a.id, pass).then(reload); }, function () {
            PD.toast('Contraseña actualizada: ' + nameOf(a) + '.');
          });
        });
      }
    });
  }

  function openMail(a) {
    var self = a.id === PD.me.id;
    PD.modal.open('<form class="mform" novalidate autocomplete="off">' + K.modalHead('Correo', nameOf(a)) +
      '<div class="modal__body"><div class="notice">' + icon('info', 18) + '<span>' + (self
        ? 'Al guardar se cerrará tu sesión y tendrás que entrar con el correo nuevo.'
        : 'La sesión de esta cuenta se cerrará en todos los equipos y tendrá que entrar con el correo nuevo.') + '</span></div>' +
      mailField(PD.accountName(a.email)) + K.formError + foot('Guardar correo'), {
      onMount: function (d) {
        var f = $('form', d);
        $('#c-mail', d).addEventListener('input', function () { K.setErr(d, 'mail', ''); });
        $('#c-mail', d).focus();
        f.addEventListener('submit', function (e) {
          e.preventDefault();
          K.setErr(d, 'mail', '');
          var text = $('#c-mail', d).value, m = mailError(text, a.id);
          if (m) { K.setErr(d, 'mail', m); $('#c-mail', d).focus(); return; }
          var email = PD.toLoginEmail(text);
          K.submitting(d, f, function () { return S.setAccountEmail(a.id, email).then(reload); }, function () {
            PD.toast('Correo actualizado: ' + PD.accountName(email) + '.');
            if (self) PD.auth.signOut();
          });
        });
      }
    });
  }

  /* ---------- Acciones ---------- */
  PD.actions['cuenta:nueva'] = openCreate;
  PD.actions['cuenta:recargar'] = function () { reload(); };
  PD.actions['cuenta:clave'] = function (el) { var a = find(el.getAttribute('data-id')); if (a) openPassword(a); };
  PD.actions['cuenta:correo'] = function (el) { var a = find(el.getAttribute('data-id')); if (a) openMail(a); };
  PD.actions['cuenta:eliminar'] = function (el) {
    var a = find(el.getAttribute('data-id'));
    if (!a || a.id === PD.me.id) return;
    PD.confirm({
      title: '¿Eliminar la cuenta ' + nameOf(a) + '?',
      message: 'Ya no podrá entrar al panel. Esta acción no se puede deshacer. Los préstamos que registró se conservan.',
      confirmLabel: 'Eliminar', danger: true
    }).then(function (ok) {
      if (!ok) return;
      K.act(null, function () { return S.deleteAccount(a.id).then(reload); }, function () {
        PD.toast('Cuenta eliminada: ' + nameOf(a) + '.', { icon: 'trash' });
      });
    });
  };

  /* Cambio de rol desde la lista */
  document.addEventListener('change', function (e) {
    var sel = e.target.closest ? e.target.closest('select[data-account-role]') : null;
    if (!sel || !PD.can('cuenta:rol')) return;
    var a = find(sel.getAttribute('data-id')), rol = sel.value;
    if (!a || a.rol === rol || !PD.ACCESS[rol]) return;
    K.act(sel, function () { return S.setAccountRole(a.id, rol).then(reload); }, function () {
      PD.toast('Rol de ' + nameOf(a) + ': ' + PD.ACCESS[rol].label + '.', { icon: 'shield' });
    });
  });

  PD.views.cuentas = { title: 'Cuentas', render: view, enter: reload, reload: reload, reset: reset };
})();
