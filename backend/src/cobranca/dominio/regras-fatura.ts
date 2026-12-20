export type SituacaoInicialAssinatura = 'ATIVA' | 'TESTE';
export type DecisaoPagamento = 'PAGAR' | 'JA_PAGA' | 'RECUSAR';

export class ErroDeRegraFatura extends Error {}

export const VALOR_MAXIMO_CENTAVOS = 2147483647;
const PLANO_MAXIMO = 60;
const MOTIVO_MAXIMO = 200;
const URL_MAXIMO = 2048;
const PADRAO_COMPETENCIA = /^\d{4}-(0[1-9]|1[0-2])$/;
const PADRAO_DIA_CIVIL = /^\d{4}-\d{2}-\d{2}$/;
const PADRAO_INTEIRO = /^\d+$/;
const EM_ABERTO = ['ABERTA', 'VENCIDA'];

function validarTexto(texto: string, maximo: number, campo: string): string {
  const limpo = texto.trim();
  if (limpo === '' || limpo.length > maximo || /\p{Cc}/u.test(limpo)) {
    throw new ErroDeRegraFatura(
      `${campo} invalido: use de 1 a ${maximo} caracteres, sem quebra de linha`,
    );
  }
  return limpo;
}

export const validarPlano = (texto: string): string =>
  validarTexto(texto, PLANO_MAXIMO, 'plano');

export const validarMotivo = (texto: string): string =>
  validarTexto(texto, MOTIVO_MAXIMO, 'motivo');

export function validarCompetencia(texto: string): string {
  if (!PADRAO_COMPETENCIA.test(texto)) {
    throw new ErroDeRegraFatura('competencia invalida: use AAAA-MM');
  }
  return texto;
}

export function validarDiaCivil(texto: string, campo: string): string {
  const data = new Date(`${texto}T00:00:00.000Z`);
  const valido =
    PADRAO_DIA_CIVIL.test(texto) &&
    !Number.isNaN(data.getTime()) &&
    data.toISOString().slice(0, 10) === texto;
  if (!valido) {
    throw new ErroDeRegraFatura(`${campo} invalido: use AAAA-MM-DD`);
  }
  return texto;
}

export function validarValorCentavos(texto: string): number {
  const valor = PADRAO_INTEIRO.test(texto) ? Number(texto) : Number.NaN;
  if (!(valor >= 1 && valor <= VALOR_MAXIMO_CENTAVOS)) {
    throw new ErroDeRegraFatura(
      `valor-centavos invalido: use inteiro de 1 a ${VALOR_MAXIMO_CENTAVOS}`,
    );
  }
  return valor;
}

export function validarUrlHttps(texto: string): string {
  let url: URL;
  try {
    url = new URL(texto);
  } catch {
    throw new ErroDeRegraFatura('url-pagamento invalida: use https://');
  }
  if (url.protocol !== 'https:' || texto.length > URL_MAXIMO) {
    throw new ErroDeRegraFatura('url-pagamento invalida: use https://');
  }
  return texto;
}

export function validarSituacaoInicial(
  texto: string,
): SituacaoInicialAssinatura {
  if (texto === 'ATIVA' || texto === 'TESTE') return texto;
  throw new ErroDeRegraFatura('situacao invalida: use ATIVA ou TESTE');
}

// Datas: @db.Date chega a meia-noite UTC; Sao Paulo esta em UTC-3 sem horario de verao desde 2019.
export const competenciaParaData = (competencia: string): Date =>
  new Date(`${competencia}-01T00:00:00.000Z`);

export const diaCivilParaData = (dia: string): Date =>
  new Date(`${dia}T00:00:00.000Z`);

export const meioDiaDoDiaCivil = (dia: string): Date =>
  new Date(`${dia}T12:00:00.000Z`);

export const inicioDoDiaCivilSP = (dia: string): Date =>
  new Date(`${dia}T03:00:00.000Z`);

const emAberto = (situacao: string): boolean => EM_ABERTO.includes(situacao);

export function decidirPagamento(situacao: string): DecisaoPagamento {
  if (situacao === 'PAGA') return 'JA_PAGA';
  return emAberto(situacao) ? 'PAGAR' : 'RECUSAR';
}

export const podeCancelarFatura = (situacao: string): boolean =>
  emAberto(situacao);

export const podeEstenderVencimento = (
  situacao: string,
  vencimentoAtual: Date,
  novoVencimento: Date,
): boolean =>
  emAberto(situacao) && novoVencimento.getTime() > vencimentoAtual.getTime();

export const podeCancelarAssinatura = (situacao: string): boolean =>
  situacao !== 'CANCELADA';
