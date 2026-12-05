/** "1 pessoa", "3 pessoas": número e substantivo no singular ou plural. */
export function contar(
  total: number,
  singular: string,
  plural: string,
): string {
  return `${total} ${total === 1 ? singular : plural}`;
}
