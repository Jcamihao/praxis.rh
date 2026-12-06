/**
 * Data de início no formato exigido pelo contrato: AAAA-MM-DD que existe de
 * verdade (2026-02-30 não passa; o servidor reprova igual com 422).
 */
export function dataInicioValida(valor: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
  const [ano, mes, dia] = valor.split('-').map(Number);
  if (!ano || !mes || !dia) return false;
  const datas = [0, 31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const bissexto = (ano % 4 === 0 && ano % 100 !== 0) || ano % 400 === 0;
  if (mes === 2 && !bissexto) return dia <= 28;
  return dia >= 1 && dia <= datas[mes];
}
