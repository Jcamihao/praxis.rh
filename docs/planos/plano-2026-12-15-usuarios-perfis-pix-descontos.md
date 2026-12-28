# Plano de 2026-12-15: usuários, perfis, PIX e descontos (e o que fica para depois)

Resumo executivo das decisões do dono em 2026-12-15. Detalhe, matriz completa e críticas: `docs/superpowers/specs/2026-12-15-usuarios-e-backlog-design.md`. Base de contas: `docs/superpowers/plans/2026-12-11-contas-usuarios-primeiro-acesso.md` (alinhado ao convite).

## Construir agora (ordem)
1. **Conta pelo terminal** (plano de 11/12, etapa 1): `escritorio:criar` gera o convite do primeiro ADMIN.
2. **Convite por link de uso único** (etapa 2): só o hash SHA-256 no banco; a pessoa define a senha; sessões antigas caem; auditoria. Validade do convite: **a definir (sugestão 72 h)**.
3. **Usuários pelo ADMIN** (etapa 3): listar, convidar, reenviar, desativar, trocar papel; nunca desativar ou rebaixar o último ADMIN; ninguém altera o próprio papel. Junto: **módulos por usuário** (`UsuarioModulo`) e **padrão negar** (rota sem `@Papeis` = nega).
4. **Telas de usuários** (etapa 4).
5. **PIX:** `tipoChavePix` (CPF, CNPJ, e-mail, celular, aleatória) e `chavePix` nos dados bancários; exige conta ou PIX; validação por tipo; cifrado e mascarado. Reescrever a regra "sem dinheiro" e o teste `sem-dinheiro.spec.ts` (proibido: QR, código de barras, ordem de pagamento; permitido: chave informativa).
6. **Descontos:** por competência, tipos fixos (uniforme, plano de saúde, outros com descrição obrigatória); informativo e entra no cálculo; **gestor propõe, DP aprova**; VT continua calculado; entra na exportação para a contabilidade.

Tudo de segurança (itens 2 a 4) passa por revisor. Branches `feat/` a partir da develop.

## Matriz de papéis (aprovada)
- **ADMIN:** usuários, criar empresas e editar modelo, configuração e histórico de lembretes, mensageria, `avisar-vencidos`, mais tudo do ANALISTA.
- **ANALISTA:** pessoas, admissões, férias, ponto, folha, leitura de empresas, lembretes pessoais.

## Depois (fase 2 e validação)
- **GESTOR:** vê a equipe completa pela cadeia `gestorVinculoId` com Perfil 360, sem salário, banco e saúde; vê faixa e nível ao opinar sobre aumento.
- **COLABORADOR:** `Usuario.vinculoId` único; portal "Meu RH" (`/meu/*`): férias, atestado, contracheque de competência fechada, meus dados, solicitações (aumento ou promoção, declaração, alteração de dados).
- **Só após ~5 conversas de validação** com quem opera DP/RH: cargos (piso com aviso, versionado), onboarding (sobre o checklist existente do DP) e portal do colaborador.

## Bloqueado ou em aberto
- Validação jurídica: ponto batido pelo colaborador (Portaria MTP 671/2021) e desconto de uniforme e plano de saúde (CLT art. 462).
- Adiado / decidido: acesso do ex-colaborador se decide quando o portal for feito (proposta registrada: leitura do histórico por 90 dias). Só CLT por enquanto, sem campo `tipo` no vínculo (2026-12-28).
- WhatsApp como canal: fora até o e-mail e o convite estarem em produção.

## Não verificado
Texto oficial da CLT e da Portaria 671; código do Perfil 360 (integrado por outra sessão); itens de conectores 13 e onda 1.
