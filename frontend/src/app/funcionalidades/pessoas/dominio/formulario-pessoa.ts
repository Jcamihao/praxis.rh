import { brParaIso } from '../../../compartilhado/data-br';
import type { DadosPessoais } from './cadastro';

/** Mensagens por campo; campo sem entrada não tem erro. */
export type ErrosCampos = Partial<Record<string, string>>;

const soDigitos = (valor: string): string => valor.replace(/\D/g, '');

/** Máscara de CPF enquanto digita: 000.000.000-00. */
export function mascararCpf(valor: string): string {
  const d = soDigitos(valor).slice(0, 11);
  let saida = d.slice(0, 3);
  if (d.length > 3) saida += '.' + d.slice(3, 6);
  if (d.length > 6) saida += '.' + d.slice(6, 9);
  if (d.length > 9) saida += '-' + d.slice(9);
  return saida;
}

/** Máscara de telefone enquanto digita: (00) 00000-0000. */
export function mascararTelefone(valor: string): string {
  const d = soDigitos(valor).slice(0, 11);
  if (!d.length) return '';
  if (d.length <= 2) return '(' + d;
  if (d.length <= 7) return '(' + d.slice(0, 2) + ') ' + d.slice(2);
  return '(' + d.slice(0, 2) + ') ' + d.slice(2, 7) + '-' + d.slice(7);
}

/** Só os dígitos, como a API recebe CPF e telefone. */
export function digitosDe(valor: string): string {
  return soDigitos(valor);
}

const MENSAGEM_CPF = 'CPF inválido. Confira os números.';
const MENSAGEM_TELEFONE = 'Telefone incompleto. Confira o DDD e o número.';

export type CadastroForm = { nome: string; cpf: string; telefone: string };

/** Nova pessoa: nome e CPF são obrigatórios; telefone é opcional (design Rodada 3). O dígito do CPF é conferido pela API. */
export function validarCadastro(f: CadastroForm): ErrosCampos {
  const e: ErrosCampos = {};
  if (!f.nome.trim()) e['nome'] = 'Escreva o nome.';
  if (soDigitos(f.cpf).length !== 11) e['cpf'] = MENSAGEM_CPF;
  if (f.telefone && soDigitos(f.telefone).length < 10) {
    e['telefone'] = MENSAGEM_TELEFONE;
  }
  return e;
}

export type VinculoForm = {
  empresaClienteId: string;
  cargo: string;
  area: string;
  admissao: string;
  desligamento: string;
};

/** Vínculo novo (na Nova pessoa ou em Novo vínculo). Datas em dd/mm/aaaa; a API confere o resto. */
export function validarVinculoForm(v: VinculoForm): ErrosCampos {
  const e: ErrosCampos = {};
  if (!v.empresaClienteId) e['empresaClienteId'] = 'Escolha a empresa.';
  if (!v.cargo.trim()) e['cargo'] = 'Escreva o cargo.';
  if (!v.area.trim()) e['area'] = 'Escreva a área.';
  const admissao = brParaIso(v.admissao);
  if (!admissao) {
    e['admissao'] = v.admissao
      ? 'Data inválida. Use dd/mm/aaaa.'
      : 'Informe a data de admissão.';
  }
  if (v.desligamento) {
    const desligamento = brParaIso(v.desligamento);
    if (!desligamento) e['desligamento'] = 'Data inválida. Use dd/mm/aaaa.';
    else if (admissao && desligamento < admissao) {
      e['desligamento'] = 'O desligamento precisa ser depois da admissão.';
    }
  }
  return e;
}

export type DadosForm = {
  nome: string;
  cpf: string;
  telefone: string;
  rg: string;
  nascimento: string;
  endereco: string;
};

const ROTULOS_CAMPO: Record<keyof DadosForm, string> = {
  nome: 'nome',
  cpf: 'CPF',
  telefone: 'telefone',
  rg: 'RG',
  nascimento: 'nascimento',
  endereco: 'endereço',
};

/** Edição dos dados: dado já salvo pode mudar, mas não pode ficar vazio (a API recusa null). */
export function validarEdicaoDados(
  atual: DadosPessoais,
  novo: DadosForm,
): ErrosCampos {
  const e: ErrosCampos = {};
  for (const campo of Object.keys(ROTULOS_CAMPO) as (keyof DadosForm)[]) {
    if (!novo[campo].trim() && atual[campo]) {
      e[campo] = 'Este dado já foi salvo e não pode ficar vazio.';
    }
  }
  if (!e['cpf'] && novo.cpf && soDigitos(novo.cpf).length !== 11) {
    e['cpf'] = MENSAGEM_CPF;
  }
  if (!e['telefone'] && novo.telefone && soDigitos(novo.telefone).length < 10) {
    e['telefone'] = MENSAGEM_TELEFONE;
  }
  if (!e['nascimento'] && novo.nascimento && !brParaIso(novo.nascimento)) {
    e['nascimento'] = 'Data inválida. Use dd/mm/aaaa.';
  }
  return e;
}

export function haErros(erros: ErrosCampos): boolean {
  return Object.keys(erros).length > 0;
}
