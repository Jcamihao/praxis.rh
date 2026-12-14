import { HttpParams } from '@angular/common/http';

/** Query só com os filtros preenchidos; undefined não vai para a URL. */
export function paramsDe(
  valores: Record<string, string | undefined>,
): HttpParams {
  let params = new HttpParams();
  for (const [chave, valor] of Object.entries(valores)) {
    if (valor !== undefined) params = params.set(chave, valor);
  }
  return params;
}
