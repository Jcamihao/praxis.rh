import type {
  DocumentoPublico,
  SituacaoDocumentoPublico,
} from './admissao-publica';

export type DocumentoBruto = Omit<DocumentoPublico, 'situacao'> & {
  situacao: string;
};

const SITUACOES: readonly SituacaoDocumentoPublico[] = [
  'FALTA',
  'ENVIADO',
  'ILEGIVEL',
];

export const TEXTO_AVISO_ILEGIVEL =
  'Envie uma foto mais nítida ou um arquivo legível.';

const ROTULOS: Record<SituacaoDocumentoPublico, string> = {
  FALTA: 'Falta',
  ENVIADO: 'Enviado',
  ILEGIVEL: 'Ilegível',
};

export function rotuloSituacaoDocumento(
  situacao: SituacaoDocumentoPublico,
): string {
  return ROTULOS[situacao];
}

export function acaoDoDocumento(
  situacao: SituacaoDocumentoPublico,
): 'Enviar' | 'Reenviar' {
  return situacao === 'FALTA' ? 'Enviar' : 'Reenviar';
}

/** Situação que a API não conhece vira FALTA: o valor cru nunca chega à tela. */
export function situacaoDaApi(valor: string): SituacaoDocumentoPublico {
  return SITUACOES.find((situacao) => situacao === valor) ?? 'FALTA';
}

export function normalizarDocumentos(
  documentos: DocumentoBruto[],
): DocumentoPublico[] {
  return documentos.map((documento) => ({
    ...documento,
    situacao: situacaoDaApi(documento.situacao),
  }));
}
