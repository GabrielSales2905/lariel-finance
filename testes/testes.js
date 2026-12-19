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
      { id: 7, data: '2026-12-16', descricao: 'Entre contas', categoria: 'Transferência', valor: 400, conta: 'Banco', pago: '2026-12-16' }]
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
igual('DRE realizada', d.realizado, { receitas: 21000, despesas: 45055, resultado: -24055, guardado: 0, sobra: -24055 });
igual('DRE prevista', d.previsto, { receitas: 231000, despesas: 135055, resultado: 95945, guardado: 0, sobra: 95945 });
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
igual('semana com folga', [s4.ate, s4.dias, s4.livre30, s4.valor], ['2026-12-20', 2, 584945, 38900]);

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

// semana no vermelho: o dia mais apertado é 26/12, com 849,45 - 900 + 100 - 300 = -250,55; mais a reserva de 200
igual('quanto falta na semana', LF.semana(db, HOJE).falta, 45055);
igual('com folga não falta nada', LF.semana(LF.preparar(b4), HOJE).falta, 0);

// próximos meses. Mercado: 400, 1000 e 600; o mês típico é 600
function comHistorico(extra) {
  var b = base();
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
igual('avisa mês no vermelho', LF.recados(LF.preparar(zero), HOJE).some(function (x) { return /janeiro, fevereiro e março devem fechar no vermelho/.test(x.texto); }), true);
tem('pergunta da previsão', 'qual a previsão dos próximos 3 meses?', 'janeiro: superávit de R$ 1.000', comHistorico());
tem('mês que vem', 'como fica o mês que vem?', 'janeiro: superávit', comHistorico());
tem('contas do mês que vem não é previsão', 'quais contas vencem no próximo mês?', 'Aluguel', comHistorico());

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
