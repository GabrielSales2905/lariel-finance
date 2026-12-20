/*
 * Dados FICTÍCIOS. Nomes, valores e contas inventados, só para ver o app funcionando.
 * As datas acompanham o dia de hoje, para a demonstração nunca ficar velha.
 */
function gerarDemo(hoje) {
  var u = LF.util, atual = u.mesDe(hoje), lanc = [], n = 0;

  var plano = [
    ['Salário', 'Receitas', 'Receita', 0], ['Renda extra', 'Receitas', 'Receita', 0], ['Outras receitas', 'Receitas', 'Receita', 0],
    ['Combustível e moto', 'Trabalho', 'Custo', 500],
    ['Moradia', 'Casa', 'Despesa', 0], ['Contas da casa', 'Casa', 'Despesa', 450],
    ['Mercado', 'Essenciais', 'Despesa', 1100], ['Saúde', 'Essenciais', 'Despesa', 250], ['Educação', 'Essenciais', 'Despesa', 0],
    ['Restaurantes e delivery', 'Estilo de vida', 'Despesa', 400], ['Lazer', 'Estilo de vida', 'Despesa', 300], ['Compras pessoais', 'Estilo de vida', 'Despesa', 350], ['Assinaturas', 'Estilo de vida', 'Despesa', 120],
    ['Juros e tarifas', 'Juros', 'Financeira', 0],
    ['Financiamentos', 'Dívidas', 'Dívida', 0], ['Acordos e empréstimos', 'Dívidas', 'Dívida', 0],
    ['Reserva e investimentos', 'Guardado', 'Investimento', 0],
    ['Empréstimo recebido', 'Dinheiro emprestado', 'Empréstimo', 0],
    ['Transferência entre contas', 'Fora da DRE', 'Neutro', 0], ['Pagamento de fatura', 'Fora da DRE', 'Neutro', 0]
  ].map(function (p) { return { categoria: p[0], grupo: p[1], tipo: p[2], orcamento: p[3] || '' }; });

  var inicio = u.mesMais(atual, -4) + '-01';
  var previsoes = [
    ['P01', 'Salário Beto', 'Salário', 'Beto', 3400, 'Mensal', '5 útil'],
    ['P02', 'Salário Ana', 'Salário', 'Ana', 2900, 'Mensal', '28'],
    ['P03', 'Entregas da semana', 'Renda extra', 'Beto', 260, 'Semanal', 'sex'],
    ['P10', 'Aluguel', 'Moradia', 'Casa', 1450, 'Mensal', '10'],
    ['P11', 'Energia', 'Contas da casa', 'Casa', 190, 'Mensal', '15'],
    ['P12', 'Água', 'Contas da casa', 'Casa', 85, 'Mensal', '20'],
    ['P13', 'Internet', 'Contas da casa', 'Casa', 110, 'Mensal', '22'],
    ['P14', 'Financiamento da moto', 'Financiamentos', 'Beto', 420, 'Mensal', '25', '', 'V1'],
    ['P15', 'Curso online', 'Educação', 'Ana', 160, 'Mensal', '27'],
    ['P16', 'Guardar para a reserva', 'Reserva e investimentos', 'Casa', 300, 'Mensal', '29', 'M1'],
    ['P17', 'Guardar para a viagem', 'Reserva e investimentos', 'Casa', 250, 'Mensal', '12', 'M2']
  ].map(function (p) {
    return { id: p[0], descricao: p[1], categoria: p[2], pessoa: p[3], valor: p[4], frequencia: p[5], dia: p[6], inicio: inicio, fim: '', meta: p[7] || '', divida: p[8] || '' };
  });

  function poe(data, descricao, categoria, valor, pessoa, conta, venc, pago, parcela, prev, meta, divida) {
    n++;
    lanc.push({
      id: 'D' + ('000' + n).slice(-4), data: data, descricao: descricao, categoria: categoria, valor: Math.round(valor * 100) / 100,
      pessoa: pessoa, conta: conta, vencimento: venc || data, pago: pago || '', parcela: parcela || '', previsao: prev || '', meta: meta || '', divida: divida || ''
    });
  }
  // variação sempre igual para o mesmo mês: o número não muda a cada abertura
  function varia(i, k) { return 1 + (((i * 37 + k * 53) % 25) - 12) / 100; }
  function dia(m, d) { return m + '-' + u.p2(Math.min(d, u.ultimoDia(m))); }
  // cartão fecha dia 3 e vence dia 10
  function fatura(d) { var m = u.mesDe(d); return (+d.slice(8) <= 3 ? m : u.mesMais(m, 1)) + '-10'; }
  function cartao(d, desc, cat, valor, pessoa, parcela, venc) {
    var v = venc || fatura(d);
    poe(d, desc, cat, valor, pessoa, 'Cartão Exemplo', v, v <= hoje ? v : '', parcela);
  }

  for (var i = 4; i >= 0; i--) {
    var m = u.mesMais(atual, -i);
    previsoes.forEach(function (p) {
      var fimJanela = u.fimDoMes(m) < hoje ? u.fimDoMes(m) : hoje;
      LF.datasDaPrevisao({ frequencia: u.limpo(p.frequencia), dia: u.limpo(p.dia), inicio: '', fim: '' }, m + '-01', fimJanela).forEach(function (d, k) {
        var fixo = p.frequencia === 'Mensal' && p.categoria !== 'Contas da casa';
        poe(d, p.descricao, p.categoria, p.valor * (fixo ? 1 : varia(i + k, 3)), p.pessoa, p.pessoa === 'Ana' ? 'Conta da Ana' : 'Conta do Beto', d, d, '', p.id, p.meta, p.divida);
      });
    });
    [[4, 'Supermercado', 'Mercado', 285, 'Casa'], [11, 'Supermercado', 'Mercado', 240, 'Casa'], [18, 'Supermercado', 'Mercado', 310, 'Casa'], [25, 'Feira e açougue', 'Mercado', 175, 'Casa'],
      [6, 'Pizzaria', 'Restaurantes e delivery', 92, 'Casa'], [13, 'Hamburgueria', 'Restaurantes e delivery', 118, 'Beto'], [16, 'Almoço fora', 'Restaurantes e delivery', 146, 'Casa'], [23, 'Comida japonesa', 'Restaurantes e delivery', 130, 'Casa'],
      [8, 'Cinema', 'Lazer', 74, 'Casa'], [21, 'Passeio', 'Lazer', 120, 'Casa'], [5, 'Streaming', 'Assinaturas', 45, 'Casa'], [12, 'Música', 'Assinaturas', 32, 'Ana'],
      [14, 'Roupas', 'Compras pessoais', 165, 'Ana'], [9, 'Farmácia', 'Saúde', 88, 'Casa']
    ].forEach(function (c, k) {
      var d = dia(m, c[0]);
      if (d <= hoje) { cartao(d, c[1], c[2], c[3] * (c[2] === 'Assinaturas' ? 1 : varia(i, k)), c[4]); }
    });
    [3, 10, 17, 24].forEach(function (x, k) {
      var d = dia(m, x);
      if (d <= hoje) { poe(d, 'Combustível', 'Combustível e moto', 88 * varia(i, k + 20), 'Beto', 'Conta do Beto', d, d); }
    });
  }
  // um mês ruim de propósito, para ver o resultado negativo
  var dc = u.mesMais(atual, -2) + '-16';
  poe(dc, 'Conserto da moto', 'Combustível e moto', 3100, 'Beto', 'Conta do Beto', dc, dc);
  // compra parcelada: cada parcela conta no mês em que cai
  for (var q = 1; q <= 6; q++) {
    var mp = u.mesMais(atual, q - 3), v = u.mesMais(mp, 1) + '-10';
    cartao(dia(mp, 7), 'Geladeira', 'Compras pessoais', 189.9, 'Casa', q + '/6', v);
  }

  function prazo(n) { return u.fimDoMes(u.mesMais(atual, n)); }
  var metas = [
    { id: 'M1', nome: 'Reserva de emergência', alvo: 9000, guardado: 2400, desde: inicio, prazo: prazo(12) },
    { id: 'M2', nome: 'Viagem de férias', alvo: 3500, guardado: 900, desde: inicio, prazo: prazo(7) },
    { id: 'M3', nome: 'Celular novo', alvo: 1500, guardado: 400, desde: inicio, prazo: prazo(5) }];

  // 1,9% ao mês: 27 parcelas de 420 valem 8.806 hoje
  var dividas = [
    { id: 'V1', nome: 'Financiamento da moto', credor: 'Banco Exemplo', pessoa: 'Beto', saldo: 8806, saldoEm: u.mais(hoje, 1), porMes: 420, restantes: '27', juros: 1.9, situacao: 'Em dia' },
    { id: 'V2', nome: 'Empréstimo da família', credor: 'Família', pessoa: 'Casa', saldo: 4000, saldoEm: inicio, porMes: '', restantes: '', juros: '', situacao: 'Sem data' },
    { id: 'V3', nome: 'Cartão antigo', credor: 'Outro Banco', pessoa: 'Beto', saldo: 3200, saldoEm: inicio, porMes: '', restantes: '', juros: '', situacao: 'Em negociação' }];
  // uma devolução já feita para a família
  var dev = u.mesMais(atual, -1) + '-20';
  poe(dev, 'Devolução para a família', 'Acordos e empréstimos', 300, 'Casa', 'Conta da Ana', dev, dev, '', '', '', 'V2');

  return {
    demo: true, metas: metas, dividas: dividas,
    config: { familia: 'Lariel', reserva: 300 },
    plano: plano, previsoes: previsoes, lancamentos: lanc.sort(function (a, b) { return a.data < b.data ? -1 : a.data > b.data ? 1 : 0; }),
    contas: [
      { conta: 'Conta do Beto', tipo: 'Conta', pessoa: 'Beto', saldo: 1240.35, saldoEm: u.mais(hoje, 1) },
      { conta: 'Conta da Ana', tipo: 'Conta', pessoa: 'Ana', saldo: 865.1, saldoEm: u.mais(hoje, 1) },
      { conta: 'Cartão Exemplo', tipo: 'Cartão', pessoa: 'Casa', saldo: '', saldoEm: '' }
    ]
  };
}
if (typeof module !== 'undefined') { module.exports = gerarDemo; }
