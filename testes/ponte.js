var S = [], F = 0;
function igual(n, v, e) { var ok = JSON.stringify(v) === JSON.stringify(e); if (!ok) { F++; } S.push((ok ? 'ok    ' : 'FALHA ') + n + (ok ? '' : '\n   veio ' + JSON.stringify(v) + '\n   era  ' + JSON.stringify(e))); }
function post(o) { return JSON.parse(doPost({ postData: { contents: JSON.stringify(o) } }).t); }
try {
  FOLHAS.push(new Folha('Página1'));
  instalar();
  igual('abas criadas', FOLHAS.map(function (f) { return f.nome; }).sort(), ['Configurações', 'Contas', 'DRE', 'Lançamentos', 'Leia-me', 'Plano de contas', 'Previsões'].sort());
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
