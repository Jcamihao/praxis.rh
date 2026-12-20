import { HttpErrorResponse } from '@angular/common/http';
import { ehRotaPublica } from './rota-publica';

/** Login e renovação têm tratamento próprio: a tela mostra o aviso e a renovação falha sem redirecionar. */
const ROTAS_COM_TRATAMENTO_PROPRIO = ['/auth/login', '/auth/renovar'];

/** Código de negócio do 402 numa chamada autenticada; null para qualquer outra falha. */
export function codigoDo402(url: string, erro: unknown): string | null {
  if (!(erro instanceof HttpErrorResponse) || erro.status !== 402) return null;
  if (
    ehRotaPublica(url) ||
    ROTAS_COM_TRATAMENTO_PROPRIO.some((rota) => url.startsWith(rota))
  ) {
    return null;
  }
  const corpo = erro.error as { codigo?: unknown } | null;
  return typeof corpo?.codigo === 'string' ? corpo.codigo : null;
}
