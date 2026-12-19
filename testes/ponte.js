var S = [], F = 0;
function igual(n, v, e) { var ok = JSON.stringify(v) === JSON.stringify(e); if (!ok) { F++; } S.push((ok ? 'ok    ' : 'FALHA ') + n + (ok ? '' : '\n   veio ' + JSON.stringify(v) + '\n   era  ' + JSON.stringify(e))); }
function post(o) { return JSON.parse(doPost({ postData: { contents: JSON.stringify(o) } }).t); }
try {
  FOLHAS.push(new Folha('Página1'));
  instalar();
  igual('abas criadas', FOLHAS.map(function (f) { return f.nome; }).sort(), ['Configurações', 'Contas', 'DRE', 'Lançamentos', 'Leia-me', 'Metas', 'Plano de contas', 'Previsões'].sort());
  igual('volta para pt_BR', LOCAL, 'pt_BR');
  var antes = FOLHAS.length; instalar(); igual('instalar duas vezes não mexe', FOLHAS.length, antes);
  var G = PROPS.CHAVE_gabriel, C = PROPS.CHAVE_claude, h = hoje_();
  igual('sem chave', post({ acao: 'dados' }).erro, 'acesso_negado');
  igual('chave errada', post({ acao: 'dados', chave: G.replace(/./, 'z') }).erro, 'acesso_negado');
  igual('chave "undefined"', post({ acao: 'dados', chave: 'undefined' }).erro, 'acesso_negado');
  var d = post({ acao: 'dados', chave: G });
  igual('planilha devolve o mesmo que a demonstração', LF.indicadores(LF.preparar(d.dados), h), LF.indicadores(LF.preparar(gerarDemo(h)), h));
  igual('marca dados fictícios', d.dados.demo, true);
  igual('resposta não leva chaves', JSON.stringify(d).indexOf(C) < 0 && JSON.stringify(d).indexOf(G) < 0, true);
  var nova = { id: 'T1', data: h, descricao: '=HACK()', categoria: 'Mercado', valor: 10.5, pessoa: 'Casa', conta: 'Conta da Ana', pago: h };
  igual('celular não grava', post({ acao: 'gravar', chave: G, aba: 'lancamentos', linhas: [nova] }).erro, 'acao_invalida');
  igual('claude grava', post({ acao: 'gravar', chave: C, aba: 'lancamentos', linhas: [nova] }), { ok: true, gravadas: 1, repetidas: 0 });
  igual('reenviar não duplica', post({ acao: 'gravar', chave: C, aba: 'lancamentos', linhas: [nova] }), { ok: true, gravadas: 0, repetidas: 1 });
  igual('texto não vira fórmula', lerAba_('lancamentos').filter(function (l) { return l.id === 'T1'; })[0].descricao, "'=HACK()");
  var ruim = post({ acao: 'gravar', chave: C, aba: 'lancamentos', linhas: [{ id: 'T2', data: h, categoria: 'Mercado', valor: 1 }, { id: 'T3', data: '19/12', categoria: 'Nada', valor: 'x' }] });
  igual('lote com erro não grava nada', [ruim.erro, ruim.detalhes.length, lerAba_('lancamentos').some(function (l) { return l.id === 'T2'; })], ['linhas_invalidas', 3, false]);
  // agenda
  igual('agenda desligada não faz nada', [post({ acao: 'agenda', chave: C }).erro, Object.keys(AGENDAS).length], ['agenda_desligada', 0]);
  var getUi = SpreadsheetApp.getUi; SpreadsheetApp.getUi = function () { throw new Error('Cannot call SpreadsheetApp.getUi() from this context.'); };
  ligarAgenda(); igual('ligar pelo editor, sem tela', [Object.keys(AGENDAS).length, GATILHOS.length], [1, 1]); SpreadsheetApp.getUi = getUi;
  ligarAgenda();
  var evs = function () { return Object.values(AGENDAS[PROPS.AGENDA_ID].ev); }, quer = LF.compromissos(LF.preparar(lerTudo_()), h, LF.util.mais(h, 60)).length;
  igual('ligar duas vezes: uma agenda, um gatilho, nada repetido', [Object.keys(AGENDAS).length, GATILHOS.length, evs().length === quer, quer > 5], [1, 1, true, true]);
  igual('aviso marcado como fictício', evs().every(function (e) { return / \(fictício\)$/.test(e.summary) && e.reminders.overrides.length === 2; }), true);
  igual('receita não vira aviso', evs().filter(function (e) { return /Salário|Entregas/.test(e.summary); }).length, 0);
  igual('celular não mexe na agenda', post({ acao: 'agenda', chave: G }).erro, 'acao_invalida');
  Calendar.Events.insert({ summary: 'Meu' }, PROPS.AGENDA_ID);
  var conta = { id: 'B1', data: h, descricao: 'Boleto teste', categoria: 'Mercado', valor: 30, pessoa: 'Casa', conta: 'Conta da Ana', vencimento: LF.util.mais(h, 3) };
  var boleto = function () { return evs().filter(function (e) { return /Boleto teste/.test(e.summary); }).map(function (e) { return e.summary; }); };
  post({ acao: 'gravar', chave: C, aba: 'lancamentos', linhas: [conta] });
  igual('conta nova entra', [post({ acao: 'agenda', chave: C }).novos, boleto()], [1, ['Boleto teste: R$ 30,00 (fictício)']]);
  var troca = function (v) { var l = lerAba_('lancamentos'); l.forEach(function (x) { if (x.id === 'B1') { Object.assign(x, v); } }); post({ acao: 'gravar', chave: C, aba: 'lancamentos', modo: 'substituir', linhas: l }); return post({ acao: 'agenda', chave: C }); };
  igual('valor mudado corrige o aviso', [troca({ valor: 45 }).mudados, boleto()], [1, ['Boleto teste: R$ 45,00 (fictício)']]);
  igual('conta paga some', [troca({ pago: h }).tirados, boleto()], [1, []]);
  igual('evento da pessoa fica', evs().filter(function (e) { return e.summary === 'Meu'; }).length, 1);
  delete AGENDAS[PROPS.AGENDA_ID]; atualizarAgenda(); igual('agenda apagada à mão é refeita', evs().length, quer);
  desligarAgenda(); igual('desligar limpa tudo', [Object.keys(AGENDAS).length, GATILHOS.length, PROPS.AGENDA_ID === undefined], [0, 0, true]);
  // metas
  igual('depósito para meta que não existe', post({ acao: 'gravar', chave: C, aba: 'lancamentos', linhas: [{ id: 'T9', data: h, categoria: 'Mercado', valor: 1, meta: 'M99' }] }).erro, 'linhas_invalidas');
  igual('meta sem valor é recusada', post({ acao: 'gravar', chave: C, aba: 'metas', linhas: [{ id: 'M8', nome: 'X' }] }).erro, 'linhas_invalidas');
  SS.deleteSheet(SS.getSheetByName('Metas'));
  igual('planilha antiga, sem a aba, continua lendo', post({ acao: 'dados', chave: G }).dados.metas, []);
  igual('e ganha a aba ao gravar', [post({ acao: 'gravar', chave: C, aba: 'metas', linhas: [{ id: 'M1', nome: 'Carro', alvo: 100, guardado: 5, desde: h, prazo: h }] }).gravadas, lerAba_('metas')[0].nome, LOCAL], [1, 'Carro', 'pt_BR']);
  post({ acao: 'gravar', chave: C, aba: 'contas', modo: 'substituir', dadosReais: true, linhas: [{ conta: 'X', tipo: 'Conta', saldo: 5, saldoEm: h }] });
  igual('substituir troca tudo e tira a marca de fictício', [lerAba_('contas').length, lerTudo_().demo], [1, false]);
  igual('IA desligada sem chave', post({ acao: 'perguntar', chave: G, pergunta: 'oi' }).erro, 'ia_desligada');
  PROPS.GROQ_API_KEY = 'gsk_teste';
  RESPOSTA = { c: 200, t: JSON.stringify({ choices: [{ message: { content: ' Tudo certo. ' } }] }) };
  igual('IA responde', post({ acao: 'perguntar', chave: G, pergunta: 'oi' }), { ok: true, texto: 'Tudo certo.' });
  var corpo = PEDIDOS[0].payload;
  igual('nada pessoal vai para a IA', ['Beto', 'Ana"', 'Conta da', 'Pizzaria', 'Aluguel', 'Cartão Exemplo'].filter(function (t) { return corpo.indexOf(t) >= 0; }), []);
  RESPOSTA = { c: 429, t: '' }; igual('limite da IA', post({ acao: 'perguntar', chave: G, pergunta: 'oi' }).erro, 'ia_limite');
  PROPS.USO_IA = JSON.stringify({ dia: h, n: 80 }); var np = PEDIDOS.length;
  igual('trava diária não chama o Groq', [post({ acao: 'perguntar', chave: G, pergunta: 'oi' }).erro, PEDIDOS.length], ['ia_limite', np]);
  PROMPT = 'https://script.google.com/macros/s/AKfycbx1234567890abcdefgh/exec'; mostrarAcessos();
  igual('link montado', ALERTAS[ALERTAS.length - 1].indexOf('#acesso=AKfycbx1234567890abcdefgh.' + G) > 0, true);
  trocarTodosOsAcessos(); igual('link antigo cancelado', post({ acao: 'dados', chave: G }).erro, 'acesso_negado');
  var dre = SS.getSheetByName('DRE'); S.push('\nDRE:'); dre.c.slice(0, 5).concat(dre.c.slice(-5)).forEach(function (l) { S.push('  ' + l[0] + ' | ' + l[1]); });
} catch (e) { F++; S.push('ERRO ' + e.stack); }
document.getElementById('r').textContent = (F ? F + ' FALHAS' : 'TODOS PASSARAM') + '\n' + S.join('\n');
