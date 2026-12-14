const ANO_MINIMO = 1900;
const FORMATO_DATA = /^(\d{4})-(\d{2})-(\d{2})$/;
export const MENSAGEM_DATA_INVALIDA = 'Confira a data de nascimento.';
const MENSAGEM_DATA_FUTURA = 'A data de nascimento não pode ser no futuro.';

/** Data de nascimento já preenchida: real, a partir de 1900 e não futura. `hoje` vem de fora. */
export function erroDataNascimento(
  valor: string,
  hoje: string,
): string | undefined {
  if (!ehDataReal(valor)) return MENSAGEM_DATA_INVALIDA;
  return valor > hoje ? MENSAGEM_DATA_FUTURA : undefined;
}

function ehDataReal(valor: string): boolean {
  const formato = FORMATO_DATA.exec(valor);
  if (!formato) return false;
  const [ano, mes, dia] = formato.slice(1).map(Number);
  if (ano < ANO_MINIMO) return false;
  const data = new Date(Date.UTC(ano, mes - 1, dia));
  return (
    data.getUTCFullYear() === ano &&
    data.getUTCMonth() === mes - 1 &&
    data.getUTCDate() === dia
  );
}
