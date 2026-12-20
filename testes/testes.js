var saida = [], falhas = 0;
function igual(nome, veio, esperado) {
  var a = JSON.stringify(veio), b = JSON.stringify(esperado), ok = a === b;
  if (!ok) { falhas++; }
  saida.push((ok ? 'ok    ' : 'FALHA ') + nome + (ok ? '' : '\n        veio ' + a + '\n        era  ' + b));
}
var U = LF.util, HOJE = '2026-12-19'; // sábado

// Cenário pequeno, com a conta feita à mão
function base() {
  return {
    config: { reserva: 200 },
    plano: [
      { categoria: 'Salário', grupo: 'Receitas', tipo: 'Receita' }, { categoria: 'Renda extra', grupo: 'Receitas', tipo: 'Receita' },
      { categoria: 'Moradia', grupo: 'Casa', tipo: 'Despesa' }, { categoria: 'Mercado', grupo: 'Essenciais', tipo: 'Despesa', orcamento: 500 },
      { categoria: 'Compras pessoais', grupo: 'Estilo de vida', tipo: 'Despesa' },
      { categoria: 'Reserva', grupo: 'Guardado', tipo: 'Investimento' }, { categoria: 'Transferência', grupo: 'Fora', tipo: 'Neutro' }],
    contas: [{ conta: 'Banco', tipo: 'Conta', saldo: 1000, saldoEm: '2026-12-15' }, { conta: 'Cartão X', tipo: 'Cartão' }],
    previsoes: [
      { id: 'S', descricao: 'Salário', categoria: 'Salário', pessoa: 'Beto', valor: 2000, frequencia: 'Mensal', dia: '28', inicio: '2026-11-01' },
      { id: 'E', descricao: 'Entregas', categoria: 'Renda extra', pessoa: 'Beto', valor: 100, frequencia: 'Semanal', dia: 'sex', inicio: '2026-12-01' },
      { id: 'A', descricao: 'Aluguel', categoria: 'Moradia', pessoa: 'Casa', valor: 900, frequencia: 'Mensal', dia: '22', inicio: '2026-11-01' }],
    lancamentos: [
      { id: 1, data: '2026-11-28', descricao: 'Pix empresa', categoria: 'Salário', valor: 2000, pessoa: 'Beto', conta: 'Banco', pago: '2026-11-28' },
      { id: 2, data: '2026-11-22', descricao: 'Aluguel', categoria: 'Moradia', valor: 900, pessoa: 'Casa', conta: 'Banco', pago: '2026-11-22', previsao: 'A' },
      { id: 3, data: '2026-12-04', descricao: 'Entregas', categoria: 'Renda extra', valor: 120, pessoa: 'Beto', conta: 'Banco', pago: '2026-12-04' },
      { id: 4, data: '2026-12-11', descricao: 'Entregas', categoria: 'Renda extra', valor: 90, pessoa: 'Beto', conta: 'Banco', pago: '2026-12-11' },
      { id: 5, data: '2026-12-16', descricao: 'Mercado', categoria: 'Mercado', valor: 150.55, pessoa: 'Casa', conta: 'Banco', pago: '2026-12-16' },
      { id: 6, data: '2026-12-12', descricao: 'Loja', categoria: 'Compras pessoais', valor: 300, pessoa: 'Ana', conta: 'Cartão X', vencimento: '2026-12-26' },
      { id: 7, data: '2026-12-16', descricao: 'Entre contas', categoria: 'Transferência', valor: 400, conta: 'Banco', pago: '2026-12-16' },
      { id: 8, data: '2026-12-16', descricao: 'Entre contas', categoria: 'Transferência', valor: -400, conta: 'Banco', pago: '2026-12-16' }]
  };
}
var db = LF.preparar(base());

igual('dinheiro positivo', U.grana(123456), 'R$\u00a01.234,56');
igual('dinheiro negativo', U.grana(-5), '\u2212R$\u00a00,05');
igual('fevereiro bissexto', U.fimDoMes('2028-02'), '2028-02-29');
igual('mês anterior vira o ano', U.mesMais('2026-01', -1), '2025-12');
igual('5º dia útil de dez/2026', U.diaUtil('2026-12', 5), '2026-12-07');
igual('dia 31 em mês curto', LF.datasDaPrevisao({ frequencia: 'mensal', dia: '31' }, '2026-02-01', '2026-02-28'), ['2026-02-28']);
igual('quinzenal conta do início', LF.datasDaPrevisao({ frequencia: 'quinzenal', inicio: '2026-12-04' }, '2026-12-10', '2027-01-10'), ['2026-12-18', '2027-01-01']);
igual('semanal só sextas', LF.datasDaPrevisao({ frequencia: 'semanal', dia: 'sex' }, '2026-12-19', '2026-12-31'), ['2026-12-25']);

// saldo: 1000 - 150,55 (movimentos desde 15/12); transferência não mexe
igual('saldo de hoje', LF.saldoHoje(db, HOJE).total, 84945);
igual('saldo de cada conta, com transferência e fatura', (function () {
  function l(c, v, conta) { return { id: c + v + conta, data: '2026-12-19', descricao: c, categoria: c, valor: v, conta: conta, pago: '2026-12-19' }; }
  var x = LF.saldoHoje(LF.preparar({ config: {}, plano: [['Bico', 'Receita'], ['Mercado', 'Despesa'], ['Transferência', 'Neutro'], ['Pagamento de fatura', 'Neutro']].map(function (p) { return { categoria: p[0], grupo: 'G', tipo: p[1] }; }),
    contas: [{ conta: 'A', tipo: 'Conta', saldo: 100, saldoEm: '2026-12-19' }, { conta: 'Dinheiro', tipo: 'Conta', saldo: 0, saldoEm: '2026-12-19' }, { conta: 'X', tipo: 'Cartão' }],
    lancamentos: [l('Bico', 50, 'A'), l('Mercado', 20, 'Dinheiro'), l('Transferência', -60, 'A'), l('Transferência', 60, 'Dinheiro'), l('Pagamento de fatura', 30, 'A')] }), HOJE);
  return x.contas.map(function (c) { return c.conta + ' ' + c.saldo / 100; }).concat(x.total / 100);
})(), ['A 90', 'Dinheiro 40', 130]);
var m = LF.mesAtual(db, HOJE);
// a receber: 28/12 salário 2000 + 25/12 entregas 100; a de 18/12 atrasou e não conta
igual('a receber até o fim do mês', m.aReceber, 210000);
igual('receita atrasada fica fora', m.receitasAtrasadas, 10000);
// a pagar: aluguel 900 + cartão 300
igual('a pagar até o fim do mês', m.aPagar, 120000);
igual('fim do mês', m.noFim, 84945 + 210000 - 120000);
igual('saldo negativo no dia do aluguel', m.negativoEm, '2026-12-22');
igual('por isso não cobre', m.cobre, false);
igual('semana: sem folga', LF.semana(db, HOJE).valor, 0);

// DRE de dezembro
var d = LF.dre(db, '2026-12', HOJE);
function pega(f) { return { receitas: f.receitas, despesas: f.despesas, resultado: f.resultado, guardado: f.guardado, sobra: f.sobra }; }
igual('DRE realizada', pega(d.realizado), { receitas: 21000, despesas: 45055, resultado: -24055, guardado: 0, sobra: -24055 });
igual('DRE prevista', pega(d.previsto), { receitas: 231000, despesas: 135055, resultado: 95945, guardado: 0, sobra: 95945 });
igual('DRE de mês fechado não usa previsão', LF.dre(db, '2026-11', HOJE).previsto.resultado, 110000);
igual('despesa do cartão conta na data da compra', LF.porCategoria(db, '2026-12', HOJE)[0], { nome: 'Compras pessoais', valor: 30000, orcamento: 0 });

// conta prevista não duplica quando o lançamento chega
var b2 = base(); b2.lancamentos.push({ id: 8, data: '2026-12-21', descricao: 'ALUGUEL', categoria: 'Moradia', valor: 910, pessoa: 'Casa', conta: 'Banco', vencimento: '2026-12-21' });
igual('aluguel lançado substitui o previsto', LF.mesAtual(LF.preparar(b2), HOJE).aPagar, 121000);
// conta vencida entra como atrasada
var b3 = base(); b3.lancamentos.push({ id: 9, data: '2026-12-10', descricao: 'Boleto', categoria: 'Mercado', valor: 50, pessoa: 'Casa', conta: 'Banco' });
igual('conta vencida sem pagamento', LF.mesAtual(LF.preparar(b3), HOJE).atrasadas, 5000);
// semana com folga: saldo 5000
var b4 = base(); b4.contas[0].saldo = 5000;
var s4 = LF.semana(LF.preparar(b4), HOJE);
// 30 dias (até 17/01): 4849,45 + 2000 + 4 sextas (25,01,08,15) 400 - 900 - 300 - reserva 200 = 5849,45; /30*2 = 389,96
igual('semana com folga', [s4.ate, s4.dias, s4.valor, s4.porDia, s4.limite, s4.semReserva], ['2026-12-20', 2, 38900, 19400, '2027-01-17', false]);
// saldo 2000: o dia que manda é 27/12, com 2000 - 150,55 - 900 + 100 - 300 = 749,45; menos 200 de reserva, em 9 dias
var b4b = base(); b4b.contas[0].saldo = 2000; var s4b = LF.semana(LF.preparar(b4b), HOJE);
igual('o dia apertado manda no limite por dia', [s4b.porDia, s4b.limite, s4b.semReserva], [6100, '2026-12-27', false]);
// saldo 1450: sobram 199,45 em 27/12, menos que a reserva de 200; a conta sai sem ela
var b4c = base(); b4c.contas[0].saldo = 1450; var s4c = LF.semana(LF.preparar(b4c), HOJE);
igual('reserva que não cabe é avisada', [s4c.porDia, s4c.limite, s4c.semReserva, s4c.falta], [2200, '2026-12-27', true, 0]);
// dezembro até 19/12: (150,55 + 300) / 19
igual('ritmo do dia a dia no mês', LF.diaADia(db, HOJE).porDia, 2371);
// conta por conta soma o mesmo que o resumo do mês, com salário virando o mês e com metas
[db, (function () { var b = base(); b.plano[0].grupo = 'Salários'; return LF.preparar(b); })()].forEach(function (x, n) {
  LF.previsao(x, HOJE, 3).meses.forEach(function (y) {
    var t = LF.itensDoMes(x, y.mes, HOJE);
    igual('conta por conta fecha em ' + y.mes + ', caso ' + n, [LF.soma(t.entra), LF.soma(t.sai)], [y.receitas, y.contas + y.guardado]);
  });
});
igual('entregas viram uma linha só', LF.itensDoMes(db, '2027-01', HOJE).entra.map(function (x) { return x.descricao + ' ' + x.vezes + 'x ' + x.valor / 100; }), ['Entregas 5x 500', 'Salário 1x 2000']);

// fatura agrupada
var fat = LF.agruparFaturas(LF.emAberto(db, HOJE, '2026-12-31')).filter(function (i) { return i.cartao; });
igual('fatura do cartão agrupada', [fat.length, fat[0].descricao, fat[0].valor], [1, 'Fatura Cartão X', 30000]);
igual('categoria desconhecida avisa', LF.preparar({ lancamentos: [{ data: '2026-12-01', categoria: 'Xis', descricao: 'teste', valor: 1 }] }).avisos.length, 1);

// perguntas
function r(q, x) { var a = LF.responder(x || db, HOJE, q); return a ? a.texto.replace(/\u00a0/g, ' ') : null; }
function tem(nome, q, trecho, x) { var t = r(q, x); igual(nome + ' → "' + q + '"', !!t && t.indexOf(trecho) >= 0 ? true : t, true); }
tem('pagar contas', 'Dá pra pagar as contas desse mês?', 'em 22/12 o saldo fica negativo');
tem('pagar contas, outro jeito', 'vamos conseguir pagar tudo esse mes?', 'em 22/12 o saldo fica negativo');
tem('gastar semana', 'quanto podemos gastar essa semana?', 'R$ 389,00', LF.preparar(b4));
tem('compra específica', 'dá pra comprar um tênis de 300 reais?', 'Melhor esperar');
tem('compra que cabe', 'posso gastar 1,5 mil?', 'Dá, sim', LF.preparar(b4));
tem('categoria', 'quanto gastamos de supermercado esse mês?', 'R$ 150,55');
tem('mês passado', 'quanto gastei mês passado?', 'R$ 900,00');
tem('lista de contas', 'quais contas vencem esse mês?', 'Fatura Cartão X: R$ 300,00');
tem('maiores gastos', 'onde estamos gastando mais?', '1. Compras pessoais');
tem('receber', 'quanto ainda vamos receber?', 'R$ 2.100,00');
tem('saldo', 'qual o saldo?', 'R$ 849,45');
tem('fechar o mês', 'quanto vai sobrar no fim do mês?', 'R$ 959,45');
igual('fora do assunto vai para a IA', r('me dá uma dica para economizar'), null);

// metas: hoje é 19/12/2026
function comMeta(meta, prevs, lancs) {
  var b = base(); b.metas = [Object.assign({ id: 'M', nome: 'Viagem de férias', alvo: 1000, guardado: 100, desde: '2026-11-01', prazo: '2027-03-31' }, meta)];
  (prevs || []).forEach(function (v, i) { b.previsoes.push({ id: 'G' + i, descricao: 'Guardar', categoria: 'Reserva', pessoa: 'Casa', valor: v, frequencia: 'Mensal', dia: '10', inicio: '2026-11-01', meta: 'M' }); });
  (lancs || []).forEach(function (l, i) { b.lancamentos.push({ id: 'g' + i, data: l[0], descricao: 'Guardar', categoria: 'Reserva', pessoa: 'Casa', conta: 'Banco', valor: l[1], pago: l[2] === undefined ? l[0] : l[2], previsao: l[3] || '', meta: 'M' }); });
  return LF.preparar(b);
}
function umaMeta(d) { var x = LF.metas(d, HOJE)[0]; return [x.situacao, x.guardado / 100, x.falta / 100, x.chegaEm, x.precisaPorMes / 100]; }
var dep = [['2026-11-10', 200, undefined, 'G0'], ['2026-12-10', 200, undefined, 'G0']];
// 100 + 400 = 500; faltam 500; 10/01, 10/02 e 10/03 a 200 chegam a 1100 em março
igual('meta no ritmo', umaMeta(comMeta({}, [200], dep)), ['no_ritmo', 500, 500, '2027-03-10', 167]);
// prazo em fevereiro: só 2 depósitos, precisa de 250
igual('meta atrasada diz quanto guardar', umaMeta(comMeta({ prazo: '2027-02-28' }, [200], dep)), ['atrasada', 500, 500, '2027-03-10', 250]);
igual('meta sem depósito previsto', umaMeta(comMeta({})), ['sem_plano', 100, 900, '', 300]);
igual('meta alcançada', umaMeta(comMeta({ guardado: 600 }, [200], dep)), ['concluida', 1000, 0, '', 0]);
igual('prazo vencido', umaMeta(comMeta({ prazo: '2026-12-01' }, [200], dep))[0], 'vencida');
igual('retirada diminui o guardado', umaMeta(comMeta({}, [], [['2026-12-01', 200], ['2026-12-15', -50]]))[1], 250);
igual('depósito antes do início não conta de novo', umaMeta(comMeta({}, [], [['2026-10-10', 200]]))[1], 100);
igual('depósito marcado e ainda não feito', umaMeta(comMeta({}, [], [['2026-12-28', 900, '']])), ['no_ritmo', 100, 900, '2026-12-28', 900]);
igual('meta sem prazo', umaMeta(comMeta({ prazo: '' }, [200], dep)), ['no_ritmo', 500, 500, '2027-03-10', 0]);
var dbm = comMeta({}, [200], dep);
tem('pergunta da meta pelo nome', 'quanto falta pra viagem?', 'faltam R$ 500,00', dbm);
tem('todas as metas', 'como estão as metas?', 'Viagem de férias (50%)', dbm);
tem('gasto com viagem não é meta', 'quanto gastamos com viagem?', 'vocês gastaram', dbm);
tem('conta que falta não é meta', 'quais contas faltam?', 'Aluguel', dbm);
igual('compromissos: só o que sai', LF.compromissos(dbm, HOJE, '2027-01-12').map(function (c) { return c.data + ' ' + c.descricao + ' ' + c.valor / 100; }), ['2026-12-22 Aluguel 900', '2026-12-26 Fatura Cartão X 300', '2027-01-10 Guardar 200']);

// semana no vermelho: o dia mais apertado é 26/12, com 849,45 - 900 + 100 - 300 = -250,55
igual('quanto falta na semana', LF.semana(db, HOJE).falta, 25055);
igual('com folga não falta nada', LF.semana(LF.preparar(b4), HOJE).falta, 0);

// próximos meses. Mercado: 400, 1000 e 600; o mês típico é 600
function comHistorico(extra, meta) {
  var b = base(); b.plano[3].orcamento = meta || '';
  [['2026-09-10', 400], ['2026-10-10', 1000], ['2026-11-10', 600]].concat(extra || []).forEach(function (x, i) {
    b.lancamentos.push({ id: 'h' + i, data: x[0], descricao: 'Compra', categoria: 'Mercado', valor: x[1], pessoa: 'Casa', conta: 'Banco', vencimento: x[0], pago: x[2] ? '' : x[0], parcela: x[2] || '' });
  });
  return LF.preparar(b);
}
var pv = LF.previsao(comHistorico(), HOJE, 3);
function resumo(x) { return [x.mes, x.receitas / 100, x.contas / 100, x.diaADia / 100, x.resultado / 100, x.saldoFim / 100]; }
// dezembro: já gastou 150,55 de mercado, faltam 449,45 para o típico
igual('previsão do mês atual', resumo(pv.atual), ['2026-12', 2310, 1350.55, 449.45, 510, 1300]);
// janeiro tem 5 sextas; fevereiro e março, 4
igual('previsão de 3 meses', pv.meses.map(resumo), [['2027-01', 2500, 900, 600, 1000, 2300], ['2027-02', 2400, 900, 600, 900, 3200], ['2027-03', 2400, 900, 600, 900, 4100]]);
igual('aluguel não entra no dia a dia', Object.keys(LF.diaADia(comHistorico(), HOJE).tipico), ['Mercado']);
var par = LF.previsao(comHistorico([['2026-11-15', 100, '1/3'], ['2027-01-15', 100, '3/3']]), HOJE, 3).meses;
igual('parcela pesa só no mês em que cai', par.map(function (x) { return [x.contas / 100, x.diaADia / 100]; }), [[1000, 600], [900, 600], [900, 600]]);
var zero = { config: {}, plano: [{ categoria: 'Mercado', grupo: 'E', tipo: 'Despesa', orcamento: 500 }], lancamentos: [], previsoes: [], contas: [{ conta: 'B', tipo: 'Conta', saldo: 1000, saldoEm: HOJE }] };
var pz = LF.previsao(LF.preparar(zero), HOJE, 3);
igual('sem histórico usa o limite, e mostra o dia em que acaba', [pz.meses.map(function (x) { return x.resultado / 100; }), pz.meses[2].saldoFim / 100, pz.negativoEm], [[-500, -500, -500], -1000, '2027-02-01']);
igual('sem previsão cadastrada não fala do futuro', [LF.temPrevisao(LF.preparar(zero)), LF.recados(LF.preparar(zero), HOJE).map(function (x) { return x.texto; }),
  ['dá para pagar as contas?', 'quanto podemos gastar esta semana?', 'posso comprar algo de 300?', 'quais contas vencem este mês?', 'quanto vamos receber?'].map(function (q) { return /^Ainda não dá para dizer/.test(LF.responder(LF.preparar(zero), HOJE, q).texto); }),
  LF.responder(LF.preparar(zero), HOJE, 'quanto devemos no total?').texto], [false, ['Para prever os próximos meses, faltam as contas fixas e o que vocês vão receber.'], [true, true, true, true, true], 'As dívidas ainda não foram cadastradas na planilha.']);
zero.plano.push({ categoria: 'Bico', grupo: 'R', tipo: 'Receita' }, { categoria: 'Luz', grupo: 'C', tipo: 'Despesa' });
zero.previsoes = ['Bico', 'Luz'].map(function (c, i) { return { id: 'Z' + i, descricao: c, categoria: c, valor: 1, frequencia: 'Mensal', dia: '5', inicio: '2027-01-01' }; });
igual('avisa mês no vermelho', LF.recados(LF.preparar(zero), HOJE).some(function (x) { return /janeiro, fevereiro e março devem fechar no vermelho/.test(x.texto); }), true);
// meta de gasto: o dia a dia usa 500, o combinado, e não os 600 de costume; dezembro já gastou 150,55
var pm = LF.previsao(comHistorico(null, 500), HOJE, 3);
igual('com meta, a previsão usa a meta', [pm.atual].concat(pm.meses).map(function (x) { return [x.diaADia / 100, x.naMeta / 100, x.resultado / 100]; }), [[349.45, 349.45, 610], [500, 500, 1100], [500, 500, 1000], [500, 500, 1000]]);
igual('sem meta, nada conta como meta', pv.meses[0].naMeta, 0);
igual('categoria com conta prevista não vira meta do dia a dia', (function () { var b = base(); b.plano[2].orcamento = 950; return Object.keys(LF.diaADia(LF.preparar(b), HOJE).metas); })(), ['Mercado']);
// metas que começam em janeiro: dezembro fica no costume (600 - 150,55) e não tem limite
var bj = function (meta) { var b = base(); b.config.metasDesde = '2027-01'; b.contas[0].saldo = 5000; b.plano[3].orcamento = meta; return b; };
var pj = (function () { var d = comHistorico(null, 500); d.config.metasDesde = '2027-01'; return LF.previsao(d, HOJE, 3); })();
igual('meta com mês para começar', [pj.atual].concat(pj.meses).map(function (x) { return [x.diaADia / 100, x.naMeta / 100]; }), [[449.45, 0], [500, 500], [500, 500], [500, 500]]);
igual('antes de começar não há limite', [LF.metaDeGasto(LF.preparar(bj(500)), HOJE, 'Mercado'), LF.metaDeGasto(LF.preparar(bj(500)), '2027-01-03', 'Mercado').resta, LF.recados(LF.preparar(bj(100)), HOJE).some(function (x) { return /meta/.test(x.texto); })], [null, 50000, false]);
tem('compra antes de as metas começarem', 'posso gastar 100 no mercado?', 'As metas começam em janeiro. Mercado já está em R$ 151 em dezembro, e a meta será de R$ 500 por mês. Dá, sim.', LF.preparar(bj(500)));
tem('lista das metas que vêm', 'quais são as metas de gasto?', 'As metas de gasto começam em janeiro:\nMercado: R$ 500', LF.preparar(bj(500)));
// zero escrito: combinaram não gastar
var nada = LF.previsao(comHistorico(null, '0'), HOJE, 3);
igual('combinado de não gastar sai da previsão', [nada.atual].concat(nada.meses).map(function (x) { return x.diaADia; }), [0, 0, 0, 0]);
igual('avisa gasto no que foi cortado', LF.recados(LF.preparar((function () { var b = base(); b.plano[3].orcamento = 0; return b; })()), HOJE).some(function (x) { return /Mercado: o combinado era não gastar, e já foram R\$.150,55/.test(x.texto); }), true);
tem('pergunta sobre o que foi cortado', 'posso gastar 100 no mercado?', 'O combinado é não gastar com Mercado.', (function () { var b = base(); b.plano[3].orcamento = 0; b.contas[0].saldo = 5000; return LF.preparar(b); })());
igual('parcelas de valores diferentes', (function () {
  var b = base(); b.plano.push({ categoria: 'Parceladas', grupo: 'D', tipo: 'Dívida' });
  b.dividas = [{ id: 'VX', nome: 'Loja', saldo: 178.82, saldoEm: HOJE, porMes: 102.78, restantes: '3' }];
  [['PX', 102.78, '2027-01-01', '2027-01-31'], ['PY', 38.02, '2027-02-01', '2027-03-31']].forEach(function (p) { b.previsoes.push({ id: p[0], descricao: 'Loja', categoria: 'Parceladas', valor: p[1], frequencia: 'Mensal', dia: '6', inicio: p[2], fim: p[3], divida: 'VX' }); });
  var d = LF.preparar(b), x = LF.dividas(d, HOJE).lista[0];
  return [x.saldo, x.proxima, x.texto.replace(/\u00a0/g, ' '), LF.previsao(d, HOJE, 3).meses.map(function (m) { return m.dividas; })];
})(), [17882, '2027-01-06', 'Faltam 3 parcelas. A próxima é de R$ 102,78. Acaba em março de 2027.', [10278, 3802, 3802]]);
tem('meta com hífen no nome', 'quanto falta pro ar-condicionado?', 'Ar-condicionado: guardados R$ 0,00 de R$ 2.500,00', (function () { var b = base(); b.metas = [{ id: 'M1', nome: 'Ar-condicionado', alvo: 2500, guardado: 0, desde: '2027-01-01', prazo: '2027-12-31' }]; return LF.preparar(b); })());
// saldo 5000, meta de mercado 500 e 150,55 já gastos
tem('compra cabe na meta', 'queria fazer uma compra de mercado de 100 reais', 'Cabe na meta. Mercado está em R$ 151 de R$ 500 neste mês. Com mais R$ 100, sobram R$ 249 para os 12 dias que faltam do mês.', LF.preparar(b4));
tem('compra fica no limite', 'posso gastar 300 no supermercado?', 'Cabe, mas fica no limite.', LF.preparar(b4));
tem('compra passa da meta', 'vou gastar 400 no mercado, vai extrapolar a meta?', 'Passa da meta. Mercado está em R$ 151 de R$ 500 neste mês. Com mais R$ 400, vai a R$ 551, R$ 51 acima.', LF.preparar(b4));
tem('cabe na meta, mas não no caixa', 'posso gastar 100 no mercado?', 'E o dinheiro não dá: em 26/12 faltariam', db);
tem('como está a meta', 'como está a meta de mercado?', 'Ainda cabem R$ 349 para os 12 dias que faltam do mês, uns R$ 29 por dia.', LF.preparar(b4));
tem('quanto ainda cabe', 'quanto ainda posso gastar de mercado?', 'Ainda cabem R$ 349', LF.preparar(b4));
tem('todas as metas de gasto', 'como estão as metas?', 'Mercado: R$ 151 de R$ 500', LF.preparar(b4));
tem('meta já estourada', 'posso gastar 50 no mercado?', 'A meta já passou.', (function () { var b = base(); b.contas[0].saldo = 5000; b.plano[3].orcamento = 100; return LF.preparar(b); })());
// lanche, pedido e restaurante em categorias diferentes
(function () {
  var b = base(); b.contas[0].saldo = 5000;
  [['Restaurantes e lanches', 400], ['Delivery', 300], ['Combustível', 500], ['Beleza e cuidados', 200], ['Padaria e doces', 100], ['Roupas e calçados', 80], ['Emagrecimento', 60], ['Outras compras', 50]].forEach(function (c) { b.plano.push({ categoria: c[0], grupo: 'V', tipo: 'Despesa', orcamento: c[1] }); });
  var x = LF.preparar(b);
  igual('cada pergunta acha a categoria certa', ['quero comprar um lanche de 40', 'queria pedir um lanche de 40', 'posso pedir ifood de 40?', 'vou abastecer 40 reais', 'posso fazer a unha de 40?', 'posso comprar um bolo de 40?', 'beleza, posso pedir uma pizza de 40?', 'posso gastar 40 no mercado?', 'cabe um delivery de 40?', 'posso comprar um creme de 40?', 'queria comprar uma blusa de 40', 'posso comprar um suplemento de 40 para emagrecer?', 'posso gastar 40 num presente?', 'cabe 40 no mercado livre?'].map(function (q) { return (/(?:\. )(.+?) está em/.exec(r(q, x)) || [])[1]; }),
    ['Restaurantes e lanches', 'Delivery', 'Delivery', 'Combustível', 'Beleza e cuidados', 'Padaria e doces', 'Delivery', 'Mercado', 'Delivery', 'Beleza e cuidados', 'Roupas e calçados', 'Emagrecimento', 'Outras compras', 'Outras compras']);
})();
tem('pergunta da previsão', 'qual a previsão dos próximos 3 meses?', 'janeiro: superávit de R$ 1.000', comHistorico());
tem('mês que vem', 'como fica o mês que vem?', 'Em janeiro devem entrar', comHistorico());
tem('mês que vem fecha no azul', 'como fica o mês que vem?', 'o mês fecha com superávit', comHistorico());
tem('contas do mês que vem não é previsão', 'quais contas vencem no próximo mês?', 'Aluguel', comHistorico());

// DRE profissional e dívidas. Moto: deve 1000 em 01/12, parcela 110, 1% ao mês
function comDivida() {
  var b = base();
  b.plano.push({ categoria: 'Combustível', grupo: 'Trabalho', tipo: 'Custo' }, { categoria: 'Tarifas', grupo: 'Juros', tipo: 'Financeira' },
    { categoria: 'Financiamentos', grupo: 'Dívidas', tipo: 'Dívida' }, { categoria: 'Empréstimo recebido', grupo: 'Emprestado', tipo: 'Empréstimo' });
  b.dividas = [{ id: 'V1', nome: 'Moto', credor: 'Banco', saldo: 1000, saldoEm: '2026-12-01', porMes: 110, restantes: '10', juros: 1, situacao: 'Em dia' },
    { id: 'V2', nome: 'Família', saldo: 3000, saldoEm: '2026-12-01', situacao: 'Sem data' }, { id: 'V3', nome: 'Cartão antigo', saldo: 800, saldoEm: '2026-12-01', situacao: 'Em negociação' }];
  b.previsoes.push({ id: 'PM', descricao: 'Parcela da moto', categoria: 'Financiamentos', pessoa: 'Beto', valor: 110, frequencia: 'Mensal', dia: '15', inicio: '2026-11-01', divida: 'V1' });
  function l(id, data, cat, valor, div) { return { id: id, data: data, descricao: cat, categoria: cat, valor: valor, pessoa: 'Beto', conta: 'Banco', pago: data, divida: div || '' }; }
  b.lancamentos.push(l('a', '2026-12-05', 'Combustível', 60), l('b', '2026-12-06', 'Tarifas', 15), l('c', '2026-12-15', 'Financiamentos', 110, 'V1'), l('d', '2026-11-15', 'Financiamentos', 110, 'V1'),
    l('e', '2026-12-16', 'Empréstimo recebido', 500, 'V2'), l('f', '2026-12-17', 'Financiamentos', 200, 'V2'));
  return b;
}
var dbd = LF.preparar(comDivida()), rd = LF.dre(dbd, '2026-12', HOJE).realizado;
// receitas 210; combustível 60; viver 450,55; financeira 15 + juro da moto 10 (1% de 1000); abate 100 da moto + 200 da família
igual('DRE em níveis', [rd.receitas, rd.custos, rd.bruto, rd.viver, rd.operacional, rd.financeiras, rd.resultado, rd.dividas, rd.emprestado, rd.sobra].map(function (x) { return x / 100; }), [210, 60, 150, 450.55, -300.55, 25, -325.55, 300, 500, -125.55]);
// novembro, antes do saldo informado: (1000 + 110) / 1,01 = 1099,01; juro de 10,99
igual('juro separado também no passado', LF.dre(dbd, '2026-11', HOJE).realizado.financeiras, 1099);
// janeiro: saldo 900, juro 9; fevereiro: 799, juro 7,99
igual('juro previsto cai a cada parcela', ['2027-01', '2027-02'].map(function (x) { return LF.dre(dbd, x, HOJE).previsto.financeiras; }), [900, 799]);
var dv = LF.dividas(dbd, HOJE);
igual('quanto falta de cada dívida', dv.lista.map(function (x) { return [x.nome, x.saldo / 100, x.grupo, x.restantes, x.termina]; }), [['Moto', 900, 'parcelada', 9, '2027-09'], ['Família', 3300, 'sem_data', 0, ''], ['Cartão antigo', 800, 'negociar', 0, '']]);
igual('total e peso das dívidas', [dv.total / 100, dv.porMes / 100, dv.renda / 100], [5000, 110, 2500]);
igual('a última parcela encerra a previsão', LF.previsao(dbd, HOJE, 12).meses.filter(function (x) { return x.dividas; }).length, 9);
igual('empréstimo entra no saldo e parcela sai', LF.saldoHoje(dbd, HOJE).total, 84945 - 11000 + 50000 - 20000);
var pd = LF.previsao(dbd, HOJE, 3);
igual('fluxo de caixa fecha centavo por centavo', [pd.atual].concat(pd.meses).map(function (x) { var f = x.fluxo; return f.inicio + f.entra + f.emprestado - f.gastos - f.diaADia - f.dividas - f.guardado - f.fim; }), [0, 0, 0, 0]);
igual('DRE projetada e previsão dão o mesmo', pd.meses.map(function (x) { return x.resultado - x.dre.projetado.saldoMes; }), [0, 0, 0]);
igual('só as parcelas: total com juros dentro', (function () { var b = comDivida(); b.dividas = [{ id: 'V1', nome: 'Carro', porMes: 500, restantes: '12', saldoEm: '2026-12-16' }]; var x = LF.dividas(LF.preparar(b), HOJE).lista[0]; return [x.saldo / 100, x.semJuros]; })(), [6000, true]);
tem('quanto devemos', 'quanto estamos devendo?', 'faltam R$ 5.000,00', dbd);
// sobram 1600 em janeiro e 1500 em fevereiro e março
igual('cabe, aperta ou não cabe', [100, 1550, 6000].map(function (x) { return LF.simularParcela(LF.preparar(b4), HOJE, x * 100).cabe; }), ['sim', 'aperta', 'nao']);
tem('acordo', 'cabe um acordo de 12 parcelas de 100 reais?', 'Cabe. Com mais R$ 100,00 por mês', LF.preparar(b4));
tem('compra continua sendo compra', 'dá pra comprar um tênis de 300 reais?', 'Melhor esperar', dbd);

// extratos que começam no meio do mês e terminam antes de hoje
function cortado(inicio, ate, compras) {
  return LF.preparar({ config: { inicio: inicio, ate: ate }, plano: zero.plano.map(function (p) { return { categoria: p.categoria, grupo: p.grupo, tipo: p.tipo }; }), previsoes: [], contas: zero.contas, lancamentos: compras.map(function (x, i) { return { id: 'k' + i, data: x[0], descricao: 'C', categoria: 'Mercado', valor: x[1], conta: 'B', pago: x[0] }; }) });
}
igual('mês cortado não vira mês típico', (function (x) { return [x.tipico, x.meses]; })(LF.diaADia(cortado('2026-10-20', '2026-12-18', [['2026-10-25', 50], ['2026-11-10', 600], ['2026-12-10', 100]]), HOJE)), [{ Mercado: 60000 }, 1]);
// 30 dias de 19/11 a 18/12 com 900: ritmo de 900 por mês
igual('sem mês inteiro, usa o ritmo do período', (function (x) { return [x.tipico, x.janela]; })(LF.diaADia(cortado('2026-11-19', '2026-12-18', [['2026-11-25', 500], ['2026-12-10', 400]]), HOJE)), [{ Mercado: 90000 }, 30]);
var b5 = base(); b5.config.ate = '2026-12-18'; b5.lancamentos.push({ id: 9, data: '2026-12-20', descricao: 'Boleto', categoria: 'Mercado', valor: 50, pessoa: 'Casa', conta: 'Banco' });
igual('venceu depois do extrato: a conferir, não atrasada', [LF.mesAtual(LF.preparar(b5), '2026-12-21').atrasadas, LF.emAberto(LF.preparar(b5), '2026-12-21', '2026-12-31').filter(function (i) { return i.conferir; }).length], [0, 1]);
igual('lembra de mandar extrato novo', LF.recados(LF.preparar(b5), '2026-12-28').some(function (x) { return /só até 18\/12/.test(x.texto); }), true);

// lançar à mão
igual('valor digitado', ['187,40', '1.234,56', '1234.56', '1.500', 'R$ 90', '12.345.678,9', '0', '', 'abc', '-5', '1,2,3'].map(U.lerValor), [18740, 123456, 123456, 150000, 9000, 1234567890, null, null, null, null, null]);
igual('acha a previsão que a conta realiza', (function (o) { return [o.previsao.id, o.data]; })(LF.previsaoPerto(db, 'Moradia', '2026-12-20')), ['A', '2026-12-22']);
igual('previsão já realizada não é oferecida', LF.previsaoPerto(db, 'Moradia', '2026-11-22'), null);
igual('luz não toma o lugar da internet', (function () {
  var b = base(); ['Energia|15', 'Internet|22'].forEach(function (x, i) { b.previsoes.push({ id: 'C' + i, descricao: x.split('|')[0], categoria: 'Contas', pessoa: 'Casa', valor: 100, frequencia: 'Mensal', dia: x.split('|')[1], inicio: '2026-11-01' }); });
  b.plano.push({ categoria: 'Contas', grupo: 'Casa', tipo: 'Despesa' });
  function acha(n) { var o = LF.previsaoPerto(LF.preparar(b), 'Contas', '2026-12-21', n); return o && o.previsao.id + ' ' + o.data; }
  return [acha('energia'), acha('Internet'), acha('Gás')];
})(), ['C0 2026-12-15', 'C1 2026-12-22', null]);
igual('categoria sem previsão', LF.previsaoPerto(db, 'Mercado', '2026-12-20'), null);

// renda por dia em escala 5x1, recebida no dia seguinte
var esc = { frequencia: 'escala', dia: '5x1', inicio: '2026-12-23', fim: '' };
igual('escala 5x1', LF.datasDaPrevisao(esc, '2026-12-20', '2027-01-04').map(U.br), ['23/12', '24/12', '25/12', '26/12', '27/12', '29/12', '30/12', '31/12', '01/01', '02/01', '04/01']);
igual('escala olhando do meio', LF.datasDaPrevisao(esc, '2027-01-02', '2027-01-05').map(U.br), ['02/01', '04/01', '05/01']);
igual('escala: dia que passou sem cair não vira cobrança', (function () {
  var b = base(); b.previsoes = [{ id: 'E', descricao: 'Entregas', categoria: b.plano[0].categoria, valor: 100, frequencia: 'Escala', dia: '5x1', inicio: U.mais(HOJE, -3), fim: U.mais(HOJE, 1) }];
  return LF.emAberto(LF.preparar(b), HOJE, U.mais(HOJE, 1)).filter(function (i) { return i.descricao === 'Entregas'; }).map(function (i) { return i.data; });
})(), [HOJE, U.mais(HOJE, 1)]);

// salário do fim do mês conta no mês seguinte, só no grupo Salários; o caixa não muda
(function () {
  function com(grupo) { var b = base(); b.plano[0].grupo = grupo; return LF.preparar(b); }
  var a = com('Receitas'), s = com('Salários');
  function rec(d, m) { return LF.dre(d, m, HOJE).previsto.receitas / 100; }
  igual('salário do dia 28 muda de mês', [rec(a, '2026-12') - rec(s, '2026-12'), LF.mesConta(s, 'Salário', '2026-12-27'), LF.mesConta(s, 'Salário', '2026-12-31'), LF.mesConta(s, 'Renda extra', '2026-12-31')], [0, '2026-12', '2027-01', '2026-12']);
  igual('novembro perde o salário do dia 28', [rec(a, '2026-11') - rec(s, '2026-11'), rec(s, '2027-01')], [2000, rec(a, '2027-01')]);
  igual('caixa segue a data real', LF.previsao(s, HOJE, 3).meses.map(function (x) { return x.saldoFim; }), LF.previsao(a, HOJE, 3).meses.map(function (x) { return x.saldoFim; }));
})();

// privacidade: nada de descrição, conta ou nome para a IA
var ia = JSON.stringify(LF.resumoParaIA(db, HOJE));
igual('IA não recebe nomes nem descrições', ['Banco', 'Loja', 'Beto', 'Ana', 'Pix', 'Cartão X'].filter(function (t) { return ia.indexOf(t) >= 0; }), []);

// demonstração: abre em qualquer dia do ano sem quebrar nem inventar categoria
var ruins = [];
for (var k = 0; k < 400; k++) {
  var h = U.mais('2026-12-01', k), dm = LF.preparar(gerarDemo(h));
  try {
    LF.indicadores(dm, h); LF.recados(dm, h);
    var sit = LF.metas(dm, h).map(function (x) { return x.situacao; }).join();
    if (sit !== 'atrasada,no_ritmo,sem_plano') { ruins.push(h + ' metas ' + sit); }
    var mm = LF.mesAtual(dm, h);
    if (dm.avisos.length || mm.saldo !== 210545 || mm.atrasadas) { ruins.push(h + ' atrasadas ' + mm.atrasadas + ' saldo ' + mm.saldo); }
  } catch (e) { ruins.push(h + ' ' + e.message); }
}
igual('demonstração em 400 dias seguidos', ruins.slice(0, 5), []);
var dh = LF.preparar(gerarDemo(HOJE));
saida.push('\nDEMO HOJE ' + JSON.stringify(LF.indicadores(dh, HOJE), null, 1));
document.getElementById('r').textContent = (falhas ? falhas + ' FALHAS' : 'TODOS PASSARAM (' + saida.filter(function (x) { return /^ok/.test(x); }).length + ')') + '\n\n' + saida.join('\n');
