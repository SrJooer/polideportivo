/* Constantes del dominio. El sistema arranca vacío: no hay datos de ejemplo. */
(function () {
  'use strict';
  var PD = (window.PD = window.PD || {});

  PD.ROLES = {
    estudiante:     { label: 'Estudiante',     plural: 'Estudiantes',     color: '#0F49B6' },
    docente:        { label: 'Docente',        plural: 'Docentes',        color: '#00B2D8' },
    administrativo: { label: 'Administrativo', plural: 'Administrativos', color: '#06065C' },
    exterior:       { label: 'Exterior',       plural: 'Exteriores',      color: '#9AA8CF' }
  };

  PD.CATEGORIES = {
    balones:    { label: 'Balones',            icon: 'ball' },
    raquetas:   { label: 'Raquetas y paletas', icon: 'racket' },
    fitness:    { label: 'Fitness',            icon: 'dumbbell' },
    accesorios: { label: 'Accesorios',         icon: 'cone' },
    juegos:     { label: 'Juegos de mesa',     icon: 'dice' },
    equipo:     { label: 'Equipo y mobiliario', icon: 'box' }
  };

  /* Programas de grado según unitec.edu/estudios/programas-de-grado (consultado el 2026-12-08) */
  PD.CAREERS = [
    'Arquitectura',
    'Comunicación Estratégica y Audiovisual',
    'Ingeniería Civil',
    'Ingeniería en Biomédica',
    'Ingeniería en Ciencia de Datos e Inteligencia Artificial',
    'Ingeniería en Energía',
    'Ingeniería en Mecatrónica',
    'Ingeniería en Sistemas Computacionales',
    'Ingeniería en Telecomunicaciones y Redes',
    'Ingeniería Industrial y de Sistemas',
    'Licenciatura en Administración Industrial e Inteligencia de Negocios',
    'Licenciatura en Administración Industrial y Emprendimiento',
    'Licenciatura en Administración Industrial y Operaciones',
    'Licenciatura en Animación Digital y Diseño Interactivo',
    'Licenciatura en Cirugía Dental',
    'Licenciatura en Derecho',
    'Licenciatura en Diseño de Moda y Dirección Creativa',
    'Licenciatura en Diseño Gráfico',
    'Licenciatura en Finanzas y Economía',
    'Licenciatura en Gastronomía',
    'Licenciatura en Mercadotecnia y Negocios Internacionales',
    'Licenciatura en Nutrición',
    'Licenciatura en Psicología',
    'Licenciatura en Relaciones Internacionales',
    'Medicina y Cirugía'
  ];

  /* Reglas de validación (ajustables) */
  PD.EMAIL_DOMAIN = 'unitec.edu';
  /* Dominio interno (no recibe correo) para entrar al panel solo con un usuario */
  PD.LOGIN_DOMAIN = 'polideportivo.local';
  /* Las cuentas sin correo real se guardan como usuario@PD.LOGIN_DOMAIN */
  PD.toLoginEmail = function (text) {
    var v = String(text || '').trim().toLowerCase();
    return v.indexOf('@') === -1 ? v + '@' + PD.LOGIN_DOMAIN : v;
  };
  PD.accountName = function (email) {
    var suffix = '@' + PD.LOGIN_DOMAIN;
    return String(email || '').toLowerCase().endsWith(suffix) ? email.slice(0, -suffix.length) : String(email || '');
  };

  /* Roles de las cuentas de acceso al panel (no son los PD.ROLES de los usuarios
     del polideportivo). Las reglas reales las aplica la base de datos
     (supabase/01_crear_base.sql); aquí solo se ocultan los botones que no sirven. */
  PD.ACCESS = {
    visor:       { label: 'Visor',         desc: 'Consulta inventario, préstamos, usuarios y estadísticas. No puede modificar nada.' },
    registrador: { label: 'Registrador',   desc: 'Registra préstamos y devoluciones, y crea o edita usuarios y artículos. No puede eliminar.' },
    admin:       { label: 'Administrador', desc: 'Todo lo anterior, elimina registros y gestiona las cuentas de acceso.' }
  };
  PD.ACCESS_ORDER = ['visor', 'registrador', 'admin'];
  var REGISTER = ['loan:new', 'loan:return', 'loan:extend', 'user:new', 'user:edit', 'item:new', 'item:edit'];
  var REMOVE = ['user:delete', 'item:delete'];
  PD.DENIED = { visor: REGISTER.concat(REMOVE), registrador: REMOVE, admin: [] };
  /* Cuenta con sesión abierta */
  PD.me = { id: null, email: '', role: null };
  /* Las acciones "cuenta:*" (panel de cuentas) son solo de administradores */
  PD.can = function (action) {
    if (/^cuenta/.test(action)) return PD.me.role === 'admin';
    var denied = PD.DENIED[PD.me.role];
    return denied ? denied.indexOf(action) === -1 : REGISTER.concat(REMOVE).indexOf(action) === -1;
  };
  PD.ACCOUNT_RE = /^\d{8}$/;
  /* Teléfono: dígitos, espacios y guiones, con + opcional (entre 8 y 15 dígitos) */
  PD.isPhone = function (v) {
    var n = v.replace(/\D/g, '').length;
    return /^\+?[0-9][0-9 -]*$/.test(v) && v.length <= 20 && n >= 8 && n <= 15;
  };
  PD.DURATION_PRESETS = [30, 60, 120, 180];
  PD.PAGE_SIZE = 12;
})();
