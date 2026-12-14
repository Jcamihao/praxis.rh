# Contrato 16a frontend (fatia A: domínio, aplicação, infra) — haiku

Worktree /home/caminhao/coding/praxis-wt-develop, branch feat/form-candidato-folha-tela (ativa). Front em frontend/src/app/funcionalidades/candidato/ (camadas dominio/aplicacao/infra/apresentacao). NÃO mexer em apresentacao/ nem em HTML/SCSS (fatia B, outro agente). Clean Architecture/Clean Code/SOLID; siga o padrão existente (veja dominio/dados-pessoais.ts, aplicacao/salvar-dados.use-case.ts, infra/repositorio-candidato.http.ts e seus .spec.ts). Textos de erro para o candidato em português com acento, simples, sem eco de dado.
Backend já pronto (contrato em .superpowers/sdd/16a/contrato.md; regras em backend/src/pessoas/folha-candidato-regras.ts: espelhe regex/limites/listas de lá, não invente).

## Tipos (dominio/admissao-publica.ts)
- PerfilCandidato = 'PESSOA' | 'PESSOA_FOLHA'. AdmissaoPublica ganha `perfil: PerfilCandidato` e `folha?: DadosFolhaSalvos`.
- Escolaridade (10 valores do backend) + rótulos em português em dominio/escolaridade.ts (ex.: MEDIO_COMPLETO => 'Ensino médio completo'); ordem da lista = ordem do backend.
- Banco { banco, agencia, conta, tipo: 'CORRENTE'|'POUPANCA'|'SALARIO' } (rótulos: Conta corrente, Poupança, Conta salário); Dependente { nome, cpf, nascimento, parentesco: 'FILHO'|'ENTEADO'|'CONJUGE'|'COMPANHEIRO'|'PAI_MAE'|'OUTRO' } (rótulos: Filho(a), Enteado(a), Cônjuge, Companheiro(a), Pai/Mãe, Outro).
- DadosFolhaSalvos = { pis: string|null; banco: Banco|null; dependentes: Dependente[]|null; escolaridade: Escolaridade|null }.
- Formulário (strings): FormularioFolha = { pis: string; escolaridade: string; banco: {banco, agencia, conta, tipo: string}; dependentes: {nome, cpf, nascimento, parentesco: string}[] }.

## Domínio puro (dominio/dados-folha.ts + .spec.ts)
- validarFormularioFolha(form, hoje): devolve erros por campo: { pis?, escolaridade?, banco?: {banco?,agencia?,conta?,tipo?}, dependentes?: {nome?,cpf?,nascimento?,parentesco?}[] (índice = posição) }. Tudo opcional. Bloco vazio (todos os campos em branco) é válido. Bloco banco parcialmente preenchido: exigir todos os campos ('Preencha este campo.'). Dependente linha vazia: erro 'Preencha ou remova esta linha.'. PIS com dígito verificador módulo 11 (pesos 3,2,9,8,7,6,5,4,3,2; aceita pontuação; recusa 11 dígitos repetidos) — mensagem 'PIS inválido. Confira os números.'. CPF do dependente: use cpfValido de dominio/cpf.ts. Nascimento: formato, real, >=1900-01-01 e não futuro (reuse a lógica de dominio/dados-pessoais.ts: extraia para função compartilhada sem duplicar, mantendo o spec atual verde). Máx. 10 dependentes ('Máximo de 10 dependentes.'); CPF repetido entre dependentes: 'CPF repetido.'.
- formularioDe(folhaSalva|undefined): converte o salvo em formulário (PIS mascarado 000.00000.00-0; CPF mascarado com mascararCpf; strings vazias onde null).
- folhaVazia(folha|undefined): true se todos os campos null/ausentes/[].
- mascararPis(valor).

## Etapa (dominio/etapa.ts + etapa.spec.ts)
EtapaAdmissao ganha 'FOLHA'. etapaDaAdmissao(admissao, folhaPulada = false): ordem: !aberta => FECHADA; dados incompletos => DADOS; perfil==='PESSOA_FOLHA' && !folhaPulada && folhaVazia(admissao.folha) => FOLHA; depois a lógica atual (CONFIRMACAO/DOCUMENTOS). Todos os testes atuais continuam verdes (perfil 'PESSOA' nos fixtures).

## Aplicação
- RepositorioCandidato ganha `salvarDadosFolha(corpo: CorpoDadosFolha): Promise<AdmissaoPublica>`. CorpoDadosFolha = { pis?: string|null; banco?: Banco|null; dependentes?: Dependente[]|null; escolaridade?: string|null } (chave ausente = não mexe; null = limpa).
- SalvarDadosFolhaUseCase.executar(form: FormularioFolha, salvo: DadosFolhaSalvos|undefined): normaliza (PIS só dígitos; CPF só dígitos; banco: tira espaços/pontos/hífens e maiúsculas; nome trim); para cada bloco: preenchido => envia; vazio e havia valor salvo => null; vazio e nada salvo => omite a chave. Spec cobrindo as três situações.

## Infra
- RepositorioCandidatoHttp.salvarDadosFolha: PUT `/publico/admissao/dados-folha` com cabeçalho x-link-token (mesmo comCabecalho). normalizarAdmissao passa a lidar com `perfil` (se ausente na resposta, 'PESSOA') e `folha` (devolve como veio; ausente => undefined). Atualize repositorio-candidato.http.spec.ts (GET com e sem folha; PUT com corpo e cabeçalho; sem token nada sai na rede).
- Atualize quaisquer fakes/fixtures de teste que construam AdmissaoPublica (grep nos .spec.ts do candidato) para incluir perfil: 'PESSOA'.

## Verificação (máquina leve)
cd /home/caminhao/coding/praxis-wt-develop/frontend; NODE_OPTIONS=--max-old-space-size=1024 com prefixo `nice -n 19 ionice -c3 taskset -c 0,1`; Node 22 (confira `node -v`; se não for 22, veja HANDOFF seção "Como rodar" sobre o Node do front). Rode só os specs do candidato: `npx ng test --watch=false --include='src/app/funcionalidades/candidato/**/*.spec.ts'` (ajuste se o runner for outro, veja package.json). Depois `npx eslint` e `npx prettier --check` nos arquivos tocados. Teste, lint e build nunca juntos.
Não commitar, não mergear, não pushar. Devolva: arquivos, números (passou/total), o que não conseguiu.
