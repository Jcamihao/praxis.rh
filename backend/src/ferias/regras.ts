import { BadRequestException, ConflictException } from '@nestjs/common';
import { diaCivil, MS_POR_DIA, numeroDoDia } from '../comum/datas';
import { situacaoDoVinculo } from '../pessoas/regras';

// Regras de ausencia e de ferias (CLT, art. 134). So validacao objetiva: nao calcula pagamento nem 1/3 (isso e Folha).
// Dia civil AAAA-MM-DD em todo o modulo; comparacao de texto = ordem de calendario.

export const TIPOS_AUSENCIA = [
  'FERIAS',
  'ATESTADO',
  'LICENCA',
  'FALTA',
  'OUTRO',
] as const;
export type TipoAusencia = (typeof TIPOS_AUSENCIA)[number];
export const ESPECIES_LICENCA = [
  'AUXILIO_DOENCA',
  'ACIDENTE_TRABALHO',
  'MATERNIDADE',
  'OUTRA',
] as const;
export type EspecieLicenca = (typeof ESPECIES_LICENCA)[number];
export const ABONO_MAXIMO_DIAS = 10;
export const SITUACOES_AUSENCIA = [
  'PEDIDA',
  'PREVISTA',
  'REGISTRADA',
  'CANCELADA',
  'RECUSADA',
] as const;
export type SituacaoAusencia = (typeof SITUACOES_AUSENCIA)[number];
// Ocupam o vinculo (contam em sobreposicao, fracionamento e saldo). Pedido pendente ou recusado nao ocupa.
export const SITUACOES_QUE_OCUPAM: SituacaoAusencia[] = [
  'PREVISTA',
  'REGISTRADA',
];
// Pedido vem de quem lanca no escritorio (DIRETA) ou de um pedido que passa por aceite (PEDIDO).
export const ORIGENS_AUSENCIA = ['DIRETA', 'PEDIDO', 'COLETIVA'] as const;
export type OrigemAusencia = (typeof ORIGENS_AUSENCIA)[number];

export const TAMANHO_OBSERVACAO = 500;
export const TAMANHO_MOTIVO_RECUSA = 200;
export const TAMANHO_JANELA_CALENDARIO = 92;
export const MESES_PERIODO_AQUISITIVO = 12;
export const DIAS_DIREITO = 30;
export const MAX_FRACOES = 3;
export const MIN_FRACAO = 5;
export const MIN_FRACAO_PRINCIPAL = 14;

// Ferias e licenca nascem PREVISTA (vao ser tiradas); as demais nascem REGISTRADA (ja aconteceram).
export function situacaoInicial(tipo: TipoAusencia): SituacaoAusencia {
  return tipo === 'FERIAS' || tipo === 'LICENCA' ? 'PREVISTA' : 'REGISTRADA';
}

// Dias corridos, as duas pontas contam.
export function diasCorridos(inicio: string, fim: string): number {
  return numeroDoDia(fim) - numeroDoDia(inicio) + 1;
}

export function somarDias(dia: string, n: number): string {
  return diaDeNumero(numeroDoDia(dia) + n);
}

function diaDeNumero(numero: number): string {
  return diaCivil(new Date(numero * MS_POR_DIA));
}

// Soma meses de calendario; dia que nao existe no mes novo cai no ultimo dia do mes (31/jan + 1 mes = 28/fev).
export function somarMeses(dia: string, meses: number): string {
  const [ano, mes, d] = dia.split('-').map(Number);
  const total = ano * 12 + (mes - 1) + meses;
  const anoNovo = Math.floor(total / 12);
  const mesNovo = total - anoNovo * 12;
  const ultimo = new Date(Date.UTC(anoNovo, mesNovo + 1, 0)).getUTCDate();
  return [
    String(anoNovo).padStart(4, '0'),
    String(mesNovo + 1).padStart(2, '0'),
    String(Math.min(d, ultimo)).padStart(2, '0'),
  ].join('-');
}

// Periodo aquisitivo k: [admissao + 12k meses, admissao + 12(k+1) meses - 1 dia].
export function periodoAquisitivo(
  admissao: string,
  k: number,
): { inicio: string; fim: string } {
  return {
    inicio: somarMeses(admissao, MESES_PERIODO_AQUISITIVO * k),
    fim: somarDias(
      somarMeses(admissao, MESES_PERIODO_AQUISITIVO * (k + 1)),
      -1,
    ),
  };
}

// Indice do periodo aquisitivo que contem o dia; -1 quando o dia e antes da admissao.
export function indicePeriodo(admissao: string, dia: string): number {
  if (dia < admissao) return -1;
  let k = 0;
  while (somarMeses(admissao, MESES_PERIODO_AQUISITIVO * (k + 1)) <= dia) k++;
  return k;
}

// Ferias que comecam no periodo p sao contadas no periodo p-1, que ja esta completo.
// Antes de completar o primeiro periodo (12 meses de vinculo): recusa.
export function periodoDasFerias(admissao: string, inicio: string): number {
  const p = indicePeriodo(admissao, inicio);
  if (p < 1) {
    throw new BadRequestException('ferias so apos 12 meses de vinculo');
  }
  return p - 1;
}

export function exigirPeriodo(inicio: string, fim: string): void {
  if (fim < inicio) {
    throw new BadRequestException('fim anterior ao inicio');
  }
}

export type VinculoDatas = {
  dataAdmissao: string;
  dataDesligamento: string | null;
};

// Qualquer ausencia fica dentro do vinculo. Ferias exigem vinculo ATIVO (mesma regra de Pessoas: desligamento hoje ou depois).
export function exigirDentroDoVinculo(
  tipo: TipoAusencia,
  inicio: string,
  fim: string,
  vinculo: VinculoDatas,
  agora: Date,
): void {
  const antes = inicio < vinculo.dataAdmissao;
  const depois =
    vinculo.dataDesligamento !== null && fim > vinculo.dataDesligamento;
  if (antes || depois) {
    throw new BadRequestException('periodo fora do vinculo');
  }
  if (
    tipo === 'FERIAS' &&
    situacaoDoVinculo(vinculo.dataDesligamento, agora) !== 'ATIVO'
  ) {
    throw new BadRequestException('ferias so para vinculo ativo');
  }
}

// Fracionamento: no maximo 3 periodos, cada um com 5 dias ou mais, total de ate 30 dias,
// e quando ha mais de um periodo, um deles com 14 dias ou mais. Um periodo so nao e checado contra 14 (limite conhecido).
export function exigirFracionamento(dias: number[]): void {
  const total = dias.reduce((soma, d) => soma + d, 0);
  if (total > DIAS_DIREITO) {
    throw new BadRequestException(
      'ferias excedem 30 dias do periodo aquisitivo',
    );
  }
  if (dias.length > MAX_FRACOES) {
    throw new BadRequestException('ferias em mais de 3 periodos');
  }
  if (dias.some((d) => d < MIN_FRACAO)) {
    throw new BadRequestException(
      'cada periodo de ferias deve ter ao menos 5 dias',
    );
  }
  if (dias.length > 1 && !dias.some((d) => d >= MIN_FRACAO_PRINCIPAL)) {
    throw new BadRequestException(
      'ferias fracionadas exigem um periodo de 14 dias ou mais',
    );
  }
}

export type PeriodoDeAusencia = { inicio: string; fim: string };

export function exigirSemSobreposicao(
  inicio: string,
  fim: string,
  outras: PeriodoDeAusencia[],
): void {
  const cruza = outras.some((o) => o.inicio <= fim && o.fim >= inicio);
  if (cruza) {
    throw new ConflictException('periodo sobrepoe outra ausencia');
  }
}

export type AusenciaParaRegra = PeriodoDeAusencia & {
  id: string;
  tipo: TipoAusencia;
};

export type AusenciaParaValidar = PeriodoDeAusencia & {
  id?: string;
  tipo: TipoAusencia;
};

// Regras objetivas de um periodo (sem olhar sobreposicao): ordem das datas, vinculo, 12 meses, 30 dias e fracionamento.
// `outras` = ausencias que ocupam o vinculo (PREVISTA e REGISTRADA). A propria ausencia (mesmo id) e ignorada.
// Usada no pedido (aceite ainda nao feito) e, com a sobreposicao, na aprovacao.
export function validarPedido(
  nova: AusenciaParaValidar,
  vinculo: VinculoDatas,
  agora: Date,
  outras: AusenciaParaRegra[],
): void {
  exigirPeriodo(nova.inicio, nova.fim);
  exigirDentroDoVinculo(nova.tipo, nova.inicio, nova.fim, vinculo, agora);
  const demais = outras.filter((o) => o.id !== nova.id);
  if (nova.tipo === 'FERIAS') {
    const periodo = periodoDasFerias(vinculo.dataAdmissao, nova.inicio);
    const doMesmoPeriodo = demais
      .filter(
        (o) =>
          o.tipo === 'FERIAS' &&
          periodoDasFerias(vinculo.dataAdmissao, o.inicio) === periodo,
      )
      .map((o) => diasCorridos(o.inicio, o.fim));
    exigirFracionamento([
      ...doMesmoPeriodo,
      diasCorridos(nova.inicio, nova.fim),
    ]);
  }
}

// Regra completa de uma ausencia nova ou alterada: o pedido + nenhuma sobreposicao. Chamar sob o lock do vinculo.
export function validarAusencia(
  nova: AusenciaParaValidar,
  vinculo: VinculoDatas,
  agora: Date,
  outras: AusenciaParaRegra[],
): void {
  validarPedido(nova, vinculo, agora, outras);
  exigirSemSobreposicao(
    nova.inicio,
    nova.fim,
    outras.filter((o) => o.id !== nova.id),
  );
}

// Observacao: opcional, aparada, ate 500 caracteres; vazia vira null. Nunca ecoa o texto na mensagem.
// Abono so existe em ferias; especie so existe em licenca. null limpa o campo em qualquer tipo.
// Mensagem fixa: o valor recebido nunca volta na resposta.
export function exigirCamposDaFolha(
  tipo: TipoAusencia,
  campos: { abonoDias?: number | null; especie?: string | null },
): void {
  if (campos.abonoDias != null && tipo !== 'FERIAS') {
    throw new BadRequestException('abono so vale para ferias');
  }
  if (campos.especie != null && tipo !== 'LICENCA') {
    throw new BadRequestException('especie so vale para licenca');
  }
}

export function observacaoValida(valor: unknown): string | null {
  return textoLivreValido(valor, TAMANHO_OBSERVACAO, 'observacao');
}

// Motivo da recusa: mesmas regras da observacao, teto proprio. Nunca ecoa o texto.
export function motivoRecusaValido(valor: unknown): string | null {
  return textoLivreValido(valor, TAMANHO_MOTIVO_RECUSA, 'motivo');
}

function textoLivreValido(
  valor: unknown,
  tamanho: number,
  campo: string,
): string | null {
  if (valor === undefined || valor === null) return null;
  if (typeof valor !== 'string') {
    throw new BadRequestException(`${campo} invalida`);
  }
  const limpa = valor.trim();
  if (limpa.length > tamanho) {
    throw new BadRequestException(
      `${campo} deve ter ate ${tamanho} caracteres`,
    );
  }
  return limpa === '' ? null : limpa;
}

// Calendario: ou `mes` (AAAA-MM, formato antigo) ou a janela [de, ate] (ate 92 dias). Nunca os dois.
export type ModoCalendario =
  { modo: 'mes'; mes: string } | { modo: 'janela'; de: string; ate: string };

export function modoDoCalendario(consulta: {
  mes?: string;
  de?: string;
  ate?: string;
}): ModoCalendario {
  const { mes, de, ate } = consulta;
  if (mes !== undefined) {
    if (de !== undefined || ate !== undefined) {
      throw new BadRequestException('use mes ou de e ate, nao os dois');
    }
    return { modo: 'mes', mes };
  }
  if (de === undefined || ate === undefined) {
    throw new BadRequestException('informe mes, ou de e ate');
  }
  if (ate < de) {
    throw new BadRequestException('ate anterior ao de');
  }
  if (numeroDoDia(ate) - numeroDoDia(de) + 1 > TAMANHO_JANELA_CALENDARIO) {
    throw new BadRequestException(
      `janela de calendario maior que ${TAMANHO_JANELA_CALENDARIO} dias`,
    );
  }
  return { modo: 'janela', de, ate };
}

export type FeriasDoVinculo = PeriodoDeAusencia & {
  situacao: SituacaoAusencia;
  origem?: OrigemAusencia;
};

export type PeriodoSaldo = {
  aquisitivoInicio: string;
  aquisitivoFim: string;
  direito: number;
  usado: number;
  previsto: number;
  saldo: number;
  fracoes: number;
};

// Saldo por periodo aquisitivo, do 1o ate o ultimo que importa (completo ou com ferias marcadas).
// `ferias` = ferias NAO canceladas do vinculo. Usado = REGISTRADA; previsto = PREVISTA.
// Ferias coletivas de vinculo com menos de 12 meses (proporcionais) nao debitam saldo: a ausencia existe, o saldo nao muda.
function ehProporcionalColetiva(admissao: string, f: FeriasDoVinculo): boolean {
  return f.origem === 'COLETIVA' && indicePeriodo(admissao, f.inicio) < 1;
}

export function saldoFerias(
  admissao: string,
  hoje: string,
  ferias: FeriasDoVinculo[],
): PeriodoSaldo[] {
  const completos = indicePeriodo(admissao, hoje) - 1;
  const atribuidas = ferias
    .filter((f) => !ehProporcionalColetiva(admissao, f))
    .map((f) => ({
      periodo: periodoDasFerias(admissao, f.inicio),
      dias: diasCorridos(f.inicio, f.fim),
      situacao: f.situacao,
    }));
  const ultimo = Math.max(completos, ...atribuidas.map((a) => a.periodo));
  const periodos: PeriodoSaldo[] = [];
  for (let k = 0; k <= ultimo; k++) {
    const doPeriodo = atribuidas.filter((a) => a.periodo === k);
    const soma = (situacao: SituacaoAusencia) =>
      doPeriodo
        .filter((a) => a.situacao === situacao)
        .reduce((total, a) => total + a.dias, 0);
    const usado = soma('REGISTRADA');
    const previsto = soma('PREVISTA');
    const { inicio, fim } = periodoAquisitivo(admissao, k);
    periodos.push({
      aquisitivoInicio: inicio,
      aquisitivoFim: fim,
      direito: DIAS_DIREITO,
      usado,
      previsto,
      saldo: DIAS_DIREITO - usado - previsto,
      fracoes: doPeriodo.length,
    });
  }
  return periodos;
}
