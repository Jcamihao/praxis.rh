import { somarDias } from '../../comum/datas';

// Feriados nacionais fixos (MM-DD) e a Sexta-feira Santa, que depende da Pascoa. Pura: sem
// relogio, sem fuso, sem banco. Feriado estadual, municipal e ponte vem do cadastro do escritorio.
const FIXOS_MES_DIA = [
  '01-01',
  '04-21',
  '05-01',
  '09-07',
  '10-12',
  '11-02',
  '11-15',
  '11-20',
  '12-25',
] as const;

const DIAS_ENTRE_PASCOA_E_SEXTA_SANTA = -2;

// Pascoa gregoriana (algoritmo anonimo de Meeus/Jones/Butcher).
function pascoa(ano: number): string {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}

export function feriadosNacionais(ano: number): string[] {
  const fixos = FIXOS_MES_DIA.map((mesDia) => `${ano}-${mesDia}`);
  const sextaSanta = somarDias(pascoa(ano), DIAS_ENTRE_PASCOA_E_SEXTA_SANTA);
  return [...fixos, sextaSanta];
}

// Feriados que podem afetar um prazo contado a partir de `dia`: o ano da ocorrencia e o
// seguinte (o prazo pode atravessar a virada), mais os dias nao uteis do escritorio.
export function feriadosDoPrazo(
  dia: string,
  doEscritorio: readonly string[],
): string[] {
  const ano = Number(dia.slice(0, 4));
  return [
    ...feriadosNacionais(ano),
    ...feriadosNacionais(ano + 1),
    ...doEscritorio,
  ];
}
