/* Telas do Lariel Finance. Aqui só se desenha: toda conta vem de core.js. */
(function () {
  'use strict';
  var U = LF.util, grana = U.grana;
  var GUARDA_ACESSO = 'lariel.acesso', GUARDA_DADOS = 'lariel.dados', GUARDA_TRAVA = 'lariel.trava';
  var INTERVALO = 5 * 60 * 1000;
  var TRAVAR_APOS = 2 * 60 * 1000; // tempo fora do app até pedir a digital de novo
  var LUZ = { ruim: '#ff6b61', atencao: '#f0b541' };
  var SUGESTOES = ['Dá para pagar as contas deste mês?', 'Quanto podemos gastar esta semana?', 'Como ficam os próximos 3 meses?', 'Quanto devemos no total?', 'Como estão as metas?', 'Onde estamos gastando mais?', 'Quais contas vencem este mês?', 'Posso pedir um lanche de 40 reais?', 'Quanto ainda vamos receber?'];

  var est = { db: null, hoje: '', origem: 'demo', quando: 0, erro: '', carregando: false, filtro: 'pagar', mes: '', conversa: [], pensando: false, aberto: false, autenticando: false, saiuEm: 0, avisoTrava: '', chat: false, alcance: 'tudo', plano: '' };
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

  // ---------- movimento ----------
  /*
   * Regra: o valor final já está na tela antes de qualquer animação. Se o celular não suportar
   * o efeito, ou a pessoa pedir menos movimento no Android, nada some e nada fica errado.
   */
  function parado() { return document.visibilityState !== 'visible' || matchMedia('(prefers-reduced-motion: reduce)').matches; }
  /*
   * Troca o conteúdo com a transição nativa do navegador (View Transitions).
   * lado: 1 avança, -1 volta, 0 sem direção. tipo: 'tela' ou 'filtro' (título e seletor ficam parados).
   */
  function transicao(troca, lado, tipo) {
    var raiz = document.documentElement;
    raiz.style.setProperty('--lado', lado || 0); raiz.dataset.vt = tipo || 'tela';
    if (!document.startViewTransition || parado()) { troca(); return Promise.resolve(); }
    var v = document.startViewTransition(troca);
    v.ready.catch(function () {});
    return v.finished.catch(function () {});
  }
  /* Número que sobe até o valor. */
  function vivo(c, curto) { var e = num(c, curto); e.dataset.conta = c; e.dataset.curto = curto ? '1' : ''; return e; }
  function contar(e) {
    var fim = +e.dataset.conta, curto = !!e.dataset.curto, t0 = 0, acabou = false;
    function conclui() { acabou = true; e.textContent = grana(fim, curto); }
    function passo(t) {
      if (acabou) { return; }
      t0 = t0 || t;
      var k = Math.min(1, (t - t0) / 750);
      if (k === 1) { conclui(); return; }
      e.textContent = grana(Math.round(fim * (1 - Math.pow(1 - k, 4))), curto); requestAnimationFrame(passo);
    }
    requestAnimationFrame(passo); setTimeout(conclui, 1500);
  }
  /* Gráficos e números só começam quando aparecem na tela. */
  var olheiro = 'IntersectionObserver' in window ? new IntersectionObserver(function (vs) {
    vs.forEach(function (v) {
      if (!v.isIntersecting) { return; }
      olheiro.unobserve(v.target); v.target.classList.add('viva');
      if (v.target.dataset.conta) { contar(v.target); }
    });
  }, { threshold: 0.2 }) : null;
  function animar(raiz) {
    if (!olheiro || parado()) { return; }
    olheiro.disconnect();
    raiz.querySelectorAll('.nasce, [data-conta]').forEach(function (e) { e.classList.add('espera'); olheiro.observe(e); });
  }

  // ---------- folhas (janelas que sobem da base) ----------
  function abrirModal(d) {
    if (d.open) { return; }
    d.style.translate = ''; history.pushState({ folha: true }, ''); d.showModal();
  }
  function abrirFolha(titulo, corpo) {
    $('folha-titulo').textContent = titulo; $('folha-corpo').replaceChildren(); junta($('folha-corpo'), corpo); $('folha-corpo').scrollTop = 0;
    abrirModal($('folha')); animar($('folha'));
  }
  function fecharFolhas() { document.querySelectorAll('dialog[open]').forEach(function (d) { d.close(); }); }
  function prepararFolha(d) {
    var pega = d.querySelector('.pega'), y0 = null, dy = 0, quando = 0;
    d.querySelector('.fechar').addEventListener('click', function () { d.close(); });
    d.addEventListener('click', function (e) { 
      var r = d.getBoundingClientRect();
      if (e.target === d && (e.clientY < r.top || e.clientX < r.left || e.clientX > r.right)) { d.close(); }
    });
    // o "voltar" do Android fecha a folha; fechar de outro jeito desfaz o passo no histórico
    d.addEventListener('close', function () {
      if (history.state && history.state.folha) { history.back(); }
      if (d.id === 'folha') { setTimeout(function () { if (!d.open) { $('folha-corpo').replaceChildren(); } }, 450); }
    });
    pega.addEventListener('pointerdown', function (e) {
      if (e.target.closest('button')) { return; }
      y0 = e.clientY; dy = 0; quando = e.timeStamp; pega.setPointerCapture(e.pointerId); d.classList.add('arrastando');
    });
    pega.addEventListener('pointermove', function (e) { if (y0 !== null) { dy = Math.max(0, e.clientY - y0); d.style.translate = '0 ' + dy + 'px'; } });
    function solta(e) {
      if (y0 === null) { return; }
      var rapido = dy > 24 && dy / Math.max(1, e.timeStamp - quando) > 0.5;
      y0 = null; d.classList.remove('arrastando');
      d.style.translate = '';
      if (e.type === 'pointerup' && (dy > 110 || rapido)) { d.close(); }
    }
    pega.addEventListener('pointerup', solta); pega.addEventListener('pointercancel', solta);
  }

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
  var METAS_DESDE = '2027-01'; // as metas de gasto da família valem a partir deste mês
  function usar(bruto, origem, quando) {
    est.hoje = hojeLocal(); est.bruto = JSON.stringify(bruto); est.db = LF.preparar(bruto); est.db.demo = !!bruto.demo; if (!bruto.demo && !est.db.config.metasDesde) { est.db.config.metasDesde = METAS_DESDE; } est.origem = origem; est.quando = quando || Date.now();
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
    var semDados = !est.db, mesmo = false;
    est.carregando = true; est.erro = ''; estado();
    return chamar({ acao: 'dados' }).then(function (r) {
      if (!r.ok) { throw new Error(r.erro); }
      if (!acesso()) { return; }
      var agora = Date.now();
      mesmo = !!est.db && est.hoje === hojeLocal() && est.bruto === JSON.stringify(r.dados);
      if (mesmo) { est.origem = 'planilha'; est.quando = agora; } else { usar(r.dados, 'planilha', agora); }
      try { localStorage.setItem(GUARDA_DADOS, JSON.stringify({ quando: agora, dados: r.dados })); } catch (e) { /* sem espaço: segue sem cópia */ }
    }).catch(function (e) {
      est.erro = e.message === 'acesso_negado' ? 'Link de acesso cancelado' : navigator.onLine ? 'A planilha não respondeu' : 'Sem internet';
      if (e.message === 'acesso_negado') { localStorage.removeItem(GUARDA_DADOS); est.db = null; }
    }).then(function () { est.carregando = false; if (mesmo && !trancado()) { estado(); } else { desenhar(semDados && est.db ? 'sobe' : ''); } });
  }
  function estado() {
    var c = $('estado'), hora = new Date(est.quando), txt = U.p2(hora.getHours()) + ':' + U.p2(hora.getMinutes());
    if (est.quando && hojeLocal() !== hora.getFullYear() + '-' + U.p2(hora.getMonth() + 1) + '-' + U.p2(hora.getDate())) { txt = U.p2(hora.getDate()) + '/' + U.p2(hora.getMonth() + 1) + ' ' + txt; }
    c.replaceChildren();
    if (est.db && est.db.demo) { junta(c, el('span', { classe: 'ficticio' }, 'Dados fictícios')); }
    if (est.carregando) { junta(c, [c.firstChild && el('br'), 'Atualizando…']); }
    else if (est.erro) { junta(c, [c.firstChild && el('br'), est.erro + (est.db ? '. Dados de ' + txt : '')]); }
    else if (est.origem !== 'demo') { junta(c, [c.firstChild && el('br'), est.db && est.db.config.ate ? 'Extratos até ' + U.br(est.db.config.ate) : 'Atualizado ' + txt]); }
    $('atualizar').classList.toggle('girando', est.carregando);
  }

  /* Guarda a conta pronta enquanto os dados e o dia forem os mesmos: trocar de aba fica imediato. */
  var pronto = { db: null, hoje: '', contas: {} };
  function calc(nome, extra) {
    if (pronto.db !== est.db || pronto.hoje !== est.hoje) { pronto = { db: est.db, hoje: est.hoje, contas: {} }; }
    var k = nome + '|' + (extra || '');
    if (!pronto.contas[k]) { pronto.contas[k] = nome === 'dre' ? LF.dre(est.db, extra, est.hoje, extra >= U.mesDe(est.hoje) ? calc('diaADia') : null) : LF[nome](est.db, est.hoje, extra); }
    return pronto.contas[k];
  }

  // ---------- início ----------
  var FALTA = 'Para isso faltam as contas fixas, como aluguel e parcelas, e o que vocês vão receber.';
  function telaInicio() {
    var db = est.db, h = est.hoje, m = calc('mesAtual'), s = calc('semana'), rec = calc('recados'), mes = U.nomeMes(m.mes), fim = U.br(m.fim);
    var feito = calc('dre', m.mes).realizado, pv = calc('previsao', 3), dv = calc('dividas'), falta = s.falta > 0, ritmo = calc('diaADia').porDia;
    var cabe = m.aPagar === 0 ? 'Tudo pago até ' + fim + '.' : m.cobre ? 'Cabe no saldo.' : m.noFim >= 0 ? 'Aperta em ' + U.br(m.negativoEm) + ': o saldo fica negativo.' : 'Não cabe: faltam ' + grana(-m.noFim, true) + '.';
    var pode = LF.temPrevisao(db), ate = db.config.ate && db.config.ate < h ? db.config.ate : h;
    var cheias = LF.saldoHoje(db, h).contas.filter(function (c) { return c.saldo; });
    var logo = LF.soma(LF.emAberto(db, h, U.mais(m.fim, 10)), function (i) { return !i.entrada && i.data > m.fim; });
    if (!pode && m.aPagar === 0) { cabe = 'Nenhuma conta cadastrada ainda.'; }
    var prox = LF.agruparFaturas(LF.emAberto(db, h, U.mais(h, 30)).filter(function (i) { return !i.entrada; })).slice(0, 4);
    return [
      convite && el('div', { classe: 'instalar' }, el('span', {}, 'Deixe o app na tela inicial do celular.'), el('button', { classe: 'botao', aoTocar: instalar }, 'Instalar')),
      !pode ? el('section', { classe: 'placa heroi' },
        el('p', { classe: 'titulo' }, 'Nas contas hoje'),
        el('p', { classe: 'valor ' + (m.saldo < 0 ? 'menos' : 'mais'), 'data-conta': m.saldo, 'data-curto': '1' }, grana(m.saldo, true)),
        el('p', { classe: 'nota' }, 'Pelo extrato até ' + U.br(ate) + '. O app ainda não diz quanto dá para gastar. ' + FALTA)) :
      el('section', { classe: 'placa heroi' },
        el('p', { classe: 'titulo' }, falta ? 'Vai faltar até ' + U.br(s.aperto.data) : 'Dá para gastar por dia'),
        el('p', { classe: 'valor ' + (falta || !s.porDia ? 'menos' : 'mais'), 'data-conta': falta ? -s.falta : s.porDia, 'data-curto': '1' }, grana(falta ? -s.falta : s.porDia, true)),
        el('p', { classe: 'nota' }, falta ? 'É o que falta para pagar as contas até lá, mesmo sem nenhum gasto do dia a dia.'
          : 'De hoje até ' + U.br(s.limite) + ', com todas as contas pagas' + (!db.config.reserva ? '.' : s.semReserva ? '. A reserva de ' + grana(db.config.reserva, true) + ' não cabe nesse período.' : ' e a reserva de ' + grana(db.config.reserva, true) + ' guardada.')),
        ritmo ? el('p', { classe: 'nota' }, 'Em ' + mes + ' vocês estão gastando ', el('b', {}, grana(ritmo, true)), ' por dia.') : null),
      pode && blocoMes(pv.meses[0]),
      el('div', { classe: 'cartoes' },
        cartao('#dre', maiuscula(mes) + ' até hoje', vivo(feito.saldoMes, true), saldoEmPalavra(feito.saldoMes), 'Entraram ' + grana(feito.receitas, true) + ', saíram ' + grana(feito.despesas + feito.dividas, true) + '.'),
        cartao('#contas', 'Falta pagar em ' + mes, vivo(-m.aPagar, true), null, cabe),
        pode && el('a', { classe: 'cartao largo', href: '#previsao', aoTocar: focar }, el('span', { classe: 'titulo' }, 'Próximos 3 meses'), faisca(pv),
          el('span', { classe: 'tres' }, pv.meses.map(function (x) { return el('span', {}, maiuscula(U.nomeMes(x.mes)), el('b', {}, num(x.resultado, true)), el('small', {}, saldoEmPalavra(x.resultado))); }))),
        dv.total ? el('a', { classe: 'cartao largo deitado', href: '#metas', aoTocar: function () { est.plano = 'dividas'; } },
          el('span', {}, el('span', { classe: 'titulo' }, 'Dívidas'), el('small', {}, dv.porMes ? 'Parcelas de ' + grana(dv.porMes, true) + ' por mês' + (dv.parte ? ', ' + pct(dv.parte) + ' do que entra' : '') + '.' : 'Nenhuma parcela por mês.')), el('b', {}, num(-dv.total, true))) : null),
      cheias.length > 1 || !pode ? el('section', {}, el('h2', {}, 'Saldo por conta'), cheias.map(function (c) { return linha(c.conta, num(c.saldo)); }), el('div', { classe: 'linha total' }, el('span', {}, 'Total'), num(m.saldo))) : null,
      el('section', { classe: 'avisos' }, rosto(rec[0].tom), el('div', { classe: 'placa' }, el('ul', {}, rec.slice(0, 3).map(function (r) { return el('li', { classe: r.tom }, r.texto); })))),
      pode && el('section', {}, el('h2', {}, 'Até ' + fim),
        linha('Nas contas hoje', num(m.saldo)), linha('Ainda entra', num(m.aReceber)), linha('Contas a pagar', num(-m.aPagar)), linha('Dia a dia (estimado)', num(-pv.atual.diaADia)),
        el('div', { classe: 'linha total' }, el('span', {}, 'Fica em ' + fim), num(pv.atual.saldoFim)),
        logo ? el('p', { classe: 'nota' }, 'Não é sobra: de ' + U.br(U.mais(m.fim, 1)) + ' a ' + U.br(U.mais(m.fim, 10)) + ' vencem ' + grana(logo, true) + ' em contas.') : null),
      prox.length ? el('section', {}, el('h2', {}, 'Próximas contas'), prox.map(itemConta), el('a', { classe: 'ver', href: '#contas' }, 'Ver todas as contas')) : null
    ];
  }
  function pct(x) { return Math.round(x * 100) + '%'; }
  function maiuscula(t) { return t.charAt(0).toUpperCase() + t.slice(1); }
  function saldoEmPalavra(v) { return v > 0 ? 'Superávit' : v < 0 ? 'Déficit' : 'Empatado'; }
  function cartao(para, titulo, valor, palavra, nota) {
    return el('a', { classe: 'cartao', href: para, aoTocar: focar }, el('span', { classe: 'titulo' }, titulo), el('b', {}, valor), palavra && el('span', { classe: 'palavra' }, palavra), el('small', {}, nota));
  }
  function linha(nome, valor) { return el('div', { classe: 'linha' }, el('span', {}, nome), valor); }
  /* O card tocado se transforma na tela que ele abre. */
  var foco = null;
  function focar() { foco = this; }
  /* Linha que abre uma folha com os detalhes. */
  function toque(abre, nome, apoio, valor) {
    return el('button', { classe: 'linha toque', 'aria-haspopup': 'dialog', aoTocar: abre }, el('span', { classe: 'item' }, nome, el('small', {}, apoio)), valor);
  }
  function itemConta(i) {
    return toque(function () { folhaConta(i); }, i.descricao, i.conferir ? 'Venceu ' + U.br(i.data) + ', falta conferir no extrato' : i.atrasado ? el('span', { classe: 'vencida' }, 'Venceu ' + U.br(i.data)) : diaPorExtenso(i.data), num(-i.valor));
  }
  function dado(nome, valor) { return el('div', {}, el('dt', {}, nome), el('dd', {}, valor)); }
  function folhaConta(i, paga) {
    var sinal = i.entrada ? 1 : -1;
    abrirFolha(i.descricao, [
      el('p', { classe: 'valor-folha' }, num(sinal * i.valor)),
      el('dl', { classe: 'dados' },
        dado(i.entrada ? 'Cai em' : paga ? 'Paga em' : 'Vence em', diaPorExtenso(i.data)),
        i.conferir && dado('Situação', 'A conferir no próximo extrato'), !!i.juros && dado('Juros na parcela', num(-i.juros)),
        i.atrasado && !i.conferir && dado('Situação', el('span', { classe: 'vencida' }, i.entrada ? 'Ainda não caiu' : 'Vencida')),
        i.previsto && dado('Situação', 'Prevista, ainda não lançada'),
        !i.itens && dado('Categoria', i.categoria), !i.itens && dado('De quem', i.pessoa), i.parcela && dado('Parcela', i.parcela), i.conta && dado('Conta', i.conta)),
      i.itens && [el('h3', {}, i.itens.length === 1 ? '1 compra' : i.itens.length + ' compras'), barras(i.itens.slice().sort(function (a, b) { return b.valor - a.valor; }).map(function (x) {
        return { nome: x.descricao + (x.parcela ? ' ' + x.parcela : ''), apoio: x.categoria + (x.pessoa !== 'Casa' ? ', ' + x.pessoa : ''), valor: x.valor };
      }))]
    ]);
  }
  /* Lista com barrinha proporcional ao maior valor. */
  function barras(itens, curto) {
    var maior = Math.max.apply(null, itens.map(function (x) { return x.valor; }).concat(1));
    return el('ul', { classe: 'barras nasce' }, itens.map(function (x, n) {
      var b = el('i', { 'aria-hidden': 'true', classe: x.tipo === 'receita' ? 'entra' : '' });
      b.style.width = Math.max(1, x.valor / maior * 100) + '%'; b.style.setProperty('--i', Math.min(n, 12));
      return el('li', {}, el('span', { classe: 'item' }, x.nome, x.apoio && el('small', {}, x.apoio)), num(x.tipo === 'receita' ? x.valor : -x.valor, curto), b);
    }));
  }
  function folhaGastos(titulo, nomes, mes) {
    var ls = est.db.lancamentos.filter(function (l) { return (LF.gasto(l.tipo) || l.tipo === 'divida') && U.mesDe(l.data) === mes && l.data <= est.hoje && nomes.indexOf(l.categoria) >= 0; })
      .sort(function (a, b) { return b.valor - a.valor; });
    abrirFolha(titulo, [
      el('p', { classe: 'valor-folha' }, num(-LF.soma(ls, function () { return true; }))),
      el('p', { classe: 'nota' }, maiuscula(U.nomeMes(mes)) + (mes === U.mesDe(est.hoje) ? ' até hoje, ' : ', ') + (ls.length === 1 ? '1 gasto' : ls.length + ' gastos') + ', do maior para o menor.'),
      ls.length ? barras(ls.map(function (l) {
        return { nome: l.descricao + (l.parcela ? ' ' + l.parcela : ''), apoio: U.br(l.data) + (nomes.length > 1 ? ', ' + l.categoria : '') + (l.pessoa !== 'Casa' ? ', ' + l.pessoa : ''), valor: l.valor };
      })) : null]);
  }

  // ---------- gráficos ----------
  var serie = 0;
  function degrade(id, tom) {
    var g = svg('linearGradient', { id: id, x1: 0, y1: 0, x2: 0, y2: 1 });
    g.appendChild(svg('stop', { offset: '0', 'stop-color': tom, 'stop-opacity': '.38' })); g.appendChild(svg('stop', { offset: '1', 'stop-color': tom, 'stop-opacity': '.02' }));
    return g;
  }
  /* Curva pequena do saldo, só para dar a ideia da direção. Os números ficam logo abaixo. */
  function faisca(pr) {
    var L = 300, A = 46, v = pr.dias.map(function (d) { return d.saldo; }), mx = Math.max.apply(null, v.concat(1)), mn = Math.min.apply(null, v.concat(0)), id = 'f' + (++serie);
    function Y(x) { return 3 + (A - 6) * (mx - x) / (mx - mn); }
    var d = 'M0 ' + Y(v[0]); v.forEach(function (x, i) { if (i) { d += 'H' + L * i / (v.length - 1) + 'V' + Y(x); } });
    var s = svg('svg', { viewBox: '0 0 ' + L + ' ' + A, preserveAspectRatio: 'none', 'aria-hidden': 'true' });
    // verde acima de zero, vermelho abaixo
    ['l', 'a'].forEach(function (k) {
      var g = svg('linearGradient', { id: id + k, gradientUnits: 'userSpaceOnUse', x1: 0, y1: 0, x2: 0, y2: A });
      [[0, '#35c274', 0.38], [Y(0) / A, '#35c274', 0.03], [Y(0) / A, '#ff6b61', 0.03], [1, '#ff6b61', 0.38]].forEach(function (p) { g.appendChild(svg('stop', { offset: p[0], 'stop-color': p[1], 'stop-opacity': k === 'l' ? 1 : p[2] })); });
      s.appendChild(g);
    });
    s.appendChild(svg('path', { d: d + 'V' + Y(0) + 'H0Z', fill: 'url(#' + id + 'a)', 'class': 'area' }));
    s.appendChild(svg('path', { d: d, 'class': 'curva', stroke: 'url(#' + id + 'l)', 'vector-effect': 'non-scaling-stroke' }));
    if (mn < 0) { s.appendChild(svg('line', { x1: 0, x2: L, y1: Y(0), y2: Y(0), 'class': 'zero', 'vector-effect': 'non-scaling-stroke' })); }
    return el('span', { classe: 'faisca grafico nasce' }, s);
  }
  /* Parte de um todo em anel. fatias: [{parte, cor}], com um respiro entre elas. */
  function anel(fatias, meio, tamanho) {
    var r = 50 - 11 / 2, volta = 2 * Math.PI * r, s = svg('svg', { viewBox: '0 0 100 100', 'aria-hidden': 'true' }), soma = 0, vao = fatias.length > 1 ? 1.8 : 0;
    s.appendChild(svg('circle', { cx: 50, cy: 50, r: r, 'class': 'fundo' }));
    fatias.forEach(function (f, i) {
      var c = svg('circle', { cx: 50, cy: 50, r: r, stroke: f.cor, 'class': 'fatia', 'stroke-dasharray': Math.max(0.6, f.parte * volta - vao) + ' ' + volta, transform: 'rotate(' + (soma * 360 - 90) + ' 50 50)' });
      c.style.setProperty('--i', i); s.appendChild(c); soma += f.parte;
    });
    return el('div', { classe: 'anel nasce ' + tamanho }, s, el('div', { classe: 'meio' }, meio));
  }
  // cor fixa por grupo, na ordem do plano de contas (conferidas para daltonismo e contraste)
  var CORES = ['#1fa562', '#8b76e0', '#c98a1f', '#c2639b'], OUTROS = '#93a89b';
  function paraOndeFoi(d, mes) {
    function nomes(g) { return g.categorias.map(function (c) { return c.nome; }); }
    var gs = d.grupos.filter(function (g) { return g.tipo === 'custo' || g.tipo === 'despesa'; }).map(function (g, i) { return { nome: g.nome, valor: g.realizado, cor: CORES[i] || OUTROS, cats: nomes(g) }; });
    var div = { nome: 'Dívidas e juros', valor: 0, cor: OUTROS, cats: [] };
    d.grupos.forEach(function (g) { if (g.tipo === 'divida' || g.tipo === 'financeira') { div.valor += g.realizado; div.cats = div.cats.concat(nomes(g)); } });
    gs = gs.concat(div).filter(function (g) { return g.valor > 0; });
    var total = gs.reduce(function (t, g) { return t + g.valor; }, 0);
    if (!total) { return null; }
    return el('section', {}, el('h2', {}, 'Para onde foi o dinheiro'), el('div', { classe: 'rosca' },
      anel(gs.map(function (g) { return { parte: g.valor / total, cor: g.cor }; }), [el('small', {}, 'Saíram'), el('b', { classe: 'num' }, grana(total, true))], 'grande'),
      el('div', { classe: 'legenda' }, gs.map(function (g) {
        var cor = el('i', { 'aria-hidden': 'true' }); cor.style.background = g.cor;
        return el('button', { 'aria-haspopup': 'dialog', aoTocar: function () { folhaGastos(g.nome, g.cats, mes); } }, cor, el('span', { classe: 'item' }, g.nome, el('small', { classe: 'num' }, grana(g.valor, true))), el('b', { classe: 'num' }, Math.round(g.valor / total * 100) + '%'));
      }))));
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
      var curto = dias.length < 46;
      if (i && (curto ? i % 10 : d.data.slice(8) !== '01' || X(i) - X(0) < 34)) { return; }
      s.appendChild(svg('text', { x: X(i), y: A - 5, 'text-anchor': curto && i === dias.length - 1 ? 'end' : 'start' }, !i ? 'hoje' : curto ? U.br(d.data) : U.nomeMes(d.data).slice(0, 3)));
    });
    var d = 'M' + X(0) + ' ' + Y(dias[0].saldo);
    for (var i = 1; i < dias.length; i++) { d += 'H' + X(i) + 'V' + Y(dias[i].saldo); }
    var id = 'g' + (++serie), fundo = d + 'V' + Y(0) + 'H' + X(0) + 'Z', faixas = [['c', '#35c274', 0, Y(0)]];
    if (menor < 0) { faixas.push(['n', '#ff6b61', Y(0), A]); } // abaixo de zero a curva fica vermelha
    faixas.forEach(function (x) {
      var corte = svg('clipPath', { id: id + x[0] }), g = svg('g', { 'clip-path': 'url(#' + id + x[0] + ')' });
      corte.appendChild(svg('rect', { x: 0, y: x[2], width: L, height: Math.max(0, x[3] - x[2]) + (x[0] === 'c' && menor >= 0 ? 2 : 0) }));
      s.appendChild(corte); s.appendChild(degrade(id + x[0] + 'd', x[1]));
      g.appendChild(svg('path', { d: fundo, fill: 'url(#' + id + x[0] + 'd)', 'class': 'area' }));
      g.appendChild(svg('path', { d: d, 'class': 'curva', stroke: x[1], pathLength: 1 }));
      s.appendChild(g);
    });
    var k = dias.map(function (x) { return x.data; }).indexOf(pr.menor.data);
    s.appendChild(svg('circle', { cx: X(k), cy: Y(pr.menor.saldo), r: 5, 'class': 'ponto' + (pr.menor.saldo < 0 ? ' negativo' : '') }));
    var lado = X(k) > L * 0.6 ? 'end' : 'start';
    var yRot = Y(pr.menor.saldo) - 10;
    s.appendChild(svg('text', { x: X(k) + (lado === 'end' ? 4 : -4), y: yRot, 'text-anchor': lado, 'class': 'rotulo' }, 'Menor: ' + grana(pr.menor.saldo, true)));
    var mira = svg('line', { y1: topo, y2: base, 'class': 'mira' }), alvo = svg('circle', { r: 5.5, 'class': 'ponto segue' }); s.appendChild(mira); s.appendChild(alvo);
    var dica = el('div', { classe: 'dica' }), sel = 0;
    var cx = el('div', { classe: 'grafico nasce', tabindex: '0', role: 'img', 'aria-label': 'Saldo previsto até ' + U.br(dias[dias.length - 1].data) + '. O menor é ' + grana(pr.menor.saldo) + ' em ' + U.br(pr.menor.data) + '. Os números vêm logo abaixo.' }, s, dica);
    function mostra(i) {
      sel = Math.max(0, Math.min(dias.length - 1, i));
      var x = dias[sel]; mira.setAttribute('x1', X(sel)); mira.setAttribute('x2', X(sel));
      alvo.setAttribute('cx', X(sel)); alvo.setAttribute('cy', Y(x.saldo)); alvo.classList.toggle('negativo', x.saldo < 0);
      dica.replaceChildren(el('b', {}, num(x.saldo)), U.br(x.data) + (x.movimento ? ' (' + (x.movimento > 0 ? '+' : '') + grana(x.movimento, true) + ')' : ''));
      var r = cx.clientWidth / L, px = X(sel) * r;
      cx.classList.add('ativo');
      dica.style.left = Math.max(0, Math.min(cx.clientWidth - dica.offsetWidth, px - dica.offsetWidth / 2)) + 'px';
    }
    function passa(ev) { var b = cx.getBoundingClientRect(), x = (ev.clientX - b.left) / b.width * L; mostra(Math.round((x - e) / (L - e - dir) * (dias.length - 1))); }
    cx.addEventListener('pointermove', passa); cx.addEventListener('pointerdown', passa);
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

  /* Botões lado a lado com a marca que desliza até a opção escolhida. */
  function seletor(chaves, nomes, atual, escolhe) {
    var p = chaves.indexOf(atual), marca = el('i', { classe: 'pilula', 'aria-hidden': 'true' });
    marca.style.width = 100 / chaves.length + '%'; marca.style.translate = p * 100 + '% 0';
    return el('div', { classe: 'seletor' }, marca, chaves.map(function (k, i) {
      return el('button', { 'aria-pressed': String(k === atual), aoTocar: function () {
        if (k === atual) { return; }
        escolhe(k);
        transicao(function () { desenhar('lado'); var b = $('tela').querySelectorAll('.seletor button')[i]; if (b) { b.focus({ preventScroll: true }); } }, i > p ? 1 : -1, 'filtro');
      } }, nomes[i]);
    }));
  }

  /* Tabela de meses lado a lado. linhas: [nome, função que dá o valor, forte]. */
  function matriz(nome, cols, linhas, nota) {
    function celula(v) { return el('td', { classe: cor(Math.round(v / 100)) }, grana(v, true).replace('R$\u00a0', '')); }
    return el('section', {}, el('h2', {}, nome), el('table', { classe: 'matriz' },
      el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, 'Em reais'), cols.map(function (c) { return el('th', { scope: 'col' }, U.nomeMes(c.mes).slice(0, 3)); }))),
      el('tbody', {}, linhas.map(function (l) { return l && el('tr', { classe: l[2] ? 'forte' : null }, el('th', { scope: 'row' }, l[0]), cols.map(function (c) { return celula(l[1](c)); })); }))),
      nota && el('p', { classe: 'nota' }, nota));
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
      var apoio = i.itens ? i.itens.length + (i.itens.length === 1 ? ' compra' : ' compras')
        : [i.conferir ? 'A conferir. ' : i.atrasado ? el('span', { classe: 'vencida' }, f === 'receber' ? 'Ainda não caiu. ' : 'Vencida. ') : null, det];
      blocos.push(toque(function () { folhaConta(i, f === 'pagas'); }, i.descricao + (i.parcela ? ' ' + i.parcela : ''), apoio, num(sinal * i.valor)));
    });
    var OPCOES = ['pagar', 'pagas', 'receber'];
    return [el('h1', {}, 'Contas'),
      seletor(OPCOES, ['A pagar', 'Pagas', 'A receber'], f, function (k) { est.filtro = k; }),
      el('div', { classe: 'resumo alvo' }, el('span', {}, texto), el('strong', {}, vivo(f === 'receber' ? total : -total))),
      f !== 'pagas' && el('p', { classe: 'nota' }, 'A lista vai até o fim do mês que vem.'),
      blocos.length ? blocos : el('p', { classe: 'nota' }, 'Nada por aqui.')];
  }

  // ---------- previsões ----------
  /* O mês numa olhada: o que entra, o que já tem dono e quanto sobra por dia. */
  function blocoMes(x) {
    var livre = x.receitas - x.contas - x.guardado;
    return el('section', { classe: 'placa mesprev' },
      el('h2', {}, maiuscula(U.nomeMes(x.mes))),
      linha('Vai entrar', num(x.receitas, true)), linha('Contas e parcelas', num(-x.contas, true)), x.guardado ? linha('Guardar para as metas', num(-x.guardado, true)) : null,
      el('div', { classe: 'linha total' }, el('span', {}, livre >= 0 ? 'Sobra para o dia a dia' : 'Falta só para as contas'), num(livre, true)),
      livre > 0 ? el('p', { classe: 'nota' }, 'Dá ' + grana(Math.floor(livre / x.dias / 100) * 100, true) + ' por dia para comida, gasolina e o resto.') : null,
      x.naMeta ? linha('Metas de gasto', num(-x.naMeta, true)) : null,
      x.diaADia - x.naMeta > 0 ? linha(x.naMeta ? 'Outros gastos (estimado)' : 'Se mantiver o ritmo de antes', num(x.naMeta - x.diaADia, true)) : null,
      el('div', { classe: 'linha total' }, el('span', {}, x.resultado < 0 ? 'Vai faltar' : 'Vai sobrar'), num(x.resultado, true)),
      !x.naMeta ? el('p', { classe: 'nota' }, 'Ainda sem metas de gasto. Quando elas entrarem, esta conta usa as metas.') : null,
      el('p', { classe: 'nota' }, 'Na conta em ' + U.br(U.fimDoMes(x.mes)) + ': ' + grana(x.saldoFim, true) + '.'),
      x.menor.saldo < 0 && x.saldoFim >= 0 ? el('p', { classe: 'situacao ruim' }, 'Antes do fim do mês o saldo fica negativo. O pior dia é ' + U.br(x.menor.data) + ', com ' + grana(x.menor.saldo, true) + '.') : null,
      el('div', { classe: 'dois' },
        el('button', { classe: 'ver', 'aria-haspopup': 'dialog', aoTocar: function () { folhaItens(x); } }, 'Ver conta por conta'),
        el('button', { classe: 'ver', 'aria-haspopup': 'dialog', aoTocar: function () { folhaMes(x); } }, 'Ver por categoria')));
  }
  function folhaItens(x) {
    var t = LF.itensDoMes(est.db, x.mes, est.hoje), livre = LF.soma(t.entra) - LF.soma(t.sai);
    function lista(xs, tipo) {
      return xs.length ? barras(xs.map(function (i) { return { nome: i.descricao, apoio: i.vezes > 1 ? i.vezes + ' vezes no mês' : (tipo ? 'Cai em ' : 'Vence em ') + U.br(i.data), valor: i.valor, tipo: tipo }; })) : el('p', { classe: 'nota' }, 'Nada cadastrado.');
    }
    abrirFolha(maiuscula(U.nomeMes(x.mes)) + ', conta por conta', [
      el('p', { classe: 'valor-folha' }, num(livre, true)), el('p', { classe: 'nota' }, livre >= 0 ? 'É o que sobra para o dia a dia depois das contas.' : 'É o que falta só para as contas.'),
      el('h3', {}, 'Vai entrar'), lista(t.entra, 'receita'), el('div', { classe: 'linha total' }, el('span', {}, 'Total'), num(LF.soma(t.entra))),
      el('h3', {}, 'Contas e parcelas'), lista(t.sai), el('div', { classe: 'linha total' }, el('span', {}, 'Total'), num(-LF.soma(t.sai))),
      el('p', { classe: 'nota' }, 'Sem o dia a dia, que aparece em Ver por categoria.')]);
  }
  function folhaMes(x) {
    function lista(tipo) {
      return x.categorias.filter(function (c) { return tipo === 'sai' ? LF.gasto(c.tipo) || c.tipo === 'divida' : c.tipo === tipo; }).sort(function (a, b) { return b.valor - a.valor; })
        .map(function (c) { return { nome: c.nome, apoio: c.estimado ? (c.estimado === c.valor ? 'estimado' : 'parte estimada') : '', valor: c.valor, tipo: c.tipo }; });
    }
    abrirFolha(maiuscula(U.nomeMes(x.mes)) + ' por categoria', [el('p', { classe: 'valor-folha' }, num(x.resultado, true)), el('p', { classe: 'nota' }, saldoEmPalavra(x.resultado) + ' previsto para o mês.'),
      el('h3', {}, 'Entra'), barras(lista('receita'), true), el('h3', {}, 'Sai'), barras(lista('sai'), true),
      x.guardado ? [el('h3', {}, 'Guardar para as metas'), barras(lista('investimento'), true)] : null]);
  }
  function telaPrevisao() {
    var db = est.db, pv = calc('previsao', 3), a = pv.atual;
    if (!LF.temPrevisao(db)) {
      var tip = calc('diaADia').tipico, cs = Object.keys(tip).map(function (c) { return { nome: c, valor: tip[c], tipo: 'despesa' }; }).sort(function (x, y) { return y.valor - x.valor; });
      return [el('h1', {}, 'Previsão'), el('p', { classe: 'nota' }, 'O app ainda não mostra os próximos meses. ' + FALTA),
        cs.length ? el('section', {}, el('h2', {}, 'Um mês típico de vocês'), el('p', { classe: 'valor-folha' }, num(-LF.soma(cs), true)),
          el('p', { classe: 'nota' }, 'O valor do meio dos últimos meses fechados, por categoria. Não inclui parcelas de dívidas.'), barras(cs, true)) : null];
    }
    var trecho = pv;
    if (est.alcance === 'mes') {
      var d30 = pv.dias.slice(0, 31);
      trecho = { dias: d30, menor: d30.reduce(function (m, d) { return d.saldo < m.saldo ? d : m; }) };
    }
    return [el('h1', {}, 'Previsão'),
      seletor(['mes', 'tudo'], ['30 dias', '3 meses'], est.alcance, function (k) { est.alcance = k; }),
      el('section', { classe: 'alvo' }, grafico(trecho, db.config.reserva, 'Este saldo já desconta o dia a dia estimado.'), tabelaDias(trecho)),
      el('p', { classe: 'fecha' }, maiuscula(U.nomeMes(a.mes)) + ' deve fechar com ' + saldoEmPalavra(a.resultado).toLowerCase() + ' de ', num(a.resultado, true), ' e ', num(a.saldoFim, true), ' na conta.'),
      matriz('Fluxo de caixa', [a].concat(pv.meses), [
        ['Começa com', function (x) { return x.fluxo.inicio; }, true], ['Entra', function (x) { return x.fluxo.entra; }],
        [a].concat(pv.meses).some(function (x) { return x.fluxo.emprestado; }) && ['Emprestado', function (x) { return x.fluxo.emprestado; }],
        ['Contas', function (x) { return -x.fluxo.gastos; }], ['Dia a dia', function (x) { return -x.fluxo.diaADia; }],
        ['Dívidas', function (x) { return -x.fluxo.dividas; }], ['Metas', function (x) { return -x.fluxo.guardado; }], ['Termina com', function (x) { return x.fluxo.fim; }, true]],
        maiuscula(U.nomeMes(a.mes)) + ' conta de hoje em diante. A compra no cartão sai no dia da fatura.'),
      pv.meses.map(blocoMes),
      el('p', { classe: 'nota' }, pv.meses[0].naMeta ? 'O dia a dia usa as metas de gasto. Onde não há meta, vale o gasto típico de vocês. O resto vem das contas e receitas cadastradas.' : pv.janela ? 'O dia a dia segue o ritmo dos ' + pv.janela + ' dias de extrato. Com um mês inteiro, fica mais certo.' : pv.historico ? 'O dia a dia é o gasto típico de vocês em ' + (pv.historico === 1 ? 'um mês já fechado' : pv.historico + ' meses já fechados') + ', como mercado e gasolina. O resto vem das contas e receitas cadastradas.'
        : 'Ainda não há um mês fechado nem metas de gasto, então o dia a dia fica de fora.')];
  }

  // ---------- metas ----------
  function telaPlanos() {
    var atual = est.plano || 'gastos';
    return [el('h1', {}, 'Dívidas e metas'), seletor(['gastos', 'dividas', 'metas'], ['Gastos', 'Dívidas', 'Guardar'], atual, function (k) { est.plano = k; }), atual === 'gastos' ? blocoGastos() : atual === 'dividas' ? blocoDividas() : blocoMetas()];
  }
  function blocoDividas() {
    var dv = calc('dividas');
    if (!dv.lista.length) { return el('p', { classe: 'nota' }, 'Nenhuma dívida na planilha ainda.'); }
    function item(x) {
      var feitos = est.db.lancamentos.filter(function (l) { return l.divida === x.id && l.tipo === 'divida' && l.pago && l.pago <= est.hoje; }).reverse(), t = el('i');
      t.style.width = x.parte * 100 + '%';
      return el('div', { classe: 'divida' }, el('div', { classe: 'cima' }, el('h3', {}, x.nome), num(-x.saldo, true)),
        el('small', {}, [x.credor, x.pessoa !== 'Casa' && x.pessoa, x.taxa && 'juros de ' + String(Math.round(x.taxa * 10000) / 100).replace('.', ',') + '% ao mês'].filter(Boolean).join(', ')),
        x.parte ? el('div', { classe: 'trilho nasce', role: 'img', 'aria-label': pct(x.parte) + ' pago' }, t) : null,
        el('p', { classe: 'situacao ' + x.tom }, x.texto + (x.semJuros ? ' O total já inclui os juros.' : '')),
        x.grupo === 'negociar' || x.grupo === 'sem_data' ? el('button', { classe: 'ver', 'aria-haspopup': 'dialog', aoTocar: function () { folhaAcordo(x); } }, 'Simular uma parcela') : null,
        feitos.length ? el('button', { classe: 'ver', 'aria-haspopup': 'dialog', aoTocar: function () {
          abrirFolha(x.nome, [el('p', { classe: 'valor-folha' }, num(-x.saldo)), el('p', { classe: 'nota' }, 'É o que falta. Já foram pagos ' + grana(x.pago) + '.'), el('h3', {}, 'Últimos pagamentos'),
            el('ul', { classe: 'lista' }, feitos.slice(0, 24).map(function (l) { return el('li', {}, el('span', { classe: 'item' }, U.br(l.pago) + '/' + l.pago.slice(0, 4), l.juros ? el('small', {}, grana(l.juros) + ' de juros, ' + grana(l.valor - l.juros) + ' abateu') : null), num(-l.valor)); }))]);
        } }, 'Ver pagamentos') : null);
    }
    return [el('section', {}, el('p', { classe: 'titulo' }, 'Falta pagar no total'), el('p', { classe: 'valor-folha' }, vivo(-dv.total, true)),
      linha('Parcelas por mês', num(-dv.porMes, true)), dv.renda ? linha('Parte do que entra', el('span', { classe: 'num' }, pct(dv.parte))) : null, dv.jurosMes ? linha('Juros por mês', num(-dv.jurosMes, true)) : null),
      [['negociar', 'Para negociar'], ['parcelada', 'Com parcela'], ['sem_data', 'Sem data combinada'], ['quitada', 'Quitadas']].map(function (g) {
        var xs = dv.lista.filter(function (x) { return x.grupo === g[0]; });
        return xs.length ? el('section', {}, el('h2', {}, g[1]), xs.map(item)) : null;
      })];
  }
  /* Antes de aceitar um acordo: a parcela cabe nos próximos meses? */
  function folhaAcordo(x) {
    var max = Math.max(100, Math.min(2000, Math.floor(x.saldo / 1000) * 10)), ini = Math.max(20, Math.min(max, Math.round(x.saldo / 12 / 1000) * 10));
    var barra = el('input', { type: 'range', min: '20', max: String(max), step: '10', value: String(ini), 'aria-label': 'Valor da parcela' }), valor = el('p', { classe: 'valor-folha num' }), prazo = el('p', { classe: 'nota' }), saida = el('div', { 'aria-live': 'polite' });
    var PALAVRA = { sim: ['bom', 'Cabe.'], aperta: ['atencao', 'Aperta.'], nao: ['ruim', 'Não cabe.'] };
    function conta() {
      var v = +barra.value * 100, r = LF.simularParcela(est.db, est.hoje, v, calc('previsao', 3)), n = Math.ceil(x.saldo / v), p = PALAVRA[r.cabe];
      valor.textContent = grana(v, true) + ' por mês'; prazo.textContent = 'Quita ' + grana(x.saldo, true) + ' em ' + n + (n === 1 ? ' mês' : ' meses') + ', sem contar juros do acordo.';
      barra.style.setProperty('--p', (+barra.value - 20) / (max - 20) * 100 + '%');
      saida.replaceChildren(el('p', { classe: 'situacao ' + p[0] }, el('b', {}, p[1]), ' O menor saldo seria ' + grana(r.menor.saldo, true) + ', em ' + U.br(r.menor.data) + '.'), el('h3', {}, 'Quanto sobraria por mês'));
      junta(saida, r.meses.map(function (m) { return linha(maiuscula(U.nomeMes(m.mes)), num(m.sobra, true)); }));
    }
    barra.addEventListener('input', conta); conta();
    abrirFolha(x.nome, [valor, prazo, barra, saida, el('p', { classe: 'nota' }, 'Já desconta contas, dia a dia estimado e metas. É só uma simulação: nada muda na planilha.')]);
  }
  function blocoMetas() {
    var ms = calc('metas');
    if (!ms.length) { return el('p', { classe: 'nota' }, 'Nenhuma meta de guardar dinheiro ainda. Aqui vão ficar a reserva de emergência, as viagens e os outros planos, com quanto já foi guardado e quando cada um chega.'); }
    function total(campo) { return ms.reduce(function (t, m) { return t + m[campo]; }, 0); }
    return [
      el('section', {}, linha('Já guardado', vivo(total('guardado'))), linha('Falta no total', grana(total('falta'))), linha('Depósitos previstos por mês', grana(total('porMes')))),
      ms.map(function (m) {
        var pct = Math.floor(m.parte * 100), dep = est.db.lancamentos.filter(function (l) { return l.meta === m.id && l.tipo === 'investimento' && l.pago && l.pago <= est.hoje; }).reverse();
        return el('section', { classe: 'meta' },
          anel(m.parte ? [{ parte: m.parte, cor: '#35c274' }] : [], el('b', { classe: 'num' }, pct + '%'), 'medio'),
          el('div', {}, el('h2', {}, m.nome), el('p', {}, num(m.guardado), ' de ' + grana(m.alvo)), el('small', {}, m.prazo ? 'até ' + U.br(m.prazo) + '/' + m.prazo.slice(0, 4) : 'sem prazo'),
            el('p', { classe: 'situacao ' + m.tom }, m.texto),
            dep.length ? el('button', { classe: 'ver', 'aria-haspopup': 'dialog', aoTocar: function () {
              abrirFolha(m.nome, [el('p', { classe: 'valor-folha' }, num(m.guardado)), el('p', { classe: 'nota' }, 'Guardado de ' + grana(m.alvo) + '. Últimos depósitos:'),
                el('ul', { classe: 'lista' }, dep.slice(0, 24).map(function (l) { return el('li', {}, el('span', { classe: 'item' }, l.descricao, el('small', {}, U.br(l.pago) + '/' + l.pago.slice(0, 4))), num(l.valor)); }))]);
            } }, 'Ver depósitos') : null));
      })];
  }

  /* Uma barra por meta de gasto. O toque abre as compras daquela categoria. */
  function barrasDeMeta(lista, mes) {
    return lista.map(function (c) {
      var f = c.valor / c.orcamento, t = el('i', { classe: f > 1 ? 'ruim' : f >= 0.85 ? 'atencao' : '' });
      t.style.width = Math.min(100, f * 100) + '%';
      return el('button', { classe: 'limite nasce', 'aria-haspopup': 'dialog', aoTocar: function () { folhaGastos(c.nome, [c.nome], mes); } }, el('span', { classe: 'cima' }, el('span', {}, c.nome), el('span', { classe: 'num' }, grana(c.valor, true), el('small', {}, ' de ' + grana(c.orcamento, true)))),
        el('span', { classe: 'trilho' }, t), el('small', {}, f > 1 ? 'Passou ' + grana(c.valor - c.orcamento) : 'Restam ' + grana(c.orcamento - c.valor)));
    });
  }
  function blocoGastos() {
    var h = est.hoje, mes = U.mesDe(h), dias = U.dif(h, U.fimDoMes(mes)), tip = calc('diaADia').tipico;
    var ms = LF.porCategoria(est.db, mes, h).filter(function (c) { return c.orcamento > 0; }).sort(function (a, b) { return b.valor / b.orcamento - a.valor / a.orcamento; });
    var fora = est.db.plano.filter(function (p) { return p.zerada; }).map(function (p) { return p.categoria; }), semGasto = fora.length ? el('p', { classe: 'nota' }, 'Combinado de não gastar: ' + fora.join(', ') + '.') : null;
    var virao = LF.valeMeta(est.db, mes) ? [] : est.db.plano.filter(function (p) { return p.orcamento > 0; });
    if (virao.length) {
      var gasto = {}; LF.porCategoria(est.db, mes, h).forEach(function (c) { gasto[c.nome] = c.valor; });
      var nm = U.nomeMes(est.db.config.metasDesde);
      return [el('section', {}, el('p', { classe: 'titulo' }, 'Metas de gasto por mês'), el('p', { classe: 'valor-folha' }, vivo(virao.reduce(function (t, p) { return t + p.orcamento; }, 0), true)),
          el('p', { classe: 'nota' }, 'Começam a valer em ' + nm + '. ' + maiuscula(U.nomeMes(mes)) + ' aparece só para comparar.')),
        el('section', {}, el('h2', {}, 'Por categoria'), virao.map(function (p) {
          return el('button', { classe: 'limite nasce', 'aria-haspopup': 'dialog', aoTocar: function () { folhaGastos(p.categoria, [p.categoria], mes); } },
            el('span', { classe: 'cima' }, el('span', {}, p.categoria), el('span', { classe: 'num' }, grana(p.orcamento, true))), el('small', {}, maiuscula(U.nomeMes(mes)) + ' até hoje: ' + grana(gasto[p.categoria] || 0, true)));
        })), semGasto];
    }
    if (!ms.length) {
      var cs = Object.keys(tip).map(function (c) { return { nome: c, valor: tip[c], tipo: 'despesa' }; }).sort(function (x, y) { return y.valor - x.valor; }).slice(0, 8);
      return [el('p', { classe: 'nota' }, 'Nenhuma meta de gasto ainda. Com elas, o app avisa quando vocês chegam perto do teto, e a previsão passa a usar as metas.'),
        cs.length ? el('section', {}, el('h2', {}, 'Um mês típico de vocês'), el('p', { classe: 'nota' }, 'Para ajudar a escolher os valores.'), barras(cs, true)) : null];
    }
    var meta = ms.reduce(function (t, c) { return t + c.orcamento; }, 0), foi = LF.soma(ms), cabe = ms.reduce(function (t, c) { return t + Math.max(0, c.orcamento - c.valor); }, 0);
    return [el('section', {}, el('p', { classe: 'titulo' }, 'Ainda cabe nas metas de ' + U.nomeMes(mes)), el('p', { classe: 'valor-folha' }, vivo(cabe, true)),
        linha('Metas do mês', grana(meta, true)), linha('Já gasto', num(-foi, true)), linha('Dias que faltam', String(dias))),
      el('section', {}, el('h2', {}, 'Por categoria'), barrasDeMeta(ms, mes)), semGasto,
      el('p', { classe: 'nota' }, 'Antes de comprar, pergunte ao robô: "Posso pedir um lanche de 40 reais?" Ele diz se cabe na meta.')];
  }

  // ---------- DRE ----------
  // nome simples primeiro; o termo técnico fica embaixo
  var NIVEIS = [
    { tipo: 'receita', nome: 'Receita', s: 1 },
    { tipo: 'custo', nome: 'Custo do trabalho', termo: 'COGS', s: -1 }, { total: 'bruto', nome: 'Lucro bruto' },
    { tipo: 'despesa', nome: 'Custo de viver', termo: 'SG&A', s: -1 }, { total: 'operacional', nome: 'Resultado operacional' },
    { tipo: 'financeira', nome: 'Juros e tarifas', termo: 'Despesa financeira', s: -1 }, { total: 'resultado', nome: 'Resultado líquido' },
    { tipo: 'divida', nome: 'Abater dívidas', termo: 'Principal, sem os juros', s: -1 }, { tipo: 'investimento', nome: 'Guardar', termo: 'Metas e investimentos', s: -1 },
    { tipo: 'emprestimo', nome: 'Dinheiro emprestado', termo: 'Não é receita: terá de voltar', s: 1 }, { total: 'sobra', nome: 'Sobra de caixa' }];
  function telaDre() {
    var db = est.db, h = est.hoje, atual = U.mesDe(h), feitos = LF.meses(db, h), pode = LF.temPrevisao(db), ms = pode ? feitos.concat([1, 2, 3].map(function (n) { return U.mesMais(atual, n); })) : feitos;
    if (ms.indexOf(est.mes) < 0) { est.mes = atual; }
    var p = ms.indexOf(est.mes), d = calc('dre', est.mes), aberto = pode && est.mes === atual, futuro = est.mes > atual, ant = !aberto && p > 0 ? calc('dre', ms[p - 1]) : null;
    var A = futuro ? 'projetado' : 'realizado', B = aberto || ms[p - 1] >= atual ? 'projetado' : 'realizado', outra = aberto ? d : ant, cortado = db.config.inicio && U.mesDe(db.config.inicio) === est.mes && db.config.inicio.slice(8) !== '01';
    function vai(m) { var n = ms.indexOf(m) - p; if (!n) { return; } est.mes = m; transicao(function () { desenhar('lado'); }, n > 0 ? 1 : -1, 'filtro'); }
    function ir(n) { return function () { vai(ms[p + n]); }; }
    function tr(nome, a, b, classe) { return el('div', { classe: 'tr ' + (classe || '') }, el('span', {}, nome), num(a, true), b === null ? el('span', { classe: 'nota' }, 'sem dado') : num(b, true)); }
    function nivel(n) {
      var r = d[A].receitas;
      if (n.total) {
        var v = d[A][n.total];
        return tr([n.nome, r > 0 ? el('small', {}, Math.round(v / r * 100).toString().replace('-', '\u2212') + '% da receita') : null], v, outra ? outra[B][n.total] : null, 'final');
      }
      var gs = d.grupos.filter(function (g) { return g.tipo === n.tipo; });
      function la(g) { return outra ? outra.grupos.filter(function (x) { return x.nome === g; })[0] : null; }
      function lado(g, c) { if (!outra) { return null; } var x = la(g.nome), y = x && c ? x.categorias.filter(function (k) { return k.nome === c.nome; })[0] : x; return y ? n.s * y[B] : 0; }
      if (outra) { outra.grupos.forEach(function (g) { if (g.tipo === n.tipo && !gs.some(function (x) { return x.nome === g.nome; })) { gs.push({ nome: g.nome, tipo: g.tipo, realizado: 0, previsto: 0, projetado: 0, categorias: g.categorias.map(function (c) { return { nome: c.nome, realizado: 0, projetado: 0 }; }) }); } }); }
      var a = gs.reduce(function (t, g) { return t + n.s * g[A]; }, 0), b = outra ? gs.reduce(function (t, g) { return t + lado(g); }, 0) : null, varios = gs.filter(function (g) { return g[A] || lado(g); }).length > 1;
      if (n.tipo === 'emprestimo' && !a && !b) { return null; }
      var sub = gs.map(function (g) {
        var cs = g.categorias.filter(function (c) { return c[A] || lado(g, c); });
        return cs.length ? [varios && tr(g.nome, n.s * g[A], lado(g), 'grupo-nome'), cs.map(function (c) { return tr(c.nome, n.s * c[A], lado(g, c)); })] : null;
      }).filter(Boolean), topo = tr([n.nome, n.termo && el('small', {}, n.termo)], a, b);
      return sub.length ? el('details', { classe: 'grupo' }, el('summary', {}, topo), el('div', { classe: 'sub' }, sub)) : el('div', { classe: 'so' }, topo);
    }
    var lim = futuro ? [] : LF.porCategoria(db, est.mes, h).filter(function (c) { return c.orcamento > 0; }).sort(function (a, b) { return b.valor / b.orcamento - a.valor / a.orcamento; });
    var pes = futuro ? [] : LF.porPessoa(db, est.mes, h), pv = calc('previsao', 3), cols = [pv.atual].concat(pv.meses);
    function f(campo, s) { return function (x) { return s * x.dre.projetado[campo]; }; }
    return [
      el('div', { classe: 'mes' }, el('button', { classe: 'icone', 'aria-label': 'Mês anterior', disabled: p > 0 ? null : '', aoTocar: ir(-1) }, seta(-1)),
        el('h1', {}, U.nomeMes(est.mes) + ' de ' + est.mes.slice(0, 4), futuro && el('small', {}, 'projeção')),
        el('button', { classe: 'icone', 'aria-label': 'Próximo mês', disabled: p < ms.length - 1 ? null : '', aoTocar: ir(1) }, seta(1))),
      cortado ? el('p', { classe: 'situacao atencao' }, 'Os extratos começam em ' + U.br(db.config.inicio) + '. Este mês está incompleto.') : null,
      el('section', { classe: 'dre alvo' },
        el('div', { classe: 'tr cab' }, el('span', {}, 'Toque para abrir'), el('span', {}, futuro ? 'Projetado' : aberto ? 'Realizado' : 'No mês'), el('span', {}, aberto ? 'Projetado' : 'Mês anterior')),
        NIVEIS.map(nivel),
        !futuro && !aberto ? null : el('p', { classe: 'nota explica' }, (aberto ? 'O projetado soma o que já aconteceu, as contas que faltam' : 'Soma as contas e receitas previstas') + ' e o dia a dia estimado.')),
      db.plano.some(function (x) { return LF.viraMes(db, x.categoria); }) ? el('p', { classe: 'nota' }, 'O salário que cai do dia 28 em diante conta no mês seguinte, porque paga as contas dele.') : null,
      pode && matriz('Projeção mês a mês', cols, [
        ['Receita', f('receitas', 1), true], ['Trabalho', f('custos', -1)], ['Viver', f('viver', -1)], ['Operacional', f('operacional', 1), true], ['Juros', f('financeiras', -1)], ['Líquido', f('resultado', 1), true],
        ['Dívidas', f('dividas', -1)], ['Metas', f('guardado', -1)], ['Sobra', f('sobra', 1), true]], 'Aqui a compra no cartão conta no dia da compra. O saldo dia a dia está na Previsão.'),
      futuro ? null : paraOndeFoi(d, est.mes),
      el('section', {}, el('h2', {}, 'Resultado por mês'), historico(pode ? feitos.slice(-5).concat(ms.slice(-3)) : feitos.slice(-8), h, est.mes, vai, pode), el('p', { classe: 'nota' }, (pode ? 'As barras apagadas são projeção. ' : '') + 'Toque num mês para abrir.')),
      lim.length ? el('section', {}, el('h2', {}, 'Metas de gasto'), barrasDeMeta(lim, est.mes)) : null,
      pes.length ? el('section', {}, el('h2', {}, 'Gastos por pessoa'), pes.map(function (x) { return linha(x.nome, num(-x.valor)); })) : null
    ];
  }
  function historico(ms, h, aberto, vai, pode) {
    var v = ms.map(function (m) { var d = calc('dre', m), pj = pode && m >= U.mesDe(h); return { mes: m, valor: (pj ? d.projetado : d.realizado).resultado, prev: pj }; });
    function curto(v) { return Math.abs(v) >= 1000000 ? (v < 0 ? '\u2212' : '') + String(Math.round(Math.abs(v) / 10000) / 10).replace('.', ',') + 'k' : grana(v, true).replace('R$\u00a0', ''); }
    var L = Math.min(584, Math.max(288, document.documentElement.clientWidth - 36)), A = 156, topo = 20, baixo = A - 26;
    var mx = Math.max(0, Math.max.apply(null, v.map(function (x) { return x.valor; }))), mn = Math.min(0, Math.min.apply(null, v.map(function (x) { return x.valor; })));
    if (mn < 0) { baixo -= 14; }
    var esc = (baixo - topo) / ((mx - mn) || 1), zero = topo + mx * esc, passo = L / v.length, larg = Math.min(24, passo * 0.5), s = svg('svg', { viewBox: '0 0 ' + L + ' ' + A, 'aria-hidden': 'true' });
    v.forEach(function (x, i) {
      var cx = passo * (i + 0.5), alt = Math.abs(x.valor) * esc, r = Math.min(4, alt), a = cx - larg / 2, b = cx + larg / 2, pos = x.valor >= 0, y = pos ? zero - alt : zero + alt, q = pos ? r : -r;
      var g = svg('g', { 'class': 'mes-barra' + (x.mes === aberto ? ' aberto' : '') + (x.prev ? ' projecao' : '') });
      g.style.setProperty('--i', i); g.style.transformOrigin = '0 ' + zero + 'px'; s.appendChild(g);
      g.appendChild(svg('rect', { x: passo * i + 2, y: 2, width: passo - 4, height: A - 4, rx: 6, 'class': 'faixa' }));
      g.addEventListener('click', function () { vai(x.mes); });
      g.appendChild(svg('path', { 'class': 'barra', d: 'M' + a + ' ' + zero + 'V' + (y + q) + 'Q' + a + ' ' + y + ' ' + (a + r) + ' ' + y + 'H' + (b - r) + 'Q' + b + ' ' + y + ' ' + b + ' ' + (y + q) + 'V' + zero + 'Z', fill: pos ? '#5aa9ff' : '#ff6b61' }));
      g.appendChild(svg('text', { x: cx, y: pos ? y - 7 : y + 16, 'text-anchor': 'middle', 'class': 'rotulo' }, curto(x.valor)));
      g.appendChild(svg('text', { x: cx, y: A - 8, 'text-anchor': 'middle' }, U.nomeMes(x.mes).slice(0, 3)));
    });
    s.appendChild(svg('line', { x1: 0, x2: L, y1: zero, y2: zero, 'class': 'zero' }));
    return el('div', { classe: 'grafico nasce', role: 'img', 'aria-label': v.map(function (x) { return U.nomeMes(x.mes) + (x.prev ? ' projetado' : '') + ': ' + grana(x.valor, true); }).join('; ') }, s);
  }

  // ---------- guardião (chat flutuante) ----------
  function desenharChat() {
    var c = $('chat'), bt = $('guardiao'), antes = c.querySelector('input'), rascunho = antes ? antes.value : '', visivel = !!est.db && !trancado();
    bt.hidden = !visivel;
    if (!visivel) { est.chat = false; }
    bt.setAttribute('aria-expanded', String(est.chat));
    if (!est.chat) {
      var some = function () { if (!est.chat) { c.hidden = true; c.replaceChildren(); } };
      if (c.hidden || !visivel || parado()) { some(); return; }
      c.animate([{}, { opacity: 0, scale: 0.85 }], { duration: 150, easing: 'ease-in', fill: 'forwards' }).finished.then(function (x) { some(); x.cancel(); }, some);
      return;
    }
    c.hidden = false;
    var falas = est.conversa.length ? est.conversa : [{ dele: true, texto: 'Eu guardo as contas desta casa. Pergunte sobre gastos, vencimentos ou se uma compra cabe no mês.', tom: 'bom' }];
    var campo = el('input', { type: 'text', maxlength: '300', 'aria-label': 'Sua pergunta', placeholder: 'Escreva sua pergunta', enterkeyhint: 'send', autocomplete: 'off' });
    function envia() { var t = campo.value.trim(); if (t) { campo.value = ''; perguntar(t); } }
    campo.value = rascunho;
    campo.addEventListener('keydown', function (e) { if (e.key === 'Enter') { envia(); } });
    var rolo = el('div', { classe: 'conversa', 'aria-live': 'polite' }, falas.map(function (f) {
      var nova = f.vista ? '' : ' nova-fala';
      f.vista = true;
      if (!f.dele) { return el('div', { classe: 'minha' + nova }, f.texto); }
      return el('div', { classe: 'fala' + nova }, rosto(f.tom), el('div', { classe: 'balao' }, f.texto, f.ia && el('span', { classe: 'fonte' }, 'Texto da IA. Confira antes de decidir.')));
    }), est.pensando && el('div', { classe: 'fala' }, rosto(), el('div', { classe: 'balao', 'aria-label': 'Consultando' }, el('span', { classe: 'pontos' }, el('i'), el('i'), el('i')))));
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
  function entrar() { est.aberto = true; est.avisoTrava = ''; abrirGuardado(); transicao(function () { desenhar('sobe'); }); atualizar(); }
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
    abrirFolha('Desconectar este celular?', [el('p', {}, 'Os dados guardados aqui são apagados. Para voltar, você vai precisar do link de acesso.'),
      el('div', { classe: 'botoes' }, el('button', { classe: 'botao discreto', aoTocar: fecharFolhas }, 'Cancelar'),
        el('button', { classe: 'botao', aoTocar: function () { fecharFolhas(); desconectar(); } }, 'Desconectar'))]);
  }
  function desconectar() {
    [GUARDA_ACESSO, GUARDA_DADOS, GUARDA_TRAVA].forEach(function (k) { localStorage.removeItem(k); });
    pronto = { db: null, hoje: '', contas: {} }; est.conversa = []; est.erro = ''; est.avisoTrava = ''; est.aberto = false; est.chat = false; atualizar();
  }

  // ---------- lançar à mão ----------
  var FEITO_A_MAO = /^MA-/, tempoRecado = 0;
  function recado(texto, botao, acao) {
    var r = $('recado');
    clearTimeout(tempoRecado); r.replaceChildren(el('span', {}, texto), botao ? el('button', { aoTocar: function () { r.hidden = true; acao(); } }, botao) : '');
    r.hidden = false; tempoRecado = setTimeout(function () { r.hidden = true; }, 7000);
  }
  var ERROS = { acesso_negado: 'Link de acesso cancelado.', ocupado: 'A planilha está ocupada. Tente de novo.', acao_invalida: 'A planilha ainda não aceita lançamentos pelo app.' };
  /* Manda para a planilha e só diz que deu certo depois que ela confirma. */
  function mandar(corpo) {
    return chamar(corpo).then(function (r) { if (!r.ok) { throw new Error(r.texto || ERROS[r.erro] || 'A planilha não aceitou. Confira os campos.'); } return r; },
      function () { throw new Error(navigator.onLine ? 'A planilha não respondeu. Nada foi confirmado; tente de novo.' : 'Sem internet. Nada foi lançado.'); });
  }
  function apagar(id) {
    recado('Apagando…');
    return mandar({ acao: 'apagar', id: id }).then(function () { recado('Lançamento apagado.'); return atualizar(); }, function (e) { recado(e.message); });
  }
  /* Nomes que a família mais usa, com a categoria junto: contas previstas primeiro, depois os mais repetidos. */
  function conhecidos(entrada) {
    var vistos = {}, r = [];
    function poe(x, peso) {
      var k = U.limpo(x.descricao);
      if (!k || x.tipo === 'neutro' || LF.entra(x.tipo) !== entrada) { return; }
      if (!vistos[k]) { vistos[k] = { nome: x.descricao, categoria: x.categoria, pessoa: x.pessoa, peso: 0 }; r.push(vistos[k]); }
      vistos[k].peso += peso;
    }
    est.db.previsoes.forEach(function (p) { poe(p, 1000); }); est.db.lancamentos.forEach(function (l) { poe(l, 1); });
    return r.sort(function (a, b) { return b.peso - a.peso; }).slice(0, 14);
  }
  function abrirLancar() {
    if (trancado() || !est.db) { return; }
    if (!acesso()) { abrirFolha('Lançar à mão', [el('p', {}, 'Este celular está na demonstração. Conecte à planilha de vocês para lançar.'), el('div', { classe: 'botoes' }, el('button', { classe: 'botao', aoTocar: function () { $('folha').addEventListener('close', function () { setTimeout(abrirAjustes, 60); }, { once: true }); $('folha').close(); } }, 'Conectar'))]); return; }
    var db = est.db, hoje = est.hoje, f = { entrada: false, pessoa: 'Casa' }, pedido = Date.now().toString(36) + paraTexto(sorte(6)).replace(/[^a-z0-9]/gi, '').toLowerCase().slice(0, 6), enviando = false;
    var pessoas = ['Casa']; db.previsoes.concat(db.contas, db.lancamentos).forEach(function (x) { if (x.pessoa && pessoas.indexOf(x.pessoa) < 0) { pessoas.push(x.pessoa); } });
    pessoas = pessoas.slice(0, 4);
    function campo(nome, e) { return el('label', { classe: 'campo-l' }, el('span', {}, nome), e); }
    function escolha(nomes, rotulo, atual, aoMudar) {
      var g = el('div', { classe: 'seletor escolha', role: 'group', 'aria-label': rotulo }, nomes.map(function (n) { return el('button', { type: 'button', 'aria-pressed': n === atual, aoTocar: function () { g.marca(n); aoMudar(n); } }, n); }));
      g.marca = function (n) { Array.prototype.forEach.call(g.children, function (b) { b.setAttribute('aria-pressed', b.textContent === n); }); };
      return g;
    }
    function marcar(id, texto) { var i = el('input', { type: 'checkbox', id: id }), t = el('span', {}, texto), l = el('label', { classe: 'marcar' }, i, t); return { caixa: i, texto: t, linha: l }; }
    var quanto = el('input', { classe: 'quanto num', id: 'l-valor', inputmode: 'decimal', autocomplete: 'off', placeholder: '0,00', maxlength: '14' });
    var nome = el('input', { id: 'l-nome', autocomplete: 'off', maxlength: '80', placeholder: 'Ex.: conta de luz' }), chips = el('div', { classe: 'sugestoes' });
    var cat = el('select', { id: 'l-categoria' }), dia = el('input', { id: 'l-data', type: 'date', value: hoje });
    var conta = el('select', { id: 'l-conta' }, el('option', { value: '' }, 'Escolha'), db.contas.filter(function (c) { return c.tipo !== 'cartao'; }).map(function (c) { return el('option', {}, c.conta); })), campoConta = campo('Conta', conta);
    var ja = marcar('l-pago', ''), todo = marcar('l-repete', 'Repete todo mês'), liga = marcar('l-liga', ''), erro = el('p', { classe: 'erro', role: 'alert' }), salvar = el('button', { classe: 'botao', type: 'submit' }, 'Lançar');
    var quem = escolha(pessoas, 'De quem', 'Casa', function (n) { f.pessoa = n; }), perto = null;
    ja.caixa.checked = true;
    function encheTipo() {
      var grupos = {}, ordem = [];
      db.plano.forEach(function (p) { if (p.tipo === 'neutro' || LF.entra(p.tipo) !== f.entrada) { return; } if (!grupos[p.grupo]) { grupos[p.grupo] = []; ordem.push(p.grupo); } grupos[p.grupo].push(p.categoria); });
      cat.replaceChildren(el('option', { value: '' }, 'Escolha')); junta(cat, ordem.map(function (g) { return el('optgroup', { label: g }, grupos[g].map(function (c) { return el('option', {}, c); })); }));
      chips.replaceChildren(); junta(chips, conhecidos(f.entrada).map(function (x) {
        return el('button', { type: 'button', aoTocar: function () { nome.value = x.nome; cat.value = x.categoria; if (pessoas.indexOf(x.pessoa) >= 0) { f.pessoa = x.pessoa; quem.marca(x.pessoa); } ajusta(true); } }, x.nome);
      }));
    }
    /* Mostra só o que faz sentido para a data e a categoria escolhidas. novo: a ligação com a previsão volta a vir marcada. */
    function ajusta(novo) {
      var futuro = dia.value > hoje;
      if (futuro) { ja.caixa.checked = false; }
      ja.linha.hidden = futuro; ja.texto.textContent = f.entrada ? 'Já caiu na conta' : 'Já foi pago';
      campoConta.hidden = !ja.caixa.checked; todo.linha.hidden = ja.caixa.checked; if (ja.caixa.checked) { todo.caixa.checked = false; }
      perto = cat.value && dia.value && !todo.caixa.checked ? LF.previsaoPerto(db, cat.value, dia.value, nome.value) : null;
      if (novo) { liga.caixa.checked = true; }
      liga.linha.hidden = !perto;
      if (perto) { liga.texto.textContent = 'No lugar da previsão: ' + perto.previsao.descricao + ', ' + grana(perto.previsao.valor) + ' em ' + U.br(perto.data); }
    }
    function envia(e) {
      e.preventDefault();
      if (enviando) { return; }
      var v = LF.util.lerValor(quanto.value), falta = !v ? [quanto, 'Confira o valor. Exemplo: 187,40'] : !nome.value.trim() ? [nome, 'Diga o que é.'] : !cat.value ? [cat, 'Escolha a categoria.'] : !dia.value ? [dia, 'Escolha a data.'] : ja.caixa.checked && !conta.value ? [conta, 'Escolha a conta.'] : null;
      if (falta) { falta[0].closest('.campo-l').appendChild(erro); erro.textContent = falta[1]; falta[0].focus(); return; }
      salvar.before(erro);
      enviando = true; erro.textContent = ''; salvar.disabled = true; salvar.textContent = 'Lançando…';
      mandar({ acao: 'lancar', pedido: pedido, item: { data: dia.value, descricao: nome.value.trim(), categoria: cat.value, valor: v / 100, pessoa: f.pessoa, pago: ja.caixa.checked, conta: ja.caixa.checked ? conta.value : '', repete: todo.caixa.checked, previsao: perto && liga.caixa.checked ? perto.previsao.id : '' } }).then(function (r) {
        if (corpo.isConnected) { $('folha').close(); }
        recado('Lançado: ' + grana(v) + '.', 'Desfazer', function () { apagar(r.id); });
        return atualizar();
      }).catch(function (x) { erro.textContent = x.message; enviando = false; salvar.disabled = false; salvar.textContent = 'Lançar'; });
    }
    nome.addEventListener('change', function () { ajusta(true); }); cat.addEventListener('change', function () { ajusta(true); }); dia.addEventListener('change', function () { ajusta(true); });
    ja.caixa.addEventListener('change', function () { ajusta(); }); todo.caixa.addEventListener('change', function () { ajusta(); });
    var meus = db.lancamentos.filter(function (l) { return FEITO_A_MAO.test(l.id); }).map(function (l) { return { x: l, data: l.data }; }).concat(db.previsoes.filter(function (p) { return FEITO_A_MAO.test(p.id); }).map(function (p) { return { x: p, data: p.inicio, mes: true }; }))
      .sort(function (a, b) { return a.x.id.slice(5) < b.x.id.slice(5) ? 1 : -1; }).slice(0, 12);
    var corpo = el('form', { classe: 'lancar', novalidate: '' }, db.demo ? el('p', { classe: 'nota' }, 'A planilha ainda está com dados fictícios. O que lançar agora é só teste.') : null,
      escolha(['Saiu', 'Entrou'], 'Saiu ou entrou', 'Saiu', function (n) { f.entrada = n === 'Entrou'; encheTipo(); ajusta(true); }),
      campo('Valor', quanto), campo('O que é', nome), chips,
      el('div', { classe: 'par' }, campo('Categoria', cat), campo('Dia', dia)), liga.linha, ja.linha, campoConta, todo.linha,
      el('div', { classe: 'campo-l' }, el('span', {}, 'De quem'), quem), salvar,
      meus.length ? el('details', { classe: 'tabela' }, el('summary', {}, 'Lançados à mão'), el('ul', { classe: 'lista' }, meus.map(function (m) {
        var certo = false, b = el('button', { type: 'button', classe: 'ver', 'aria-label': 'Apagar ' + m.x.descricao, aoTocar: function () { if (!certo) { certo = true; b.textContent = 'Apagar mesmo?'; return; } $('folha').close(); apagar(m.x.id); } }, 'Apagar');
        return el('li', {}, el('span', { classe: 'item' }, m.x.descricao, el('small', {}, grana(m.x.valor) + (m.mes ? ', todo mês' : ', ' + U.br(m.data)))), b);
      }))) : null);
    corpo.addEventListener('submit', envia); encheTipo(); ajusta(true);
    abrirFolha('Lançar à mão', corpo);
  }

  // ---------- montagem ----------
  var TELAS = { inicio: telaInicio, contas: telaContas, previsao: telaPrevisao, metas: telaPlanos, dre: telaDre };
  var ORDEM = Object.keys(TELAS), ultima = '';
  function esqueleto() {
    return el('div', { classe: 'esqueleto', role: 'status', 'aria-label': 'Buscando a planilha' }, [1, 2, 3, 4].map(function () { return el('i'); }));
  }
  function aba() { var h = location.hash.slice(1); return TELAS[h] ? h : 'inicio'; }
  /* modo: 'sobe' na abertura, 'lado' ao trocar de aba; vazio redesenha sem animar. */
  function desenhar(modo) {
    var a = aba(), t = $('tela');
    document.body.classList.toggle('trancado', trancado());
    desenharChat();
    if (trancado()) { t.replaceChildren(); $('estado').replaceChildren(); telaTrava(); return; }
    $('trava').hidden = true; $('trava').replaceChildren();
    estado();
    $('marcador').style.translate = ORDEM.indexOf(a) * 100 + '% 0';
    document.querySelectorAll('.abas a').forEach(function (x) { if (x.getAttribute('href') === '#' + a) { x.setAttribute('aria-current', 'page'); } else { x.removeAttribute('aria-current'); } });
    if (!est.db) {
      t.replaceChildren(est.carregando ? esqueleto() : el('p', { classe: 'nota' }, 'Ainda não consegui ler a planilha. ' + (est.erro ? est.erro + '.' : '')));
      if (!est.carregando) { t.appendChild(el('p', {}, el('button', { classe: 'ver', aoTocar: abrirAjustes }, 'Conferir a conexão'))); }
      return;
    }
    est.hoje = hojeLocal();
    var f = document.createDocumentFragment(); junta(f, TELAS[a]());
    Array.prototype.forEach.call(f.children, function (x, i) { x.style.setProperty('--i', Math.min(i, 9)); });
    if (modo) { t.dataset.entra = modo; } else { delete t.dataset.entra; }
    t.replaceChildren(f);
    if (modo) { animar(t); }
    // com a tela pronta e o celular parado, adianta a conta da DRE
    var db = est.db;
    (window.requestIdleCallback || setTimeout)(function () { if (est.db && est.db === db && !trancado()) { calc('previsao', 3); LF.meses(db, est.hoje).slice(-6).forEach(function (m) { calc('dre', m); }); } });
  }
  function abrirAjustes() {
    $('acesso-situacao').textContent = !acesso() ? 'Mostrando dados fictícios. Cole o link de acesso para ver a planilha de vocês.' : 'Este celular está ligado à planilha.';
    $('acesso-sair').hidden = !acesso(); $('acesso-codigo').value = ''; $('acesso-erro').textContent = ''; abrirModal($('acesso'));
  }
  function conectar(a) { localStorage.setItem(GUARDA_ACESSO, JSON.stringify(a)); localStorage.removeItem(GUARDA_DADOS); est.db = null; est.conversa = []; est.erro = ''; if (trancado()) { desenhar(); return Promise.resolve(); } return atualizar(); }
  function instalar() { if (convite) { convite.prompt(); convite = null; desenhar(); } }

  $('lancar').addEventListener('click', abrirLancar);
  $('atualizar').addEventListener('click', atualizar);
  $('ajustes').addEventListener('click', abrirAjustes);
  prepararFolha($('acesso')); prepararFolha($('folha'));
  $('acesso-ok').addEventListener('click', function () {
    var a = lerAcesso($('acesso-codigo').value);
    if (!a) { $('acesso-erro').textContent = 'Esse link não está completo. Copie ele inteiro, do https até o final.'; return; }
    $('acesso').close(); conectar(a); desenhar();
  });
  $('acesso-sair').addEventListener('click', function () {
    $('acesso').close(); desconectar();
  });
  window.addEventListener('hashchange', function () { if (entrarPorLink()) { return; }
    var de = ORDEM.indexOf(ultima), para = ORDEM.indexOf(aba());
    ultima = aba();
    var f = foco; foco = null;
    if (f) { f.style.viewTransitionName = 'foco'; }
    transicao(function () {
      desenhar('lado'); window.scrollTo(0, 0);
      f = f && $('tela').querySelector('.alvo');
      if (f) { f.style.viewTransitionName = 'foco'; }
    }, de < 0 || de === para ? 0 : para > de ? 1 : -1).then(function () { if (f) { f.style.viewTransitionName = ''; } });
  });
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
    if (est.aberto && est.saiuEm && Date.now() - est.saiuEm > TRAVAR_APOS) { est.aberto = false; est.db = null; pronto = { db: null, hoje: '', contas: {} }; fecharFolhas(); $('folha-corpo').replaceChildren(); desenhar(); }
    est.saiuEm = 0; document.body.classList.remove('coberto');
    if (trancado()) { if (trava()) { abrirTrava(); } return; }
    seVelho();
  });
  $('guardiao').appendChild(rosto('bom'));
  $('marca').prepend(MASCARA.marca());
  $('guardiao').addEventListener('click', function () { if (est.chat) { fecharChat(); } else { abrirChat(); } });
  window.addEventListener('popstate', function () { 
    if (!(history.state && history.state.folha)) { fecharFolhas(); }
    if (est.chat && !(history.state && (history.state.chat || history.state.folha))) { est.chat = false; desenharChat(); }
  });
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
  ultima = aba();
  if (!entrarPorLink()) {
    if (!trancado()) { abrirGuardado(); }
    desenhar('sobe');
    if (trancado() && trava()) { abrirTrava(); }
  }
  if ('serviceWorker' in navigator && location.hostname !== 'localhost') { navigator.serviceWorker.register('sw.js'); }
})();
