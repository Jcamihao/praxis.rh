/** Número com a palavra no singular só para exatamente 1. */
export function pluralizar(
  quantidade: number,
  singular: string,
  plural: string,
): string {
  return `${quantidade} ${quantidade === 1 ? singular : plural}`;
}
