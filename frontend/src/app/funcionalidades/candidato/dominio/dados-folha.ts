import type { Banco, DadosFolhaSalvos, Dependente } from './admissao-publica';
import { cpfValido, mascararCpf, somenteDigitos } from './cpf';
import { MENSAGEM_CPF_INVALIDO } from './dados-pessoais';
import { erroDataNascimento } from './data-civil';
import { ehEscolaridade } from './escolaridade';
import { ehParentesco, ehTipoConta } from './folha-opcoes';
import { CONFIRA_CAMPO, OBRIGATORIO } from './mensagens';
import { mascararPis, pisValido } from './pis';

export type FormularioBanco = {
  banco: string;
  agencia: string;
  conta: string;
  tipo: string;
};

export type FormularioDependente = {
  nome: string;
  cpf: string;
  nascimento: string;
  parentesco: string;
};

export type FormularioFolha = {
  pis: string;
  escolaridade: string;
  banco: FormularioBanco;
  dependentes: FormularioDependente[];
};

export type ErrosBanco = Partial<Record<keyof FormularioBanco, string>>;
export type ErrosDependente = Partial<
  Record<keyof FormularioDependente, string>
>;

export type ErrosFolha = {
  pis?: string;
  escolaridade?: string;
  banco?: ErrosBanco;
  dependentes?: ErrosDependente[];
};

export const MAXIMO_DEPENDENTES = 10;

const CAMPOS_BANCO = ['banco', 'agencia', 'conta', 'tipo'] as const;
const NOME_MINIMO = 2;
const NOME_MAXIMO = 120;
const BANCO_RE = /^\d{3}$/;
const AGENCIA_RE = /^\d{1,6}[0-9A-Za-z]?$/;
const CONTA_RE = /^[0-9A-Za-z]{1,12}\d$/;

const MENSAGEM_PIS = 'PIS inválido. Confira os números.';
const MENSAGEM_ESCOLARIDADE = 'Escolha uma opção da lista.';
const MENSAGEM_NOME = 'Use de 2 a 120 caracteres.';
const MENSAGEM_LINHA_VAZIA = 'Preencha ou remova esta linha.';
const MENSAGEM_LIMITE = 'Máximo de 10 dependentes.';
const MENSAGEM_CPF_REPETIDO = 'CPF repetido.';

const FORMATO_BANCO: Record<
  (typeof CAMPOS_BANCO)[number],
  (valor: string) => boolean
> = {
  banco: (valor) => BANCO_RE.test(semMascara(valor)),
  agencia: (valor) => AGENCIA_RE.test(semMascara(valor)),
  conta: (valor) => CONTA_RE.test(semMascara(valor)),
  tipo: ehTipoConta,
};

/** Regras da tela de folha; `hoje` vem de fora para o teste não depender do relógio. */
export function validarFormularioFolha(
  formulario: FormularioFolha,
  hoje: string,
): ErrosFolha {
  return {
    pis: erroPis(formulario.pis),
    escolaridade: erroEscolaridade(formulario.escolaridade),
    banco: erroBanco(formulario.banco),
    dependentes: erroDependentes(formulario.dependentes, hoje),
  };
}

export function formularioDe(
  folha: DadosFolhaSalvos | undefined,
): FormularioFolha {
  return {
    pis: folha?.pis ? mascararPis(folha.pis) : '',
    escolaridade: folha?.escolaridade ?? '',
    banco: formularioBanco(folha?.banco),
    dependentes: (folha?.dependentes ?? []).map(formularioDependente),
  };
}

export function formularioFolhaVazio(formulario: FormularioFolha): boolean {
  return (
    vazio(formulario.pis) &&
    vazio(formulario.escolaridade) &&
    CAMPOS_BANCO.every((campo) => vazio(formulario.banco[campo])) &&
    formulario.dependentes.length === 0
  );
}

export function folhaVazia(folha?: DadosFolhaSalvos): boolean {
  return (
    [folha?.pis, folha?.banco, folha?.escolaridade].every(ausente) &&
    (folha?.dependentes ?? []).length === 0
  );
}

function erroPis(valor: string): string | undefined {
  if (vazio(valor)) return undefined;
  return pisValido(valor) ? undefined : MENSAGEM_PIS;
}

function erroEscolaridade(valor: string): string | undefined {
  if (vazio(valor) || ehEscolaridade(valor)) return undefined;
  return MENSAGEM_ESCOLARIDADE;
}

function erroBanco(banco: FormularioBanco): ErrosBanco | undefined {
  if (CAMPOS_BANCO.every((campo) => vazio(banco[campo]))) return undefined;
  return {
    banco: erroCampoBanco('banco', banco.banco),
    agencia: erroCampoBanco('agencia', banco.agencia),
    conta: erroCampoBanco('conta', banco.conta),
    tipo: erroCampoBanco('tipo', banco.tipo),
  };
}

function erroCampoBanco(
  campo: (typeof CAMPOS_BANCO)[number],
  valor: string,
): string | undefined {
  if (vazio(valor)) return OBRIGATORIO;
  return FORMATO_BANCO[campo](valor) ? undefined : CONFIRA_CAMPO;
}

function erroDependentes(
  linhas: FormularioDependente[],
  hoje: string,
): ErrosDependente[] | undefined {
  const erros = linhas.map((linha, indice) =>
    erroDependente(linha, indice, linhas.slice(0, indice), hoje),
  );
  return erros.some(temErro) ? erros : undefined;
}

function erroDependente(
  linha: FormularioDependente,
  indice: number,
  anteriores: FormularioDependente[],
  hoje: string,
): ErrosDependente {
  if (indice >= MAXIMO_DEPENDENTES) return { nome: MENSAGEM_LIMITE };
  if (Object.values(linha).every(vazio)) return { nome: MENSAGEM_LINHA_VAZIA };
  return {
    nome: erroNomeDependente(linha.nome),
    cpf: erroCpfDependente(linha.cpf, anteriores),
    nascimento: vazio(linha.nascimento)
      ? OBRIGATORIO
      : erroDataNascimento(linha.nascimento, hoje),
    parentesco: erroParentesco(linha.parentesco),
  };
}

function erroNomeDependente(valor: string): string | undefined {
  if (vazio(valor)) return OBRIGATORIO;
  const tamanho = valor.trim().length;
  return tamanho < NOME_MINIMO || tamanho > NOME_MAXIMO
    ? MENSAGEM_NOME
    : undefined;
}

function erroCpfDependente(
  valor: string,
  anteriores: FormularioDependente[],
): string | undefined {
  if (vazio(valor)) return OBRIGATORIO;
  if (!cpfValido(valor)) return MENSAGEM_CPF_INVALIDO;
  const digitos = somenteDigitos(valor);
  const repetido = anteriores.some(
    (anterior) => somenteDigitos(anterior.cpf) === digitos,
  );
  return repetido ? MENSAGEM_CPF_REPETIDO : undefined;
}

function erroParentesco(valor: string): string | undefined {
  if (vazio(valor)) return OBRIGATORIO;
  return ehParentesco(valor) ? undefined : CONFIRA_CAMPO;
}

function formularioBanco(banco: Banco | null | undefined): FormularioBanco {
  return {
    banco: banco?.banco ?? '',
    agencia: banco?.agencia ?? '',
    conta: banco?.conta ?? '',
    tipo: banco?.tipo ?? '',
  };
}

function formularioDependente(dependente: Dependente): FormularioDependente {
  return {
    nome: dependente.nome,
    cpf: mascararCpf(dependente.cpf),
    nascimento: dependente.nascimento,
    parentesco: dependente.parentesco,
  };
}

function temErro(erro: ErrosDependente): boolean {
  return Object.values(erro).some((mensagem) => mensagem !== undefined);
}

function vazio(valor: string): boolean {
  return valor.trim() === '';
}

function ausente(valor: unknown): boolean {
  return valor === null || valor === undefined;
}

// Espaços, pontos e hífens da máscara saem; a letra da agência e da conta vai em maiúscula.
function semMascara(valor: string): string {
  return valor.replace(/[\s.-]/g, '').toUpperCase();
}
