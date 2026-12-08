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

  PD.CAREERS = [
    'Administración de Empresas', 'Arquitectura', 'Comunicación Audiovisual y Publicitaria',
    'Contaduría Pública y Finanzas', 'Derecho', 'Ingeniería Civil', 'Ingeniería en Sistemas',
    'Ingeniería en Telecomunicaciones y Redes', 'Ingeniería Industrial y de Sistemas',
    'Ingeniería Mecatrónica', 'Mercadotecnia', 'Medicina', 'Odontología', 'Psicología'
  ];

  /* Reglas de validación (ajustables) */
  PD.EMAIL_DOMAIN = 'unitec.edu';
  /* Dominio interno (no recibe correo) para entrar al panel solo con un usuario */
  PD.LOGIN_DOMAIN = 'polideportivo.local';
  PD.ACCOUNT_RE = /^\d{8}$/;
  /* Teléfono: dígitos, espacios y guiones, con + opcional (entre 8 y 15 dígitos) */
  PD.isPhone = function (v) {
    var n = v.replace(/\D/g, '').length;
    return /^\+?[0-9][0-9 -]*$/.test(v) && v.length <= 20 && n >= 8 && n <= 15;
  };
  PD.DURATION_PRESETS = [30, 60, 120, 180];
  PD.PAGE_SIZE = 12;
})();
