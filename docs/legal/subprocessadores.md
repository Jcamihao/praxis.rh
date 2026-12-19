> **RASCUNHO para revisão do advogado; não publicar sem revisão.** Data de referência: 2026-12-19. Referências à LGPD (Lei 13.709/2018): NAO verificado: conferir texto da lei.

# Subprocessadores do praxis.rh

Lista de fornecedores que tocam dado pessoal (ou podem tocar) em nome do praxis.rh. Usada no DPA (cláusula 5.1) e na política de privacidade. Itens marcados NAO verificado precisam ser confirmados antes de publicar.

| Fornecedor | Função | Dados que recebe | Localização | Base contratual | Observação |
|---|---|---|---|---|---|
| Provedor da VPS (nome: NAO verificado) | Hospeda backend, frontend, Postgres e as cópias de segurança | Todo o banco: campos cifrados e campos em claro (inventario-de-dados.md) | NAO verificado (país e data center) | Contrato com o provedor: NAO verificado | Ver OPERACAO.md: a VPS é o ambiente de produção. O compose de produção de referência (ops/referencia/docker-compose.prod.vps-2026-12-19.yml) tem postgres, migrate, backend e frontend; o banco não publica porta. Quem tem acesso root e como: NAO verificado. |
| Resend | Envio de e-mail transacional (convite, link de admissão, lembretes, aviso de teste). Chave em PRAXIS_RH_RESEND_API_KEY. | Destinatário, assunto e corpo do e-mail em texto (o corpo traz o nome do candidato, o cargo e o link de acesso com token; mensageria/transporte.ts:38-52, admissoes/email-admissao.ts:22-62). Só a cópia na fila do banco é cifrada. O site institucional (repo praxis.site) usa a mesma conta Resend para o formulário de contato (HANDOFF, 2026-12-17). | NAO verificado | Termos do fornecedor e, se houver, DPA dele: NAO verificado | Maior fluxo de dado para fora. Avaliar DPA do fornecedor. |
| MinIO (armazenamento de objetos) | Guarda os documentos cifrados, só se PRAXIS_RH_ARMAZENAMENTO=minio | Conteúdo cifrado dos documentos e ASOs | Onde roda: NAO verificado. Não sobe pelo compose da raiz (docs/APP.md) | Não se aplica se for na própria VPS | Hoje o padrão é postgres (docs/APP.md) e **a produção não tem MinIO** (compose de referência): os documentos ficam em Arquivo.conteudoCifrado no Postgres da VPS. Se um dia for externo, vira subprocessador de verdade. |
| GitHub | Hospeda o código e as tags | Código-fonte e histórico de commits. Não deve receber dado pessoal. | EUA (NAO verificado: confirmar no contrato da conta) | Termos do GitHub | Confirmar que não há dado real em fixtures, seeds ou logs commitados (NAO verificado). |
| Telegram | Canal de alerta de operação (ops/monitor/alertar.sh) | Texto de alerta de estado de serviço | NAO verificado | Termos do Telegram | Os scripts enviam estado (container, disco, saúde). Confirmar que nenhum alerta leva dado pessoal. Os scripts ainda não estão instalados na VPS (OPERACAO.md, linha 5); o Telegram só passa a receber dados depois disso. |
| Cloudflare (túnel) | Acesso ao app na fase de teste da v0.1.0 | Tráfego HTTP (IP do visitante) | NAO verificado | NAO verificado | O HANDOFF registra um túnel temporário do Cloudflare na v0.1.0 (seção do release v0.1.0). Em 2026-12-17 o site praxishq.com.br roda atrás de nginx no servidor com certificado do certbot e DNS no registro.br (HANDOFF). Se o túnel ainda existe: NAO verificado. Se existir, entra aqui. |
| Registro.br e Let's Encrypt (certbot) | DNS do domínio e certificado TLS | Nome do domínio; sem dado de pessoas do sistema | Brasil (registro.br); Let's Encrypt NAO verificado | Termos de cada um | Citados no HANDOFF (2026-12-17). Listados por completude. |
| Google Forms | Formulários de demonstração e de aviso na landing | Dados que o visitante preencher (nome, e-mail, empresa) | Google (NAO verificado) | Termos do Google | Os dois links estão em landing/src/environments/environment.ts:9-10 e o HANDOFF registra que o HTML da landing em produção (v0.5.7) traz os 2 links. Provavelmente em uso: confirmar com o dono. |
| Google (Gmail) | Caixa de contato tech.praxis.hq@gmail.com | Mensagens enviadas ao contato, com dados de quem escreve | EUA (NAO verificado) | Termos do Google | Contato público. Dado pessoal de quem escreve. |

## Como avisar o cliente de mudança de subprocessador

1. O praxis.rh avisa a empresa cliente por e-mail com [PROPOSTA: 30 dias] de antecedência, com o nome do novo fornecedor, o que ele recebe e onde os dados ficam.
2. A empresa pode se opor por motivo razoável dentro desse prazo (DPA, cláusula 5.2). Se não houver acordo, pode encerrar o contrato sem multa (a confirmar com advogado).
3. A lista pública nesta página é atualizada na mesma data do aviso.

## Lacunas

- Localização dos dados (VPS, Resend, GitHub): NAO verificado.
- Contrato e DPA de cada fornecedor: NAO verificado.
- Se o túnel do Cloudflare ainda existe: NAO verificado (consta só no histórico do HANDOFF).
- Se os Google Forms estão ativos: indício forte no HANDOFF e no código da landing; falta o dono confirmar.
- Provedor da VPS: o repositório e o HANDOFF não citam o nome do provedor (grep por nomes comuns de provedor em docs/ sem resultado). NAO verificado.
- Localização dos dados do site institucional (VPS própria, mesmo servidor): NAO verificado.

## Decisões pendentes do dono

- DECISAO PENDENTE DO DONO: cópia de backup fora da VPS e o fornecedor escolhido (OPERACAO.md, seção 8). Se for outro provedor, entra nesta lista.
- DECISAO PENDENTE DO DONO: Resend tem DPA? Se não, avaliar alternativa ou aceitar com o advogado.
- DECISAO PENDENTE DO DONO: retirar ou manter Google Forms na landing.
