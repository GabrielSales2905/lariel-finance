/*
 * Arte do guardião: máscara de ferro, capuz e manto. Desenho próprio, feito só de formas.
 * O app e o ícone usam este mesmo arquivo (ver ferramentas/icones.py).
 */
var MASCARA = (function () {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg', n = 0;
  function no(tag, attrs, filhos) {
    var e = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    (filhos || []).forEach(function (f) { e.appendChild(f); });
    return e;
  }
  function degrade(id, cores) {
    return no('linearGradient', { id: id, x1: 0, y1: 0, x2: 0, y2: 1 }, cores.map(function (c, i) { return no('stop', { offset: i / (cores.length - 1), 'stop-color': c }); }));
  }
  function p(d, fill, extra) { var a = { d: d, fill: fill }; Object.keys(extra || {}).forEach(function (k) { a[k] = extra[k]; }); return no('path', a); }

  /* Cabeça em 200 x 220. "luz" é a cor dos olhos. */
  function cabeca(luz) {
    var u = 'm' + (++n), g = no('g');
    g.appendChild(no('defs', {}, [degrade(u + 'c', ['#37c877', '#148048', '#0a4a28']), degrade(u + 'f', ['#e6eee9', '#a3b3a9', '#5b6b61'])]));
    [p('M100 4C46 4 18 50 18 108C18 150 14 186 4 216L60 204L100 214L140 204L196 216C186 186 182 150 182 108C182 50 154 4 100 4Z', 'url(#' + u + 'c)'),
      p('M100 20C60 20 37 60 37 108C37 146 42 174 58 204L100 214L142 204C158 174 163 146 163 108C163 60 140 20 100 20Z', '#0a3a20'),
      p('M100 33C67 33 49 66 49 108C49 146 58 178 76 198H124C142 178 151 146 151 108C151 66 133 33 100 33Z', '#030604'),
      p('M60 74Q100 60 140 74L145 118L134 160L114 186H86L66 160L55 118Z', 'url(#' + u + 'f)'),
      p('M100 66V186H86L66 160L55 118L60 74Q80 67 100 66Z', '#000', { opacity: 0.14 }),
      p('M56 92L94 101L100 109L106 101L144 92L142 79L104 90H96L58 79Z', '#66766c'),
      p('M64 101L93 107L90 122L69 118ZM136 101L107 107L110 122L131 118Z', '#050706'),
      p('M71 107L89 110.500L87 117L74 114.500ZM129 107L111 110.500L113 117L126 114.500Z', luz, { 'class': 'olho' }),
      p('M100 109L109 140L100 147Z', '#cfdad3'), p('M100 109L91 140L100 147Z', '#8b9b91'),
      p('M67 125L78 149L74 165M133 125L122 149L126 165', 'none', { stroke: '#4d5b52', 'stroke-width': 2.2 }),
      p('M79 155H121L115 171H85Z', '#050706'),
      p('M86.500 155h3v16h-3zM94 155h3v16h-3zM103 155h3v16h-3zM110.500 155h3v16h-3z', '#93a399')
    ].forEach(function (x) { g.appendChild(x); });
    [[66, 84], [134, 84], [60, 122], [140, 122], [71, 160], [129, 160], [91, 180], [109, 180]].forEach(function (r) { g.appendChild(no('circle', { cx: r[0], cy: r[1], r: 2.3, fill: '#36423b' })); });
    return g;
  }
  function rosto(luz, classe) { return no('svg', { viewBox: '0 0 200 220', 'class': classe || 'mascara', 'aria-hidden': 'true' }, [cabeca(luz)]); }

  /* Cabeça com o manto aberto, de ponta a ponta da tela. */
  function manto(luz) {
    var u = 'k' + (++n), c = cabeca(luz);
    c.setAttribute('transform', 'translate(137 2) scale(.63)');
    return no('svg', { viewBox: '0 0 400 196', 'class': 'manto', 'aria-hidden': 'true' }, [
      no('defs', {}, [degrade(u, ['#168a4d', '#0b4a29', '#041a0e'])]),
      p('M200 62C158 78 120 92 78 104C44 114 18 124 0 140V196H400V140C382 124 356 114 322 104C280 92 242 78 200 62Z', 'url(#' + u + ')'),
      p('M78 104C60 130 48 160 44 196M112 94C92 126 84 160 82 196M322 104C340 130 352 160 356 196M288 94C308 126 316 160 318 196M28 122C16 144 10 170 8 196M372 122C384 144 390 170 392 196', 'none', { stroke: '#04160c', 'stroke-width': 3, opacity: 0.75 }),
      c,
      no('circle', { cx: 124, cy: 126, r: 11, fill: '#8a6b16' }), no('circle', { cx: 124, cy: 126, r: 7.500, fill: '#e2bd4a' }),
      no('circle', { cx: 276, cy: 126, r: 11, fill: '#8a6b16' }), no('circle', { cx: 276, cy: 126, r: 7.500, fill: '#e2bd4a' })
    ]);
  }

  /* Marca LARIEL em letras cinzeladas. */
  var LETRAS = [[0, 'M2 0L10 5V31L23 29L27 35L21 40H2Z'], [27, 'M16 -2L32 40H22L19 31H12L9 37L4 40H0L12 6ZM16 12L13.500 24H18Z'],
    [61, 'M2 0H18L26 7V15L19 21L28 40H18L11 23V36L6 41L2 36ZM11 7V16H15L18 13V10L15 7Z'], [91, 'M2 0L10 5V35L6 41L2 36Z'],
    [105, 'M2 0H22L25 5L20 9H10V16H18L20 19.500L17 23H10V31H21L25 35L20 40H2Z'], [133, 'M2 0L10 5V31L23 29L27 35L21 40H2Z']];
  function marca() {
    return no('svg', { viewBox: '0 -3 161 46', 'class': 'letras', role: 'img', 'aria-label': 'Lariel' }, LETRAS.map(function (l) { return p(l[1], 'currentColor', { transform: 'translate(' + l[0] + ' 0)', 'fill-rule': 'evenodd' }); }));
  }
  return { rosto: rosto, manto: manto, marca: marca, cabeca: cabeca, no: no };
})();
