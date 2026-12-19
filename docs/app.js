/* Telas do Lariel Finance. Aqui só se desenha: toda conta vem de core.js. */
(function () {
  'use strict';
  var U = LF.util, grana = U.grana;
  var GUARDA_ACESSO = 'lariel.acesso', GUARDA_DADOS = 'lariel.dados', GUARDA_TRAVA = 'lariel.trava';
  var INTERVALO = 5 * 60 * 1000;
  var TRAVAR_APOS = 2 * 60 * 1000; // tempo fora do app até pedir a digital de novo
  var LUZ = { ruim: '#ff6b61', atencao: '#f0b541' };
  var SUGESTOES = ['Dá para pagar as contas deste mês?', 'Quanto podemos gastar esta semana?', 'Como ficam os próximos 3 meses?', 'Como estão as metas?', 'Onde estamos gastando mais?', 'Quais contas vencem este mês?', 'Quanto gastamos de mercado?', 'Quanto ainda vamos receber?'];

  var est = { db: null, hoje: '', origem: 'demo', quando: 0, erro: '', carregando: false, filtro: 'pagar', mes: '', conversa: [], pensando: false, aberto: false, autenticando: false, saiuEm: 0, avisoTrava: '', chat: false };
  var convite = null;

  // ---------- utilidades de tela ----------
  function $(id) { return document.getElementById(id); }
  function el(tag, attrs) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'classe') { e.className = attrs[k]; }
      else if (k === 'aoTocar') { e.addEventListener('click', attrs[k]); }
      else if (attrs[k] !== null && attrs[k] !== undefined) { e.setAttribute(k, attrs[k]); }
    });
    for (var i = 2; i < arguments.length; i++) { junta(e, arguments[i]); }
    return e;
  }
  function junta(e, f) {
    if (f === null || f === undefined || f === false) { return; }
    if (Array.isArray(f)) { f.forEach(function (x) { junta(e, x); }); return; }
    e.appendChild(typeof f === 'object' ? f : document.createTextNode(String(f)));
  }
  function svg(tag, attrs, texto) {
    var e = document.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (texto !== undefined) { e.textContent = texto; }
    return e;
  }
  function cor(c) { return c < 0 ? 'menos' : c > 0 ? 'mais' : ''; }
  /* Número com sinal: positivo azul, negativo vermelho. */
  function num(c, curto) { return el('span', { classe: 'num ' + cor(c) }, grana(c, curto)); }
  function hojeLocal() { var d = new Date(); return d.getFullYear() + '-' + U.p2(d.getMonth() + 1) + '-' + U.p2(d.getDate()); }
  function diaPorExtenso(d) {
    var nomes = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'], n = U.dif(est.hoje, d);
    return (n === 0 ? 'Hoje' : n === 1 ? 'Amanhã' : n === -1 ? 'Ontem' : nomes[U.semanaDe(d)].replace(/^./, function (c) { return c.toUpperCase(); })) + ', ' + U.br(d);
  }
  function seta(para) {
    var s = svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' });
    s.appendChild(svg('path', { d: para < 0 ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7' }));
    return s;
  }
  function rosto(tom) { return MASCARA.rosto(LUZ[tom]); }

  // ---------- acesso ----------
  function lerAcesso(texto) {
    var m = String(texto || '').trim().match(/(?:#acesso=|^)([\w-]{20,200})\.([0-9a-f]{64})$/);
    return m ? { id: m[1], chave: m[2] } : null;
  }
  function acesso() { try { return JSON.parse(localStorage.getItem(GUARDA_ACESSO)); } catch (e) { return null; } }
  function chamar(corpo) {
    var a = acesso(), para = new AbortController(), t = setTimeout(function () { para.abort(); }, 45000);
    corpo.chave = a.chave;
    // o endereço é sempre do Google; o link só traz o código da implantação
    return fetch('https://script.google.com/macros/s/' + encodeURIComponent(a.id) + '/exec', {
      method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(corpo), signal: para.signal, credentials: 'omit'
    }).then(function (r) { return r.json(); }).finally(function () { clearTimeout(t); });
  }

  // ---------- dados ----------
  function usar(bruto, origem, quando) {
    est.hoje = hojeLocal(); est.db = LF.preparar(bruto); est.db.demo = !!bruto.demo; est.origem = origem; est.quando = quando || Date.now();
  }
  function abrirGuardado() {
    if (!acesso()) { usar(gerarDemo(hojeLocal()), 'demo'); return; }
    try {
      var g = JSON.parse(localStorage.getItem(GUARDA_DADOS));
      if (g && g.dados) { usar(g.dados, 'guardado', g.quando); return; }
    } catch (e) { /* sem cópia guardada */ }
    est.db = null; est.hoje = hojeLocal();
  }
  function atualizar() {
    if (est.carregando || trancado()) { return Promise.resolve(); }
    if (!acesso()) { usar(gerarDemo(hojeLocal()), 'demo'); desenhar(); return Promise.resolve(); }
    est.carregando = true; est.erro = ''; estado();
    return chamar({ acao: 'dados' }).then(function (r) {
      if (!r.ok) { throw new Error(r.erro); }
      if (!acesso()) { return; }
      var agora = Date.now();
      usar(r.dados, 'planilha', agora);
      try { localStorage.setItem(GUARDA_DADOS, JSON.stringify({ quando: agora, dados: r.dados })); } catch (e) { /* sem espaço: segue sem cópia */ }
    }).catch(function (e) {
      est.erro = e.message === 'acesso_negado' ? 'Link de acesso cancelado' : navigator.onLine ? 'A planilha não respondeu' : 'Sem internet';
      if (e.message === 'acesso_negado') { localStorage.removeItem(GUARDA_DADOS); est.db = null; }
    }).then(function () { est.carregando = false; desenhar(); });
  }
  function estado() {
    var c = $('estado'), hora = new Date(est.quando), txt = U.p2(hora.getHours()) + ':' + U.p2(hora.getMinutes());
    if (est.quando && hojeLocal() !== hora.getFullYear() + '-' + U.p2(hora.getMonth() + 1) + '-' + U.p2(hora.getDate())) { txt = U.p2(hora.getDate()) + '/' + U.p2(hora.getMonth() + 1) + ' ' + txt; }
    c.replaceChildren();
    if (est.db && est.db.demo) { junta(c, el('span', { classe: 'ficticio' }, 'Dados fictícios')); }
    if (est.carregando) { junta(c, [c.firstChild && el('br'), 'Atualizando…']); }
    else if (est.erro) { junta(c, [c.firstChild && el('br'), est.erro + (est.db ? '. Dados de ' + txt : '')]); }
    else if (est.origem !== 'demo') { junta(c, [c.firstChild && el('br'), 'Atualizado ' + txt]); }
    $('atualizar').classList.toggle('girando', est.carregando);
  }

  // ---------- início ----------
  function telaInicio() {
    var db = est.db, h = est.hoje, m = LF.mesAtual(db, h), s = LF.semana(db, h), rec = LF.recados(db, h), mes = U.nomeMes(m.mes), fim = U.br(m.fim);
    var feito = LF.dre(db, m.mes, h).realizado, pv = LF.previsao(db, h, 3), falta = s.falta > 0;
    var cabe = m.aPagar === 0 ? 'Tudo pago até ' + fim + '.' : m.cobre ? 'Cabe no saldo.' : m.noFim >= 0 ? 'Aperta em ' + U.br(m.negativoEm) + ': o saldo fica negativo.' : 'Não cabe: faltam ' + grana(-m.noFim, true) + '.';
    var prox = LF.agruparFaturas(LF.emAberto(db, h, U.mais(h, 30)).filter(function (i) { return !i.entrada; })).slice(0, 4);
    return [
      convite && el('div', { classe: 'instalar' }, el('span', {}, 'Deixe o app na tela inicial do celular.'), el('button', { classe: 'botao', aoTocar: instalar }, 'Instalar')),
      el('section', { classe: 'placa heroi' },
        el('p', { classe: 'titulo' }, falta ? 'Está faltando nesta semana' : s.dias === 1 ? 'Sobra para gastar hoje' : 'Sobra para gastar até domingo'),
        el('p', { classe: 'valor ' + (falta || !s.valor ? 'menos' : 'mais') }, grana(falta ? -s.falta : s.valor, true)),
        el('p', { classe: 'nota' }, falta ? 'É o que falta para cobrir as contas dos próximos 30 dias e manter a reserva de ' + grana(db.config.reserva, true) + '.'
          : 'Para mercado, gasolina e lazer. As contas dos próximos 30 dias e a reserva de ' + grana(db.config.reserva, true) + ' já estão separadas.')),
      el('div', { classe: 'cartoes' },
        cartao('#dre', maiuscula(mes) + ' até hoje', num(feito.resultado, true), saldoEmPalavra(feito.resultado), 'Entraram ' + grana(feito.receitas, true) + ', saíram ' + grana(feito.despesas, true) + '.'),
        cartao('#contas', 'Falta pagar em ' + mes, num(-m.aPagar, true), null, cabe),
        el('a', { classe: 'cartao largo', href: '#previsao' }, el('span', { classe: 'titulo' }, 'Próximos 3 meses'),
          el('span', { classe: 'tres' }, pv.meses.map(function (x) { return el('span', {}, maiuscula(U.nomeMes(x.mes)), el('b', {}, num(x.resultado, true)), el('small', {}, saldoEmPalavra(x.resultado))); })))),
      el('section', { classe: 'avisos' }, rosto(rec[0].tom), el('div', { classe: 'placa' }, el('ul', {}, rec.slice(0, 3).map(function (r) { return el('li', { classe: r.tom }, r.texto); })))),
      el('section', {}, el('h2', {}, 'Até ' + fim),
        linha('Nas contas hoje', num(m.saldo)), linha('Ainda entra', num(m.aReceber)), linha('Contas a pagar', num(-m.aPagar)), linha('Dia a dia (estimado)', num(-pv.atual.diaADia)),
        el('div', { classe: 'linha total' }, el('span', {}, 'Fica em ' + fim), num(pv.atual.saldoFim))),
      prox.length ? el('section', {}, el('h2', {}, 'Próximas contas'), el('ul', { classe: 'lista' }, prox.map(itemConta)), el('a', { classe: 'ver', href: '#contas' }, 'Ver todas as contas')) : null
    ];
  }
  function maiuscula(t) { return t.charAt(0).toUpperCase() + t.slice(1); }
  function saldoEmPalavra(v) { return v > 0 ? 'Superávit' : v < 0 ? 'Déficit' : 'Empatado'; }
  function cartao(para, titulo, valor, palavra, nota) {
    return el('a', { classe: 'cartao', href: para }, el('span', { classe: 'titulo' }, titulo), el('b', {}, valor), palavra && el('span', { classe: 'palavra' }, palavra), el('small', {}, nota));
  }
  function linha(nome, valor) { return el('div', { classe: 'linha' }, el('span', {}, nome), valor); }
  function itemConta(i) {
    return el('li', {}, el('span', { classe: 'item' }, i.descricao, el('small', {}, i.atrasado ? el('span', { classe: 'vencida' }, 'Venceu ' + U.br(i.data)) : diaPorExtenso(i.data))), num(-i.valor));
  }

  function grafico(pr, reserva, nota) {
    var L = Math.min(584, Math.max(288, document.documentElement.clientWidth - 36)), A = 190, e = 46, dir = 8, topo = 24, base = A - 24, dias = pr.dias;
    var maior = Math.max.apply(null, dias.map(function (d) { return d.saldo; }).concat(reserva)), menor = Math.min(0, pr.menor.saldo);
    var passo = [10000, 20000, 50000, 100000, 200000, 500000, 1000000, 2000000, 5000000].filter(function (p) { return (maior - menor) / p <= 4; })[0] || 10000000;
    var y0 = Math.floor(menor / passo) * passo, y1 = Math.max(y0 + passo, Math.ceil(maior / passo) * passo);
    function X(i) { return e + (L - e - dir) * i / (dias.length - 1); }
    function Y(v) { return base - (base - topo) * (v - y0) / (y1 - y0); }
    var s = svg('svg', { viewBox: '0 0 ' + L + ' ' + A, 'aria-hidden': 'true' });
    for (var v = y0; v <= y1; v += passo) {
      s.appendChild(svg('line', { x1: e, x2: L - dir, y1: Y(v), y2: Y(v), 'class': v === 0 ? 'zero' : 'grade' }));
      s.appendChild(svg('text', { x: e - 8, y: Y(v) + 4, 'text-anchor': 'end' }, (v < 0 ? '\u2212' : '') + String(Math.abs(v / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '.')));
    }
    if (reserva > 0) { s.appendChild(svg('line', { x1: e, x2: L - dir, y1: Y(reserva), y2: Y(reserva), 'class': 'reserva' })); }
    dias.forEach(function (d, i) {
      if (i && (d.data.slice(8) !== '01' || X(i) - X(0) < 34)) { return; }
      s.appendChild(svg('text', { x: X(i), y: A - 5, 'text-anchor': 'start' }, i ? U.nomeMes(d.data).slice(0, 3) : 'hoje'));
    });
    var d = 'M' + X(0) + ' ' + Y(dias[0].saldo);
    for (var i = 1; i < dias.length; i++) { d += 'H' + X(i) + 'V' + Y(dias[i].saldo); }
    s.appendChild(svg('path', { d: d, 'class': 'curva' }));
    var k = dias.map(function (x) { return x.data; }).indexOf(pr.menor.data);
    s.appendChild(svg('circle', { cx: X(k), cy: Y(pr.menor.saldo), r: 5, 'class': 'ponto' }));
    var lado = X(k) > L * 0.6 ? 'end' : 'start';
    var yRot = Y(pr.menor.saldo) - 10;
    s.appendChild(svg('text', { x: X(k) + (lado === 'end' ? 4 : -4), y: yRot, 'text-anchor': lado, 'class': 'rotulo' }, 'Menor: ' + grana(pr.menor.saldo, true)));
    var mira = svg('line', { y1: topo, y2: base, 'class': 'mira' }); s.appendChild(mira);
    var dica = el('div', { classe: 'dica' }), sel = 0;
    var cx = el('div', { classe: 'grafico', tabindex: '0', role: 'img', 'aria-label': 'Saldo previsto até ' + U.br(dias[dias.length - 1].data) + '. O menor é ' + grana(pr.menor.saldo) + ' em ' + U.br(pr.menor.data) + '. Os números vêm logo abaixo.' }, s, dica);
    function mostra(i) {
      sel = Math.max(0, Math.min(dias.length - 1, i));
      var x = dias[sel]; mira.setAttribute('x1', X(sel)); mira.setAttribute('x2', X(sel));
      dica.replaceChildren(el('b', {}, num(x.saldo)), U.br(x.data) + (x.movimento ? ' (' + (x.movimento > 0 ? '+' : '') + grana(x.movimento, true) + ')' : ''));
      var r = cx.clientWidth / L, px = X(sel) * r;
      cx.classList.add('ativo');
      dica.style.left = Math.max(0, Math.min(cx.clientWidth - dica.offsetWidth, px - dica.offsetWidth / 2)) + 'px';
    }
    function toque(ev) { var b = cx.getBoundingClientRect(), x = (ev.clientX - b.left) / b.width * L; mostra(Math.round((x - e) / (L - e - dir) * (dias.length - 1))); }
    cx.addEventListener('pointermove', toque); cx.addEventListener('pointerdown', toque);
    cx.addEventListener('pointerleave', function () { cx.classList.remove('ativo'); });
    cx.addEventListener('blur', function () { cx.classList.remove('ativo'); });
    cx.addEventListener('keydown', function (ev) {
      if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') { ev.preventDefault(); mostra(cx.classList.contains('ativo') ? sel + (ev.key === 'ArrowRight' ? 1 : -1) : 0); }
    });
    return el('div', {}, cx, el('p', { classe: 'nota' }, (reserva > 0 ? 'A linha tracejada é a reserva de ' + grana(reserva, true) + '. ' : '') + nota));
  }
  function tabelaDias(pr) {
    return el('details', { classe: 'tabela' }, el('summary', {}, 'Ver dia a dia'), el('ul', { classe: 'lista' }, pr.dias.filter(function (d, i) { return i === 0 || d.movimento; }).map(function (d) {
      return el('li', {}, el('span', { classe: 'item' }, diaPorExtenso(d.data), el('small', {}, d.movimento ? num(d.movimento) : 'sem movimento')), num(d.saldo));
    })));
  }

  // ---------- contas ----------
  function telaContas() {
    var db = est.db, h = est.hoje, mes = U.mesDe(h), f = est.filtro, lista, total, texto;
    if (f === 'pagas') { lista = LF.pagasNoMes(db, mes, h); texto = 'Pagas em ' + U.nomeMes(mes); }
    else {
      lista = LF.emAberto(db, h, U.fimDoMes(U.mesMais(mes, 1))).filter(function (i) { return i.entrada === (f === 'receber'); });
      if (f === 'pagar') { lista = LF.agruparFaturas(lista); }
      texto = (f === 'pagar' ? 'Falta pagar' : 'Falta receber') + ' em ' + U.nomeMes(mes);
    }
    total = LF.soma(lista, function (i) { return f === 'pagas' || U.mesDe(i.data) <= mes; });
    var blocos = [], dia = '';
    lista.forEach(function (i) {
      if (i.data !== dia) { dia = i.data; blocos.push(el('h2', { classe: 'data' }, diaPorExtenso(dia))); }
      var det = [i.pessoa !== 'Casa' || !i.cartao ? i.categoria + (i.pessoa && i.pessoa !== 'Casa' ? ', ' + i.pessoa : '') : 'Cartão', i.previsto ? ' (previsto)' : ''].join('');
      var sinal = f === 'receber' ? 1 : -1;
      if (i.itens) {
        blocos.push(el('details', { classe: 'conta' },
          el('summary', {}, el('span', { classe: 'item' }, i.descricao, el('small', { classe: 'abre' }, i.itens.length + (i.itens.length === 1 ? ' compra' : ' compras'))), num(-i.valor)),
          el('ul', { classe: 'lista' }, i.itens.map(function (x) { return el('li', {}, el('span', { classe: 'item' }, x.descricao + (x.parcela ? ' ' + x.parcela : ''), el('small', {}, x.categoria + (x.pessoa !== 'Casa' ? ', ' + x.pessoa : ''))), num(-x.valor)); }))));
      } else {
        blocos.push(linha(null, num(sinal * i.valor)));
        blocos[blocos.length - 1].firstChild.className = 'item';
        junta(blocos[blocos.length - 1].firstChild, [i.descricao + (i.parcela ? ' ' + i.parcela : ''),
          el('small', {}, i.atrasado ? el('span', { classe: 'vencida' }, f === 'receber' ? 'Ainda não caiu. ' : 'Vencida. ') : null, det)]);
      }
    });
    function bot(k, t) { return el('button', { 'aria-pressed': String(f === k), aoTocar: function () { est.filtro = k; desenhar(); } }, t); }
    return [el('h1', {}, 'Contas'),
      el('div', { classe: 'seletor' }, bot('pagar', 'A pagar'), bot('pagas', 'Pagas'), bot('receber', 'A receber')),
      el('div', { classe: 'resumo' }, el('span', {}, texto), el('strong', {}, num(f === 'receber' ? total : -total))),
      f !== 'pagas' && el('p', { classe: 'nota' }, 'A lista vai até o fim do mês que vem.'),
      blocos.length ? blocos : el('p', { classe: 'nota' }, 'Nada por aqui.')];
  }

  // ---------- previsões ----------
  function telaPrevisao() {
    var db = est.db, pv = LF.previsao(db, est.hoje, 3), a = pv.atual;
    function bloco(x) {
      return el('section', { classe: 'placa mesprev' },
        el('h2', {}, maiuscula(U.nomeMes(x.mes))),
        el('p', { classe: 'resultado' }, saldoEmPalavra(x.resultado) + ' de ', el('b', {}, num(x.resultado, true))),
        linha('Entra', num(x.receitas, true)), linha('Contas e parcelas', num(-x.contas, true)), linha('Dia a dia (estimado)', num(-x.diaADia, true)),
        x.guardado ? linha('Guardar para as metas', num(-x.guardado, true)) : null,
        el('div', { classe: 'linha total' }, el('span', {}, 'Na conta em ' + U.br(U.fimDoMes(x.mes))), num(x.saldoFim, true)),
        x.menor.saldo < 0 && x.saldoFim >= 0 ? el('p', { classe: 'situacao ruim' }, 'No meio do mês o saldo fica negativo, em ' + U.br(x.menor.data) + '.') : null,
        el('details', { classe: 'tabela' }, el('summary', {}, 'Ver por categoria'), el('ul', { classe: 'lista' }, x.categorias.map(function (c) {
          return el('li', {}, el('span', { classe: 'item' }, c.nome, c.estimado ? el('small', {}, c.estimado === c.valor ? 'estimado' : 'parte estimada') : null), num(c.tipo === 'receita' ? c.valor : -c.valor, true));
        }))));
    }
    return [el('h1', {}, 'Próximos 3 meses'),
      el('section', {}, grafico(pv, db.config.reserva, 'Este saldo já desconta o dia a dia estimado.'), tabelaDias(pv)),
      el('p', { classe: 'fecha' }, maiuscula(U.nomeMes(a.mes)) + ' deve fechar com ' + saldoEmPalavra(a.resultado).toLowerCase() + ' de ', num(a.resultado, true), ' e ', num(a.saldoFim, true), ' na conta.'),
      pv.meses.map(bloco),
      el('p', { classe: 'nota' }, pv.historico ? 'O dia a dia é o gasto típico de vocês em ' + (pv.historico === 1 ? 'um mês já fechado' : pv.historico + ' meses já fechados') + ', como mercado e gasolina. O resto vem das contas e receitas cadastradas.'
        : 'Ainda não há um mês fechado na planilha, então o dia a dia usa o limite de cada categoria.')];
  }

  // ---------- metas ----------
  function telaMetas() {
    var ms = LF.metas(est.db, est.hoje);
    if (!ms.length) { return [el('h1', {}, 'Metas'), el('p', { classe: 'nota' }, 'Nenhuma meta na planilha ainda.')]; }
    function total(campo) { return ms.reduce(function (t, m) { return t + m[campo]; }, 0); }
    return [el('h1', {}, 'Metas'),
      el('section', {}, linha('Já guardado', num(total('guardado'))), linha('Falta no total', grana(total('falta'))), linha('Depósitos previstos por mês', grana(total('porMes')))),
      ms.map(function (m) {
        var barra = el('i'), pct = Math.floor(m.parte * 100);
        barra.style.width = m.parte * 100 + '%';
        return el('section', { classe: 'meta' },
          el('div', { classe: 'cima' }, el('h2', {}, m.nome), el('b', { classe: 'num' }, pct + '%')),
          el('div', { classe: 'trilho', role: 'img', 'aria-label': pct + '% da meta' }, barra),
          el('div', { classe: 'cima' }, el('span', {}, num(m.guardado), ' de ' + grana(m.alvo)), el('small', {}, m.prazo ? 'até ' + U.br(m.prazo) + '/' + m.prazo.slice(0, 4) : 'sem prazo')),
          el('p', { classe: 'situacao ' + m.tom }, m.texto));
      })];
  }

  // ---------- DRE ----------
  function telaDre() {
    var db = est.db, h = est.hoje, ms = LF.meses(db, h), atual = U.mesDe(h);
    if (ms.indexOf(est.mes) < 0) { est.mes = atual; }
    var p = ms.indexOf(est.mes), d = LF.dre(db, est.mes, h), ant = p > 0 ? LF.dre(db, ms[p - 1], h) : null, aberto = est.mes === atual;
    function ir(n) { return function () { est.mes = ms[p + n]; desenhar(); }; }
    function par(a, b) { return [num(a, true), b === null ? el('span', { classe: 'nota' }, 'sem dado') : num(b, true)]; }
    function outro(g, cat) {
      if (aberto) { return cat ? cat.previsto : g.previsto; }
      if (!ant) { return null; }
      var ga = ant.grupos.filter(function (x) { return x.nome === g.nome; })[0];
      if (!cat) { return ga ? ga.realizado : 0; }
      var ca = ga && ga.categorias.filter(function (x) { return x.nome === cat.nome; })[0];
      return ca ? ca.realizado : 0;
    }
    function bloco(g) {
      var s = g.tipo === 'receita' ? 1 : -1, cats = g.categorias.filter(function (c) { return c.realizado || outro(g, c); });
      function v(x) { return x === null ? null : s * x; }
      var tr = el('div', { classe: 'tr' }, el('span', {}, g.nome), par(s * g.realizado, v(outro(g))));
      if (!cats.length) { return el('div', { classe: 'so' }, tr); }
      return el('details', { classe: 'grupo' }, el('summary', {}, tr), el('div', { classe: 'sub' }, cats.map(function (c) { return el('div', { classe: 'tr' }, el('span', {}, c.nome), par(s * c.realizado, v(outro(g, c)))); })));
    }
    function total(nome, campo) { return el('div', { classe: 'tr final' }, el('span', {}, nome), par(d.realizado[campo], aberto ? d.previsto[campo] : ant ? ant.realizado[campo] : null)); }
    function tipo(t) { return d.grupos.filter(function (g) { return g.tipo === t; }).map(bloco); }
    var lim = LF.porCategoria(db, est.mes, h).filter(function (c) { return c.orcamento > 0; }).sort(function (a, b) { return b.valor / b.orcamento - a.valor / a.orcamento; });
    var pes = LF.porPessoa(db, est.mes, h);
    return [
      el('div', { classe: 'mes' }, el('button', { classe: 'icone', 'aria-label': 'Mês anterior', disabled: p > 0 ? null : '', aoTocar: ir(-1) }, seta(-1)),
        el('h1', {}, U.nomeMes(est.mes) + ' de ' + est.mes.slice(0, 4)),
        el('button', { classe: 'icone', 'aria-label': 'Próximo mês', disabled: p < ms.length - 1 ? null : '', aoTocar: ir(1) }, seta(1))),
      el('section', { classe: 'dre' },
        el('div', { classe: 'tr cab' }, el('span', {}, 'Toque para abrir'), el('span', {}, aberto ? 'Até hoje' : 'No mês'), el('span', {}, aberto ? 'Previsto no fim' : 'Mês anterior')),
        tipo('receita'), tipo('despesa'), total('Resultado', 'resultado'), tipo('investimento'), total('Sobra', 'sobra'),
        aberto && el('p', { classe: 'nota explica' }, 'O previsto soma o que já aconteceu com as contas e os recebimentos que faltam. Gasto do dia a dia que ainda não aconteceu fica fora.')),
      el('section', {}, el('h2', {}, 'Resultado por mês'), historico(db, ms.slice(-6), h)),
      lim.length ? el('section', {}, el('h2', {}, 'Limites do mês'), lim.map(function (c) {
        var f = c.valor / c.orcamento, t = el('i', { classe: f > 1 ? 'ruim' : f >= 0.85 ? 'atencao' : '' });
        t.style.width = Math.min(100, f * 100) + '%';
        return el('div', { classe: 'limite' }, el('div', { classe: 'cima' }, el('span', {}, c.nome), el('span', { classe: 'num' }, grana(c.valor, true), el('small', {}, ' de ' + grana(c.orcamento, true)))),
          el('div', { classe: 'trilho' }, t), el('small', {}, f > 1 ? 'Passou ' + grana(c.valor - c.orcamento) : 'Restam ' + grana(c.orcamento - c.valor)));
      })) : null,
      pes.length ? el('section', {}, el('h2', {}, 'Gastos por pessoa'), pes.map(function (x) { return linha(x.nome, num(-x.valor)); })) : null
    ];
  }
  function historico(db, ms, h) {
    var v = ms.map(function (m) { var d = LF.dre(db, m, h); return { mes: m, valor: (m === U.mesDe(h) ? d.previsto : d.realizado).resultado, prev: m === U.mesDe(h) }; });
    var L = Math.min(584, Math.max(288, document.documentElement.clientWidth - 36)), A = 170, topo = 20, baixo = A - 40;
    var mx = Math.max(0, Math.max.apply(null, v.map(function (x) { return x.valor; }))), mn = Math.min(0, Math.min.apply(null, v.map(function (x) { return x.valor; })));
    if (mn < 0) { baixo -= 14; }
    var esc = (baixo - topo) / ((mx - mn) || 1), zero = topo + mx * esc, passo = L / v.length, larg = Math.min(24, passo * 0.5), s = svg('svg', { viewBox: '0 0 ' + L + ' ' + A, 'aria-hidden': 'true' });
    v.forEach(function (x, i) {
      var cx = passo * (i + 0.5), alt = Math.abs(x.valor) * esc, r = Math.min(4, alt), a = cx - larg / 2, b = cx + larg / 2, pos = x.valor >= 0, y = pos ? zero - alt : zero + alt, q = pos ? r : -r;
      s.appendChild(svg('path', { d: 'M' + a + ' ' + zero + 'V' + (y + q) + 'Q' + a + ' ' + y + ' ' + (a + r) + ' ' + y + 'H' + (b - r) + 'Q' + b + ' ' + y + ' ' + b + ' ' + (y + q) + 'V' + zero + 'Z', fill: pos ? '#5aa9ff' : '#ff6b61' }));
      s.appendChild(svg('text', { x: cx, y: pos ? y - 7 : y + 16, 'text-anchor': 'middle', 'class': 'rotulo' }, grana(x.valor, true).replace('R$\u00a0', '')));
      s.appendChild(svg('text', { x: cx, y: A - 20, 'text-anchor': 'middle' }, U.nomeMes(x.mes).slice(0, 3)));
      if (x.prev) { s.appendChild(svg('text', { x: cx, y: A - 5, 'text-anchor': 'middle' }, 'previsto')); }
    });
    s.appendChild(svg('line', { x1: 0, x2: L, y1: zero, y2: zero, 'class': 'zero' }));
    return el('div', { classe: 'grafico', role: 'img', 'aria-label': v.map(function (x) { return U.nomeMes(x.mes) + (x.prev ? ' previsto' : '') + ': ' + grana(x.valor, true); }).join('; ') }, s);
  }

  // ---------- guardião (chat flutuante) ----------
  function desenharChat() {
    var c = $('chat'), bt = $('guardiao'), antes = c.querySelector('input'), rascunho = antes ? antes.value : '', visivel = !!est.db && !trancado();
    bt.hidden = !visivel;
    if (!visivel) { est.chat = false; }
    bt.setAttribute('aria-expanded', String(est.chat));
    c.hidden = !est.chat;
    if (!est.chat) { c.replaceChildren(); return; }
    var falas = est.conversa.length ? est.conversa : [{ dele: true, texto: 'Eu guardo as contas desta casa. Pergunte sobre gastos, vencimentos ou se uma compra cabe no mês.', tom: 'bom' }];
    var campo = el('input', { type: 'text', maxlength: '300', 'aria-label': 'Sua pergunta', placeholder: 'Escreva sua pergunta', enterkeyhint: 'send', autocomplete: 'off' });
    function envia() { var t = campo.value.trim(); if (t) { campo.value = ''; perguntar(t); } }
    campo.value = rascunho;
    campo.addEventListener('keydown', function (e) { if (e.key === 'Enter') { envia(); } });
    var rolo = el('div', { classe: 'conversa', 'aria-live': 'polite' }, falas.map(function (f) {
      if (!f.dele) { return el('div', { classe: 'minha' }, f.texto); }
      return el('div', { classe: 'fala' }, rosto(f.tom), el('div', { classe: 'balao' }, f.texto, f.ia && el('span', { classe: 'fonte' }, 'Texto da IA. Confira antes de decidir.')));
    }), est.pensando && el('div', { classe: 'fala' }, rosto(), el('div', { classe: 'balao' }, 'Consultando…')));
    var x = svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }); x.appendChild(svg('path', { d: 'M6 6l12 12M18 6L6 18' }));
    c.replaceChildren(
      el('div', { classe: 'chat-topo' }, el('h2', {}, 'Guardião'),
        est.conversa.length ? el('button', { classe: 'nova', aoTocar: function () { if (!est.pensando) { est.conversa = []; desenharChat(); } } }, 'Nova conversa') : null,
        el('button', { classe: 'icone', 'aria-label': 'Fechar conversa', aoTocar: fecharChat }, x)),
      rolo,
      el('div', { classe: 'sugestoes' }, SUGESTOES.map(function (q) { return el('button', { aoTocar: function () { perguntar(q); } }, q); })),
      el('div', { classe: 'campo' }, campo, el('button', { classe: 'botao', aoTocar: envia }, 'Enviar')));
    rolo.scrollTop = rolo.scrollHeight;
  }
  function abrirChat() { est.chat = true; history.pushState({ chat: true }, ''); desenharChat(); $('chat').querySelector('.chat-topo .icone').focus(); }
  // o botão "voltar" do Android também fecha a conversa
  function fecharChat() { if (history.state && history.state.chat) { history.back(); } else { est.chat = false; desenharChat(); } $('guardiao').focus(); }
  function perguntar(q) {
    if (est.pensando) { return; }
    est.conversa.push({ texto: q });
    var r = LF.responder(est.db, est.hoje, q);
    if (r) { est.conversa.push({ dele: true, texto: r.texto, tom: r.tom }); desenharChat(); return; }
    var nao = 'Essa eu ainda não sei responder. Pergunte sobre saldo, contas, gastos por categoria ou quanto dá para gastar.';
    if (!acesso()) { est.conversa.push({ dele: true, texto: nao, tom: 'atencao' }); desenharChat(); return; }
    est.pensando = true; desenharChat();
    chamar({ acao: 'perguntar', pergunta: q }).then(function (x) {
      if (x.ok) { return { dele: true, texto: x.texto, ia: true }; }
      return { dele: true, tom: 'atencao', texto: x.erro === 'ia_limite' ? 'A IA chegou ao limite gratuito de hoje. As perguntas prontas continuam funcionando.' : x.erro === 'ia_desligada' ? nao : 'A IA não respondeu agora. Tente de novo em um minuto.' };
    }).catch(function () { return { dele: true, tom: 'atencao', texto: 'Não consegui falar com a planilha. Confira a internet e tente de novo.' }; })
      .then(function (f) { est.pensando = false; est.conversa.push(f); desenharChat(); });
  }

  // ---------- trava do celular (digital, rosto ou PIN) ----------
  /*
   * Quem confere a digital é o Android; o app só recebe "confirmado" ou não.
   * Vale para quando o celular está ligado à planilha. A demonstração não tem o que esconder.
   */
  function trava() { try { return JSON.parse(localStorage.getItem(GUARDA_TRAVA)); } catch (e) { return null; } }
  function trancado() { return !!acesso() && !est.aberto; }
  function sorte(n) { return crypto.getRandomValues(new Uint8Array(n)); }
  function paraTexto(b) { return btoa(String.fromCharCode.apply(null, new Uint8Array(b))); }
  function paraBytes(t) { return Uint8Array.from(atob(t), function (c) { return c.charCodeAt(0); }); }
  function celularTemTrava() {
    return window.PublicKeyCredential && PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable
      ? PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable().catch(function () { return false; }) : Promise.resolve(false);
  }
  function entrar() { est.aberto = true; est.avisoTrava = ''; abrirGuardado(); desenhar(); atualizar(); }
  function pedir(acao, falha) {
    if (est.autenticando) { return; }
    est.autenticando = true; est.avisoTrava = '';
    acao().then(entrar).catch(function () { est.avisoTrava = falha; }).then(function () { est.autenticando = false; if (trancado()) { telaTrava(); } });
  }
  function criarTrava() {
    pedir(function () {
      return navigator.credentials.create({ publicKey: {
        challenge: sorte(32), rp: { name: 'Lariel Finance' }, user: { id: sorte(16), name: 'Lariel Finance', displayName: 'Lariel Finance' },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], attestation: 'none', timeout: 60000,
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' }
      } }).then(function (c) { localStorage.setItem(GUARDA_TRAVA, JSON.stringify({ id: paraTexto(c.rawId) })); });
    }, 'A trava não foi ativada. Tente de novo.');
  }
  function abrirTrava() {
    var t = trava();
    pedir(function () {
      return navigator.credentials.get({ publicKey: { challenge: sorte(32), userVerification: 'required', timeout: 60000,
        allowCredentials: [{ type: 'public-key', id: paraBytes(t.id), transports: ['internal'] }] } }).then(function (c) {
        // bit 4 do registro: o celular confirmou digital, rosto ou PIN
        var marcas = new Uint8Array(c.response.authenticatorData)[32];
        if (paraTexto(c.rawId) !== t.id || !(marcas & 4)) { throw new Error('nao_confirmado'); }
      });
    }, 'Não deu para confirmar. Tente de novo.');
  }
  function telaTrava() {
    var tem = !!trava(), e = $('trava');
    function monta(titulo, texto, botao, acao) {
      e.replaceChildren(el('div', { classe: 'trava-arte' }, rosto(est.avisoTrava ? 'ruim' : 'bom')), el('div', { classe: 'trava-marca' }, MASCARA.marca(), el('span', {}, 'Finance')),
        el('h1', {}, titulo), el('p', { classe: 'nota' }, texto), el('p', { classe: 'erro', role: 'alert' }, est.avisoTrava),
        el('button', { classe: 'botao', aoTocar: acao }, botao), el('button', { classe: 'ver', aoTocar: esquecer }, 'Desconectar este celular'));
      e.hidden = false;
    }
    if (tem) { monta('Só a família entra', 'Confirme com a digital ou o PIN do celular.', 'Desbloquear', abrirTrava); return; }
    e.hidden = false;
    celularTemTrava().then(function (pode) {
      if (!trancado() || trava()) { return; }
      if (pode) { monta('Proteja este cofre', 'A partir de agora, o app só abre com a digital ou o PIN deste celular.', 'Ativar a trava', criarTrava); }
      else { monta('Celular sem bloqueio de tela', 'Ative digital, PIN ou padrão nas configurações do Android e abra o app de novo.', 'Entrar sem trava desta vez', entrar); }
    });
  }
  function esquecer() {
    if (!window.confirm('Desconectar este celular? Para voltar, você vai precisar do link de acesso.')) { return; }
    desconectar();
  }
  function desconectar() {
    [GUARDA_ACESSO, GUARDA_DADOS, GUARDA_TRAVA].forEach(function (k) { localStorage.removeItem(k); });
    est.conversa = []; est.erro = ''; est.avisoTrava = ''; est.aberto = false; est.chat = false; atualizar();
  }

  // ---------- montagem ----------
  var TELAS = { inicio: telaInicio, contas: telaContas, previsao: telaPrevisao, metas: telaMetas, dre: telaDre };
  function aba() { var h = location.hash.slice(1); return TELAS[h] ? h : 'inicio'; }
  function desenhar() {
    var a = aba(), t = $('tela');
    document.body.classList.toggle('trancado', trancado());
    desenharChat();
    if (trancado()) { t.replaceChildren(); $('estado').replaceChildren(); telaTrava(); return; }
    $('trava').hidden = true; $('trava').replaceChildren();
    estado();
    document.querySelectorAll('.abas a').forEach(function (x) { if (x.getAttribute('href') === '#' + a) { x.setAttribute('aria-current', 'page'); } else { x.removeAttribute('aria-current'); } });
    if (!est.db) {
      t.replaceChildren(el('p', { classe: 'nota' }, est.carregando ? 'Buscando a planilha…' : 'Ainda não consegui ler a planilha. ' + (est.erro ? est.erro + '.' : '')));
      if (!est.carregando) { t.appendChild(el('p', {}, el('button', { classe: 'ver', aoTocar: abrirAjustes }, 'Conferir a conexão'))); }
      return;
    }
    est.hoje = hojeLocal();
    var f = document.createDocumentFragment(); junta(f, TELAS[a]()); t.replaceChildren(f);
  }
  function abrirAjustes() {
    $('acesso-situacao').textContent = !acesso() ? 'Mostrando dados fictícios. Cole o link de acesso para ver a planilha de vocês.' : 'Este celular está ligado à planilha.';
    $('acesso-sair').hidden = !acesso(); $('acesso-codigo').value = ''; $('acesso-erro').textContent = ''; $('acesso').showModal();
  }
  function conectar(a) { localStorage.setItem(GUARDA_ACESSO, JSON.stringify(a)); localStorage.removeItem(GUARDA_DADOS); est.db = null; est.conversa = []; est.erro = ''; if (trancado()) { desenhar(); return Promise.resolve(); } return atualizar(); }
  function instalar() { if (convite) { convite.prompt(); convite = null; desenhar(); } }

  $('atualizar').addEventListener('click', atualizar);
  $('ajustes').addEventListener('click', abrirAjustes);
  $('acesso-fechar').addEventListener('click', function () { $('acesso').close(); });
  $('acesso-ok').addEventListener('click', function () {
    var a = lerAcesso($('acesso-codigo').value);
    if (!a) { $('acesso-erro').textContent = 'Esse link não está completo. Copie ele inteiro, do https até o final.'; return; }
    $('acesso').close(); conectar(a); desenhar();
  });
  $('acesso-sair').addEventListener('click', function () {
    $('acesso').close(); desconectar();
  });
  window.addEventListener('hashchange', function () { if (!entrarPorLink()) { desenhar(); window.scrollTo(0, 0); } });
  // só a largura importa: abrir o teclado muda a altura e não pode redesenhar a conversa
  var largura = window.innerWidth;
  window.addEventListener('resize', function () { if (!trancado() && largura !== window.innerWidth) { largura = window.innerWidth; desenhar(); } });
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); convite = e; desenhar(); });
  window.addEventListener('appinstalled', function () { convite = null; desenhar(); });
  function seVelho() { if (document.visibilityState === 'visible' && (hojeLocal() !== est.hoje || Date.now() - est.quando > INTERVALO)) { atualizar(); } }
  // saiu do app: cobre a tela na hora; voltou depois de 2 minutos: pede a digital de novo
  document.addEventListener('visibilitychange', function () {
    if (est.autenticando || !acesso()) { seVelho(); return; }
    if (document.visibilityState === 'hidden') { if (est.aberto) { est.saiuEm = Date.now(); document.body.classList.add('coberto'); } return; }
    if (est.aberto && est.saiuEm && Date.now() - est.saiuEm > TRAVAR_APOS) { est.aberto = false; est.db = null; if ($('acesso').open) { $('acesso').close(); } desenhar(); }
    est.saiuEm = 0; document.body.classList.remove('coberto');
    if (trancado()) { if (trava()) { abrirTrava(); } return; }
    seVelho();
  });
  $('guardiao').appendChild(rosto('bom'));
  $('marca').prepend(MASCARA.marca());
  $('guardiao').addEventListener('click', function () { if (est.chat) { fecharChat(); } else { abrirChat(); } });
  window.addEventListener('popstate', function () { if (est.chat) { est.chat = false; desenharChat(); } });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && est.chat) { fecharChat(); } });
  setInterval(seVelho, 60000);

  /* Link de convite: guarda o código neste celular e tira ele do endereço. */
  function entrarPorLink() {
    if (location.hash.indexOf('#acesso=') !== 0) { return false; }
    var a = lerAcesso(location.hash);
    history.replaceState(null, '', location.pathname);
    if (a) { conectar(a); desenhar(); }
    return !!a;
  }
  if (!entrarPorLink()) {
    if (!trancado()) { abrirGuardado(); }
    desenhar();
    if (trancado() && trava()) { abrirTrava(); }
  }
  if ('serviceWorker' in navigator && location.hostname !== 'localhost') { navigator.serviceWorker.register('sw.js'); }
})();
