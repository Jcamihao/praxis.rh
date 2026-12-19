/** Código que o servidor manda no corpo do 402 quando o teste grátis da conta venceu. */
export const CODIGO_TESTE_ENCERRADO = 'TESTE_ENCERRADO';

const FUSO_DO_ESCRITORIO = 'America/Sao_Paulo';
const MS_POR_DIA = 86_400_000;
const formatadorDiaCivil = new Intl.DateTimeFormat('en-CA', {
  timeZone: FUSO_DO_ESCRITORIO,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Dia civil de São Paulo em dias desde 1970: a diferença entre dois dias civis é quantos dias separam. */
function diaCivil(instante: Date): number {
  const partes = formatadorDiaCivil.formatToParts(instante);
  const valorDe = (tipo: 'year' | 'month' | 'day') =>
    Number(partes.find((parte) => parte.type === tipo)?.value);
  return (
    Date.UTC(valorDe('year'), valorDe('month') - 1, valorDe('day')) / MS_POR_DIA
  );
}

/**
 * Dias do teste que ainda faltam, contados por dia civil de São Paulo (hoje conta como 1).
 * Zero quando não há teste ou o prazo já passou: o servidor bloqueia, a tela não mostra aviso.
 */
export function diasRestantesDoTeste(
  testeAte: string | null | undefined,
  agora: Date,
): number {
  if (!testeAte) return 0;
  const fim = new Date(testeAte);
  if (Number.isNaN(fim.getTime()) || fim.getTime() <= agora.getTime()) return 0;
  return Math.max(1, diaCivil(fim) - diaCivil(agora));
}

export function textoDiasDoTeste(dias: number): string {
  return dias === 1
    ? 'Falta 1 dia do seu teste grátis.'
    : `Faltam ${dias} dias do seu teste grátis.`;
}
