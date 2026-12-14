# Contrato 16a (backend): dados de folha do candidato (D4 aprovado em 2026-12-14)

Branch: feat/form-candidato-perfil (worktree /home/caminhao/coding/praxis-wt-develop). Só backend nesta fatia. Frontend vem depois.
Regras: Clean Architecture/Clean Code/SOLID; mensagens de erro fixas, sem eco do valor digitado; PT sem acento em mensagens (padrão do projeto); não renomear internos (Escritorio/escritorioId).
Máquina leve: prefixo `nice -n 19 ionice -c3 taskset -c 0,1`, NODE_OPTIONS=--max-old-space-size=1024, jest --runInBand um arquivo por vez, sleep 3 entre, build/lint/teste nunca juntos. Postgres de teste: um contêiner descartável (veja "Teste").

## Modelo (migration 20261218130000_folha_candidato, > 20261218120000)
Tabela FolhaCandidato (staging; o mestre de folha é gerado depois, item 16b):
- id TEXT PK uuid; escritorioId; pessoaId; FK composta (pessoaId, escritorioId) -> Pessoa(id, escritorioId) RESTRICT; unique (pessoaId, escritorioId); unique (id, escritorioId)
- pisCifrado TEXT NULL; bancoCifrado TEXT NULL (JSON cifrado); dependentesCifrado TEXT NULL (JSON array cifrado); escolaridade TEXT NULL com CHECK (lista abaixo)
- criadoEm, atualizadoEm
- REVOKE ALL FROM praxis_rh_app; GRANT SELECT, INSERT, UPDATE; RLS ENABLE+FORCE, policy tenant_isolation igual à de AvisoPrevio (migration 20261218120000_aviso_previo).
- Cifra: CriptografiaService.cifrar(escritorioId, valor, aadDe('FolhaCandidato', '<coluna>', id, escritorioId)); o id é gerado antes (randomUUID) como em PessoasService.criar. Nunca logar valor.
- Adicionar 'FolhaCandidato' em RECURSOS (auditoria.service.ts + spec) e ação 'SALVOU_DADOS' já existe (usar com recurso 'Admissao', como o PUT dados atual).
- Limpar em test/acesso-owner.ts (apagarEscritorios) antes de Pessoa.

## Valores
Escolaridade (CHECK e enum): ANALFABETO, FUNDAMENTAL_INCOMPLETO, FUNDAMENTAL_COMPLETO, MEDIO_INCOMPLETO, MEDIO_COMPLETO, SUPERIOR_INCOMPLETO, SUPERIOR_COMPLETO, POS_GRADUACAO, MESTRADO, DOUTORADO.
PIS/NIT: 11 dígitos, aceita pontuação (remove não-dígitos), dígito verificador módulo 11 pesos 3,2,9,8,7,6,5,4,3,2 (resto <2 => 0, senão 11-resto). Grava só dígitos.
Banco: { banco: 3 dígitos (COMPE), agencia: 1-6 dígitos + opcional dígito (1 char alfanumérico), conta: 1-12 alfanuméricos + dígito, tipo: CORRENTE|POUPANCA|SALARIO }. Normalizar removendo espaços/pontos/hífens.
Dependentes: array 0..10; cada { nome 2-120 chars (trim), cpf (usar validarCpf de comum/documentos-br), nascimento AAAA-MM-DD dia civil real, não futuro (usar ehDiaCivil/diaCivilValido de pessoas/regras), parentesco FILHO|ENTEADO|CONJUGE|COMPANHEIRO|PAI_MAE|OUTRO }; CPF duplicado no array = 400. NÃO existe campo paraIrrf/paraSalarioFamilia aqui (a regra deriva depois). Sem CID/laudo/upload.

## Regras puras (arquivo pessoas/folha-candidato-regras.ts + .spec.ts)
validarPis, validarBanco, validarDependentes, validarEscolaridade, todas lançam BadRequestException com mensagem FIXA ('pis invalido', 'banco invalido', 'dependentes invalidos', 'escolaridade invalida', 'dependente repetido'); nunca ecoam o valor.

## Repositório (pessoas/folha-candidato.repositorio.ts, único que toca FolhaCandidato)
- salvar(tx, {escritorioId, pessoaId, dados: Partial<{pis: string|null, banco: Banco|null, dependentes: Dependente[]|null, escolaridade: string|null}>}): upsert; chave ausente = não mexe; null = limpa; valida via regras; cifra cada coluna (JSON.stringify antes de cifrar banco/dependentes). Devolve recibo (o que foi gravado: quais campos, sem valores).
- ler(tx, escritorioId, pessoaId): devolve dados decifrados ou null (usado pelo GET público e pelo 16b futuro). Decifra com o mesmo AAD.

## API pública (token no cabeçalho, igual ao PUT dados; Publica + SemCsrf; mesmo limite por IP)
- GET /publico/admissao: resposta ganha `perfil: 'PESSOA' | 'PESSOA_FOLHA'` (FOLHA ativa no escritório = PESSOA_FOLHA via ModulosService.estaAtivo(tx, escritorioId, 'FOLHA')) e, só em PESSOA_FOLHA, `folha: { pis, banco, dependentes, escolaridade }` com o que já foi salvo (null quando vazio). Em PESSOA a resposta NÃO tem a chave folha.
- PUT /publico/admissao/dados-folha: corpo DadosFolhaCandidatoDto (class-validator; whitelist + forbidNonWhitelisted; todos campos opcionais; objetos aninhados validados). Se FOLHA não ativa: 400 'folha indisponivel' sem gravar nada. Grava na transação, audita SALVOU_DADOS (Admissao, admissaoId), devolve o mesmo DTO do GET. Não recalcula status da admissão (campos de folha são opcionais e não entram no cálculo).
- O PUT /publico/admissao/dados atual NÃO muda.
- Nenhuma rota interna nova nesta fatia.

## Testes obrigatórios
1. Unit das regras (válidos, inválidos, limites: PIS dígito errado, 10/12 dígitos; 11 dependentes; CPF duplicado; nascimento futuro).
2. Unit do repositório com mocks (cifra com AAD certo; chave ausente não mexe; null limpa).
3. e2e (test/folha-candidato.e2e-spec.ts, banco real, padrão de test/publico.e2e-spec.ts): FOLHA ligada: PUT grava, GET devolve, valor no banco está cifrado (SELECT cru não contém o PIS em claro); FOLHA desligada: PUT 400 e nada gravado, GET sem chave folha; campo extra 400; valor inválido 400 sem eco; isolamento entre escritórios (RLS; entrada no teste de RLS pública se existir padrão); AAD: copiar coluna de outra pessoa não decifra; token inválido = mesma resposta de hoje; PUT dados antigo continua passando.
4. Rodar vizinhos: publico.e2e-spec, publico-rls, admissoes, auditoria.service.spec, os unit de src/pessoas e src/publico.

## Teste (Postgres descartável)
docker run -d --rm --name praxis-fc-test --memory 384m --cpus 0.5 -p 127.0.0.1:5602:5432 -e POSTGRES_PASSWORD=postgres -v /home/caminhao/coding/praxis-wt-develop/docker/initdb:/docker-entrypoint-initdb.d:ro postgres:16-alpine
Env: DATABASE_URL=postgresql://praxis_rh_app:praxis_rh_app@127.0.0.1:5602/praxis_rh ; DATABASE_URL_OWNER=postgresql://praxis_rh_owner:praxis_rh_owner@127.0.0.1:5602/praxis_rh ; PRAXIS_RH_PERMITE_SEGREDO_DE_TESTE=1 ; PRAXIS_RH_MASTER_KEY=$(openssl rand -hex 32) ; PRAXIS_RH_JWT_SECRET=$(openssl rand -base64 48)
Passos: (porta 5602 livre? ss -ltn) docker run; sleep 12; cd backend; prisma migrate deploy com DATABASE_URL=$DATABASE_URL_OWNER; prisma generate; npx jest --config ./test/jest-e2e.json --runInBand test/<arq>. No fim: docker stop praxis-fc-test; conferir ss -ltn | grep -c ':5602 ' = 0. NÃO tocar outros contêineres/portas.
Erros de tsc em *.spec.ts de tipagem jest são pré-existentes.

## Não fazer
Não fazer merge/push/deploy. Não editar HANDOFF. Não mexer em frontend, folha/ nem em dp/. Commits: NÃO commitar (o agente principal confere e commita).
