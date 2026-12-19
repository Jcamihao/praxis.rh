> **RASCUNHO para revisão do advogado; não publicar sem revisão.** Data de referência: 2026-12-19. Referências à LGPD (Lei 13.709/2018): NAO verificado: conferir texto da lei.

# Aviso de privacidade do candidato (primeira tela e rodapé)

## Texto da primeira tela (até 180 palavras)

**Antes de começar**

Quem trata os seus dados é a empresa que convidou você para este cadastro. O praxis.rh é o sistema que ela usa e trata os dados em nome dela.

Pedimos dados pessoais: nome, CPF, RG, data de nascimento, endereço, telefone, dados bancários, dados de dependentes e cópias de documentos, como identidade e foto. Eles servem para fazer a sua admissão e preparar a sua folha de pagamento.

Por quanto tempo os dados ficam guardados é decisão da empresa, dentro do que a lei exige.

Para saber quais dados a empresa tem, corrigi-los ou pedir a eliminação, fale com a empresa que convidou você. Ela responde ao seu pedido, e o praxis.rh ajuda a empresa a atendê-lo.

[Ver a política de privacidade completa]

[Continuar]

## Versão de uma linha (rodapé)

Seus dados são tratados pela empresa que convidou você, com o praxis.rh como operador. [Política completa]

---

Notas para revisão (não publicar):

- A frase sobre prazo é intencional: o prazo concreto depende da empresa e de decisão pendente (docs/legal/retencao-e-eliminacao.md). Não há prazo numérico público até o advogado validar, e não há rotina automática de eliminação hoje.
- O aviso não afirma cifra nem segurança: o inventário mostra que nem todos os dados são cifrados (docs/legal/inventario-de-dados.md).
- Conferido em 2026-12-19: o aviso tem 126 palavras no texto da primeira tela (contando título e botões) (limite de 180). O app ainda **não exibe** este aviso: não há referência a privacidade em frontend/src (grep sem resultado).
- A lista de dados confere com o formulário do candidato: dados da pessoa, dados de folha (PIS, banco, dependentes com nome, CPF, nascimento e parentesco) e documentos (backend/src/pessoas/folha-candidato-regras.ts; modelos/tipos-padrao.ts).
- Não há promessa de acesso restrito a "só o RH" porque o controle de acesso por papel é da empresa; confirmar antes de publicar.
- Pergunta ao advogado: basta este aviso, ou é preciso aceite explícito? (README.md, pergunta 11).
