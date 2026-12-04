import type { SituacaoDocumentoPublico } from './admissao-publica';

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
