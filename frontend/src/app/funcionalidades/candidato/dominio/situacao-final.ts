import type { AdmissaoPublica, DadosPessoais } from './admissao-publica';

const CAMPOS_PREENCHIDOS: readonly (keyof DadosPessoais)[] = [
  'cpf',
  'rg',
  'nascimento',
  'endereco',
  'telefone',
];

/** Tudo certo quando os dados estão preenchidos e todo obrigatório foi enviado. */
export function tudoCerto(admissao: AdmissaoPublica): boolean {
  return (
    CAMPOS_PREENCHIDOS.every((campo) => admissao.dados[campo].trim() !== '') &&
    admissao.documentos.every(
      (documento) => !documento.obrigatorio || documento.situacao === 'ENVIADO',
    )
  );
}
