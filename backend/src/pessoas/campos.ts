import { aadDe } from '../criptografia/criptografia.service';

export const TABELA_PESSOA = 'Pessoa';

// Dados do candidato: entram pela rota publica (Task 5). Todos cifrados, todos opcionais no banco.
export const CAMPOS_CANDIDATO = [
  'cpf',
  'rg',
  'nascimento',
  'endereco',
  'telefone',
] as const;

// Campos que o PATCH da pessoa aceita. O e-mail nao entra: so grava pela admissao.
export const CAMPOS_EDITAVEIS = ['nome', ...CAMPOS_CANDIDATO] as const;

// Todas as colunas de dado da Pessoa sao cifradas. Unica lista do que e cifrado e com qual AAD.
export const CAMPOS_CIFRADOS = ['nome', ...CAMPOS_CANDIDATO, 'email'] as const;

export type CampoCandidato = (typeof CAMPOS_CANDIDATO)[number];
export type CampoEditavel = (typeof CAMPOS_EDITAVEIS)[number];
export type CampoCifrado = (typeof CAMPOS_CIFRADOS)[number];

// AAD canonico: tabela|coluna|id|escritorioId. Valor copiado para outra coluna ou pessoa nao decifra.
export function aadDaPessoa(
  campo: CampoCifrado,
  pessoaId: string,
  escritorioId: string,
): string {
  return aadDe(TABELA_PESSOA, campo, pessoaId, escritorioId);
}
