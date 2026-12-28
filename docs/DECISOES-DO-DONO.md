# Decisões do dono: índice e estado

Atualizado em 2026-12-19. Uma linha por decisão; o detalhe fica no documento citado. "Recomendação" = o dono aceitou a recomendação do agente.

| # | Decisão | Resultado | Onde |
|---|---|---|---|
| 1 | Destino do backup fora da VPS | Adiado: por ora só na VPS (recomendado: bucket em conta separada) | `docs/OPERACAO.md` seção 8 |
| 2 | Canal de alerta | Telegram (falta criar o bot) | `docs/OPERACAO.md` |
| 3 | Frequência do backup | 1 por dia no início | `docs/OPERACAO.md` |
| 4 | Cópia da chave mestra | Gerenciador de senhas do dono, fora da VPS | `docs/OPERACAO.md` seção 6 |
| 5 | E-mail do candidato | Cifrar (feito na v0.6.3, falta o release e o job) | `docs/superpowers/plans/2026-12-19-v063-dados-sensiveis.md` |
| 6 | Encarregado da LGPD | O próprio dono, no piloto, por tech.praxis.hq@gmail.com | `docs/legal/` |
| 7 | Advogado e contador | **Aberta**: o dono ainda não tem | `docs/validacoes/` |
| 8 | PIX | Só informativo e cifrado (feito na v0.6.3) | plano da v0.6.3 |
| 9 | Importação de pessoas | Condicional ao tamanho da empresa do piloto (acima de ~30 pessoas entra antes) | `docs/piloto/implantacao-assistida.md` |
| 10 | "Já vi" das dicas | Servidor, por usuário | `docs/escala/tutorial-com-dicas.md` |
| 11 | Tipo de ausência no dossiê | Manter e perguntar ao advogado (pergunta (a)) | `docs/validacoes/advogado-trabalhista.md` |
| 12 | Preço, cobrança, nota fiscal | Cobrança manual por PIX ou boleto; preço simbólico ou grátis; nota fiscal com o contador | `docs/piloto/condicoes-do-piloto.md` |
| 13 | Folha no piloto | Não: só o Starter Pack | `docs/piloto/README.md` |
| 14 | SLA e foro | Sem percentual de disponibilidade; foro na sede (falta cidade e UF) | `docs/legal/termos-de-uso.md` |
| 15 | Trilha de auditoria na eliminação | Manter por prazo curto definido pelo advogado | `docs/legal/retencao-e-eliminacao.md` |
| 16 | Saldo do Ponto no aviso prévio | Passa a refletir a redução (2026-12-28) | `docs/planos/pessoas-ferias-ponto.md` |
| 17 | Custo da folha no Início | Parcial, com aviso (2026-12-28) | `docs/planos/folha.md` |
| 18 | Acesso do ex-colaborador | Adiado até o portal existir (2026-12-28) | `docs/planos/backlog-produto.md` |
| 19 | Vínculo CLT ou PJ | Só CLT por enquanto (2026-12-28) | `docs/planos/backlog-produto.md` |
| 20 | Ponto batido pelo colaborador | Ponto fica como está até ouvir 2 ou 3 empresas (2026-12-28) | `docs/planos/pessoas-ferias-ponto.md` |
| 21 | Atraso com redução de 2 h do aviso | Só conta o que passar de 2 h (2026-12-28) | `docs/planos/pessoas-ferias-ponto.md` |

**EM ESPERA (dono, 2026-12-19): toda a parte legal** (`docs/legal/`, `docs/validacoes/`, cidade e UF, razão social, CNPJ ou CPF, nota fiscal, tabelas legais de 2027, preço de contrato) fica parada até o dono ter advogado e contador. Nada disso será cobrado do dono nem publicado antes disso. Não é bloqueio técnico: o piloto com dado real continua dependendo desses documentos.

**Ainda abertas:** 7 (advogado e contador); cidade e UF da sede (foro e contrato); razão social e CNPJ ou CPF de quem assina; preço exato do piloto; tabelas legais de 2027 (valores oficiais, não inventar); escolha da empresa do piloto (destrava a 9).
