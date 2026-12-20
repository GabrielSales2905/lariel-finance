/*
 * Motor de cálculo do Lariel Finance.
 * O mesmo arquivo roda no celular e no Apps Script (para os dois darem o mesmo número).
 * Não lê tela nem internet: recebe os dados da planilha e devolve contas prontas.
 * Todo valor é guardado em centavos inteiros; toda data é texto "AAAA-MM-DD".
 */
var LF = (function () {
  'use strict';

  var MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto',
    'setembro', 'outubro', 'novembro', 'dezembro'];
  var DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'];
  var JANELA = { mensal: 14, semanal: 3, quinzenal: 6, unica: 30, anual: 45, escala: 0 };
  function janela(p) { return p.frequencia in JANELA ? JANELA[p.frequencia] : 30; }
  var DIAS_ATRASO = 30; // até quantos dias para trás uma conta prevista e não paga ainda é cobrada
  var HORIZONTE = 30;   // dias olhados à frente para dizer quanto dá para gastar

  // ---------- datas ----------
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function iso(a, m, d) { return a + '-' + p2(m) + '-' + p2(d); }
  function utc(s) { return Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)); }
  function deUtc(t) { var d = new Date(t); return iso(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()); }
  function mais(s, n) { return deUtc(utc(s) + n * 86400000); }
  function dif(a, b) { return Math.round((utc(b) - utc(a)) / 86400000); }
  function semanaDe(s) { return new Date(utc(s)).getUTCDay(); }
  function mesDe(s) { return s.slice(0, 7); }
  function mesMais(m, n) {
    var t = (+m.slice(0, 4)) * 12 + (+m.slice(5, 7)) - 1 + n;
    return Math.floor(t / 12) + '-' + p2(t % 12 + 1);
  }
  function ultimoDia(m) { return new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).getUTCDate(); }
  function fimDoMes(m) { return m + '-' + p2(ultimoDia(m)); }
  function nomeMes(m) { return MESES[+m.slice(5, 7) - 1]; }
  function br(s) { return s.slice(8, 10) + '/' + s.slice(5, 7); }

  // ---------- texto e dinheiro ----------
  function limpo(t) {
    return String(t == null ? '' : t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ').trim();
  }
  function cent(v) { return Math.round((Number(v) || 0) * 100); }
  function grana(c, semCentavos) {
    var neg = c < 0, a = Math.abs(Math.round(c)), r, txt;
    if (semCentavos) { a = Math.round(a / 100) * 100; }
    r = String(Math.floor(a / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    txt = 'R$\u00a0' + r + (semCentavos ? '' : ',' + p2(a % 100));
    return (neg && a > 0 ? '\u2212' : '') + txt;
  }

  /* O que a pessoa digitou vira centavos: 1.234,56 ou 1234.56 ou 1.500. Nulo se não der para entender. */
  function lerValor(t) {
    var s = String(t == null ? '' : t).replace(/r\$|\s/gi, '');
    if (!/^\d[\d.]*(,\d{0,2})?$/.test(s)) { return null; }
    if (s.indexOf(',') >= 0 || !/^\d+\.\d{1,2}$/.test(s)) { s = s.replace(/\./g, '').replace(',', '.'); }
    return Math.round(Number(s) * 100) || null;
  }

  // ---------- tipos do plano de contas ----------
  /*
   * receita, custo (trabalhar, COGS), despesa (viver, SG&A) e financeira (juros) formam o resultado.
   * Fora dele: divida (devolver o que se deve), investimento (guardar) e emprestimo (dinheiro que entra e terá de voltar).
   * neutro não conta em lugar nenhum: transferência entre contas e pagamento de fatura.
   */
  function gasto(t) { return t === 'custo' || t === 'despesa' || t === 'financeira'; }
  function entra(t) { return t === 'receita' || t === 'emprestimo'; }

  // ---------- preparação ----------
  function preparar(bruto) {
    var plano = (bruto.plano || []).map(function (p) {
      return { categoria: p.categoria, grupo: p.grupo, tipo: limpo(p.tipo), orcamento: cent(p.orcamento),
        zerada: gasto(limpo(p.tipo)) && (p.orcamento === 0 || p.orcamento === '0') }; // 0 escrito = combinaram não gastar; vazio = sem meta
    });
    var porCategoria = {};
    plano.forEach(function (p) { porCategoria[limpo(p.categoria)] = p; });
    var avisos = [];
    function tipo(cat, onde) {
      var p = porCategoria[limpo(cat)];
      if (!p) { avisos.push('Categoria fora do plano de contas: ' + (cat || '(vazia)') + ' em ' + onde); return 'despesa'; }
      return p.tipo;
    }
    var lanc = (bruto.lancamentos || []).map(function (l) {
      return {
        id: String(l.id || ''), data: l.data, descricao: l.descricao || '', categoria: l.categoria || '',
        tipo: tipo(l.categoria, l.descricao), valor: cent(l.valor), pessoa: l.pessoa || 'Casa', conta: l.conta || '',
        vencimento: l.vencimento || l.data, pago: l.pago || '', parcela: l.parcela || '', previsao: String(l.previsao || ''), meta: String(l.meta || ''), divida: String(l.divida || ''), juros: 0
      };
    }).filter(function (l) { return l.data; });
    var prev = (bruto.previsoes || []).map(function (p) {
      return {
        id: String(p.id || ''), descricao: p.descricao || '', categoria: p.categoria || '', tipo: tipo(p.categoria, p.descricao),
        pessoa: p.pessoa || 'Casa', valor: cent(p.valor), frequencia: limpo(p.frequencia), dia: limpo(p.dia),
        inicio: p.inicio || '', fim: p.fim || '', meta: String(p.meta || ''), divida: String(p.divida || '')
      };
    });
    var contas = (bruto.contas || []).map(function (c) {
      return { conta: c.conta, tipo: limpo(c.tipo), pessoa: c.pessoa || '', saldo: cent(c.saldo), saldoEm: c.saldoEm || '' };
    });
    var metas = (bruto.metas || []).map(function (m) {
      return { id: String(m.id || ''), nome: m.nome || '', alvo: cent(m.alvo), inicial: cent(m.guardado), desde: m.desde || '', prazo: m.prazo || '' };
    }).filter(function (m) { return m.id && m.alvo > 0; });
    var dividas = (bruto.dividas || []).map(function (d) {
      var r = { id: String(d.id || ''), nome: d.nome || '', credor: d.credor || '', pessoa: d.pessoa || 'Casa', saldoEm: d.saldoEm || '', parcela: cent(d.porMes),
        restantes: parseInt(d.restantes, 10) || 0, taxa: (Number(d.juros) || 0) / 100, situacao: limpo(d.situacao), inicial: cent(d.saldo) };
      r.semJuros = !r.inicial && r.parcela > 0; // só as parcelas são conhecidas: o total já vem com os juros dentro
      if (r.semJuros) { r.inicial = r.parcela * r.restantes; r.taxa = 0; }
      return r;
    }).filter(function (d) { return d.id; });
    var cfg = bruto.config || {}, db = {
      config: { familia: cfg.familia || 'Lariel', reserva: cent(cfg.reserva), inicio: cfg.inicio || '', ate: cfg.ate || '', metasDesde: cfg.metasDesde || '' },
      plano: plano, porCategoria: porCategoria, lancamentos: lanc, previsoes: prev, contas: contas, metas: metas, dividas: dividas, avisos: avisos
    };
    dividas.forEach(function (d) { abrirDivida(db, d); });
    return db;
  }

  /*
   * Separa, em cada parcela, o juro (despesa) do que abate a dívida.
   * Parte do saldo informado: anda para a frente nos pagamentos de depois e para trás nos de antes.
   */
  function abrirDivida(db, d) {
    var ls = db.lancamentos.filter(function (l) { return l.divida === d.id && (l.tipo === 'divida' || l.tipo === 'emprestimo'); })
      .sort(function (a, b) { return a.data < b.data ? -1 : a.data > b.data ? 1 : 0; });
    var s = d.inicial, i;
    d.ultimo = '';
    ls.filter(function (l) { return l.data >= d.saldoEm; }).forEach(function (l) {
      if (l.tipo === 'emprestimo') { s += l.valor; return; }
      l.juros = Math.min(l.valor, Math.round(s * d.taxa)); s -= l.valor - l.juros; d.ultimo = l.data;
    });
    d.resta = Math.max(0, s); s = d.inicial;
    var antes = ls.filter(function (l) { return l.data < d.saldoEm; });
    for (i = antes.length - 1; i >= 0; i--) {
      if (antes[i].tipo === 'emprestimo') { s = Math.max(0, s - antes[i].valor); continue; }
      var cheio = Math.round((s + antes[i].valor) / (1 + d.taxa));
      antes[i].juros = Math.max(0, Math.min(antes[i].valor, s + antes[i].valor - cheio)); s = cheio;
    }
    db.previsoes.forEach(function (p) {
      if (p.divida !== d.id || p.tipo !== 'divida') { return; }
      p.desde = d.ultimo ? mais(d.ultimo, 1) : d.saldoEm || p.inicio;
      if (!p.fim && d.restantes && d.saldoEm) { // acabou a última parcela, acabou a previsão
        var ds = datasDaPrevisao(p, d.saldoEm, mais(d.saldoEm, d.restantes * 31 + 62));
        if (ds.length >= d.restantes) { p.fim = ds[d.restantes - 1]; }
      }
    });
  }
  /* Sem receita e conta previstas, falar do futuro seria chute: "tudo pago" ou "vai faltar" por falta de cadastro. */
  function temPrevisao(db) {
    return db.previsoes.some(function (p) { return p.tipo === 'receita'; }) && db.previsoes.some(function (p) { return gasto(p.tipo) || p.tipo === 'divida'; });
  }
  function jurosPrevisto(db, p, data) {
    var d = p.divida && db.dividas.filter(function (x) { return x.id === p.divida; })[0];
    if (!d || !d.taxa) { return 0; }
    var n = data > p.desde ? datasDaPrevisao(p, p.desde, mais(data, -1)).length : 0, s = d.resta;
    while (n-- > 0 && s > 0) { s -= p.valor - Math.min(p.valor, Math.round(s * d.taxa)); }
    return Math.min(p.valor, Math.max(0, Math.round(s * d.taxa)));
  }

  // ---------- previsões ----------
  function diaUtil(m, n) {
    var d = m + '-01', c = 0;
    for (;;) {
      var s = semanaDe(d);
      if (s !== 0 && s !== 6) { c++; if (c === n) { return d; } }
      d = mais(d, 1);
    }
  }
  function datasDaPrevisao(p, de, ate) {
    var r = [], d, m;
    function entra(x) {
      if (x >= de && x <= ate && (!p.inicio || x >= p.inicio) && (!p.fim || x <= p.fim)) { r.push(x); }
    }
    if (p.frequencia === 'mensal') {
      var util = /util/.test(p.dia), n = parseInt(p.dia, 10) || 1;
      for (m = mesDe(de); m <= mesDe(ate); m = mesMais(m, 1)) {
        entra(util ? diaUtil(m, Math.min(n, 20)) : m + '-' + p2(Math.min(Math.max(n, 1), ultimoDia(m))));
      }
    } else if (p.frequencia === 'semanal') {
      var alvo = DIAS.indexOf(p.dia.slice(0, 3));
      if (alvo < 0) { alvo = p.inicio ? semanaDe(p.inicio) : 5; }
      for (d = de; d <= ate; d = mais(d, 1)) { if (semanaDe(d) === alvo) { entra(d); } }
    } else if (p.frequencia === 'escala' && p.inicio) { // "5x1": 5 dias sim, 1 não, contando do início
      var e = p.dia.match(/(\d+)\s*(?:x|por)\s*(\d+)/) || [0, 1, 0], volta = +e[1] + +e[2];
      for (d = de < p.inicio ? p.inicio : de; d <= ate; d = mais(d, 1)) { if (dif(p.inicio, d) % volta < +e[1]) { entra(d); } }
    } else if (p.frequencia === 'quinzenal' && p.inicio) {
      var salto = Math.max(0, Math.ceil(dif(p.inicio, de) / 14));
      for (d = mais(p.inicio, salto * 14); d <= ate; d = mais(d, 14)) { entra(d); }
    } else if (p.frequencia === 'anual' && p.inicio) {
      for (var a = +de.slice(0, 4); a <= +ate.slice(0, 4); a++) { entra(a + p.inicio.slice(4)); }
    } else if (p.inicio) {
      entra(p.inicio);
    }
    return r;
  }

  /* Casa cada data prevista com o lançamento que a realizou, para não contar duas vezes. */
  function casar(db, de, ate) {
    var folga = 50, usados = {}, oc = [];
    db.previsoes.forEach(function (p) {
      datasDaPrevisao(p, mais(de, -folga), mais(ate, folga)).forEach(function (d) {
        oc.push({ previsao: p, data: d, lancamento: null });
      });
    });
    oc.sort(function (a, b) { return a.data < b.data ? -1 : a.data > b.data ? 1 : 0; });
    // textos e datas são preparados uma vez só: esta comparação roda milhares de vezes por tela
    function chave(x) { return { x: x, cat: limpo(x.categoria), pes: limpo(x.pessoa), des: limpo(x.descricao) }; }
    var cedo = mais(de, -2 * folga), tarde = mais(ate, 2 * folga);
    var perto = db.lancamentos.filter(function (l) { return l.vencimento >= cedo && l.vencimento <= tarde; })
      .map(function (l) { var k = chave(l); k.dia = utc(l.vencimento) / 86400000; return k; });
    var chaves = db.previsoes.map(chave);
    oc.forEach(function (o) { o.dia = utc(o.data) / 86400000; o.chave = chaves[db.previsoes.indexOf(o.previsao)]; });
    function passo(serve) {
      oc.forEach(function (o) {
        if (o.lancamento) { return; }
        var jan = janela(o.previsao), melhor = null, dist = jan + 1;
        perto.forEach(function (l, i) {
          var x = Math.abs(o.dia - l.dia);
          if (x < dist && !usados[i] && serve(o.chave, l)) { dist = x; melhor = i; }
        });
        if (melhor !== null) { usados[melhor] = true; o.lancamento = perto[melhor].x; }
      });
    }
    passo(function (p, l) { return l.x.previsao && l.x.previsao === p.x.id; });
    passo(function (p, l) { return !l.x.previsao && l.x.divida && l.x.tipo === 'divida' && l.x.divida === p.x.divida; }); // o banco dá outro nome à parcela
    passo(function (p, l) {
      return !l.x.previsao && l.cat === p.cat && l.pes === p.pes && (p.x.tipo === 'receita' || l.des === p.des);
    });
    return oc.filter(function (o) { return o.data >= de && o.data <= ate; });
  }

  /*
   * A previsão que um lançamento novo realiza: mesma categoria, ainda sem lançamento, a mais perto da data.
   * Com mais de uma na categoria (luz e internet em "Contas da casa"), só vale a de mesmo nome.
   */
  function previsaoPerto(db, categoria, data, nome) {
    var melhor = null, dist = 0, cat = limpo(categoria), mesmas = db.previsoes.filter(function (p) { return limpo(p.categoria) === cat; });
    var iguais = mesmas.filter(function (p) { return limpo(p.descricao) === limpo(nome); }), valem = iguais.length ? iguais : mesmas.length === 1 ? mesmas : [];
    if (!valem.length) { return null; }
    casar(db, mais(data, -45), mais(data, 45)).forEach(function (o) {
      var x = Math.abs(dif(o.data, data));
      if (o.lancamento || valem.indexOf(o.previsao) < 0 || x > janela(o.previsao)) { return; }
      if (!melhor || x < dist) { melhor = o; dist = x; }
    });
    return melhor;
  }

  // ---------- caixa ----------
  /*
   * Saldo de cada conta: o informado na abertura do dia, mais o que se moveu desde então.
   * Transferência: valor negativo na conta de onde saiu, positivo na conta onde entrou.
   * Pagamento de fatura fica fora, porque a compra no cartão já sai na data da fatura.
   */
  function saldoHoje(db, hoje) {
    var total = 0, ref = '', porConta = {}, contas = [];
    db.contas.forEach(function (c) {
      if (c.tipo === 'cartao') { return; }
      total += c.saldo;
      contas.push(porConta[limpo(c.conta)] = { conta: c.conta, pessoa: c.pessoa, saldoEm: c.saldoEm, saldo: c.saldo });
      if (c.saldoEm > ref) { ref = c.saldoEm; }
    });
    db.lancamentos.forEach(function (l) {
      if (!l.pago || l.pago > hoje || (l.tipo === 'neutro' && /fatura/.test(limpo(l.categoria)))) { return; }
      var v = l.tipo === 'neutro' || entra(l.tipo) ? l.valor : -l.valor, c = porConta[limpo(l.conta)], desde = (c && c.saldoEm) || ref;
      if (l.pago >= desde) { total += v; if (c) { c.saldo += v; } }
    });
    return { total: total, desde: ref, contas: contas };
  }

  /* Tudo que ainda vai entrar ou sair: lançamentos sem pagamento e previsões ainda sem lançamento. */
  function emAberto(db, hoje, ate) {
    var cartoes = {}, itens = [];
    db.contas.forEach(function (c) { if (c.tipo === 'cartao') { cartoes[limpo(c.conta)] = true; } });
    function junta(o) {
      o.atrasado = o.data < hoje;
      // venceu depois do último extrato: pode já ter sido pago, só não chegou na planilha
      o.conferir = o.atrasado && !!db.config.ate && o.data > db.config.ate;
      if (o.data <= ate) { itens.push(o); }
    }
    db.lancamentos.forEach(function (l) {
      if (l.tipo === 'neutro' || (l.pago && l.pago <= hoje)) { return; }
      junta({
        data: l.vencimento, descricao: l.descricao, categoria: l.categoria, pessoa: l.pessoa, valor: l.valor,
        entrada: entra(l.tipo), tipo: l.tipo, conta: l.conta, cartao: !!cartoes[limpo(l.conta)], parcela: l.parcela, previsto: false
      });
    });
    casar(db, mais(hoje, -DIAS_ATRASO), ate).forEach(function (o) {
      var p = o.previsao;
      if (o.lancamento || p.tipo === 'neutro' || (p.frequencia === 'escala' && o.data < hoje)) { return; } // média por dia: o que passou vale pelo extrato
      junta({
        data: o.data, descricao: p.descricao, categoria: p.categoria, pessoa: p.pessoa, valor: p.valor,
        entrada: entra(p.tipo), tipo: p.tipo, conta: '', cartao: false, parcela: '', previsto: true
      });
    });
    itens.sort(function (a, b) { return a.data < b.data ? -1 : a.data > b.data ? 1 : b.valor - a.valor; });
    return itens;
  }

  /* Agrupa as compras do cartão na fatura em que vencem. */
  function agruparFaturas(itens) {
    var r = [], faturas = {};
    itens.forEach(function (i) {
      if (!i.cartao) { r.push(i); return; }
      var k = i.conta + '|' + i.data;
      if (!faturas[k]) {
        faturas[k] = {
          data: i.data, descricao: 'Fatura ' + i.conta, categoria: 'Cartão', pessoa: i.pessoa, valor: 0, entrada: false,
          conta: i.conta, cartao: true, previsto: false, atrasado: i.atrasado, conferir: i.conferir, pago: i.pago, itens: []
        };
        r.push(faturas[k]);
      }
      faturas[k].valor += i.valor;
      faturas[k].itens.push(i);
    });
    return r;
  }

  function soma(lista, filtro) {
    return lista.reduce(function (t, i) { return t + (!filtro || filtro(i) ? i.valor : 0); }, 0);
  }

  /*
   * Saldo dia a dia. Regras de prudência:
   * conta atrasada sai hoje; recebimento atrasado não entra na conta até cair de verdade.
   */
  function projetar(db, hoje, ate) {
    var s = saldoHoje(db, hoje).total, itens = emAberto(db, hoje, ate), porDia = {}, dias = [], menor = null, negativo = '';
    itens.forEach(function (i) {
      if (i.entrada && i.atrasado && !i.conferir) { return; }
      var d = i.data < hoje ? hoje : i.data;
      porDia[d] = (porDia[d] || 0) + (i.entrada ? i.valor : -i.valor);
    });
    for (var d = hoje; d <= ate; d = mais(d, 1)) {
      s += porDia[d] || 0;
      dias.push({ data: d, saldo: s, movimento: porDia[d] || 0 });
      if (!menor || s < menor.saldo) { menor = { data: d, saldo: s }; }
      if (s < 0 && !negativo) { negativo = d; }
    }
    return { dias: dias, menor: menor, negativoEm: negativo, itens: itens };
  }

  function mesAtual(db, hoje) {
    var fim = fimDoMes(mesDe(hoje)), pr = projetar(db, hoje, fim), saldo = saldoHoje(db, hoje);
    var receber = soma(pr.itens, function (i) { return i.entrada && (!i.atrasado || i.conferir); });
    var pagar = soma(pr.itens, function (i) { return !i.entrada; });
    return {
      mes: mesDe(hoje), fim: fim, saldo: saldo.total, saldoDesde: saldo.desde, aReceber: receber, aPagar: pagar,
      atrasadas: soma(pr.itens, function (i) { return !i.entrada && i.atrasado && !i.conferir; }),
      receitasAtrasadas: soma(pr.itens, function (i) { return i.entrada && i.atrasado && !i.conferir; }),
      noFim: saldo.total + receber - pagar, negativoEm: pr.negativoEm, menor: pr.menor,
      cobre: !pr.negativoEm && saldo.total + receber - pagar >= 0
    };
  }

  /*
   * Quanto dá para gastar por dia, e até domingo.
   * Olha 30 dias (pega sempre um ciclo inteiro de salário e contas). Para cada dia à frente, divide o que haveria
   * na conta pelos dias até lá; o menor valor manda, porque gastar mais do que ele deixa aquele dia no vermelho.
   * Se a reserva não cabe no período, faz a conta sem ela e avisa.
   */
  function semana(db, hoje) {
    var ate = mais(hoje, HORIZONTE - 1), pr = projetar(db, hoje, ate), w = semanaDe(hoje);
    var domingo = mais(hoje, w === 0 ? 0 : 7 - w), n = dif(hoje, domingo) + 1;
    function ritmo(piso) {
      return pr.dias.reduce(function (r, d, k) { var v = (d.saldo - piso) / (k + 1); return !r || v < r.valor ? { valor: v, data: d.data } : r; }, null);
    }
    var r = ritmo(db.config.reserva), sem = db.config.reserva > 0 && r.valor < 100;
    if (sem) { r = ritmo(0); }
    return {
      ate: domingo, dias: n, valor: Math.max(0, Math.floor(r.valor * n / 100) * 100), porDia: Math.max(0, Math.floor(r.valor / 100) * 100),
      limite: r.data, semReserva: sem, falta: Math.max(0, -pr.menor.saldo), aperto: pr.menor, projecao: pr
    };
  }

  // ---------- DRE ----------
  /*
   * Mês em que o valor conta no resultado. O salário do fim do mês paga as contas do mês seguinte,
   * então o que cai do dia 28 em diante, no grupo Salários do plano, conta lá. Caixa e saldo seguem a data real.
   */
  var VIRA = 28;
  function viraMes(db, cat) { var p = db.porCategoria[limpo(cat)]; return !!p && p.tipo === 'receita' && /^salario/.test(limpo(p.grupo)); }
  function mesConta(db, cat, data) { return +data.slice(8) >= VIRA && viraMes(db, cat) ? mesMais(mesDe(data), 1) : mesDe(data); }
  var JUROS = 'Juros dentro das parcelas';
  /*
   * realizado: já aconteceu. previsto: soma as contas e receitas que faltam.
   * projetado: soma também o dia a dia estimado (só quando o mês típico, dd, é informado).
   */
  function dre(db, mes, hoje, dd) {
    var grupos = [], indice = {}, linhas = {}, atual = mesDe(hoje);
    function grupo(nome, tipo) {
      if (!indice[nome]) { indice[nome] = { nome: nome, tipo: tipo, realizado: 0, previsto: 0, projetado: 0, categorias: [] }; grupos.push(indice[nome]); }
      return indice[nome];
    }
    function linha(cat, tipo, nomeGrupo, limite) {
      var g = grupo(nomeGrupo, tipo), l = { nome: cat, realizado: 0, previsto: 0, projetado: 0, orcamento: limite || 0 };
      g.categorias.push(l);
      return (linhas[limpo(cat)] = { linha: l, grupo: g });
    }
    db.plano.forEach(function (p) { if (p.tipo !== 'neutro') { linha(p.categoria, p.tipo, p.grupo, p.orcamento); } });
    function poe(cat, valor, campos) {
      var x = linhas[limpo(cat)] || (cat === JUROS ? linha(JUROS, 'financeira', 'Juros') : linha(cat || 'Sem categoria', 'despesa', 'Sem categoria'));
      campos.forEach(function (c) { x.linha[c] += valor; x.grupo[c] += valor; });
    }
    function parcela(cat, valor, juros, campos) { poe(cat, valor - juros, campos); if (juros) { poe(JUROS, juros, campos); } }
    db.lancamentos.forEach(function (l) {
      if (l.tipo !== 'neutro' && mesConta(db, l.categoria, l.data) === mes) { parcela(l.categoria, l.valor, l.juros, l.data <= hoje ? ['realizado', 'previsto', 'projetado'] : ['previsto', 'projetado']); }
    });
    if (mes >= atual) {
      previstasDoMes(db, mes, hoje).forEach(function (o) {
        var p = o.previsao;
        parcela(p.categoria, p.valor, jurosPrevisto(db, p, o.data), ['previsto', 'projetado']);
      });
      if (dd) { var e = aindaGasta(dd, mes); Object.keys(e).forEach(function (c) { poe(c, e[c], ['projetado']); }); }
    }
    function total(tipo, campo) {
      return grupos.reduce(function (t, g) { return t + (g.tipo === tipo ? g[campo] : 0); }, 0);
    }
    function fecha(campo) {
      var r = total('receita', campo), c = total('custo', campo), v = total('despesa', campo), f = total('financeira', campo), d = total('divida', campo), i = total('investimento', campo), e = total('emprestimo', campo);
      return { receitas: r, custos: c, bruto: r - c, viver: v, operacional: r - c - v, financeiras: f, despesas: c + v + f, resultado: r - c - v - f, dividas: d, saldoMes: r - c - v - f - d, guardado: i, emprestado: e, sobra: r - c - v - f - d - i + e };
    }
    return { mes: mes, aberto: mes >= atual, grupos: grupos, realizado: fecha('realizado'), previsto: fecha('previsto'), projetado: fecha('projetado') };
  }

  /* Previsões que contam no mês e ainda não viraram lançamento. */
  function previstasDoMes(db, mes, hoje) {
    return casar(db, mesMais(mes, -1) + '-' + VIRA, fimDoMes(mes)).filter(function (o) {
      var p = o.previsao;
      if (o.lancamento || p.tipo === 'neutro' || mesConta(db, p.categoria, o.data) !== mes) { return false; }
      return !(entra(p.tipo) && o.data < hoje && (p.frequencia === 'escala' || !(db.config.ate && o.data > db.config.ate)));
    });
  }
  /* Cada receita e cada conta do mês, uma por uma. O que se repete (entregas) vira uma linha só. */
  function itensDoMes(db, mes, hoje) {
    var r = { entra: [], sai: [] }, por = {};
    function poe(id, x, data, tipo) {
      if (tipo === 'neutro' || tipo === 'emprestimo') { return; }
      if (por[id]) { por[id].valor += x.valor; por[id].vezes++; return; }
      por[id] = { descricao: x.descricao, categoria: x.categoria, data: data, valor: x.valor, vezes: 1 };
      r[entra(tipo) ? 'entra' : 'sai'].push(por[id]);
    }
    db.lancamentos.forEach(function (l, i) { if (mesConta(db, l.categoria, l.data) === mes) { poe('l' + i, l, l.vencimento, l.tipo); } });
    previstasDoMes(db, mes, hoje).forEach(function (o) { poe('p' + db.previsoes.indexOf(o.previsao), o.previsao, o.data, o.previsao.tipo); });
    function ordem(a, b) { return a.data < b.data ? -1 : a.data > b.data ? 1 : b.valor - a.valor; }
    r.entra.sort(ordem); r.sai.sort(ordem);
    return r;
  }

  function despesasDoMes(db, mes, hoje) {
    return db.lancamentos.filter(function (l) { return gasto(l.tipo) && mesDe(l.data) === mes && l.data <= hoje; });
  }
  function porPessoa(db, mes, hoje) {
    var t = {};
    despesasDoMes(db, mes, hoje).forEach(function (l) { t[l.pessoa] = (t[l.pessoa] || 0) + l.valor; });
    return Object.keys(t).map(function (k) { return { nome: k, valor: t[k] }; }).sort(function (a, b) { return b.valor - a.valor; });
  }
  /* As metas de gasto podem ter um mês para começar. Antes dele, nenhum limite vale. */
  function valeMeta(db, mes) { return !db.config.metasDesde || mes >= db.config.metasDesde; }
  function limiteDe(db, cat, mes) { return valeMeta(db, mes) ? (db.porCategoria[limpo(cat)] || {}).orcamento || 0 : 0; }
  function porCategoria(db, mes, hoje) {
    var t = {};
    despesasDoMes(db, mes, hoje).forEach(function (l) { t[l.categoria] = (t[l.categoria] || 0) + l.valor; });
    db.plano.forEach(function (p) { if (gasto(p.tipo) && limiteDe(db, p.categoria, mes) > 0 && !t[p.categoria]) { t[p.categoria] = 0; } });
    return Object.keys(t).map(function (k) {
      return { nome: k, valor: t[k], orcamento: limiteDe(db, k, mes) };
    }).sort(function (a, b) { return b.valor - a.valor; });
  }
  function meses(db, hoje) {
    var m = {}, atual = mesDe(hoje);
    db.lancamentos.forEach(function (l) { if (mesDe(l.data) <= atual) { m[mesDe(l.data)] = 1; } });
    m[atual] = 1;
    return Object.keys(m).sort();
  }
  function pagasNoMes(db, mes, hoje) {
    var cart = {};
    db.contas.forEach(function (c) { if (c.tipo === 'cartao') { cart[limpo(c.conta)] = true; } });
    return agruparFaturas(db.lancamentos.filter(function (l) {
      return l.tipo !== 'neutro' && !entra(l.tipo) && l.pago && l.pago <= hoje && mesDe(l.pago) === mes;
    }).map(function (l) {
      return {
        data: l.pago, descricao: l.descricao, categoria: l.categoria, pessoa: l.pessoa, valor: l.valor, entrada: false,
        conta: l.conta, cartao: !!cart[limpo(l.conta)], parcela: l.parcela, pago: true
      };
    })).sort(function (a, b) { return a.data < b.data ? 1 : a.data > b.data ? -1 : 0; });
  }

  /* O que vira aviso na agenda: contas, faturas, parcelas e depósitos das metas ainda em aberto. */
  function compromissos(db, hoje, ate) {
    return agruparFaturas(emAberto(db, hoje, ate).filter(function (i) { return !i.entrada; }));
  }

  // ---------- metas ----------
  function mesAno(d) { return nomeMes(d) + ' de ' + d.slice(0, 4); }
  /*
   * Guardado = valor inicial + depósitos já feitos para a meta (retirada entra negativa).
   * A data de chegada usa só depósitos previstos de hoje em diante; nada é presumido.
   */
  function metas(db, hoje) {
    return db.metas.map(function (m) {
      var dep = db.lancamentos.filter(function (l) { return l.meta === m.id && l.tipo === 'investimento'; });
      function feito(l) { return l.pago && l.pago <= hoje; }
      var guardado = m.inicial + soma(dep, function (l) { return feito(l) && l.pago >= m.desde; }), falta = Math.max(0, m.alvo - guardado);
      var prev = db.previsoes.filter(function (p) { return p.meta === m.id && p.tipo === 'investimento'; }), vem = [];
      if (falta) {
        vem = dep.filter(function (l) { return !feito(l); }).map(function (l) { return { data: l.vencimento < hoje ? hoje : l.vencimento, valor: l.valor }; });
        casar({ previsoes: prev, lancamentos: dep }, hoje, mais(hoje, 3650)).forEach(function (o) {
          if (!o.lancamento) { vem.push({ data: o.data, valor: o.previsao.valor }); }
        });
        vem.sort(function (a, b) { return a.data < b.data ? -1 : a.data > b.data ? 1 : 0; });
      }
      var junta = guardado, chega = '', mesesComDeposito = {}, seguinte = mesMais(mesDe(hoje), 1);
      vem.forEach(function (v) {
        junta += v.valor;
        if (!chega && junta >= m.alvo) { chega = v.data; }
        if (!m.prazo || v.data <= m.prazo) { mesesComDeposito[mesDe(v.data)] = 1; }
      });
      var porMes = soma(vem, function (v) { return mesDe(v.data) === seguinte; }), precisa = 0;
      if (falta && m.prazo && m.prazo >= hoje) {
        var n = Object.keys(mesesComDeposito).length || Math.max(1, (+m.prazo.slice(0, 4) - +hoje.slice(0, 4)) * 12 + (+m.prazo.slice(5, 7)) - (+hoje.slice(5, 7)));
        precisa = Math.ceil(falta / n / 100) * 100;
      }
      var r = { id: m.id, nome: m.nome, alvo: m.alvo, guardado: guardado, falta: falta, prazo: m.prazo, chegaEm: chega, porMes: porMes, precisaPorMes: precisa,
        parte: Math.max(0, Math.min(1, guardado / m.alvo)) };
      var ritmo = porMes ? 'Com ' + grana(porMes, true) + ' por mês' : 'Com o que está previsto';
      if (!falta) { r.situacao = 'concluida'; r.tom = 'bom'; r.texto = 'Meta alcançada.'; }
      else if (m.prazo && m.prazo < hoje) { r.situacao = 'vencida'; r.tom = 'ruim'; r.texto = 'O prazo passou e ainda faltam ' + grana(falta, true) + '.'; }
      else if (!vem.length) {
        r.situacao = 'sem_plano'; r.tom = 'atencao';
        r.texto = 'Ainda sem depósito previsto.' + (precisa ? ' Para chegar no prazo, guardem ' + grana(precisa, true) + ' por mês.' : '');
      } else if (!chega || (m.prazo && chega > m.prazo)) {
        r.situacao = 'atrasada'; r.tom = 'atencao';
        r.texto = ritmo + (chega ? ', só chega em ' + mesAno(chega) + '.' : ', não chega ao valor.') + (precisa ? ' Para cumprir o prazo, guardem ' + grana(precisa, true) + ' por mês.' : '');
      } else { r.situacao = 'no_ritmo'; r.tom = 'bom'; r.texto = 'No ritmo. ' + ritmo + ', chega em ' + mesAno(chega) + '.'; }
      return r;
    });
  }

  // ---------- dívidas ----------
  function dividas(db, hoje) {
    var lista = db.dividas.map(function (d) {
      var pagas = 0, saldo = d.inicial, pago = 0, prox = null;
      db.lancamentos.forEach(function (l) {
        if (l.divida !== d.id || !l.pago || l.pago > hoje) { return; }
        if (l.tipo === 'divida') { pago += l.valor; }
        if (l.data < d.saldoEm) { return; }
        if (l.tipo === 'divida') { saldo -= l.valor - l.juros; pagas++; } else if (l.tipo === 'emprestimo') { saldo += l.valor; }
      });
      saldo = Math.max(0, saldo);
      var prev = db.previsoes.filter(function (p) { return p.divida === d.id && p.tipo === 'divida'; });
      if (prev.length) {
        casar(db, mais(hoje, -DIAS_ATRASO), mais(hoje, 62)).forEach(function (o) {
          if (prox || prev.indexOf(o.previsao) < 0 || (d.saldoEm && o.data < d.saldoEm) || (o.lancamento && o.lancamento.pago && o.lancamento.pago <= hoje)) { return; }
          prox = { data: o.data, valor: o.lancamento ? o.lancamento.valor : o.previsao.valor };
        });
      }
      var r = { id: d.id, nome: d.nome, credor: d.credor, pessoa: d.pessoa, saldo: saldo, pago: pago, parcela: prox ? prox.valor : 0, proxima: prox ? prox.data : '',
        restantes: Math.max(0, d.restantes - pagas), taxa: d.taxa, jurosMes: Math.round(saldo * d.taxa), semJuros: d.semJuros, situacao: d.situacao, termina: '', tom: 'neutro',
        parte: pago ? pago / (pago + saldo) : 0 };
      if (prox && r.restantes) { r.termina = mesMais(mesDe(prox.data), r.restantes - 1); }
      if (!saldo) { r.grupo = 'quitada'; r.tom = 'bom'; r.texto = 'Quitada.'; }
      else if (prox) {
        r.grupo = 'parcelada'; r.tom = 'bom';
        var varia = prev.some(function (p) { return p.valor !== prev[0].valor; }); // parcelas de valores diferentes: só a próxima é certa
        r.texto = r.restantes > 1 && varia ? 'Faltam ' + r.restantes + ' parcelas. A próxima é de ' + grana(prox.valor) + '. Acaba em ' + mesAno(r.termina) + '.' : r.restantes ? (r.restantes === 1 ? 'Falta 1 parcela' : 'Faltam ' + r.restantes + ' parcelas') + ' de ' + grana(prox.valor, true) + '. Acaba em ' + mesAno(r.termina) + '.' : grana(prox.valor, true) + ' por mês.';
      } else if (/negocia|atras/.test(d.situacao)) { r.grupo = 'negociar'; r.tom = 'atencao'; r.texto = (/negocia/.test(d.situacao) ? 'Em negociação' : 'Atrasada') + '. Fora da previsão até haver um acordo.'; }
      else { r.grupo = 'sem_data'; r.texto = 'Sem data combinada para devolver.'; }
      return r;
    });
    var abertas = lista.filter(function (x) { return x.saldo > 0; }), renda = dre(db, mesMais(mesDe(hoje), 1), hoje).previsto.receitas;
    function junta(campo) { return abertas.reduce(function (t, x) { return t + x[campo]; }, 0); }
    return { lista: lista, total: junta('saldo'), porMes: junta('parcela'), jurosMes: junta('jurosMes'), renda: renda, parte: renda ? junta('parcela') / renda : 0 };
  }
  /* Cabe uma parcela nova? Olha os 3 meses seguintes, já com o dia a dia e as metas. */
  function simularParcela(db, hoje, valor, pv) {
    pv = pv || previsao(db, hoje, 3);
    var ms = pv.meses.map(function (x) { return { mes: x.mes, sobra: x.resultado - x.guardado - valor }; }), menor = null, atual = mesDe(hoje);
    pv.dias.forEach(function (d) {
      var n = (+d.data.slice(0, 4) - +atual.slice(0, 4)) * 12 + (+d.data.slice(5, 7)) - (+atual.slice(5, 7)), s = d.saldo - n * valor;
      if (!menor || s < menor.saldo) { menor = { data: d.data, saldo: s }; }
    });
    var vermelho = ms.filter(function (x) { return x.sobra < 0; });
    return { valor: valor, meses: ms, menor: menor, cabe: menor.saldo < 0 ? 'nao' : vermelho.length || menor.saldo < db.config.reserva ? 'aperta' : 'sim' };
  }

  // ---------- próximos meses ----------
  /*
   * Gasto do dia a dia num mês típico: a mediana dos últimos 3 meses fechados, por categoria.
   * Mediana, e não média, para um conserto fora do comum não virar rotina.
   * Fica de fora o que já é contado à parte: conta prevista e compra parcelada.
   * Mês cortado no começo dos extratos não serve de exemplo: pareceria barato demais.
   */
  function diaADia(db, hoje) {
    var atual = mesDe(hoje), ini = db.config.inicio, cheio = !ini ? '' : ini.slice(8) === '01' ? mesDe(ini) : mesMais(mesDe(ini), 1);
    var ms = meses(db, hoje).filter(function (m) { return m < atual && m >= cheio; }).slice(-3), fixos = [], r = { tipico: {}, doMes: {}, meses: ms.length, janela: 0, porDia: 0, metas: {}, combinado: {}, desde: db.config.metasDesde };
    var corte = db.config.ate && db.config.ate < hoje ? db.config.ate : hoje, solto = {};
    casar(db, (ms[0] || (ini ? mesDe(ini) : atual)) + '-01', fimDoMes(atual)).forEach(function (o) { if (o.lancamento) { fixos.push(o.lancamento); } });
    db.lancamentos.forEach(function (l) {
      if (!gasto(l.tipo) || l.parcela || l.previsao || fixos.indexOf(l) >= 0) { return; }
      if (!ms.length && ini && l.data >= ini && l.data <= corte) { solto[l.categoria] = (solto[l.categoria] || 0) + l.valor; }
      var m = r.doMes[mesDe(l.data)] = r.doMes[mesDe(l.data)] || {};
      m[l.categoria] = (m[l.categoria] || 0) + l.valor;
      if (mesDe(l.data) === atual && l.data <= corte) { r.porDia += l.valor; }
    });
    r.porDia = mesDe(corte) === atual && +corte.slice(8) >= 5 ? Math.round(r.porDia / +corte.slice(8)) : 0; // ritmo do mês, só com 5 dias ou mais
    var n = ini ? dif(ini, corte) + 1 : 0;
    if (!ms.length && n >= 14) { // nenhum mês inteiro ainda: leva o ritmo do período para 30 dias
      r.janela = n;
      Object.keys(solto).forEach(function (c) { var x = Math.round(solto[c] / n * 30); if (x > 0) { r.tipico[c] = x; } });
      return comMetas(db, r);
    }
    if (!ms.length) { return comMetas(db, r); } // sem histórico, valem só as metas de gasto
    var cats = {};
    ms.forEach(function (m) { Object.keys(r.doMes[m] || {}).forEach(function (c) { cats[c] = 1; }); });
    Object.keys(cats).forEach(function (c) {
      var v = ms.map(function (m) { return (r.doMes[m] || {})[c] || 0; }).sort(function (a, b) { return a - b; }), k = v.length >> 1;
      var x = v.length % 2 ? v[k] : Math.round((v[k - 1] + v[k]) / 2);
      if (x > 0) { r.tipico[c] = x; }
    });
    return comMetas(db, r);
  }
  /*
   * Onde há meta de gasto, ela vale no lugar do gasto típico: a previsão mostra o combinado, não o hábito.
   * Categoria com conta prevista fica de fora, porque a conta já entra por inteiro.
   */
  function comMetas(db, r) {
    var prevista = {};
    db.previsoes.forEach(function (p) { prevista[limpo(p.categoria)] = 1; });
    Object.keys(r.tipico).forEach(function (c) { r.combinado[c] = r.tipico[c]; });
    db.plano.forEach(function (p) {
      if (p.zerada) { delete r.combinado[p.categoria]; }
      else if (gasto(p.tipo) && p.orcamento > 0 && !prevista[limpo(p.categoria)]) { r.combinado[p.categoria] = r.metas[p.categoria] = p.orcamento; }
    });
    return r;
  }
  /* Quanto do mês típico, ou do combinado, ainda falta gastar no mês, por categoria. */
  function aindaGasta(dd, mes) {
    var ja = dd.doMes[mes] || {}, e = {}, base = !dd.desde || mes >= dd.desde ? dd.combinado : dd.tipico;
    Object.keys(base).forEach(function (c) { var x = Math.max(0, base[c] - (ja[c] || 0)); if (x) { e[c] = x; } });
    return e;
  }
  /*
   * Mês atual e os n seguintes. Resultado = receitas - contas e parcelas - dia a dia estimado.
   * As parcelas de dívida entram inteiras aqui: é o que sobra no bolso. Na DRE só o juro é despesa.
   * No saldo, o dia a dia sai um pouco por dia, mesmo se for no cartão: erra para o lado seguro.
   */
  function previsao(db, hoje, n) {
    var atual = mesDe(hoje), ultimo = mesMais(atual, n || 3), dd = diaADia(db, hoje), pr = projetar(db, hoje, fimDoMes(ultimo)), lista = [], porMes = {};
    for (var m = atual; m <= ultimo; m = mesMais(m, 1)) {
      var d = dre(db, m, hoje, dd), x = d.previsto, total = d.projetado.despesas - x.despesas, cats = [], naMeta = 0;
      d.grupos.forEach(function (g) {
        g.categorias.forEach(function (c) { if (dd.metas[c.nome] && valeMeta(db, m)) { naMeta += c.projetado - c.previsto; }
          if (c.projetado) { cats.push({ nome: c.nome, tipo: g.tipo, valor: c.projetado, estimado: c.projetado - c.previsto }); } });
      });
      porMes[m] = { mes: m, receitas: x.receitas, contas: x.despesas + x.dividas, dividas: x.dividas, diaADia: total, naMeta: naMeta, resultado: x.saldoMes - total, guardado: x.guardado, dre: d,
        saldoFim: 0, menor: null, categorias: cats, dias: m === atual ? dif(hoje, fimDoMes(m)) + 1 : ultimoDia(m),
        fluxo: { inicio: 0, entra: 0, emprestado: 0, gastos: 0, diaADia: total, dividas: 0, guardado: 0, fim: 0 } };
      lista.push(porMes[m]);
    }
    // caixa: conta na data em que o dinheiro se move (a compra no cartão sai no dia da fatura)
    pr.itens.forEach(function (i) {
      if (i.entrada && i.atrasado && !i.conferir) { return; }
      var f = porMes[mesDe(i.data < hoje ? hoje : i.data)].fluxo;
      f[i.tipo === 'receita' ? 'entra' : i.tipo === 'emprestimo' ? 'emprestado' : i.tipo === 'divida' ? 'dividas' : i.tipo === 'investimento' ? 'guardado' : 'gastos'] += i.valor;
    });
    var ja = 0, k = 0, mes = '', menor = null, negativo = '';
    var dias = pr.dias.map(function (x) {
      var pm = porMes[mesDe(x.data)];
      if (pm.mes !== mes) { if (mes) { ja += porMes[mes].diaADia; } mes = pm.mes; k = 0; }
      k++;
      var y = { data: x.data, movimento: x.movimento, saldo: x.saldo - ja - Math.round(pm.diaADia * k / pm.dias) };
      pm.saldoFim = y.saldo;
      if (!pm.menor || y.saldo < pm.menor.saldo) { pm.menor = { data: y.data, saldo: y.saldo }; }
      if (!menor || y.saldo < menor.saldo) { menor = { data: y.data, saldo: y.saldo }; }
      if (y.saldo < 0 && !negativo) { negativo = y.data; }
      return y;
    });
    var caixa = saldoHoje(db, hoje).total;
    lista.forEach(function (x) { x.fluxo.inicio = caixa; x.fluxo.fim = caixa = x.saldoFim; });
    return { atual: lista[0], meses: lista.slice(1), dias: dias, menor: menor, negativoEm: negativo, historico: dd.meses, janela: dd.janela };
  }

  // ---------- avisos automáticos ----------
  function recados(db, hoje) {
    var r = [], m = mesAtual(db, hoje), s = semana(db, hoje), mes = mesDe(hoje), ant = mesMais(mes, -1), pode = temPrevisao(db);
    if (db.config.ate && dif(db.config.ate, hoje) > 8) { r.push({ tom: 'atencao', texto: 'Os extratos vão só até ' + br(db.config.ate) + '. Está na hora de mandar os novos.' }); }
    if (m.negativoEm) {
      r.push({ tom: 'ruim', texto: 'O saldo fica negativo em ' + br(m.negativoEm) + '. Vale adiar algum gasto ou antecipar um recebimento.' });
    } else if (pode && s.aperto.saldo < 0) {
      r.push({ tom: 'ruim', texto: 'As contas deste mês cabem, mas o saldo fica negativo em ' + br(s.projecao.negativoEm) + '.' });
    } else if (pode && s.aperto.saldo < db.config.reserva) {
      r.push({ tom: 'atencao', texto: 'O dia mais apertado é ' + br(s.aperto.data) + ', com ' + grana(s.aperto.saldo, true) + ' na conta, abaixo da reserva de vocês.' });
    }
    var ruins = !pode ? [] : previsao(db, hoje, 3).meses.filter(function (x) { return x.resultado < 0; });
    if (ruins.length) {
      r.push({ tom: 'atencao', texto: 'Pela previsão, ' + ruins.map(function (x) { return nomeMes(x.mes); }).join(', ').replace(/, ([^,]*)$/, ' e $1') + (ruins.length > 1 ? ' devem fechar' : ' deve fechar') + ' no vermelho.' });
    }
    if (valeMeta(db, mes)) {
      porCategoria(db, mes, hoje).forEach(function (c) {
        if (c.valor > 0 && db.porCategoria[limpo(c.nome)] && db.porCategoria[limpo(c.nome)].zerada) { r.push({ tom: 'atencao', texto: c.nome + ': o combinado era não gastar, e já foram ' + grana(c.valor) + ' neste mês.' }); }
      });
    }
    if (m.atrasadas > 0) {
      r.push({ tom: 'ruim', texto: 'Tem ' + grana(m.atrasadas) + ' em contas vencidas sem pagamento registrado.' });
    }
    if (m.receitasAtrasadas > 0) {
      r.push({ tom: 'atencao', texto: grana(m.receitasAtrasadas) + ' que eram esperados ainda não caíram. Não estou contando com eles.' });
    }
    porCategoria(db, mes, hoje).filter(function (c) { return c.orcamento > 0 && c.valor >= c.orcamento * 0.85; })
      .sort(function (a, b) { return b.valor / b.orcamento - a.valor / a.orcamento; }).slice(0, 2).forEach(function (c) {
        r.push(c.valor > c.orcamento
          ? { tom: 'ruim', texto: c.nome + ' passou da meta em ' + grana(c.valor - c.orcamento) + '.' }
          : { tom: 'atencao', texto: c.nome + ' já usou ' + Math.round(c.valor / c.orcamento * 100) + '% da meta do mês.' });
      });
    // compara o mesmo pedaço dos dois meses, para não comparar meio mês com mês inteiro
    var corte = ant + '-' + p2(Math.min(+hoje.slice(8, 10), ultimoDia(ant)));
    var agora = soma(despesasDoMes(db, mes, hoje)), antes = soma(despesasDoMes(db, ant, corte));
    if (db.config.inicio > ant + '-01') { antes = 0; } // o mês anterior está incompleto: não dá para comparar
    if (antes > 0 && Math.abs(agora - antes) / antes >= 0.05) {
      var menos = agora < antes;
      r.push({ tom: menos ? 'bom' : 'atencao', texto: 'Até hoje vocês gastaram ' + grana(Math.abs(agora - antes), true) + (menos ? ' a menos' : ' a mais') + ' do que no mesmo ponto de ' + nomeMes(ant) + '.' });
    }
    if (!pode) { r.push({ tom: 'neutro', texto: 'Para prever os próximos meses, faltam as contas fixas e o que vocês vão receber.' }); }
    if (!r.length) { r.push({ tom: 'bom', texto: 'Tudo em dia: contas cobertas e nenhum limite perto de estourar.' }); }
    return r;
  }

  // ---------- perguntas que o próprio cálculo responde ----------
  // do mais específico para o mais geral: a primeira lista que servir decide a categoria
  var APELIDOS = {
    delivery: ['ifood', 'delivery', '99 food', 'pedir .*(lanche|lanches|pizza|comida|hamburguer|acai|marmita|esfiha|sushi)'],
    restaurantes: ['ifood', 'delivery', 'restaurantes?', 'lanches?', 'lanchonetes?', 'pizza', 'hamburguer', 'marmita', 'acai', 'comida', 'comer fora', 'jantar', 'almoco'],
    padaria: ['padaria', 'paes', 'pao', 'doces?', 'sorvete', 'bolo', 'chocolate'],
    beleza: ['unhas?', 'cabelo', 'barbeiro', 'barbearia', 'salao', 'shampoo', 'xampu', 'maquiagem', 'sobrancelha', 'cosmeticos?', 'cremes?', 'hidratante', 'perfumes?', 'cuidados'],
    roupas: ['roupas?', 'calcas?', 'vestidos?', 'blusas?', 'camisas?', 'camisetas?', 'tenis', 'sapatos?', 'sandalias?', 'calcados?'],
    emagrecimento: ['emagrec\\w*', 'emagrecer', 'suplementos?', 'whey', 'shake', 'fit'],
    'outras compras': ['presentes?', 'shopee', 'mercado livre', 'papelaria'],
    pet: ['pet', 'petshop', 'racao', 'veterinario'],
    combustivel: ['gasolina', 'combustivel', 'posto', 'abastecer', 'etanol', 'alcool'],
    'compras pessoais': ['roupas?', 'tenis', 'sapatos?', 'presentes?', 'shopee', 'mercado livre'],
    mercado: ['mercado', 'supermercado', 'feira', 'compras de casa', 'compras do mes'], transporte: ['gasolina', 'combustivel', 'uber', 'transporte', 'moto', 'carro'],
    lazer: ['lazer', 'cinema', 'passeio', 'viagem'],
    saude: ['farmacia', 'remedio', 'medico', 'saude'], farmacia: ['farmacia', 'remedio'], assinaturas: ['assinatura', 'netflix', 'streaming', 'spotify'],
    moradia: ['aluguel', 'condominio', 'moradia'], contas: ['luz', 'energia', 'agua', 'internet', 'gas']
  };
  function acharCategoria(db, q) {
    var achou = null, ps = db.plano.filter(function (p) { return p.tipo !== 'neutro'; });
    if (!/mercado livre/.test(q)) { ps.forEach(function (p) { if (!achou && q.indexOf(limpo(p.categoria)) >= 0) { achou = p.categoria; } }); }
    Object.keys(APELIDOS).forEach(function (k) {
      if (achou || !APELIDOS[k].some(function (a) { return new RegExp('\\b' + a + '\\b').test(q); })) { return; }
      var p = ps.filter(function (x) { return new RegExp('\\b' + k).test(limpo(x.categoria)); })[0];
      if (p) { achou = p.categoria; }
    });
    return achou;
  }
  /* Meta de gasto da categoria no mês: quanto já foi e quanto resta. Sem meta, devolve null. */
  function metaDeGasto(db, hoje, cat) {
    var c = cat && porCategoria(db, mesDe(hoje), hoje).filter(function (x) { return x.nome === cat && x.orcamento > 0; })[0];
    return c ? { nome: c.nome, meta: c.orcamento, usado: c.valor, resta: c.orcamento - c.valor, dias: dif(hoje, fimDoMes(mesDe(hoje))) } : null;
  }
  /* A meta de guardar dinheiro citada pelo nome na pergunta. */
  function metaCitada(db, q) {
    return db.metas.filter(function (x) {
      return limpo(x.nome).split(/[^a-z0-9]+/).some(function (w) { return w.length > 3 && new RegExp('\\b' + w + '\\b').test(q); });
    })[0];
  }
  function acharMes(q, hoje) {
    var atual = mesDe(hoje);
    if (/mes passado|ultimo mes|mes anterior/.test(q)) { return mesMais(atual, -1); }
    for (var i = 0; i < 12; i++) {
      if (new RegExp('\\b' + limpo(MESES[i]) + '\\b').test(q)) {
        var m = atual.slice(0, 4) + '-' + p2(i + 1);
        return m > atual ? mesMais(m, -12) : m;
      }
    }
    return atual;
  }
  function acharValor(q) {
    var m = q.match(/(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?\s*(mil\b)?/);
    if (!m) { return 0; }
    var v = parseInt(m[1].replace(/\./g, ''), 10) * 100 + (m[2] ? parseInt((m[2] + '0').slice(0, 2), 10) : 0);
    return m[3] ? v * 1000 : v;
  }

  function responder(db, hoje, pergunta) {
    var q = limpo(pergunta), m = mesAtual(db, hoje), cat, mes, v;
    function ok(texto, tom) { return { texto: texto, tom: tom || 'neutro' }; }
    var pode = temPrevisao(db);
    function naoSei() { return ok('Ainda não dá para dizer: faltam as contas fixas e o que vocês vão receber. Hoje vocês têm ' + grana(m.saldo) + ' somando as contas.', 'atencao'); }

    // "cabe um acordo de 350 por mês?"
    if (/parcela|prestac|acordo|por mes/.test(q) && /cabe|posso|podemos|da pra|da para|consigo|conseguimos/.test(q)) {
      v = acharValor(q.replace(/\b\d+ ?(x|vezes|parcelas|prestacoes)\b|\bdia \d+/g, ''));
      if (v > 0) {
        if (!pode) { return naoSei(); }
        var sp = simularParcela(db, hoje, v), pior = sp.meses.reduce(function (a, b) { return b.sobra < a.sobra ? b : a; });
        if (sp.cabe === 'nao') { return ok('Não cabe. Com mais ' + grana(v) + ' por mês, o saldo chega a ' + grana(sp.menor.saldo, true) + ' em ' + br(sp.menor.data) + '.', 'ruim'); }
        if (sp.cabe === 'aperta') { return ok('Aperta. ' + (pior.sobra < 0 ? nomeMes(pior.mes).replace(/^./, function (c) { return c.toUpperCase(); }) + ' fecharia faltando ' + grana(-pior.sobra, true) + '.' : 'Em ' + br(sp.menor.data) + ' o saldo fica em ' + grana(sp.menor.saldo, true) + ', abaixo da reserva.'), 'atencao'); }
        return ok('Cabe. Com mais ' + grana(v) + ' por mês, ' + nomeMes(pior.mes) + ' ainda fecha sobrando ' + grana(pior.sobra, true) + ', já com as metas e o dia a dia.', 'bom');
      }
    }

    // "queria pedir um lanche de 40, passa da meta?" e "como está a meta de mercado?"
    var mg = /gastei|gastamos|gastou|\b(contas?|boletos?|faturas?)\b/.test(q) || metaCitada(db, q) ? null : metaDeGasto(db, hoje, acharCategoria(db, q));
    if (mg) {
      v = acharValor(q.replace(/\bdia \d+|\b\d+ (dias?|semanas?|mes(es)?)\b|\b99 food\b/g, ''));
      var restam = mg.dias ? ' para ' + (mg.dias === 1 ? 'o último dia' : 'os ' + mg.dias + ' dias que faltam') + ' do mês' : '', ate0 = mg.nome + ' está em ' + grana(mg.usado, true) + ' de ' + grana(mg.meta, true) + ' neste mês. ';
      if (v > 0 && /compr|gast|ped(ir|ido)|abastec|cabe|posso|podemos|da pra|da para|consigo|quer|vou|vamos|extrapol|estour|pass(a|ar)\b|meta/.test(q)) {
        var vai = mg.usado + v, ap = semana(db, hoje).aperto, t = vai > mg.meta ? 'ruim' : vai >= mg.meta * 0.85 ? 'atencao' : 'bom';
        var fala = mg.resta < 0 ? 'A meta já passou. ' + ate0 + 'Com mais ' + grana(v, true) + ', passa em ' + grana(vai - mg.meta, true) + '.'
          : vai > mg.meta ? 'Passa da meta. ' + ate0 + 'Com mais ' + grana(v, true) + ', vai a ' + grana(vai, true) + ', ' + grana(vai - mg.meta, true) + ' acima.'
          : (t === 'bom' ? 'Cabe na meta. ' : 'Cabe, mas fica no limite. ') + ate0 + 'Com mais ' + grana(v, true) + ', sobram ' + grana(mg.meta - vai, true) + restam + '.';
        if (pode && ap.saldo - v < 0) { fala += ' E o dinheiro não dá: em ' + br(ap.data) + ' faltariam ' + grana(v - ap.saldo, true) + ' na conta.'; t = 'ruim'; }
        return ok(fala, t);
      }
      if (!v && /\bmetas?\b|limite|teto|extrapol|estour|quanto.*(ainda|posso|podemos|resta|sobra|cabe|da pra|da para)/.test(q)) {
        return ok(ate0 + (mg.resta < 0 ? 'Já passou ' + grana(-mg.resta, true) + '.' : 'Ainda cabem ' + grana(mg.resta, true) + restam + (mg.dias > 1 ? ', uns ' + grana(Math.floor(mg.resta / mg.dias / 100) * 100, true) + ' por dia.' : '.')), mg.resta < 0 ? 'ruim' : mg.resta < mg.meta * 0.15 ? 'atencao' : 'bom');
      }
    }

    if (/\bdividas?\b|\bdev(emos|endo|o)\b/.test(q)) {
      var dv = dividas(db, hoje), ab = dv.lista.filter(function (x) { return x.saldo > 0; });
      if (!dv.lista.length) { return ok('As dívidas ainda não foram cadastradas na planilha.'); }
      if (!ab.length) { return ok('Nenhuma dívida em aberto na planilha.', 'bom'); }
      return ok('No total, faltam ' + grana(dv.total) + '. Por mês, as parcelas somam ' + grana(dv.porMes) + '.\n' + ab.map(function (x) { return x.nome + ': ' + grana(x.saldo, true) + '. ' + x.texto; }).join('\n'));
    }

    // metas que só começam mais adiante, e categoria em que combinaram não gastar
    var pc = /gastei|gastamos|gastou/.test(q) || metaCitada(db, q) ? null : db.porCategoria[limpo(acharCategoria(db, q) || '')], antes = '';
    if (pc && pc.zerada) { antes = (valeMeta(db, m.mes) ? 'O combinado é não gastar com ' : 'A partir de ' + nomeMes(db.config.metasDesde) + ', o combinado é não gastar com ') + pc.categoria + '. '; }
    else if (pc && pc.orcamento > 0 && !valeMeta(db, m.mes)) {
      antes = 'As metas começam em ' + nomeMes(db.config.metasDesde) + '. ' + pc.categoria + ' já está em ' + grana(soma(despesasDoMes(db, m.mes, hoje), function (l) { return limpo(l.categoria) === limpo(pc.categoria); }), true) + ' em ' + nomeMes(m.mes) + ', e a meta será de ' + grana(pc.orcamento, true) + ' por mês. ';
      if (/\bmetas?\b|limite|teto/.test(q) && !acharValor(q)) { return ok(antes.trim()); }
    }

    // "dá para comprar algo de 300 reais?"
    v = /(comprar|gastar|cabe|posso|podemos|da pra|da para|consigo)/.test(q) && !/\b(contas?|boletos?|faturas?)\b/.test(q)
      ? acharValor(q.replace(/\bdia \d+|\b\d+ (dias?|semanas?|mes(es)?)\b/g, '')) : 0;
    if (v > 0) {
      if (!pode) { return naoSei(); }
      var s0 = semana(db, hoje), resta = s0.aperto.saldo - v;
      if (resta >= db.config.reserva) {
        return ok(antes + 'Dá, sim. Gastando ' + grana(v) + ' hoje, o dia mais apertado dos próximos 30 (' + br(s0.aperto.data) + ') ainda fecha com ' + grana(resta) + '.', 'bom');
      }
      if (resta >= 0) {
        return ok(antes + 'Dá, mas aperta. Em ' + br(s0.aperto.data) + ' vocês ficariam com ' + grana(resta) + ', abaixo da reserva de ' + grana(db.config.reserva) + '.', 'atencao');
      }
      return ok(antes + 'Melhor esperar. Com esse gasto, faltariam ' + grana(-resta) + ' em ' + br(s0.aperto.data) + '.', 'ruim');
    }

    if (/previs|proximos (\d |tres )?meses|mes que vem|proximo mes/.test(q) && !/\b(contas?|boletos?|faturas?)\b|receber/.test(q)) {
      if (!pode) { return naoSei(); }
      var pv = previsao(db, hoje, 3), quais = /mes que vem|proximo mes/.test(q) ? pv.meses.slice(0, 1) : pv.meses;
      if (quais.length === 1) {
        var x1 = quais[0], livre = x1.receitas - x1.contas - x1.guardado;
        return ok('Em ' + nomeMes(x1.mes) + ' devem entrar ' + grana(x1.receitas, true) + ', e as contas somam ' + grana(x1.contas + x1.guardado, true) + '. ' + (livre > 0 ? 'Sobram ' + grana(livre, true) + ' para o dia a dia, ' + grana(Math.floor(livre / x1.dias / 100) * 100, true) + ' por dia. ' : 'Faltam ' + grana(-livre, true) + ' só para as contas. ') +
          (x1.naMeta ? 'Seguindo as metas de gasto' : 'No ritmo de antes') + ', o mês fecha com ' + (x1.resultado >= 0 ? 'superávit' : 'déficit') + ' de ' + grana(Math.abs(x1.resultado), true) + '.', x1.resultado < 0 ? 'atencao' : 'bom');
      }
      return ok('Pela previsão:\n' + quais.map(function (x) {
        return nomeMes(x.mes) + ': ' + (x.resultado >= 0 ? 'superávit' : 'déficit') + ' de ' + grana(Math.abs(x.resultado), true) + ', com ' + grana(x.saldoFim, true) + ' na conta no fim';
      }).join('\n') + '\nJá conta o dia a dia' + (quais[0].naMeta ? ', pelas metas de gasto.' : ' no ritmo de antes.'), quais.some(function (x) { return x.resultado < 0 || x.saldoFim < 0; }) ? 'atencao' : 'bom');
    }

    if (/\bmetas?\b/.test(q) || (/falta|quando|guard|junt|cheg/.test(q) && !/gast|\b(contas?|boletos?|faturas?)\b/.test(q))) {
      var ms = metas(db, hoje), nomeada = metaCitada(db, q), citada = nomeada && ms.filter(function (x) { return x.id === nomeada.id; })[0];
      if (citada) {
        return ok(citada.nome + ': guardados ' + grana(citada.guardado) + ' de ' + grana(citada.alvo) + (citada.falta ? ', faltam ' + grana(citada.falta) : '') + '. ' + citada.texto, citada.tom);
      }
      if (/\bmetas?\b/.test(q)) {
        var gs = porCategoria(db, m.mes, hoje).filter(function (c) { return c.orcamento > 0; });
        if (gs.length && (!ms.length || /gast/.test(q))) {
          return ok('Metas de gasto de ' + nomeMes(m.mes) + ':\n' + gs.map(function (c) { return c.nome + ': ' + grana(c.valor, true) + ' de ' + grana(c.orcamento, true) + (c.valor > c.orcamento ? ' (passou)' : ''); }).join('\n'), gs.some(function (c) { return c.valor > c.orcamento; }) ? 'ruim' : 'bom');
        }
        var virao = valeMeta(db, m.mes) ? [] : db.plano.filter(function (p) { return gasto(p.tipo) && p.orcamento > 0; });
        if (virao.length && (!ms.length || /gast/.test(q))) {
          return ok('As metas de gasto começam em ' + nomeMes(db.config.metasDesde) + ':\n' + virao.map(function (p) { return p.categoria + ': ' + grana(p.orcamento, true); }).join('\n'));
        }
        if (!ms.length) { return ok('Vocês ainda não têm metas cadastradas.'); }
        return ok(ms.map(function (x) { return x.nome + ' (' + Math.floor(x.parte * 100) + '%): ' + x.texto; }).join('\n'), ms.some(function (x) { return x.tom !== 'bom'; }) ? 'atencao' : 'bom');
      }
    }

    if (/quanto.*(posso|podemos|da pra|da para|pode).*gastar|quanto.*gastar|limite da semana/.test(q)) {
      if (!pode) { return naoSei(); }
      var s = semana(db, hoje);
      if (s.valor <= 0) { return ok('Nada além das contas, por enquanto. O dia mais apertado é ' + br(s.aperto.data) + ', com ' + grana(s.aperto.saldo) + '.', 'ruim'); }
      if (/hoje/.test(q)) { return ok('Hoje dá para gastar até ' + grana(s.porDia) + ', já separando as contas dos próximos 30 dias.', 'bom'); }
      return ok('Até domingo (' + br(s.ate) + ') dá para gastar ' + grana(s.valor) + (s.dias > 1 ? ', ou ' + grana(s.porDia, true) + ' por dia' : '') + '. Isso já separa as contas dos próximos 30 dias' + (s.semReserva ? ', mas não a reserva,' : ' e a reserva,') + ' e inclui mercado, gasolina e lazer.', s.semReserva ? 'atencao' : 'bom');
    }

    if (/\b(quais|que|lista|proxim\w*|vencem?|faltam?)\b.*(conta|boleto|fatura)|conta.*(vence|a pagar)/.test(q)) {
      var ate = /semana/.test(q) ? semana(db, hoje).ate : m.fim;
      var lst = agruparFaturas(emAberto(db, hoje, ate).filter(function (i) { return !i.entrada; }));
      if (!lst.length) { return !pode ? naoSei() : ok('Nenhuma conta em aberto até ' + br(ate) + '.', 'bom'); }
      return ok('Até ' + br(ate) + ' são ' + grana(soma(lst)) + ' em ' + lst.length + (lst.length === 1 ? ' conta:\n' : ' contas:\n') + lst.slice(0, 8).map(function (i) {
        return br(i.data) + '  ' + i.descricao + ': ' + grana(i.valor) + (i.atrasado ? ' (vencida)' : '');
      }).join('\n') + (lst.length > 8 ? '\ne mais ' + (lst.length - 8) + '.' : ''));
    }

    if (/(pagar|cobrir|quitar).*(conta|boleto|fatura|tudo|mes)|conta.*(cabem|fecham)/.test(q)) {
      if (!pode) { return naoSei(); }
      if (m.aPagar === 0) { return ok('Não há mais contas em aberto em ' + nomeMes(m.mes) + '.', 'bom'); }
      if (m.cobre) {
        return ok('Dá, sim. Faltam ' + grana(m.aPagar) + ' em contas até ' + br(m.fim) + '. Com o saldo de hoje e o que ainda entra, sobram ' + grana(m.noFim) + ', antes dos gastos do dia a dia.', 'bom');
      }
      if (m.noFim >= 0) {
        return ok('No mês cabe, mas as datas não ajudam: em ' + br(m.negativoEm) + ' o saldo fica negativo antes de entrar mais dinheiro. No dia ' + br(m.fim) + ' sobram ' + grana(m.noFim) + '.', 'atencao');
      }
      return ok('Não dá com o que está previsto. Faltam ' + grana(-m.noFim) + ' para cobrir as contas até ' + br(m.fim) + '.', 'ruim');
    }

    if (/quanto.*(gast|foi|deu)|gastamos|gastei|gastou/.test(q)) {
      cat = acharCategoria(db, q); mes = acharMes(q, hoje);
      if (cat) {
        v = soma(despesasDoMes(db, mes, hoje), function (l) { return limpo(l.categoria) === limpo(cat); });
        var orc = limiteDe(db, cat, mes);
        return ok(cat + ' em ' + nomeMes(mes) + ': ' + grana(v) + '.' + (orc ? (v > orc ? ' Passou ' + grana(v - orc) + ' da meta.' : ' Ainda cabem ' + grana(orc - v) + ' na meta.') : ''), orc && v > orc ? 'ruim' : 'neutro');
      }
      return ok('Em ' + nomeMes(mes) + (mes === m.mes ? ', até hoje,' : '') + ' vocês gastaram ' + grana(soma(despesasDoMes(db, mes, hoje))) + '.');
    }

    if (/onde.*(gast|dinheiro)|maior(es)? gasto|mais gast|gast.*mais/.test(q)) {
      mes = acharMes(q, hoje);
      var top = porCategoria(db, mes, hoje).filter(function (c) { return c.valor > 0; }).slice(0, 3);
      if (!top.length) { return ok('Ainda não há gastos em ' + nomeMes(mes) + '.'); }
      return ok('Os maiores gastos de ' + nomeMes(mes) + ':\n' + top.map(function (c, i) { return (i + 1) + '. ' + c.nome + ': ' + grana(c.valor); }).join('\n'));
    }

    if (/receber|vai entrar|entrar ainda|quanto.*ganh|salario/.test(q)) {
      var ent = emAberto(db, hoje, m.fim).filter(function (i) { return i.entrada && !i.atrasado; });
      if (!ent.length) { return !pode ? naoSei() : ok('Nada mais previsto para entrar até ' + br(m.fim) + '.'); }
      return ok('Até ' + br(m.fim) + ' ainda entram ' + grana(soma(ent)) + ':\n' + ent.map(function (i) { return br(i.data) + '  ' + i.descricao + ': ' + grana(i.valor); }).join('\n'), 'bom');
    }

    if (/sobr|resultado|dre|fechar o mes|fim do mes/.test(q)) {
      mes = acharMes(q, hoje);
      var d = dre(db, mes, hoje), f = d.aberto && pode ? d.previsto : d.realizado;
      return ok((d.aberto ? (pode ? 'A previsão é fechar ' : 'Até hoje, ') : 'Fechou ') + nomeMes(mes) + (d.aberto && !pode ? ' está com ' : ' com ') + (f.saldoMes >= 0 ? 'superávit de ' : 'déficit de ') + grana(Math.abs(f.saldoMes)) + ': entraram ' + grana(f.receitas) + ' e saíram ' + grana(f.despesas + f.dividas) + (f.dividas ? ', já com as parcelas das dívidas' : '') + '.' + (d.aberto && pode ? ' Não estou contando gastos do dia a dia que ainda não aconteceram.' : ''), f.saldoMes >= 0 ? 'bom' : 'ruim');
    }

    if (/saldo|na conta|temos hoje|dinheiro temos/.test(q)) {
      return ok('Hoje vocês têm ' + grana(m.saldo) + ' somando as contas.', m.saldo >= 0 ? 'bom' : 'ruim');
    }
    return null;
  }

  // ---------- saídas prontas ----------
  /* Formato fixo, para o painel da família ler depois sem mexer no app. Valores em reais. */
  function indicadores(db, hoje) {
    var m = mesAtual(db, hoje), s = semana(db, hoje), d = dre(db, m.mes, hoje);
    function r(c) { return Math.round(c) / 100; }
    return {
      versao: 1, data: hoje, mes: m.mes,
      caixa: { saldo: r(m.saldo), aReceber: r(m.aReceber), aPagar: r(m.aPagar), fimDoMes: r(m.noFim), contasCobertas: m.cobre, negativoEm: m.negativoEm || null },
      semana: { ate: s.ate, podeGastar: r(s.valor), porDia: r(s.porDia), falta: r(s.falta) },
      resultado: { realizado: r(d.realizado.resultado), previsto: r(d.previsto.resultado), receitas: r(d.previsto.receitas), despesas: r(d.previsto.despesas) },
      dividas: (function (x) { return { total: r(x.total), porMes: r(x.porMes), jurosPorMes: r(x.jurosMes) }; })(dividas(db, hoje)),
      recados: recados(db, hoje),
      previsao: previsao(db, hoje, 3).meses.map(function (x) {
        return { mes: x.mes, receitas: r(x.receitas), contas: r(x.contas), diaADia: r(x.diaADia), resultado: r(x.resultado), guardado: r(x.guardado), saldoFim: r(x.saldoFim) };
      }),
      metas: metas(db, hoje).map(function (x) {
        return { nome: x.nome, alvo: r(x.alvo), guardado: r(x.guardado), falta: r(x.falta), prazo: x.prazo || null, chegaEm: x.chegaEm || null, situacao: x.situacao };
      })
    };
  }

  /* O que a IA enxerga: só totais. Nenhuma descrição de compra, conta, banco ou nome. */
  function resumoParaIA(db, hoje) {
    var i = indicadores(db, hoje), mes = i.mes, ant = mesMais(mes, -1);
    function cats(x, corte) {
      return porCategoria(db, x, corte).map(function (c) {
        var o = { categoria: c.nome, gasto: c.valor / 100 };
        if (c.orcamento) { o.limite = c.orcamento / 100; }
        return o;
      });
    }
    return {
      hoje: hoje, caixa: i.caixa, semana: i.semana, resultado_do_mes: i.resultado, dividas: i.dividas,
      gastos_mes_atual_ate_hoje: cats(mes, hoje), gastos_mes_anterior_completo: cats(ant, hoje),
      avisos: i.recados.map(function (x) { return x.texto; })
    };
  }

  return {
    preparar: preparar, mesConta: mesConta, viraMes: viraMes, temPrevisao: temPrevisao, saldoHoje: saldoHoje, emAberto: emAberto, agruparFaturas: agruparFaturas, projetar: projetar,
    mesAtual: mesAtual, semana: semana, dre: dre, porPessoa: porPessoa, porCategoria: porCategoria, meses: meses,
    metaDeGasto: metaDeGasto, valeMeta: valeMeta, itensDoMes: itensDoMes, pagasNoMes: pagasNoMes, recados: recados, responder: responder, indicadores: indicadores, resumoParaIA: resumoParaIA,
    dividas: dividas, simularParcela: simularParcela, gasto: gasto, entra: entra, JUROS: JUROS, diaADia: diaADia, previsao: previsao, compromissos: compromissos, metas: metas, casar: casar, previsaoPerto: previsaoPerto, datasDaPrevisao: datasDaPrevisao, soma: soma,
    util: { mais: mais, dif: dif, mesDe: mesDe, mesMais: mesMais, fimDoMes: fimDoMes, nomeMes: nomeMes, br: br, grana: grana, limpo: limpo, lerValor: lerValor, semanaDe: semanaDe, p2: p2, ultimoDia: ultimoDia, diaUtil: diaUtil }
  };
})();
if (typeof module !== 'undefined') { module.exports = LF; }
