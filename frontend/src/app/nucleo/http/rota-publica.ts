/** Rotas do candidato (/publico/*): sem cookie, sem CSRF e sem renovação de sessão. */
export function ehRotaPublica(url: string): boolean {
  return url.startsWith('/publico/');
}
