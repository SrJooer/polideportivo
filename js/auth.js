/* Acceso al panel: conexión con Supabase e inicio de sesión de administradores */
(function () {
  'use strict';
  var PD = window.PD, S = PD.store, esc = PD.esc;
  var gate = document.getElementById('gate');
  var client = null;
  var user = null;   // usuario de la sesión actual
  var token = null;  // para los avisos en vivo
  var seen;          // id de la última sesión atendida (undefined: ninguna todavía)

  var arrow = '<span class="btn__ic">' + PD.icon('arrow', 16) + '</span>';

  /* ---------- Pantallas ---------- */
  function panel(title, body) {
    PD.app.stop();
    gate.innerHTML = '<section class="gate__card"><div class="gate__top">' +
      '<img src="assets/unitec-logo-blanco.png" alt="UNITEC">' +
      '<p class="eyebrow eyebrow--light">Polideportivo · Administración</p>' +
      '<h1>' + esc(title) + '</h1></div><div class="gate__body">' + body + '</div></section>';
  }

  /* buttons: [{ label, fn, ghost }] */
  function message(title, text, buttons) {
    buttons = buttons || [];
    panel(title, '<p>' + esc(text) + '</p>' + buttons.map(function (b) {
      return '<button type="button" class="btn ' + (b.ghost ? 'btn--ghost' : 'btn--primary') + '">' + esc(b.label) + (b.ghost ? '' : ' ' + arrow) + '</button>';
    }).join(''));
    gate.querySelectorAll('.btn').forEach(function (el, i) { el.addEventListener('click', buttons[i].fn); });
  }

  function loginError(e) {
    var msg = (e && e.message) || '';
    if (/invalid login credentials/i.test(msg)) return 'Usuario o contraseña incorrectos.';
    if (/email not confirmed/i.test(msg)) return 'La cuenta no está confirmada. Créala en Supabase con la opción «Auto Confirm User».';
    if (/rate limit|too many/i.test(msg)) return 'Demasiados intentos. Espera unos minutos.';
    if (/api key/i.test(msg)) return 'La clave de js/config.js no es válida para este proyecto.';
    return S.friendly(e).message;
  }

  /* Las cuentas sin correo real se crean como usuario@PD.LOGIN_DOMAIN:
     para entrar basta con escribir el usuario. */
  var loginEmail = PD.toLoginEmail, accountName = PD.accountName;

  function login() {
    panel('Iniciar sesión',
      '<form novalidate>' +
      '<div class="field"><label for="l-mail">Usuario o correo</label><input id="l-mail" type="text" autocomplete="username" autocapitalize="none" spellcheck="false"></div>' +
      '<div class="field"><label for="l-pass">Contraseña</label><input id="l-pass" type="password" autocomplete="current-password"></div>' +
      '<p class="err err--box" role="alert" hidden></p>' +
      '<button type="submit" class="btn btn--primary">Entrar ' + arrow + '</button>' +
      '<p class="hint">Usa la cuenta creada para este sistema, no la contraseña de tu correo institucional.</p></form>');

    var form = gate.querySelector('form'), mail = gate.querySelector('#l-mail'), pass = gate.querySelector('#l-pass');
    var btn = form.querySelector('button'), box = form.querySelector('.err');
    function fail(text) { box.textContent = text; box.hidden = false; btn.disabled = false; }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (btn.disabled) return;
      box.hidden = true;
      if (!mail.value.trim() || !pass.value) return fail('Escribe tu usuario y tu contraseña.');
      btn.disabled = true;
      client.auth.signInWithPassword({ email: loginEmail(mail.value), password: pass.value }).then(
        function (res) { if (res.error) fail(loginError(res.error)); },   // si no hay error, llega el aviso de sesión
        function (err) { fail(loginError(err)); }
      );
    });
    mail.focus();
  }

  /* ---------- Sesión ---------- */
  function signOut() {
    function failed() { PD.toast('No se pudo cerrar la sesión. Revisa tu conexión.', { icon: 'alert' }); }
    client.auth.signOut({ scope: 'local' }).then(function (res) { if (res && res.error) failed(); }, failed);
  }

  function enter() {
    var id = user.id;
    function retryable(err) {
      if (id !== seen) return;
      message('No se pudo cargar', err.message, [{ label: 'Reintentar', fn: enter }, { label: 'Cerrar sesión', fn: signOut, ghost: true }]);
    }
    message('Conectando…', 'Cargando el inventario.');
    S.reset();
    // Rol y datos se piden a la vez; sin acceso la base no entrega nada
    var loading = S.sync().then(function () { return null; }, function (err) { return err; });
    client.rpc('mi_rol').then(function (res) {
      if (id !== seen) return;
      if (res.error) return retryable(S.friendly(res.error));
      if (!PD.ACCESS[res.data]) {
        return message('Sin permiso', 'La cuenta ' + accountName(user.email) + ' no tiene acceso a este panel.', [{ label: 'Usar otra cuenta', fn: signOut }]);
      }
      return loading.then(function (err) {
        if (id !== seen) return;
        if (err) return retryable(err);
        gate.innerHTML = '';
        PD.me.id = user.id;
        PD.me.email = user.email;
        PD.me.role = res.data;
        PD.app.start(token);
      });
    }).then(null, retryable);
  }

  /* Vuelve a preguntar el rol: un administrador pudo cambiarlo o quitar el
     acceso mientras este panel estaba abierto. */
  function check() {
    if (!client || !user) return;
    var id = user.id;
    client.rpc('mi_rol').then(function (res) {
      if (id !== seen || !res || res.error) return;   // sin conexión: se vuelve a intentar luego
      if (!PD.ACCESS[res.data]) {
        return message('Acceso retirado', 'La cuenta ' + accountName(user.email) + ' ya no tiene acceso a este panel.', [{ label: 'Usar otra cuenta', fn: signOut }]);
      }
      if (res.data !== PD.me.role) PD.app.setRole(res.data);
    }).then(null, function () { /* se reintenta en la siguiente revisión */ });
  }

  function handle(session) {
    token = session ? session.access_token : null;
    var id = session ? session.user.id : null;
    if (id === seen) return;   // renovación del token u otro aviso de la misma sesión
    seen = id;
    user = session ? session.user : null;
    if (user) enter();
    else { PD.me.id = PD.me.role = null; PD.me.email = ''; S.reset(); login(); }
  }

  /* ---------- Arranque ---------- */
  function isSecretKey(key) {
    if (/^sb_secret_/i.test(key)) return true;
    var part = key.split('.')[1];
    if (!part) return false;
    try { return JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/'))).role === 'service_role'; }
    catch (e) { return false; }
  }

  function boot() {
    var cfg = window.PD_CONFIG || {};
    var url = String(cfg.url || '').trim(), key = String(cfg.publishableKey || '').trim();
    if (!url || !key) {
      return message('Falta conectar la base de datos', 'Escribe la URL del proyecto y la clave publicable en js/config.js. Los pasos están en GUIA_NUBE.md.');
    }
    if (isSecretKey(key)) {
      return message('Clave equivocada', 'En js/config.js hay una clave secreta, que nunca debe estar en la página. Cámbiala por la clave publicable y, si el archivo ya se subió a internet, reemplaza la clave secreta en Supabase.');
    }
    if (!window.supabase || !window.supabase.createClient) {
      return message('No se pudo cargar la conexión', 'Revisa tu internet y vuelve a cargar la página.', [{ label: 'Reintentar', fn: function () { location.reload(); } }]);
    }
    try { client = window.supabase.createClient(url, key); }
    catch (e) { return message('Configuración incorrecta', 'La URL o la clave de js/config.js no son válidas.'); }

    S.connect(client);
    message('Conectando…', 'Comprobando tu sesión.');
    // El setTimeout evita que las consultas se bloqueen dentro del aviso de Supabase
    client.auth.onAuthStateChange(function (event, session) {
      setTimeout(function () { handle(session); }, 0);
    });
  }

  PD.actions['auth:signout'] = signOut;
  PD.auth = { check: check, signOut: signOut };
  boot();
})();
