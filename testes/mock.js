/* Planilha de mentira, em memória, com o mínimo do Apps Script que a ponte usa. */
var PROPS = {}, FOLHAS = [], LOCAL = 'pt_BR', RESPOSTA = null, PEDIDOS = [], ALERTAS = [], PROMPT = '';
function Folha(nome) { this.nome = nome; this.c = []; this.max = 1000; }
Folha.prototype = {
  getName: function () { return this.nome; }, getMaxRows: function () { return this.max; },
  getLastRow: function () { for (var i = this.c.length; i > 0; i--) { if ((this.c[i - 1] || []).some(function (v) { return v !== '' && v != null; })) { return i; } } return 0; },
  deleteRow: function (l) { if (l > this.max) { throw new Error('fora da folha'); } this.c.splice(l - 1, 1); this.max--; },
  insertRowsAfter: function (a, n) { this.max += n; }, setFrozenRows: function () {}, setFrozenColumns: function () {}, setColumnWidth: function () {}, setHiddenGridlines: function () {},
  getDataRange: function () { return this.getRange(1, 1, this.getLastRow(), 2); },
  getRange: function (l, k, n, m) {
    var f = this; n = n || 1; m = m || 1;
    if (l + n - 1 > f.max) { throw new Error('fora da folha'); }
    var api = {
      setValues: function (v) {
        if (v.length !== n || v.some(function (x) { return x.length !== m; })) { throw new Error('tamanho errado ' + n + 'x' + m); }
        v.forEach(function (x, i) { var r = f.c[l - 1 + i] = f.c[l - 1 + i] || []; x.forEach(function (y, j) { r[k - 1 + j] = y; }); }); return px;
      },
      setValue: function (v) { return api.setValues([[v]]); },
      getValues: function () { var r = []; for (var i = 0; i < n; i++) { var x = []; for (var j = 0; j < m; j++) { var y = (f.c[l - 1 + i] || [])[k - 1 + j]; x.push(y == null ? '' : y); } r.push(x); } return r; },
      clearContent: function () { for (var i = 0; i < n; i++) { f.c[l - 1 + i] = []; } return px; }
    };
    var px = new Proxy(api, { get: function (o, p) { return o[p] || function () { return px; }; } });
    return px;
  }
};
var SS = {
  getSheetByName: function (n) { return FOLHAS.filter(function (f) { return f.nome === n; })[0] || null; },
  insertSheet: function (n) { if (SS.getSheetByName(n)) { throw new Error('aba repetida'); } var f = new Folha(n); FOLHAS.push(f); return f; },
  deleteSheet: function (f) { FOLHAS = FOLHAS.filter(function (x) { return x !== f; }); }, getSheets: function () { return FOLHAS; },
  setSpreadsheetTimeZone: function () {}, setSpreadsheetLocale: function (l) { LOCAL = l; }, getSpreadsheetLocale: function () { return LOCAL; }
};
var SpreadsheetApp = { getActiveSpreadsheet: function () { return SS; }, flush: function () {}, getUi: function () { return { ButtonSet: { YES_NO: 1 }, Button: { YES: 'sim' }, alert: function (t) { ALERTAS.push(t); return 'sim'; }, prompt: function () { return { getResponseText: function () { return PROMPT; } }; }, showModalDialog: function (h) { ALERTAS.push(h.h); } }; } };
var HtmlService = { createHtmlOutput: function (h) { var o = { h: h, setWidth: function () { return o; }, setHeight: function () { return o; } }; return o; } };
var PropertiesService = { getScriptProperties: function () { return { getProperty: function (k) { return k in PROPS ? PROPS[k] : null; }, setProperty: function (k, v) { PROPS[k] = v; }, deleteProperty: function (k) { delete PROPS[k]; }, getProperties: function () { return Object.assign({}, PROPS); } }; } };
var Utilities = {
  getUuid: function () { return crypto.randomUUID(); },
  formatDate: function (d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); },
  parseDate: function (s) { return new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8)); }
};
var Logger = { log: function () {} };
var LockService = { getScriptLock: function () { return { tryLock: function () { return true; }, releaseLock: function () {} }; } };
var ContentService = { MimeType: { JSON: 'json' }, createTextOutput: function (t) { var o = { t: t, setMimeType: function () { return o; } }; return o; } };
var UrlFetchApp = { fetch: function (u, o) { PEDIDOS.push(o); return { getResponseCode: function () { return RESPOSTA.c; }, getContentText: function () { return RESPOSTA.t; } }; } };
/* Google Agenda de mentira */
var AGENDAS = {}, GATILHOS = [], SEQ = 0;
function agenda_(id) { if (!AGENDAS[id]) { throw new Error('API call to calendar.events.list failed with error: Not Found'); } return AGENDAS[id]; }
var Calendar = {
  Calendars: { insert: function (c) { var id = 'ag' + (++SEQ); AGENDAS[id] = { c: c, ev: {} }; return { id: id }; }, remove: function (id) { agenda_(id); delete AGENDAS[id]; } },
  Events: {
    list: function (id, o) { var t = Object.values(agenda_(id).ev), i = Number(o.pageToken) || 0; return { items: JSON.parse(JSON.stringify(t.slice(i, i + 5))), nextPageToken: i + 5 < t.length ? String(i + 5) : undefined }; },
    insert: function (e, id) { var x = JSON.parse(JSON.stringify(e)); x.id = 'ev' + (++SEQ); agenda_(id).ev[x.id] = x; return x; },
    patch: function (e, id, ev) { Object.assign(agenda_(id).ev[ev], e); }, remove: function (id, ev) { if (!agenda_(id).ev[ev]) { throw new Error('Not Found'); } delete AGENDAS[id].ev[ev]; }
  }
};
var ScriptApp = {
  getProjectTriggers: function () { return GATILHOS.slice(); }, deleteTrigger: function (g) { GATILHOS = GATILHOS.filter(function (x) { return x !== g; }); },
  newTrigger: function (f) { var b = { timeBased: function () { return b; }, everyDays: function () { return b; }, atHour: function () { return b; }, inTimezone: function () { return b; }, create: function () { GATILHOS.push({ getHandlerFunction: function () { return f; } }); } }; return b; }
};
