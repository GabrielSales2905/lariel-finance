/* Arte do guardião (o mesmo desenho do ícone) e a marca. Desenho próprio, feito só de formas. */
var MASCARA = (function () {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg';
  function no(tag, attrs, filhos) {
    var e = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    (filhos || []).forEach(function (f) { e.appendChild(f); });
    return e;
  }

  /* "luz" é a cor dos olhos. */
  function rosto(luz) {
    return no('svg', { viewBox: '0 0 58 64', 'class': 'mascara', 'aria-hidden': 'true' }, [
      ['M29 2C12 2 4 15 4 31v31l12-6h26l12 6V31C54 15 46 2 29 2z', '#0f6b3a'], ['M29 2C12 2 4 15 4 31v31l6-3V32c0-14 7-23 19-23s19 9 19 23v27l6 3V31C54 15 46 2 29 2z', '#35c274'],
      ['M13 28h32v13l-7 9H20l-7-9z', '#b9c7be'], ['M13 28h32v3H13z', '#dfe8e2'], ['M17 34h9v5h-9zM32 34h9v5h-9z', '#050706'], ['M23 44h12v1.600H23z', '#6f8077'],
      ['M18.500 35.200h6v2.600h-6zM33.500 35.200h6v2.600h-6z', luz || '#35c274', 'olho']
    ].map(function (f) { return no('path', f[2] ? { d: f[0], fill: f[1], 'class': f[2] } : { d: f[0], fill: f[1] }); }));
  }

  /* Marca LARIEL em letras cinzeladas. */
  var LETRAS = [[0, 'M2 0L10 5V31L23 29L27 35L21 40H2Z'], [27, 'M16 -2L32 40H22L19 31H12L9 37L4 40H0L12 6ZM16 12L13.500 24H18Z'],
    [61, 'M2 0H18L26 7V15L19 21L28 40H18L11 23V36L6 41L2 36ZM11 7V16H15L18 13V10L15 7Z'], [91, 'M2 0L10 5V35L6 41L2 36Z'],
    [105, 'M2 0H22L25 5L20 9H10V16H18L20 19.500L17 23H10V31H21L25 35L20 40H2Z'], [133, 'M2 0L10 5V31L23 29L27 35L21 40H2Z']];
  function marca() {
    return no('svg', { viewBox: '0 -3 161 46', 'class': 'letras', role: 'img', 'aria-label': 'Lariel' }, LETRAS.map(function (l) { return no('path', { d: l[1], fill: 'currentColor', transform: 'translate(' + l[0] + ' 0)', 'fill-rule': 'evenodd' }); }));
  }
  return { rosto: rosto, marca: marca };
})();
