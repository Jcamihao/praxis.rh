const PADRAO_CONTEUDO_CLINICO =
  /\b(cid|diagn[oó]stic|doen[cç]a|depress|ansiedade|c[aâ]ncer|covid|gripe|fratura|h[eé]rnia|lombalgia)/i;

/** Texto com termo de diagnóstico não entra em campo de observação, natureza ou agentes. */
export function contemConteudoClinico(texto: string): boolean {
  return PADRAO_CONTEUDO_CLINICO.test(texto);
}
