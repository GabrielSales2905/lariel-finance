/**
 * Lariel Finance: ponte entre a planilha e o app.
 * As permissões estão em appsscript.json: só ESTA planilha e só agendas criadas por este script.
 * Ele não enxerga o resto do Drive nem os compromissos pessoais.
 * @OnlyCurrentDoc
 *
 * Como usar (uma vez só):
 *   1. Salve, volte para a planilha e recarregue a página: aparece o menu "Lariel Finance".
 *   2. Menu > 1. Instalar. Cria as abas, os dados fictícios e os códigos de acesso.
 *   3. Aqui no editor: Implantar > Nova implantação > App da Web.
 *      Executar como: eu. Quem pode acessar: qualquer pessoa.
 *   4. Menu > 2. Links de acesso. Cole o endereço da implantação quando pedir.
 *   5. Opcional: Menu > 3. Ligar o robozinho, com a chave gratuita do Groq.
 *   6. Opcional: Menu > 4. Ligar os avisos na agenda (só na conta de quem instala).
 * Quem não tem um código de acesso recebe só "acesso negado".
 */
var FUSO = 'America/Sao_Paulo';
var ENDERECO_APP = 'https://gabrielsales2905.github.io/lariel-finance/';
var MODELO_IA = 'openai/gpt-oss-120b';
var LIMITE_IA_DIA = 80;

var ABAS = {
  lancamentos: { nome: 'Lançamentos', campos: ['id', 'data', 'descricao', 'categoria', 'valor', 'pessoa', 'conta', 'vencimento', 'pago', 'parcela', 'previsao', 'meta', 'divida'],
    titulos: ['ID', 'Data', 'Descrição', 'Categoria', 'Valor', 'Pessoa', 'Conta', 'Vencimento', 'Pago em', 'Parcela', 'Previsão', 'Meta', 'Dívida'], larguras: [70, 90, 230, 190, 100, 80, 130, 95, 95, 70, 75, 60, 60] },
  previsoes: { nome: 'Previsões', campos: ['id', 'descricao', 'categoria', 'pessoa', 'valor', 'frequencia', 'dia', 'inicio', 'fim', 'meta', 'divida'],
    titulos: ['ID', 'Descrição', 'Categoria', 'Pessoa', 'Valor', 'Frequência', 'Dia', 'Início', 'Fim', 'Meta', 'Dívida'], larguras: [60, 230, 190, 80, 100, 100, 80, 95, 95, 60, 60] },
  contas: { nome: 'Contas', campos: ['conta', 'tipo', 'pessoa', 'saldo', 'saldoEm'],
    titulos: ['Conta', 'Tipo', 'Pessoa', 'Saldo', 'Saldo na abertura do dia'], larguras: [170, 90, 90, 110, 180] },
  metas: { nome: 'Metas', campos: ['id', 'nome', 'alvo', 'guardado', 'desde', 'prazo'],
    titulos: ['ID', 'Meta', 'Valor da meta', 'Já guardado no início', 'Início', 'Prazo'], larguras: [60, 230, 120, 160, 95, 95] },
  dividas: { nome: 'Dívidas', campos: ['id', 'nome', 'credor', 'pessoa', 'saldo', 'saldoEm', 'porMes', 'restantes', 'juros', 'situacao'],
    titulos: ['ID', 'Dívida', 'Para quem', 'Pessoa', 'Falta pagar', 'Posição em', 'Parcela', 'Parcelas que faltam', 'Juros % ao mês', 'Situação'], larguras: [60, 230, 150, 80, 110, 95, 100, 140, 120, 130] },
  plano: { nome: 'Plano de contas', campos: ['categoria', 'grupo', 'tipo', 'orcamento'],
    titulos: ['Categoria', 'Grupo na DRE', 'Tipo', 'Limite por mês'], larguras: [220, 160, 110, 120] }
};
var DATAS = { data: 1, vencimento: 1, pago: 1, inicio: 1, fim: 1, saldoEm: 1, desde: 1, prazo: 1 };
var VALORES = { valor: 1, saldo: 1, orcamento: 1, alvo: 1, guardado: 1, porMes: 1, juros: 1 };
var AGENDA = { nome: 'Lariel Finance', dias: 60, hora: '09:00:00', fim: '09:15:00', cor: '10' };

// ---------------------------------------------------------------- menu
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Lariel Finance')
    .addItem('1. Instalar', 'instalar')
    .addItem('2. Links de acesso', 'mostrarAcessos')
    .addItem('3. Ligar o robozinho', 'ligarRobo')
    .addItem('4. Ligar os avisos na agenda', 'ligarAgenda')
    .addSeparator()
    .addItem('Desligar os avisos na agenda', 'desligarAgenda')
    .addItem('Refazer a aba DRE', 'montarDRE')
    .addItem('Cancelar links antigos e gerar novos', 'trocarTodosOsAcessos')
    .addToUi();
}

// ---------------------------------------------------------------- instalação
function instalar() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var props = PropertiesService.getScriptProperties();
  if (ss.getSheetByName(ABAS.lancamentos.nome)) {
    SpreadsheetApp.getUi().alert('A planilha já está instalada. Nada foi alterado.');
    return;
  }
  ss.setSpreadsheetTimeZone(FUSO);
  ss.setSpreadsheetLocale('en_US'); // fórmulas são gravadas em inglês; no fim a planilha volta para pt_BR
  var demo = gerarDemo(hoje_());
  ['lancamentos', 'previsoes', 'contas', 'dividas', 'metas', 'plano'].forEach(function (chave) {
    criarAba_(ss, chave);
    escrever_(ss, chave, demo[chave], 2);
  });
  var cfg = ss.insertSheet('Configurações');
  cfg.getRange(1, 1, 4, 2).setValues([['Configuração', 'Valor'], ['Família', 'Lariel'], ['Reserva mínima em conta', 300], ['Dados fictícios', 'sim']]);
  cabecalho_(cfg, 2); cfg.setColumnWidth(1, 220); cfg.setColumnWidth(2, 140);
  montarDRE();
  leiaMe_(ss);
  ['Página1', 'Sheet1', 'Plan1'].forEach(function (n) {
    var s = ss.getSheetByName(n);
    if (s && s.getLastRow() === 0 && ss.getSheets().length > 1) { ss.deleteSheet(s); }
  });
  ss.setSpreadsheetLocale('pt_BR');
  ['gabriel', 'larissa', 'claude'].forEach(function (p) {
    if (!props.getProperty('CHAVE_' + p)) { novaChave_(p); }
  });
  SpreadsheetApp.getUi().alert('Planilha pronta. Agora faça a implantação como App da Web no editor e volte aqui para o item 2 do menu.');
}

function criarAba_(ss, chave) {
  var a = ABAS[chave], s = ss.insertSheet(a.nome);
  s.getRange(1, 1, 1, a.titulos.length).setValues([a.titulos]);
  cabecalho_(s, a.titulos.length);
  a.larguras.forEach(function (w, i) { s.setColumnWidth(i + 1, w); });
  a.campos.forEach(function (c, i) {
    var col = s.getRange(2, i + 1, s.getMaxRows() - 1, 1);
    if (DATAS[c]) { col.setNumberFormat('dd/mm/yyyy'); }
    else if (VALORES[c]) { col.setNumberFormat('#,##0.00'); }
    else { col.setNumberFormat('@'); }
  });
}
function cabecalho_(s, n) {
  s.getRange(1, 1, 1, n).setBackground('#0b1a11').setFontColor('#5fe08f').setFontWeight('bold');
  s.setFrozenRows(1);
}

/** Refaz a aba DRE a partir do plano de contas. Pode rodar quando quiser. */
function montarDRE() {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), local = ss.getSpreadsheetLocale();
  ss.setSpreadsheetLocale('en_US');
  var velha = ss.getSheetByName('DRE');
  if (velha) { ss.deleteSheet(velha); }
  var s = ss.insertSheet('DRE'), b = lerTudo_(), datas = b.lancamentos.map(function (l) { return l.data; }).filter(String).sort();
  var m0 = (datas[0] || hoje_()).slice(0, 7), N = 12, linhas = [], fortes = [];
  function col(i) { return String.fromCharCode(66 + i); }
  function linha(nome, f) {
    var r = [nome];
    for (var i = 0; i < N; i++) { r.push(f(col(i))); }
    linhas.push(r);
    return linhas.length + 1;
  }
  var grupos = [];
  b.plano.forEach(function (p) {
    if (LF.util.limpo(p.tipo) === 'neutro') { return; }
    var g = grupos.filter(function (x) { return x.nome === p.grupo; })[0];
    if (!g) { g = { nome: p.grupo, tipo: LF.util.limpo(p.tipo), cats: [] }; grupos.push(g); }
    g.cats.push(p.categoria);
  });
  function bloco(g) {
    var topo = linhas.length + 2, salario = g.tipo === 'receita' && /^salario/.test(LF.util.limpo(g.nome));
    fortes.push(linha(g.nome, function (c) { return '=SUM(' + c + (topo + 1) + ':' + c + (topo + g.cats.length) + ')'; }));
    g.cats.forEach(function (cat) {
      var r = linhas.length + 2;
      linha('   ' + cat, function (c) {
        var de = salario ? '(EDATE(' + c + '$1,-1)+27)' : c + '$1', ate = salario ? '(' + c + '$1+27)' : 'EDATE(' + c + '$1,1)'; // salário do dia 28 em diante conta no mês seguinte
        return "=SUMIFS('Lançamentos'!$E:$E,'Lançamentos'!$D:$D,TRIM($A" + r + "),'Lançamentos'!$B:$B,\">=\"&" + de + ",'Lançamentos'!$B:$B,\"<\"&" + ate + ')';
      });
    });
    return topo;
  }
  function soma(tipo) {
    return grupos.filter(function (g) { return g.tipo === tipo; }).map(bloco);
  }
  function junta(c, ls) { return ls.length ? ls.map(function (l) { return c + l; }).join('+') : '0'; }
  function menos(nome, de, ls) { return linha(nome, function (c) { return '=' + c + de + '-(' + junta(c, ls) + ')'; }); }
  var rec = soma('receita'), receita = linha('RECEITA', function (c) { return '=' + junta(c, rec); });
  var bru = menos('LUCRO BRUTO', receita, soma('custo')), ope = menos('RESULTADO OPERACIONAL', bru, soma('despesa'));
  var res = menos('RESULTADO DO MÊS', ope, soma('financeira')); // o juro de dentro das parcelas só o app separa
  var liv = menos('DEPOIS DAS DÍVIDAS', res, soma('divida')), gua = menos('DEPOIS DE GUARDAR', liv, soma('investimento')), emp = soma('emprestimo');
  var sob = linha('SOBRA DE CAIXA', function (c) { return '=' + c + gua + '+' + junta(c, emp); });
  var totais = [receita, bru, ope, res, liv, gua, sob];
  var topo = ['DRE da família'];
  for (var i = 0; i < N; i++) { topo.push(data_(LF.util.mesMais(m0, i) + '-01')); }
  s.getRange(1, 1, 1, N + 1).setValues([topo]);
  s.getRange(2, 1, linhas.length, N + 1).setValues(linhas);
  cabecalho_(s, N + 1);
  s.getRange(1, 2, 1, N).setNumberFormat('mm/yyyy');
  s.getRange(2, 2, linhas.length, N).setNumberFormat('#,##0.00');
  s.setFrozenColumns(1); s.setColumnWidth(1, 230);
  fortes.concat(totais).forEach(function (l) { s.getRange(l, 1, 1, N + 1).setFontWeight('bold').setBackground('#e8f3ec'); });
  totais.forEach(function (l) { s.getRange(l, 2, 1, N).setNumberFormat('[Blue]#,##0.00;[Red]-#,##0.00;0.00'); });
  SpreadsheetApp.flush();
  ss.setSpreadsheetLocale(local);
}

function leiaMe_(ss) {
  var s = ss.getSheetByName('Leia-me') || ss.insertSheet('Leia-me', 0), t = [
    ['Lariel Finance'],
    ['Esta planilha é a base do app. O que mudar aqui aparece no celular na próxima atualização.'],
    [''],
    ['Lançamentos: uma linha por gasto ou recebimento. O valor é sempre positivo; quem diz se entra ou sai é a categoria. Estorno entra com valor negativo. Transferência são duas linhas: valor negativo na conta de onde saiu, positivo na conta onde entrou.'],
    ['Pago em: vazio significa conta a pagar (ou a receber). Com data, já foi.'],
    ['Cartão: Data é o dia da compra, Vencimento é o dia da fatura. Cada parcela é uma linha, contada no mês em que cai.'],
    ['Previsões: salários, entregas, aluguel e tudo que se repete. Frequência: Mensal, Semanal, Quinzenal, Anual, Única ou Escala. Dia: número (10), dia útil (5 útil), dia da semana (sex) ou, na Escala, 5x1 (5 dias sim e 1 não, contando do Início).'],
    ['Previsão (coluna em Lançamentos): o ID da previsão que aquele lançamento realizou. Evita contar duas vezes.'],
    ['Contas: o saldo é o do começo do dia informado ao lado. O app soma os movimentos pagos a partir dessa data.'],
    ['Metas: valor, prazo e quanto já havia guardado no início. A coluna Meta em Lançamentos e Previsões leva o ID da meta que recebe o depósito. Retirada entra com valor negativo.'],
    ['Plano de contas: cada categoria, seu grupo na DRE e o limite do mês. Tipo: Receita, Custo (para trabalhar), Despesa (para viver), Financeira (juros e tarifas), Dívida (devolver o que se deve), Investimento, Empréstimo (dinheiro que entra e terá de voltar) ou Neutro (transferência e pagamento de fatura).'],
    ['Dívidas: quanto falta em cada uma, na data da posição. A coluna Dívida em Lançamentos e Previsões leva o ID da dívida que a parcela paga. Sem saber quanto falta, deixe vazio e preencha parcela e quantas faltam.'],
    ['DRE: se criar uma categoria, rode a função montarDRE no Apps Script para ela aparecer.']];
  s.getRange(1, 1, t.length, 1).setValues(t).setWrap(true).setVerticalAlignment('top');
  s.setColumnWidth(1, 720); s.setHiddenGridlines(true);
  s.getRange(1, 1).setFontSize(18).setFontWeight('bold').setFontColor('#0f6b3a');
}

// ---------------------------------------------------------------- acessos
function novaChave_(quem) {
  PropertiesService.getScriptProperties().setProperty('CHAVE_' + quem, (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''));
}
/** Mostra o link de cada um. Não compartilhe fora da família. */
function mostrarAcessos() {
  var props = PropertiesService.getScriptProperties(), id = props.getProperty('IMPLANTACAO'), ui = SpreadsheetApp.getUi();
  if (!props.getProperty('CHAVE_gabriel')) { ui.alert('Rode primeiro o item 1. Instalar.'); return; }
  if (!id) {
    id = (ui.prompt('Cole o endereço da implantação (termina em /exec)').getResponseText().match(/\/s\/([\w-]{20,})\/exec/) || [])[1];
    if (!id) { ui.alert('Esse endereço não parece certo. Ele começa com https://script.google.com e termina em /exec.'); return; }
    props.setProperty('IMPLANTACAO', id);
  }
  function campo(titulo, quem, so) {
    return '<p><b>' + titulo + '</b><br><textarea readonly onclick="this.select()" rows="3" style="width:100%">' +
      (so ? '' : ENDERECO_APP + '#acesso=') + id + '.' + props.getProperty('CHAVE_' + quem) + '</textarea></p>';
  }
  ui.showModalDialog(HtmlService.createHtmlOutput('<div style="font:14px sans-serif">' +
    campo('Celular do Gabriel', 'gabriel') + campo('Celular da Larissa', 'larissa') +
    campo('Computador (arquivo .acesso, não mande para ninguém)', 'claude', true) + '</div>').setWidth(520).setHeight(420), 'Links de acesso');
}
function ligarRobo() {
  var ui = SpreadsheetApp.getUi(), k = ui.prompt('Cole a chave do Groq (começa com gsk_)').getResponseText().trim();
  if (!/^gsk_\w{20,}$/.test(k)) { ui.alert('Essa chave não parece ser do Groq. Nada foi alterado.'); return; }
  PropertiesService.getScriptProperties().setProperty('GROQ_API_KEY', k);
  ui.alert('Robozinho ligado.');
}
/** Perdeu o celular? Rode isto: os links antigos param de funcionar na hora. */
function trocarTodosOsAcessos() {
  ['gabriel', 'larissa', 'claude'].forEach(novaChave_);
  mostrarAcessos();
}
function quem_(chave) {
  if (typeof chave !== 'string' || !/^[0-9a-f]{64}$/.test(chave)) { return null; }
  var p = PropertiesService.getScriptProperties().getProperties(), achou = null;
  ['gabriel', 'larissa', 'claude'].forEach(function (n) { if (p['CHAVE_' + n] && p['CHAVE_' + n] === chave) { achou = n; } });
  return achou;
}

// ---------------------------------------------------------------- porta de entrada
function doGet() { return ContentService.createTextOutput('Lariel Finance: ponte no ar.'); }

function doPost(e) {
  var r;
  try {
    var p = JSON.parse(e.postData.contents), quem = quem_(p.chave);
    if (!quem) { r = { ok: false, erro: 'acesso_negado' }; }
    else if (p.acao === 'dados') { r = { ok: true, quem: quem, dados: lerTudo_() }; }
    else if (p.acao === 'indicadores') { r = { ok: true, indicadores: LF.indicadores(LF.preparar(lerTudo_()), hoje_()) }; }
    else if (p.acao === 'perguntar') { r = perguntarIA_(String(p.pergunta || '').slice(0, 300)); }
    else if (p.acao === 'lancar') { r = lancar_(p, quem); }
    else if (p.acao === 'apagar') { r = apagar_(p); }
    else if (p.acao === 'gravar' && quem === 'claude') { r = gravar_(p); }
    else if (p.acao === 'agenda' && quem === 'claude') { r = PropertiesService.getScriptProperties().getProperty('AGENDA_ID') ? sincronizarAgenda_() : { ok: false, erro: 'agenda_desligada' }; }
    else { r = { ok: false, erro: 'acao_invalida' }; }
  } catch (x) {
    console.error(x);
    r = { ok: false, erro: 'falha_interna' };
  }
  return ContentService.createTextOutput(JSON.stringify(r)).setMimeType(ContentService.MimeType.JSON);
}

// ---------------------------------------------------------------- leitura e gravação
function hoje_() { return Utilities.formatDate(new Date(), FUSO, 'yyyy-MM-dd'); }
function data_(s) { return /^\d{4}-\d{2}-\d{2}$/.test(s) ? Utilities.parseDate(s, FUSO, 'yyyy-MM-dd') : ''; }
function texto_(v) {
  if (v instanceof Date) { return Utilities.formatDate(v, FUSO, 'yyyy-MM-dd'); }
  var m = String(v == null ? '' : v).trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return m ? m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2) : String(v == null ? '' : v).trim();
}
function lerAba_(chave) {
  var a = ABAS[chave], s = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(a.nome);
  if (!s || s.getLastRow() < 2) { return []; }
  return s.getRange(2, 1, s.getLastRow() - 1, a.campos.length).getValues().filter(function (l) {
    return l.some(function (v) { return v !== ''; });
  }).map(function (l) {
    var o = {};
    a.campos.forEach(function (c, i) { o[c] = VALORES[c] ? (l[i] === '' ? '' : Number(l[i]) || 0) : DATAS[c] ? texto_(l[i]) : String(l[i]); });
    return o;
  });
}
function lerTudo_() {
  var cfg = {}, s = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Configurações');
  if (s && s.getLastRow() > 1) { s.getRange(2, 1, s.getLastRow() - 1, 2).getValues().forEach(function (l) { cfg[LF.util.limpo(l[0])] = l[1]; }); }
  return {
    demo: LF.util.limpo(cfg['dados ficticios']) === 'sim',
    config: { familia: cfg.familia || 'Lariel', reserva: Number(cfg['reserva minima em conta']) || 0, inicio: texto_(cfg['dados desde']), ate: texto_(cfg['dados ate']) },
    plano: lerAba_('plano'), contas: lerAba_('contas'), previsoes: lerAba_('previsoes'), metas: lerAba_('metas'), dividas: lerAba_('dividas'), lancamentos: lerAba_('lancamentos')
  };
}
function escrever_(ss, chave, linhas, aPartirDe) {
  if (!linhas.length) { return; }
  var a = ABAS[chave], s = ss.getSheetByName(a.nome), falta = aPartirDe + linhas.length - 1 - s.getMaxRows();
  if (falta > 0) { s.insertRowsAfter(s.getMaxRows(), falta + 50); }
  s.getRange(1, 1, 1, a.titulos.length).setValues([a.titulos]);
  cabecalho_(s, a.titulos.length);
  s.getRange(aPartirDe, 1, linhas.length, a.campos.length).setValues(linhas.map(function (o) {
    return a.campos.map(function (c) {
      var v = o[c] == null ? '' : o[c];
      if (DATAS[c]) { return data_(String(v)); }
      if (VALORES[c]) { return v === '' ? '' : Number(v); }
      return String(v).replace(/^[=+]/, "'$&"); // texto de extrato nunca vira fórmula
    });
  }));
}
/** Muda uma linha das Configurações, ou cria se ainda não existir. */
function configurar_(ss, nome, valor) {
  var s = ss.getSheetByName('Configurações'), v = s.getDataRange().getValues(), linha = v.length + 1;
  v.forEach(function (l, i) { if (LF.util.limpo(l[0]) === LF.util.limpo(nome)) { linha = i + 1; } });
  s.getRange(linha, 1, 1, 2).setValues([[nome, valor]]);
}
/** Só o Claude grava. Confere tudo antes; se uma linha estiver errada, não grava nenhuma. */
function gravar_(p) {
  var a = ABAS[p.aba], linhas = p.linhas;
  if (!a || !Array.isArray(linhas)) { return { ok: false, erro: 'aba_ou_linhas_invalidas' }; }
  var trava = LockService.getScriptLock();
  if (!trava.tryLock(20000)) { return { ok: false, erro: 'ocupado' }; }
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet(), cats = {}, metas = {}, dividas = {}, erros = [];
    lerAba_('metas').forEach(function (m) { metas[m.id] = 1; });
    lerAba_('dividas').forEach(function (d) { dividas[d.id] = 1; });
    lerAba_('plano').forEach(function (c) { cats[LF.util.limpo(c.categoria)] = 1; });
    linhas.forEach(function (l, i) {
      a.campos.forEach(function (c) {
        if (DATAS[c] && l[c] && !/^\d{4}-\d{2}-\d{2}$/.test(l[c])) { erros.push('linha ' + (i + 1) + ': data inválida em ' + c); }
        if (VALORES[c] && l[c] !== '' && l[c] != null && !isFinite(l[c])) { erros.push('linha ' + (i + 1) + ': valor inválido'); }
      });
      if ((p.aba === 'lancamentos' || p.aba === 'previsoes') && !cats[LF.util.limpo(l.categoria)]) { erros.push('linha ' + (i + 1) + ': categoria fora do plano: ' + l.categoria); }
      if (p.aba !== 'metas' && l.meta && !metas[l.meta]) { erros.push('linha ' + (i + 1) + ': meta que não existe: ' + l.meta); }
      if (p.aba !== 'dividas' && l.divida && !dividas[l.divida]) { erros.push('linha ' + (i + 1) + ': dívida que não existe: ' + l.divida); }
      if (p.aba === 'dividas' && !(l.id && l.nome && l.saldoEm && (Number(l.saldo) > 0 || Number(l.porMes) > 0))) { erros.push('linha ' + (i + 1) + ': dívida sem ID, nome, data ou valor'); }
      if (p.aba === 'metas' && !(l.id && l.nome && Number(l.alvo) > 0)) { erros.push('linha ' + (i + 1) + ': meta sem ID, nome ou valor'); }
      if (p.aba === 'lancamentos' && (!l.id || !l.data)) { erros.push('linha ' + (i + 1) + ': sem ID ou data'); }
    });
    if (erros.length) { return { ok: false, erro: 'linhas_invalidas', detalhes: erros.slice(0, 30) }; }
    if (!ss.getSheetByName(a.nome)) { // planilha instalada antes de esta aba existir
      var local = ss.getSpreadsheetLocale();
      ss.setSpreadsheetLocale('en_US'); criarAba_(ss, p.aba); leiaMe_(ss); ss.setSpreadsheetLocale(local);
    }
    var s = ss.getSheetByName(a.nome), novas = linhas, repetidas = 0;
    if (p.modo === 'substituir') {
      // o que a família lançou à mão não some quando a aba é refeita
      var vem = {}; linhas.forEach(function (l) { vem[l.id] = 1; });
      if ((p.aba === 'lancamentos' || p.aba === 'previsoes') && p.semManuais !== true) { linhas = linhas.concat(lerAba_(p.aba).filter(function (l) { return A_MAO.test(l.id) && !vem[l.id]; })); }
      if (s.getLastRow() > 1) { s.getRange(2, 1, s.getLastRow() - 1, a.campos.length).clearContent(); }
      escrever_(ss, p.aba, linhas, 2);
    } else {
      var tem = {}, k = a.campos[0];
      lerAba_(p.aba).forEach(function (l) { tem[l[k]] = 1; });
      novas = linhas.filter(function (l) { if (tem[l[k]]) { repetidas++; return false; } tem[l[k]] = 1; return true; });
      escrever_(ss, p.aba, novas, s.getLastRow() + 1);
    }
    if (p.dadosReais === true) { configurar_(ss, 'Dados fictícios', 'não'); }
    if (p.periodo) { // de quando até quando vão os extratos
      [['Dados desde', p.periodo.inicio], ['Dados até', p.periodo.ate]].forEach(function (x) { if (/^\d{4}-\d{2}-\d{2}$/.test(x[1])) { configurar_(ss, x[0], data_(x[1])); } });
    }
    SpreadsheetApp.flush();
    if (p.aba === 'plano') { montarDRE(); }
    return { ok: true, gravadas: novas.length, repetidas: repetidas };
  } finally { trava.releaseLock(); }
}

// ---------------------------------------------------------------- lançar pelo app
/* O celular só acrescenta uma linha por vez e só apaga o que foi lançado à mão (ID que começa com MA-). */
var A_MAO = /^MA-[GLC]-[a-z0-9]{8,20}$/;
function lancar_(p, quem) {
  var i = p.item || {}, hoje = hoje_(), valor = Math.round(Number(i.valor) * 100) / 100, desc = String(i.descricao || '').trim(), pago = i.pago === true, repete = i.repete === true && !pago;
  function nao(t) { return { ok: false, erro: 'item_invalido', texto: t }; }
  if (!/^[a-z0-9]{8,20}$/.test(p.pedido)) { return nao('Pedido sem identificação.'); }
  if (!(valor > 0 && valor <= 1000000)) { return nao('Confira o valor.'); }
  if (!desc || desc.length > 80) { return nao('Confira a descrição.'); }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(i.data) || LF.util.mais(i.data, 0) !== i.data || Math.abs(LF.util.dif(hoje, i.data)) > 800) { return nao('Confira a data.'); }
  if (pago && i.data > hoje) { return nao('A data ainda não chegou.'); }
  var trava = LockService.getScriptLock();
  if (!trava.tryLock(20000)) { return { ok: false, erro: 'ocupado' }; }
  try {
    var b = lerTudo_(), L = LF.util.limpo, id = 'MA-' + quem.charAt(0).toUpperCase() + '-' + p.pedido;
    function acha(lista, campo, v) { return lista.filter(function (x) { return L(x[campo]) === L(v); })[0]; }
    if (acha(b.lancamentos, 'id', id) || acha(b.previsoes, 'id', id)) { return { ok: true, id: id, repetida: true }; }
    var cat = acha(b.plano, 'categoria', i.categoria), conta = pago ? acha(b.contas, 'conta', i.conta) : null, prev = i.previsao && !repete ? acha(b.previsoes, 'id', i.previsao) : null;
    if (!cat || L(cat.tipo) === 'neutro') { return nao('Essa categoria não está na planilha.'); }
    if (pago && (!conta || L(conta.tipo) === 'cartao')) { return nao('Essa conta não está na planilha.'); }
    if (i.previsao && !repete && (!prev || L(prev.categoria) !== L(cat.categoria))) { return nao('Essa previsão mudou. Atualize o app.'); }
    var pessoa = [b.contas, b.previsoes, b.lancamentos].some(function (x) { return acha(x, 'pessoa', i.pessoa); }) ? String(i.pessoa) : 'Casa', aba = repete ? 'previsoes' : 'lancamentos';
    var linha = repete ? { id: id, descricao: desc, categoria: cat.categoria, pessoa: pessoa, valor: valor, frequencia: 'Mensal', dia: String(Number(i.data.slice(8))), inicio: i.data }
      : { id: id, data: i.data, descricao: desc, categoria: cat.categoria, valor: valor, pessoa: pessoa, conta: conta ? conta.conta : '', vencimento: i.data, pago: pago ? i.data : '', previsao: prev ? prev.id : '', meta: prev ? prev.meta : '', divida: prev ? prev.divida : '' };
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    escrever_(ss, aba, [linha], ss.getSheetByName(ABAS[aba].nome).getLastRow() + 1);
    SpreadsheetApp.flush();
    return { ok: true, id: id };
  } finally { trava.releaseLock(); }
}
function apagar_(p) {
  if (!A_MAO.test(p.id)) { return { ok: false, erro: 'item_invalido', texto: 'Só dá para apagar o que foi lançado pelo app.' }; }
  var trava = LockService.getScriptLock();
  if (!trava.tryLock(20000)) { return { ok: false, erro: 'ocupado' }; }
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet(), n = 0;
    ['lancamentos', 'previsoes'].forEach(function (aba) {
      var s = ss.getSheetByName(ABAS[aba].nome), ult = s.getLastRow();
      if (ult < 2) { return; }
      var ids = s.getRange(2, 1, ult - 1, 1).getValues();
      for (var i = ids.length - 1; i >= 0; i--) { if (String(ids[i][0]) === p.id) { s.deleteRow(i + 2); n++; } }
    });
    SpreadsheetApp.flush();
    return { ok: true, apagadas: n };
  } finally { trava.releaseLock(); }
}

// ---------------------------------------------------------------- avisos na agenda
/*
 * Agenda separada, só na conta de quem liga. A planilha manda: conta paga ou apagada some da agenda,
 * valor mudado é corrigido. Eventos que a pessoa criar à mão nessa agenda não são tocados.
 */
function ligarAgenda() {
  var r = sincronizarAgenda_();
  if (!r.ok) { dizer_('A planilha está ocupada. Tente de novo em um minuto.'); return; }
  tirarGatilho_();
  ScriptApp.newTrigger('atualizarAgenda').timeBased().everyDays(1).atHour(6).inTimezone(FUSO).create();
  dizer_('Avisos ligados. ' + r.total + ' compromissos na agenda "' + AGENDA.nome + '". Ela se atualiza sozinha todo dia de manhã.');
}
/** Pelo menu aparece na tela; pelo editor, no registro de execução. */
function dizer_(t) {
  var ui = null;
  try { ui = SpreadsheetApp.getUi(); } catch (e) { console.log(t); }
  if (ui) { ui.alert(t); }
}
function desligarAgenda() {
  var ui = SpreadsheetApp.getUi(), props = PropertiesService.getScriptProperties(), id = props.getProperty('AGENDA_ID');
  if (!id) { ui.alert('Os avisos já estão desligados.'); return; }
  if (ui.alert('Desligar os avisos e apagar a agenda "' + AGENDA.nome + '"?', ui.ButtonSet.YES_NO) !== ui.Button.YES) { return; }
  tirarGatilho_();
  try { Calendar.Calendars.remove(id); } catch (e) { if (!sumiu_(e)) { throw e; } }
  props.deleteProperty('AGENDA_ID');
  ui.alert('Avisos desligados.');
}
function tirarGatilho_() {
  ScriptApp.getProjectTriggers().forEach(function (g) { if (g.getHandlerFunction() === 'atualizarAgenda') { ScriptApp.deleteTrigger(g); } });
}
/** Roda sozinha todo dia. */
function atualizarAgenda() { if (PropertiesService.getScriptProperties().getProperty('AGENDA_ID')) { sincronizarAgenda_(); } }
function sumiu_(e) { return /not found|notFound|has been deleted/i.test(String(e && e.message)); }

function eventosDesejados_() {
  var b = lerTudo_(), db = LF.preparar(b), hoje = hoje_(), vistos = {};
  return LF.compromissos(db, hoje, LF.util.mais(hoje, AGENDA.dias)).map(function (i) {
    var k = i.data + '|' + LF.util.limpo(i.descricao).slice(0, 80);
    vistos[k] = (vistos[k] || 0) + 1;
    var det = i.itens ? i.itens.length + (i.itens.length === 1 ? ' compra' : ' compras') + ' na fatura até agora.'
      : i.categoria + (i.parcela ? ', parcela ' + i.parcela : '') + (i.previsto ? '. Valor previsto.' : '.');
    return {
      chave: k + '|' + vistos[k], data: i.data,
      titulo: (i.descricao + ': ' + LF.util.grana(i.valor)).replace(/\u00a0/g, ' ') + (b.demo ? ' (fictício)' : ''),
      texto: det + '\n' + ENDERECO_APP
    };
  });
}
function sincronizarAgenda_() {
  var trava = LockService.getScriptLock();
  if (!trava.tryLock(20000)) { return { ok: false, erro: 'ocupado' }; }
  try {
    var props = PropertiesService.getScriptProperties(), id = props.getProperty('AGENDA_ID'), atuais = null, n = { ok: true, total: 0, novos: 0, mudados: 0, tirados: 0 };
    if (id) { try { atuais = listarEventos_(id); } catch (e) { if (!sumiu_(e)) { throw e; } } }
    if (!atuais) {
      id = Calendar.Calendars.insert({ summary: AGENDA.nome, description: 'Vencimentos e compromissos da planilha Lariel Finance.', timeZone: FUSO }).id;
      props.setProperty('AGENDA_ID', id); atuais = {};
    }
    eventosDesejados_().forEach(function (d) {
      var tem = atuais[d.chave];
      n.total++; delete atuais[d.chave];
      if (tem && tem.summary === d.titulo && tem.description === d.texto) { return; }
      if (tem) { Calendar.Events.patch({ summary: d.titulo, description: d.texto }, id, tem.id); n.mudados++; return; }
      Calendar.Events.insert({
        summary: d.titulo, description: d.texto, colorId: AGENDA.cor, transparency: 'transparent',
        start: { dateTime: d.data + 'T' + AGENDA.hora, timeZone: FUSO }, end: { dateTime: d.data + 'T' + AGENDA.fim, timeZone: FUSO },
        // avisa na véspera e no dia, às 9h
        reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: 1440 }, { method: 'popup', minutes: 0 }] },
        extendedProperties: { private: { lariel: d.chave } }
      }, id);
      n.novos++;
    });
    Object.keys(atuais).forEach(function (k) { Calendar.Events.remove(id, atuais[k].id); n.tirados++; });
    return n;
  } finally { trava.releaseLock(); }
}
function listarEventos_(id) {
  var r = {}, pagina;
  do {
    var o = { maxResults: 250, showDeleted: false };
    if (pagina) { o.pageToken = pagina; }
    var x = Calendar.Events.list(id, o);
    (x.items || []).forEach(function (e) {
      var k = e.extendedProperties && e.extendedProperties.private && e.extendedProperties.private.lariel;
      if (k) { r[r[k] ? k + '|repetido|' + e.id : k] = e; }
    });
    pagina = x.nextPageToken;
  } while (pagina);
  return r;
}

// ---------------------------------------------------------------- robozinho (Groq)
function perguntarIA_(pergunta) {
  var props = PropertiesService.getScriptProperties(), chave = props.getProperty('GROQ_API_KEY'), hoje = hoje_();
  if (!chave) { return { ok: false, erro: 'ia_desligada' }; }
  if (!pergunta.trim()) { return { ok: false, erro: 'pergunta_vazia' }; }
  var uso = JSON.parse(props.getProperty('USO_IA') || '{}');
  if (uso.dia !== hoje) { uso = { dia: hoje, n: 0 }; }
  if (uso.n >= LIMITE_IA_DIA) { return { ok: false, erro: 'ia_limite' }; }
  uso.n++; props.setProperty('USO_IA', JSON.stringify(uso));
  var db = LF.preparar(lerTudo_());
  var resp = UrlFetchApp.fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + chave },
    payload: JSON.stringify({
      model: MODELO_IA, temperature: 0.2, max_completion_tokens: 900, reasoning_effort: 'low',
      messages: [
        { role: 'system', content: 'Você é o robozinho do Lariel Finance, organizador financeiro de um casal brasileiro. Responda em português do Brasil, em até 3 frases curtas, sem tabelas e sem markdown. Use SOMENTE os números do JSON; se a resposta não estiver nele, diga que não tem esse dado. Não refaça contas de saldo, semana ou resultado: elas já vêm prontas. Não recomende investimentos. Valores no formato R$ 1.234,56.' },
        { role: 'user', content: 'Dados:\n' + JSON.stringify(LF.resumoParaIA(db, hoje)) + '\n\nPergunta: ' + pergunta }]
    })
  });
  if (resp.getResponseCode() === 429) { return { ok: false, erro: 'ia_limite' }; }
  if (resp.getResponseCode() !== 200) { console.error('Groq ' + resp.getResponseCode()); return { ok: false, erro: 'ia_falhou' }; }
  var t = (((JSON.parse(resp.getContentText()).choices || [])[0] || {}).message || {}).content;
  return t ? { ok: true, texto: String(t).trim() } : { ok: false, erro: 'ia_falhou' };
}
