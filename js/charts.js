/* Gráficos SVG/HTML sin dependencias */
(function () {
  'use strict';
  var PD = (window.PD = window.PD || {});
  var esc = function (s) { return PD.esc(s); };
  var uid = 0;

  /* Escala "bonita": 4 divisiones enteras */
  function niceScale(v) {
    if (v <= 4) return { max: 4, step: 1 };
    var raw = v / 4, mag = Math.pow(10, Math.floor(Math.log10(raw))), norm = raw / mag;
    var step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10) * mag;
    step = Math.max(1, Math.round(step));
    return { max: step * 4, step: step };
  }

  function xLabelIdx(n, width) {
    var maxLabels = Math.max(2, Math.floor(width / 64));
    var every = Math.ceil(n / maxLabels);
    var idx = [];
    for (var i = n - 1; i >= 0; i -= every) idx.push(i);
    return idx;
  }

  var C = (PD.charts = {});

  /* ---------- Línea / área ---------- */
  C.line = function (o) {
    var pts = o.points, n = pts.length;
    var W = Math.max(300, o.width), H = o.height || 270;
    var m = { t: 14, r: 14, b: 30, l: 34 };
    var iw = W - m.l - m.r, ih = H - m.t - m.b;
    var sc = niceScale(Math.max.apply(null, pts.map(function (p) { return p.value; }).concat([1])));
    var x = function (i) { return m.l + (n === 1 ? iw / 2 : (i * iw) / (n - 1)); };
    var y = function (v) { return m.t + ih - (v / sc.max) * ih; };
    var gid = 'lg' + (++uid);
    var out = '<svg class="chart__svg" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" role="img" aria-label="' + esc(o.label || 'Gráfico de líneas') + '">';
    out += '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0F49B6" stop-opacity=".22"/><stop offset="1" stop-color="#0F49B6" stop-opacity="0"/></linearGradient></defs>';

    for (var t = 0; t <= 4; t++) {
      var v = sc.step * t, yy = y(v);
      out += '<line class="grid' + (t === 0 ? ' grid--base' : '') + '" x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + yy + '" y2="' + yy + '"/>';
      out += '<text class="axis" x="' + (m.l - 10) + '" y="' + (yy + 4) + '" text-anchor="end">' + v + '</text>';
    }

    var d = 'M' + x(0) + ',' + y(pts[0].value);
    for (var i = 1; i < n; i++) {
      var cx = (x(i - 1) + x(i)) / 2;
      d += ' C' + cx + ',' + y(pts[i - 1].value) + ' ' + cx + ',' + y(pts[i].value) + ' ' + x(i) + ',' + y(pts[i].value);
    }
    if (n > 1) {
      out += '<path class="area" d="' + d + ' L' + x(n - 1) + ',' + (m.t + ih) + ' L' + x(0) + ',' + (m.t + ih) + ' Z" fill="url(#' + gid + ')"/>';
    }
    out += '<path class="stroke draw" pathLength="1" d="' + d + '" fill="none" stroke="#0F49B6" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>';

    xLabelIdx(n, iw).forEach(function (i) {
      var anchor = i === 0 ? 'start' : i === n - 1 && n > 6 ? 'end' : 'middle';
      out += '<text class="axis" x="' + x(i) + '" y="' + (H - 8) + '" text-anchor="' + anchor + '">' + esc(pts[i].label) + '</text>';
    });

    var colW = n === 1 ? iw : iw / (n - 1);
    pts.forEach(function (p, i) {
      out += '<g class="pt" data-tip="' + esc(p.tip) + '">' +
        '<rect x="' + (x(i) - colW / 2) + '" y="' + m.t + '" width="' + colW + '" height="' + ih + '" fill="transparent"/>' +
        '<line x1="' + x(i) + '" x2="' + x(i) + '" y1="' + m.t + '" y2="' + (m.t + ih) + '"/>' +
        '<circle cx="' + x(i) + '" cy="' + y(p.value) + '" r="5"/></g>';
    });
    return out + '</svg>';
  };

  /* ---------- Barras verticales ---------- */
  C.bars = function (o) {
    var items = o.items, n = items.length;
    var W = Math.max(280, o.width), H = o.height || 220;
    var m = { t: 12, r: 8, b: 28, l: 30 };
    var iw = W - m.l - m.r, ih = H - m.t - m.b;
    var sc = niceScale(Math.max.apply(null, items.map(function (p) { return p.value; }).concat([1])));
    var slot = iw / n, bw = Math.min(30, slot * 0.62);
    var y = function (v) { return m.t + ih - (v / sc.max) * ih; };
    var out = '<svg class="chart__svg" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" role="img" aria-label="' + esc(o.label || 'Gráfico de barras') + '">';

    for (var t = 0; t <= 4; t++) {
      var v = sc.step * t, yy = y(v);
      out += '<line class="grid' + (t === 0 ? ' grid--base' : '') + '" x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + yy + '" y2="' + yy + '"/>';
      out += '<text class="axis" x="' + (m.l - 8) + '" y="' + (yy + 4) + '" text-anchor="end">' + v + '</text>';
    }
    var every = Math.ceil(n / Math.max(2, Math.floor(iw / 44)));
    items.forEach(function (p, i) {
      var cx = m.l + slot * i + slot / 2;
      var h = Math.max(p.value > 0 ? 3 : 0, (p.value / sc.max) * ih);
      out += '<g class="bar" data-tip="' + esc(p.tip) + '">' +
        '<rect class="bar__hit" x="' + (cx - slot / 2) + '" y="' + m.t + '" width="' + slot + '" height="' + ih + '" fill="transparent"/>' +
        '<rect class="bar__fill' + (p.hot ? ' is-hot' : '') + '" x="' + (cx - bw / 2) + '" y="' + (m.t + ih - h) + '" width="' + bw + '" height="' + h + '" rx="5" style="animation-delay:' + (i * 28) + 'ms"/></g>';
      if ((n - 1 - i) % every === 0) {
        out += '<text class="axis" x="' + cx + '" y="' + (H - 8) + '" text-anchor="middle">' + esc(p.label) + '</text>';
      }
    });
    return out + '</svg>';
  };

  /* ---------- Barras horizontales (HTML) ---------- */
  C.hbars = function (rows, o) {
    o = o || {};
    var max = Math.max.apply(null, rows.map(function (r) { return r.value; }).concat([1]));
    if (!rows.length) return '<p class="empty-note">Sin datos en este periodo.</p>';
    return '<ul class="hbars">' + rows.map(function (r, i) {
      return '<li data-tip="' + esc(r.tip || (r.label + ': ' + r.value)) + '">' +
        '<span class="hbars__label">' + esc(r.label) + (r.sub ? '<small>' + esc(r.sub) + '</small>' : '') + '</span>' +
        '<span class="hbars__track"><i style="width:' + (r.value / max) * 100 + '%;--d:' + (i * 50) + 'ms;' + (r.color ? 'background:' + r.color : '') + '"></i></span>' +
        '<span class="hbars__val">' + r.value.toLocaleString('es') + '</span></li>';
    }).join('') + '</ul>';
  };

  /* ---------- Dona ---------- */
  C.donut = function (o) {
    var size = o.size || 168, r = 48, circ = 2 * Math.PI * r;
    var total = o.parts.reduce(function (a, p) { return a + p.value; }, 0) || 1;
    var offset = 0, gap = o.parts.filter(function (p) { return p.value > 0; }).length > 1 ? 2.4 : 0;
    var out = '<svg class="donut" viewBox="0 0 120 120" width="' + size + '" height="' + size + '" role="img" aria-label="' + esc(o.label || 'Gráfico de dona') + '">';
    out += '<circle cx="60" cy="60" r="' + r + '" fill="none" stroke="#EEF2FB" stroke-width="14"/>';
    o.parts.forEach(function (p) {
      if (p.value <= 0) return;
      var len = (p.value / total) * circ;
      out += '<circle class="donut__seg" cx="60" cy="60" r="' + r + '" fill="none" stroke="' + p.color + '" stroke-width="14" ' +
        'stroke-dasharray="' + Math.max(0.1, len - gap) + ' ' + circ + '" stroke-dashoffset="' + -offset + '" transform="rotate(-90 60 60)" ' +
        'data-tip="' + esc(p.tip || p.label) + '"/>';
      offset += len;
    });
    out += '<text class="donut__n" x="60" y="62" text-anchor="middle">' + esc(o.center.value) + '</text>';
    out += '<text class="donut__l" x="60" y="77" text-anchor="middle">' + esc(o.center.label) + '</text>';
    return out + '</svg>';
  };
})();
