# Desvios do design (front)

Cada tela do front segue o protótipo do Claude Design. Aqui ficam só as diferenças que sobraram entre o app e o protótipo, com o motivo. Motivos possíveis: brandbook v3, falta de API, acessibilidade, texto que promete o que o sistema não faz.

## Rodada 3

### Lembretes (T1)

Referência: `frontend/design/ref-dashboard/praxis.rh Rodada 3.dc.html` (tela "1 · Lembretes"), `components/data/ReminderRow.jsx`, `components/feedback/Toast.jsx`.

Ligado à API existente (nenhuma rota nova): lista, criar, editar (PATCH, que o contrato já tinha), concluir, reabrir, apagar. Estados carregando, vazio, erro, 403 ao apagar. Concluir mostra o toast com Desfazer, que chama reabrir.

| Diferença | Motivo |
|---|---|
| Sem "Criado por Fulano" na linha. | Falta de API: o DTO do lembrete não traz o nome de quem criou. |
| Sem link "Admissão de Fulano" na linha e sem o campo "Admissão (opcional)" ao criar. | Falta de API: o DTO só traz `admissaoId`, sem o nome. Buscar o nome exigiria a lista de admissões, que depende do módulo Admissão (Lembretes vale para qualquer escritório). |
| O aviso de "você não pode apagar" aparece depois do 403 da API, e não antes (o protótipo decide pelo autor). Texto sem "Este foi criado por Fulano.". | Falta de API: o app não sabe quem criou. A mensagem do design foi mantida no resto. O botão "Marcar como concluído" some se o lembrete já está concluído. |
| Apagar não tem Desfazer no toast. | Falta de API: não existe rota para restaurar. Por isso o diálogo de confirmação ("some para toda a equipe") fica como único freio. |
| "Novo lembrete" é o painel branco no topo da lista, como no protótipo (não é diálogo). | Sem desvio. Registrado porque o pedido falava em diálogo e o protótipo mostra painel. |
| Texto de erro de carregamento: "Não deu para carregar os lembretes. Tente de novo." (o protótipo diz "Não foi possível carregar os lembretes."). | Brandbook v3, tom de voz (já corrigido em `fix/front-tom-de-voz`). |
| Borda dos campos de texto e data em `--prax-cinza` (#55555A, 1,5 px), não #D6D6D2. | Acessibilidade: a borda do protótipo tem contraste menor que 3:1 sobre branco (WCAG 1.4.11). |
| Botão Desfazer do toast com 44 px de altura (protótipo: 32 px). A pílula ficou com 52 px de altura mínima, a mesma do protótipo. | Acessibilidade: alvo de toque mínimo de 44 px (o e2e do celular confere). |
| Linha com texto centrado em 44 px (min-height) em vez de `padding-top: 9px`. | Consequência de não ter a segunda linha "Criado por": sem ela, o título ficaria 9 px abaixo do centro da caixa de concluir. |
| Números do hero (atrasados, para hoje, próximos) em `ul`/`li` com `aria-label`; o protótipo usa `div`. | Acessibilidade: leitor de tela anuncia a lista. Visual igual. |
| Hero ocupa a largura da moldura (margem lateral de 20 px), não o conteúdo centrado em 1360 px com 32 px de margem. | Moldura compartilhada (`Moldura`) é de outra tarefa; vale para todas as telas. |
| Celular: o ponto azul de "atrasado" no ícone de Lembretes do topo e a barra inferior com 4 abas não foram refeitos. | Fora da tela: pertencem à moldura compartilhada. |
| Rótulo do checkbox é "Marcar como concluído" igual em todas as linhas (como no protótipo); a linha é identificada pelo título ao lado. | Sem desvio. Anotado para testes: o e2e acha a linha pelo título. |
| O diálogo compartilhado (`DialogoModal`) passou a seguir o Dialog do kit: título 32/1,02, botão fechar com ícone, folha presa embaixo no celular. | Sem desvio do design; muda a aparência dos outros diálogos do app para o mesmo padrão do kit. |
| Ícones: o app usa o conjunto Lucide embutido (`Icone`), não o carregamento remoto do protótipo. | Brandbook (ícones de marca) e funcionamento offline. Foram adicionados lápis, lixeira, info, escudo-alerta, setas e recarregar. |

Não verificado: comparação pixel a pixel com o protótipo renderizado (feita só por captura lado a lado em 1440 e 390 px); o ponto azul de atrasado no topo do celular.
