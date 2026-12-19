# Lista de selos e avisos "a validar"

Data de referência: 2026-12-19. Inventário lido no código (backend/src e frontend/src). Cada item aponta para a pergunta que o destrava nos documentos advogado-trabalhista.md (A) e contador.md (C).

Quando a pergunta ligada estiver **aplicada** (README.md), o selo sai daquele lugar e o teste que assere o texto é atualizado no mesmo commit.

## 1. Componente do selo

| Arquivo | Linha | O que mostra | Pergunta |
|---|---|---|---|
| frontend/src/app/compartilhado/selo-regra-validacao/selo-regra-validacao.html | 3 | "Valores calculados por regras ainda em validação." (versão longa) | C (h), (i) |
| frontend/src/app/compartilhado/selo-regra-validacao/selo-regra-validacao.html | 6 | Pílula "Regra em validação" (versão curta) | A (m), C (a), (b) |

Nota: o componente é único. Some quando todos os usos saírem.

## 2. Usos do selo na tela

| Arquivo | Linha | Versão | Pergunta |
|---|---|---|---|
| frontend/src/app/funcionalidades/folha/apresentacao/tela-folha-competencia/tela-folha-competencia.html | 218 | longa | C (h), (i), (j) |
| frontend/src/app/funcionalidades/ausencias/apresentacao/tela-ausencias/dialogo-reflexo/dialogo-reflexo.html | 92 | longa | C (e), (j) |
| frontend/src/app/funcionalidades/ponto/apresentacao/tela-ponto-pessoa/secao-folha-mes/secao-folha-mes.html | 77 | longa | C (d), (e) |
| frontend/src/app/funcionalidades/inicio/apresentacao/tela-inicio/secao-obrigacoes/secao-obrigacoes.html | 18 | pílula, em cada linha de obrigação | C (b) |
| frontend/src/app/funcionalidades/dp/apresentacao/tela-dp-calendario/tela-dp-calendario.html | 59 | pílula, em cada linha de obrigação | C (b) |
| frontend/src/app/funcionalidades/inicio/apresentacao/tela-inicio/secao-folha-empresas/secao-folha-empresas.html | 61 | "o 5º dia útil ainda está sendo conferido com o contador" | C (a) |

## 3. Textos inline com o mesmo aviso

| Arquivo | Linha | Texto | Pergunta |
|---|---|---|---|
| frontend/src/app/funcionalidades/folha/apresentacao/tela-folha-rescisao/tela-folha-rescisao.html | 192 | "Valores calculados por regras ainda em validação." | C (i) |
| frontend/src/app/funcionalidades/folha/apresentacao/tela-folha-decimo/tela-folha-decimo.html | 85 | "Valores calculados por regras ainda em validação." | C (i) |
| frontend/src/app/funcionalidades/dp/dominio/textos-dp.ts | 3 | "Prazos calculados por regras ainda em validação." (usado no diálogo de CAT) | A (m) (novo) |

## 4. Comentários "a validar" no código

| Arquivo | Linha | Comentário | Pergunta |
|---|---|---|---|
| backend/src/folha/meses-folha.ts | 10 | verba indenizatória não compõe média do 13º | C (i) |
| backend/src/folha/regras/verbas.ts | 35 | aviso indenizado incide FGTS (Súmula 305 TST) | C (i) |
| backend/src/folha/regras/verbas.spec.ts | 93 | mesmo teste, nome com "a validar" | C (i) |
| backend/src/folha/regras/rescisao.ts | 251 | fórmula da multa de FGTS | C (i), caso 3 |
| backend/src/pessoas/aviso-previo-regras.ts | 35 | limite do aviso (30 + 3 por ano, máximo 90) | A (i) |
| backend/src/pessoas/estabilidade-maternidade.ts | 4 | estabilidade de maternidade (decisão D2) | A (i) |

Nota: os comentários de backend/src/folha/regras/rescisao.ts:251 e verbas.spec.ts:93 têm o rótulo "a validar". Trocar o comentário quando a pergunta sair (são comentários, não textos de tela).

## 5. Testes que asserem o selo (atualizar junto com a remoção)

- frontend/src/app/compartilhado/selo-regra-validacao/selo-regra-validacao.spec.ts:15, 24
- frontend/src/app/compartilhado/linha-obrigacao/linha-obrigacao.spec.ts:15, 53
- frontend/src/app/funcionalidades/inicio/apresentacao/tela-inicio/secao-obrigacoes/secao-obrigacoes.spec.ts:36-41
- frontend/src/app/funcionalidades/inicio/apresentacao/tela-inicio/secao-folha-empresas/secao-folha-empresas.spec.ts:45-52, 109-113
- frontend/src/app/funcionalidades/dp/apresentacao/tela-dp-cat/dialogo-registrar-cat/dialogo-registrar-cat.spec.ts:59-62

## 6. Fora deste inventário

- docs/TEXTOS-A-VALIDAR.md (137 linhas): textos de tom de voz e de tela, para decisão do dono. Não são regra legal, então não entram nas perguntas de advogado ou contador.

## 7. O que falta ligar

- Prazos de CAT e afastamento (item 3, textos-dp.ts:3): ligado à pergunta nova A (m).
- Nenhum outro item ficou sem pergunta.

## NAO verificado

- Busca feita por texto ("em validação", "Regra em", "a validar", "validar com"). Um aviso escrito de outro jeito pode ter escapado. Não foi feita busca por "NAO verificado" em tela porque não há resultado no backend e no frontend.
- Não foi executada a suíte de testes destes arquivos (este trabalho é só documento).
