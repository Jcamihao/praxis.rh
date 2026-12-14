import type { DadosPessoais } from './admissao-publica';
import { cpfValido, somenteDigitos } from './cpf';
import { erroDataNascimento } from './data-civil';
import { OBRIGATORIO } from './mensagens';

export { MENSAGEM_DATA_INVALIDA } from './data-civil';

export type ErrosDadosPessoais = Partial<Record<keyof DadosPessoais, string>>;

export const MENSAGEM_CPF_INVALIDO = 'CPF inválido. Confira os números.';

const LIMITE_TEXTO = 200;
const TELEFONE_MINIMO = 8;
const TELEFONE_MAXIMO = 15;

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
  return erroDataNascimento(valor, hoje);
}

function erroTelefone(valor: string): string | undefined {
  if (!valor.trim()) return OBRIGATORIO;
  const digitos = somenteDigitos(valor).length;
  return digitos < TELEFONE_MINIMO || digitos > TELEFONE_MAXIMO
    ? 'Telefone inválido. Confira os números.'
    : undefined;
}
