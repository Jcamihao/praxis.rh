import { aadDe } from '../criptografia/criptografia.service';

// Campos cifrados do ponto. AAD canonico: tabela|coluna|id|escritorioId. Valor copiado para outra
// linha ou outro escritorio nao decifra.
export const aadDaObservacaoPonto = (
  id: string,
  escritorioId: string,
): string => aadDe('MarcacaoPonto', 'observacao', id, escritorioId);

export const aadDoMotivoAjuste = (id: string, escritorioId: string): string =>
  aadDe('AjusteBancoHoras', 'motivo', id, escritorioId);
