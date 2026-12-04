import type { AdmissaoPublica, DadosPessoais } from './admissao-publica';

const CAMPOS_PREENCHIDOS: readonly (keyof DadosPessoais)[] = [
  'cpf',
  'rg',
  'nascimento',
  'endereco',
  'telefone',
];

/** Os cinco campos que o candidato preenche estão todos com texto. */
export function dadosPreenchidos(dados: DadosPessoais): boolean {
  return CAMPOS_PREENCHIDOS.every((campo) => dados[campo].trim() !== '');
}

/** Tudo certo quando os dados estão preenchidos e todo obrigatório foi enviado. */
export function tudoCerto(admissao: AdmissaoPublica): boolean {
  return (
    dadosPreenchidos(admissao.dados) &&
    admissao.documentos.every(
      (documento) => !documento.obrigatorio || documento.situacao === 'ENVIADO',
    )
  );
}
