import type { DadosPessoais } from './admissao-publica';
import { cpfValido, somenteDigitos } from './cpf';

export type ErrosDadosPessoais = Partial<Record<keyof DadosPessoais, string>>;

export const MENSAGEM_CPF_INVALIDO = 'CPF inválido. Confira os números.';
export const MENSAGEM_DATA_INVALIDA = 'Confira a data de nascimento.';

const OBRIGATORIO = 'Preencha este campo.';
const LIMITE_TEXTO = 200;
const TELEFONE_MINIMO = 8;
const TELEFONE_MAXIMO = 15;
const ANO_MINIMO = 1900;
const FORMATO_DATA = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Regras da tela; `hoje` vem de fora para o teste não depender do relógio. */
export function validarDadosPessoais(
  dados: DadosPessoais,
  hoje: string,
): ErrosDadosPessoais {
  const erros: ErrosDadosPessoais = {
    cpf: erroCpf(dados.cpf),
    rg: erroTexto(dados.rg),
    nascimento: erroNascimento(dados.nascimento, hoje),
    endereco: erroTexto(dados.endereco),
    telefone: erroTelefone(dados.telefone),
  };
  return Object.fromEntries(
    Object.entries(erros).filter(([, erro]) => erro !== undefined),
  );
}

/** Data local em AAAA-MM-DD, para comparar com a data de nascimento. */
export function dataLocal(data: Date): string {
  const mes = String(data.getMonth() + 1).padStart(2, '0');
  const dia = String(data.getDate()).padStart(2, '0');
  return `${data.getFullYear()}-${mes}-${dia}`;
}

function erroCpf(cpf: string): string | undefined {
  if (!cpf.trim()) return OBRIGATORIO;
  return cpfValido(cpf) ? undefined : MENSAGEM_CPF_INVALIDO;
}

function erroTexto(valor: string): string | undefined {
  const texto = valor.trim();
  if (!texto) return OBRIGATORIO;
  return texto.length > LIMITE_TEXTO ? 'Use até 200 caracteres.' : undefined;
}

function erroNascimento(valor: string, hoje: string): string | undefined {
  if (!valor) return OBRIGATORIO;
  if (!ehDataReal(valor)) return MENSAGEM_DATA_INVALIDA;
  return valor > hoje
    ? 'A data de nascimento não pode ser no futuro.'
    : undefined;
}

function ehDataReal(valor: string): boolean {
  const formato = FORMATO_DATA.exec(valor);
  if (!formato) return false;
  const [ano, mes, dia] = formato.slice(1).map(Number);
  if (ano < ANO_MINIMO) return false;
  const data = new Date(Date.UTC(ano, mes - 1, dia));
  return (
    data.getUTCFullYear() === ano &&
    data.getUTCMonth() === mes - 1 &&
    data.getUTCDate() === dia
  );
}

function erroTelefone(valor: string): string | undefined {
  if (!valor.trim()) return OBRIGATORIO;
  const digitos = somenteDigitos(valor).length;
  return digitos < TELEFONE_MINIMO || digitos > TELEFONE_MAXIMO
    ? 'Telefone inválido. Confira os números.'
    : undefined;
}
