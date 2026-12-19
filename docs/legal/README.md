> **RASCUNHO para revisão do advogado; não publicar sem revisão.** Data de referência: 2026-12-19. Referências à LGPD (Lei 13.709/2018): NAO verificado: conferir texto da lei.

# Documentos legais e de privacidade (praxis.rh)

Índice e estado dos documentos da Frente 4 (LGPD e privacidade). Todos são rascunhos. Nenhum foi publicado na landing nem no app.

Revisão de veracidade contra o código em 2026-12-19: o inventário foi refeito com arquivo e linha por afirmação de cifra; frases de segurança, cifra, retenção e backup que o código não comprova foram removidas ou marcadas. Resumo dos achados do inventário: 4 confirmados, 1 parcialmente desmentido, 1 desmentido como lacuna, 1 sem biometria no código, 3 novos.

## Índice

| # | Arquivo | Para quem | Estado |
|---|---|---|---|
| 1 | docs/legal/README.md | Time interno | Índice e perguntas ao advogado |
| 2 | docs/legal/inventario-de-dados.md | Time interno | Inventário lido do código, com achados |
| 3 | docs/legal/politica-de-privacidade.md | Público (site, app, contas) | Rascunho completo |
| 4 | docs/legal/termos-de-uso.md | Clientes (contas) | Rascunho com decisões pendentes |
| 5 | docs/legal/aviso-de-privacidade-candidato.md | Candidato (primeira tela) | Texto curto para o app |
| 6 | docs/legal/dpa-contrato-de-tratamento-de-dados.md | Cliente (contrato) | Modelo com campos a preencher |
| 7 | docs/legal/retencao-e-eliminacao.md | Interno e DP | Prazos propostos e desenho da rotina (não implementada) |
| 8 | docs/legal/direitos-do-titular.md | Interno e suporte | Procedimento e modelo de resposta |
| 9 | docs/legal/incidentes-e-ripd.md | Interno | Resposta a incidente e RIPD simplificado |
| 10 | docs/legal/subprocessadores.md | Clientes e público | Lista de provedores (parte NAO verificada) |

## Papéis (premissa dos documentos)

- Empresa cliente: controladora dos dados de candidatos e colaboradores dela.
- praxis.rh: operador desses dados, por instrução da empresa cliente.
- praxis.rh: controlador apenas dos dados das contas (usuários do cliente que acessam o sistema) e do site.

Esta divisão precisa ser confirmada pelo advogado (pergunta 1 abaixo).

## Perguntas objetivas para o advogado

1. Confirma a divisão de papéis acima (empresa cliente controladora; praxis.rh operador para candidato e colaborador; praxis.rh controlador para dados de conta e site)?
2. Quais bases legais usar para o candidato antes da contratação: consentimento, procedimento preliminar a contrato, ou outra?
3. Para o colaborador (folha, ponto, férias, afastamentos), qual base legal e qual norma trabalhista ou previdenciária fundamenta a retenção de cada tipo?
4. Dado de saúde (ASO, afastamento, CAT, PGR): base legal do art. 11 aplicável e restrições de uso e de compartilhamento?
5. Prazos de retenção propostos em docs/legal/retencao-e-eliminacao.md: quais são obrigatórios por lei e quais são só recomendação?
6. A trilha de auditoria (append-only) pode ser mantida além do fim do contrato? Ela guarda só ids e ações, sem conteúdo. Pode ser usada como obrigação legal?
7. Como tratar backups: desenho de retenção de cerca de 56 dias (rotina ainda não instalada no servidor) e eliminação que não alcança o backup. Basta informar no contrato?
8. Cláusula de limitação de responsabilidade (termos de uso) e foro: qual o texto seguro para um SaaS B2B?
9. Teste gratuito de 14 dias com dados guardados 30 dias após o fim: está adequado como política? Qual o texto?
10. O DPA (modelo) atende a exigência do cliente de RH? Precisa de cláusula de transferência internacional (provedores fora do Brasil, a confirmar)?
11. Aviso ao candidato: basta a primeira tela e o rodapé, ou é preciso aceite explícito?
12. Quem deve ser o encarregado (art. 41, NAO verificado: conferir texto da lei) e precisa de canal público próprio?

## Ordem de publicação sugerida

1. Subprocessadores e política de privacidade (publicar juntos, antes de qualquer dado real).
2. Modelo de DPA: enviar ao cliente antes do primeiro cadastro com dado real.
3. Aviso de privacidade do candidato: entrar no app antes do primeiro campo pessoal.
4. Termos de uso: publicar com o cadastro de conta.
5. Documentos internos (retenção, direitos do titular, incidentes e RIPD): antes do primeiro cliente pagante.

## Decisões pendentes do dono (consolidadas)

Ver a seção "Decisões pendentes" de cada documento. Resumo:

- DECIDIDO (dono, 2026-12-19): o encarregado é o próprio dono, no piloto, com o canal tech.praxis.hq@gmail.com. Falta o nome completo que vai aparecer no documento: [NOME DO ENCARREGADO: A PREENCHER].
- DECISAO PENDENTE DO DONO: SLA numérico, se houver (termos-de-uso.md).
- DECISAO PENDENTE DO DONO: foro (termos-de-uso.md).
- DECISAO PENDENTE DO DONO: prazos finais de retenção (retencao-e-eliminacao.md).
- DECISAO PENDENTE DO DONO: a trilha de auditoria será eliminada ou fica fora da rotina (retencao-e-eliminacao.md).
- DECISAO PENDENTE DO DONO: frequência de backup e cópia fora da VPS (retencao-e-eliminacao.md e subprocessadores.md).

## O que falta fazer

1. Advogado revisa os seis documentos públicos e internos (1 a 10).
2. Dono responde às decisões pendentes.
3. Implementar a rotina de eliminação (desenho em retencao-e-eliminacao.md; hoje não existe).
4. Corrigir os achados de cifra (inventario-de-dados.md, seção Achados).
5. Confirmar os itens NAO verificado (provedor da VPS, localização dos dados, túnel do Cloudflare, Google Forms, logs do nginx e dos contêineres).
6. Instalar o backup automático na VPS antes de prometer prazo de backup em qualquer documento (docs/OPERACAO.md).

**Recomendação:** pedir revisão do advogado antes de qualquer dado real de candidato. Os achados de cifra (e-mail em claro) e a falta de rotina de eliminação são os pontos de maior risco.

**Próximo passo:** o dono responder as decisões pendentes e enviar os documentos ao advogado.
