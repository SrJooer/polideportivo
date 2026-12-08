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
  PD.ACCOUNT_RE = /^\d{8}$/;
  /* Teléfono: dígitos, espacios y guiones, con + opcional (entre 8 y 15 dígitos) */
  PD.isPhone = function (v) {
    var n = v.replace(/\D/g, '').length;
    return /^\+?[0-9][0-9 -]*$/.test(v) && v.length <= 20 && n >= 8 && n <= 15;
  };
  PD.DURATION_PRESETS = [30, 60, 120, 180];
  PD.PAGE_SIZE = 12;
})();
