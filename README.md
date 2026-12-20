# Lariel Finance

Organizador financeiro de família, para celular. A base é uma planilha do Google; o app só lê e mostra.

- `docs/`: o app (HTML, CSS e JavaScript puros, instalável no Android). `core.js` tem todas as contas.
- `planilha/Codigo.gs`: ponte em Apps Script entre a planilha e o app. Só responde a quem tem código de acesso.
- `ferramentas/`: `montar.py` gera o arquivo único do Apps Script; `enviar.py` grava lançamentos na planilha.
- `planilha/appsscript.json`: permissões do script. A da agenda alcança só agendas criadas por ele.
- `testes/`: abra `testes.html` e `ponte.html` num servidor local (rode `montar.py` antes).
- `testes/telas.py`: abre o app num Chrome em tamanho de celular e confere telas, chat e trava (Playwright).

Sem código de acesso, o app mostra **dados fictícios**. Não há dado real, chave ou endereço da planilha neste repositório.

O botão de mais, no topo do app, lança uma linha à mão (uma conta que chegou, um gasto em dinheiro) ou uma previsão que se repete todo mês. Pelo celular só dá para apagar o que foi lançado à mão.
