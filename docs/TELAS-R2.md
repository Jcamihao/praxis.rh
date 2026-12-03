# Telas R2: delta sobre o R1

Atualizado em 2026-12-03. Base: `docs/TELAS-R1.md`. Só o que muda.

## 1. Botão Exportar

- Aparece no detalhe da admissão quando o status é `COMPLETA` (rótulo: "Exportar CSV").
- Quando o status é `EXPORTADA`, o botão vira "Baixar de novo", sem confirmação.
- Em qualquer outro status o botão não aparece.

## 2. Confirmação com aviso (primeira exportação)

- Antes do primeiro download, um diálogo avisa que o arquivo traz CPF, RG, nascimento, endereço e telefone em texto claro.
- O diálogo tem duas ações: cancelar e exportar. Só a segunda chama `POST /admissoes/:id/exportar`.
- Depois da confirmação, o download começa e o status passa para `EXPORTADA` na tela.

## 3. Estados de erro na tela

- 409 `admissao nao esta completa`: a tela mostra a mensagem e recarrega o status.
- 429: a tela mostra a espera com base em `Retry-After` e desativa o botão até lá.
- 403 `Modulo nao contratado`: o botão nem aparece para quem não tem o módulo.
- 500: mensagem genérica de falha. Não há retry automático; o usuário tenta de novo pela tela.

## 4. Contador de links

- O detalhe mostra "N links gerados", com o valor de `linksGerados`.
- Links revogados entram na conta. A tela não lista os links.

## 5. Etiqueta Exportada

- Status `EXPORTADA` tem etiqueta própria, com o texto "Exportada".
- Abaixo dela: "Exportada em [data]", com `exportadoEm`.
- Recomendação: formatar a data no fuso de São Paulo. O backend devolve ISO em UTC.

## 6. Mensagem de cobrança

- A mensagem sobre cobrança existe só no front.
- O backend não devolve, não grava e não conta essa mensagem.
- O texto é decisão do dono e entra junto com a tela.

## 7. Estado bloqueado

- Com status `EXPORTADA`, os controles de conferência e de novo link ficam desativados, com a nota "Admissão fechada".
- O painel continua mostrando dados e documentos (somente leitura).
