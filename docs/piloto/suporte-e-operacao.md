# Suporte e operação do piloto

Data: 2026-12-19. Rascunho. Vale para as empresas do piloto. Não é contrato: o SLA e o horário dependem de decisão do dono (ver `condicoes-do-piloto.md`).

## Canal

- E-mail: `tech.praxis.hq@gmail.com`. Já aparece como contato em `landing/src/app/funcionalidades/landing/dominio/contato.ts` e em `docs/legal/politica-de-privacidade.md`. **Conferir se é o canal oficial do suporte** (DECISAO PENDENTE DO DONO). Se não for, trocar em todos os documentos antes do piloto, não só aqui.
- Canal único por empresa, combinado no dia 0. WhatsApp ou outro canal: só se o dono decidir. Um canal por vez.
- Quem recebe: DECISAO PENDENTE DO DONO. Sem fila compartilhada sem dono.
- Registro de cada chamado: planilha do dono (data, empresa, severidade, resumo sem dado pessoal, status).

## Horário

- Horário sugerido: DECISAO PENDENTE DO DONO. Opção recomendada: dias úteis, 9h às 18h (horário de Brasília), com aviso explícito de que fora disso não há atendimento. Hipótese, a validar com a rotina do dono.
- S1 (fora do ar) fora do horário: **não há atendimento garantido**. Dizer isso no termo e na implantação.

## Severidade

| Nível | Definição | Exemplo |
|---|---|---|
| S1 | Sistema fora do ar, ou dado indisponível para todos, ou suspeita de vazamento | `/api/saude` falhando; login impossível para todos; dado de uma empresa aparecendo em outra |
| S2 | Perda de função com alternativa ruim: uma função inteira não funciona | Não consegue concluir admissão; ponto não fecha; convite não chega |
| S3 | Dúvida, texto, ajuste visual, pedido | "Como faço X?"; erro de digitação; pedido de campo |

Regra: suspeita de vazamento é S1 mesmo sem confirmação. Vai direto para `docs/legal/incidentes-e-ripd.md`.

## Metas de resposta (SUGERIDAS, hipótese)

| Nível | Primeira resposta | Solução ou plano |
|---|---|---|
| S1 | 1 hora em horário de atendimento | Plano em 4 horas; atualização a cada 2 horas |
| S2 | 1 dia útil | Solução ou plano em 3 dias úteis |
| S3 | 2 dias úteis | Próxima versão ou resposta direta |

Todas são **hipóteses**, não SLA. Medir durante o piloto (`metricas-e-criterios.md`) antes de prometer qualquer número.

## Como diagnosticar sem ver dado pessoal do cliente

Princípio: diagnosticar pelo sistema, com id e contagem, sem abrir dado de pessoa.

Ferramentas que existem:

- **Auditoria** (`backend/prisma/schema.prisma`, modelo `Auditoria`): guarda `acao`, `alvo`, `usuarioId` e `em`. O documento legal diz que guarda só ids e ações (`docs/legal/README.md`, pergunta 6). **NAO verificado** que `alvo` nunca guarda conteúdo: conferir as chamadas de `Auditoria` antes de usar.
- **Saúde**: `/api/saude` (`docs/RELEASE.md`, conferências pós-deploy).
- **Logs de contêiner**: `docker compose logs --since 10m backend` (`docs/RELEASE.md`). **NAO verificado** se os logs do backend evitam dado pessoal; é item aberto em `docs/planos/plataforma-e-operacao.md`.
- **Monitor local**: `ops/monitor/checar-saude.sh` (disco, contêiner saudável, idade do backup). Alerta por Telegram quando configurado (`ops/monitor/alertar.sh`). Nada instalado na VPS ainda (`docs/OPERACAO.md`).
- **Pedido do cliente**: pedir o id do registro (não o nome) e a tela e o passo onde travou.

Perguntas padrão ao cliente, nesta ordem: qual tela; qual passo; que mensagem apareceu (texto exato, sem dado pessoal); desde quando; se acontece com todos ou só com um usuário.

Nunca pedir ao cliente CPF, documento, senha, token, link de convite ou print com dado pessoal. Se vier, apagar, avisar que foi recebido e orientar a não enviar de novo.

## Procedimento de incidente

Seguir `docs/legal/incidentes-e-ripd.md` (resposta a incidente e registro). Resumo operacional:

1. Classificar a severidade. S1 com suspeita de dado = incidente.
2. Conter: se houver risco, desativar os usuários envolvidos (tela de usuários, na develop, fatia 4) ou pausar o acesso da conta pelo dono (procedimento a documentar; o sistema não tem bloqueio da conta inteira) e avisar a empresa.
3. Registrar: hora, o que aconteceu, quem foi afetado (contagem), o que foi feito.
4. Avisar a empresa pelo canal combinado. Prazo de aviso: decisão do advogado (`condicoes-do-piloto.md`, seção 7).
5. Corrigir, com teste de regressão, e seguir o runbook de release (`docs/RELEASE.md`) se houver código.
6. Pós-incidente: revisão escrita em `docs/validacoes/` ou no handoff, sem dado pessoal.

## Relato de bug (modelo)

```
Empresa: <nome da conta, sem dado pessoal>
Data e hora (horário de Brasília):
Severidade: S1 | S2 | S3
Tela e passo:
O que eu fiz (em ordem):
O que eu esperava:
O que aconteceu (mensagem exata, copiada):
Acontece sempre ou às vezes:
Com todos os usuários ou só comigo:
Navegador e aparelho:
Id do registro envolvido (se souber; não nome nem CPF):
Print (sem dado pessoal; cortar o que aparecer de pessoa):
```

## Janela de manutenção e avisos de release

- Janela sugerida: DECISAO PENDENTE DO DONO. Opção recomendada: fora do horário de fechamento de ponto e de admissões, com aviso de 2 dias úteis. Hipótese.
- Duração conhecida: o deploy com migration pode parar o backend por cerca de 1 minuto. Ocorreu na v0.6.0 (`docs/HANDOFF.md`, atualização 2026-12-19 noite, 2). Avisar as empresas mesmo assim.
- Aviso de release: texto curto, data e hora, o que muda para o usuário, o que não muda. Enviar pelo canal combinado.
- Release só com o runbook de `docs/RELEASE.md` e os portões verdes. Nada de release de sexta à tarde sem o dono.
- Rollback: `docs/RELEASE.md`, seção 8. Migração aditiva fica no banco; o backend anterior precisa rodar sobre ela.

## Atualizações do piloto

- Mudança de tela ou regra que o cliente nota: avisar antes, com texto de 3 linhas.
- Mudança de regra de cálculo (ponto, folha, férias): só depois da validação do profissional (`docs/validacoes/`) e com aviso à empresa.

## NAO verificado

- Se o canal de e-mail está monitorado e por quem.
- Tempo real de resposta: nenhuma medida ainda.
- Se logs e auditoria não guardam dado pessoal (ver acima).
