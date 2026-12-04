const FORMATO_DIA = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'America/Sao_Paulo',
});

const DATA_PURA = /^\d{4}-\d{2}-\d{2}$/;

/** Formato único de data da tela: DD/MM/AAAA. Instante UTC vira o dia de Brasília. */
export function formatarData(valor: string): string {
  if (DATA_PURA.test(valor)) {
    const [ano, mes, dia] = valor.split('-');
    return `${dia}/${mes}/${ano}`;
  }
  const instante = new Date(valor);
  return Number.isNaN(instante.getTime())
    ? valor
    : FORMATO_DIA.format(instante);
}
