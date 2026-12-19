import type { OrigemVerba } from './origens';

export const ESTADOS_COMPETENCIA = [
  'ABERTA',
  'CONSOLIDADA',
  'CALCULADA',
  'FECHADA',
] as const;

export type EstadoCompetencia = (typeof ESTADOS_COMPETENCIA)[number];

export type Competencia = {
  id: string;
  empresaClienteId: string;
  ano: number;
  mes: number;
  estado: EstadoCompetencia;
  consolidadaEm: string | null;
  fechadaEm: string | null;
  motivoReabertura: string | null;
};

export type TratamentoVerba = {
  tributavelInss: boolean;
  tributavelIrrf: boolean;
  baseFgts: boolean;
  indenizavel: boolean;
  compensavel: boolean;
};

export type VerbaFolha = {
  codigo: string;
  evento: 'PROVENTO' | 'DEDUCAO';
  valor: number;
  base: number | null;
  tratamento: TratamentoVerba;
  /** "De onde vem" da verba. Ausente até a leitura de linhas selecionar as origens no backend. */
  origens?: readonly OrigemVerba[] | null;
};

export type LinhaFolha = {
  id: string;
  vinculoId: string;
  empresaClienteId: string;
  liquido: number;
  baseInss: number;
  baseIrrf: number;
  baseFgts: number;
  avisos: string[];
  calculadaEm: string;
  pessoa: { nome: string; cargo: string };
  verbas: VerbaFolha[];
};

export type LinhasDaCompetencia = {
  competenciaId: string;
  estado: EstadoCompetencia;
  linhas: LinhaFolha[];
};

export type NovoAdiantamento = {
  vinculoId: string;
  valorCentavos: number;
  /** Dia civil planejado, AAAA-MM-DD (opcional no contrato). */
  diaPlanejado?: string;
};

export type ResultadoCalculo = { linhas: number; recalculei: boolean };

export const TIPOS_DESCONTO = ['UNIFORME', 'PLANO_SAUDE', 'OUTROS'] as const;
export type TipoDesconto = (typeof TIPOS_DESCONTO)[number];
export type SituacaoDesconto = 'PROPOSTO' | 'APROVADO' | 'CANCELADO';

export type DescontoFolha = {
  id: string;
  vinculoId: string;
  tipo: TipoDesconto;
  valorCentavos: number;
  descricao: string | null;
  /** Data civil AAAA-MM-DD da autorização escrita do colaborador. */
  autorizacaoEm: string;
  autorizacaoRef: string;
  situacao: SituacaoDesconto;
  aprovadoEm: string | null;
};

export type NovoDesconto = {
  competenciaId: string;
  vinculoId: string;
  tipo: TipoDesconto;
  valorCentavos: number;
  descricao?: string;
  autorizacaoEm: string;
  autorizacaoRef: string;
};

export const ROTULO_TIPO_DESCONTO: Record<TipoDesconto, string> = {
  UNIFORME: 'Uniforme',
  PLANO_SAUDE: 'Plano de saúde',
  OUTROS: 'Outros',
};

export const ROTULO_SITUACAO_DESCONTO: Record<SituacaoDesconto, string> = {
  PROPOSTO: 'Proposto',
  APROVADO: 'Aprovado',
  CANCELADO: 'Cancelado',
};

export const AVISO_AUTORIZACAO_DESCONTO =
  'Desconto só com autorização escrita do colaborador. Regra em validação.';

export const NOMES_MESES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
] as const;

const ROTULOS_ESTADO: Record<EstadoCompetencia, string> = {
  ABERTA: 'Aberta',
  CONSOLIDADA: 'Consolidada',
  CALCULADA: 'Calculada',
  FECHADA: 'Fechada',
};

const CORES_ESTADO: Record<EstadoCompetencia, string> = {
  ABERTA: '#F4D56A',
  CONSOLIDADA: '#C3D2F0',
  CALCULADA: '#AEBB7F',
  FECHADA: '#A9BFEA',
};

/** Código curto e descrição de cada verba do catálogo (espelha holerite-rotulos do backend; só apresentação). */
const ROTULOS_VERBA: Record<string, { codigo: string; descricao: string }> = {
  SALARIO_BASE: { codigo: '001', descricao: 'Salário base' },
  HE50: { codigo: '050', descricao: 'Hora extra 50%' },
  HE100: { codigo: '051', descricao: 'Hora extra 100%' },
  DSR_HE: { codigo: '055', descricao: 'DSR sobre horas extras' },
  ADICIONAL_NOTURNO: { codigo: '060', descricao: 'Adicional noturno' },
  INSALUBRIDADE: { codigo: '061', descricao: 'Insalubridade' },
  PERICULOSIDADE: { codigo: '062', descricao: 'Periculosidade' },
  FERIAS: { codigo: '100', descricao: 'Férias' },
  TERCO_FERIAS: { codigo: '101', descricao: 'Terço constitucional de férias' },
  ABONO_FERIAS: { codigo: '102', descricao: 'Abono de férias' },
  SALARIO_FAMILIA: { codigo: '110', descricao: 'Salário-família' },
  AFASTAMENTO_EMPRESA: {
    codigo: '120',
    descricao: 'Afastamento pago pela empresa',
  },
  SALARIO_MATERNIDADE: { codigo: '121', descricao: 'Salário-maternidade' },
  INDENIZADO: { codigo: '130', descricao: 'Indenizado' },
  INSS: { codigo: '901', descricao: 'INSS' },
  IRRF: { codigo: '902', descricao: 'IRRF' },
  VT: { codigo: '910', descricao: 'Vale-transporte' },
  PENSAO: { codigo: '920', descricao: 'Pensão alimentícia' },
  ADIANTAMENTO: { codigo: '930', descricao: 'Adiantamento' },
  FALTA: { codigo: '940', descricao: 'Falta' },
  DSR_FALTA: { codigo: '941', descricao: 'DSR sobre falta' },
  BENEFICIO: { codigo: '950', descricao: 'Benefício' },
  ESTORNO_FOLHA: { codigo: 'ESTORNO', descricao: 'Estorno de folha' },
  DECIMO_1A_PARCELA: {
    codigo: 'DEC_1A',
    descricao: '13º salário - 1ª parcela',
  },
  DECIMO_2A_PARCELA: {
    codigo: 'DEC_2A',
    descricao: '13º salário - 2ª parcela',
  },
  DECIMO_PROPORCIONAL: {
    codigo: 'DEC_PROP',
    descricao: '13º salário proporcional',
  },
  DECIMO_INSS: { codigo: 'DEC_INSS', descricao: 'INSS sobre 13º salário' },
  DECIMO_IRRF: { codigo: 'DEC_IRRF', descricao: 'IRRF sobre 13º salário' },
  FERIAS_VENCIDAS: { codigo: 'FER_VENC', descricao: 'Férias vencidas' },
  FERIAS_PROPORCIONAIS: {
    codigo: 'FER_PROP',
    descricao: 'Férias proporcionais',
  },
  AVISO_INDENIZADO: {
    codigo: 'AVISO_IND',
    descricao: 'Aviso prévio indenizado',
  },
  AVISO_DESCONTADO: {
    codigo: 'AVISO_DESC',
    descricao: 'Aviso prévio descontado',
  },
  SALDO_SALARIO: { codigo: 'SALDO_SAL', descricao: 'Saldo de salário' },
};

export function rotuloEstado(estado: EstadoCompetencia): string {
  return ROTULOS_ESTADO[estado];
}

export function corEstado(estado: EstadoCompetencia): string {
  return CORES_ESTADO[estado];
}

export function numeroMes(mes: number): string {
  return String(mes).padStart(2, '0');
}

export function nomeMes(mes: number): string {
  return NOMES_MESES[mes - 1] ?? '';
}

/** Dinheiro chega em centavos inteiros; o formato só existe na tela. */
export function reais(centavos: number): string {
  const valor = Math.abs(centavos) / 100;
  const texto = valor.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${centavos < 0 ? '−' : ''}R$ ${texto}`;
}

/** "R$ 1.234,56", "1234,56" ou "50" viram centavos inteiros; texto inválido ou não positivo vira null. */
export function centavosDoTexto(texto: string): number | null {
  const limpo = texto.replace(/[^\d,]/g, '');
  if (!limpo) return null;
  const [inteiro, decimais = ''] = limpo.split(',');
  if (decimais.length > 2) return null;
  const centavos = Number(inteiro) * 100 + Number(decimais.padEnd(2, '0'));
  return Number.isFinite(centavos) && centavos > 0 ? centavos : null;
}

export function reaisComSinal(verba: VerbaFolha): string {
  const sinal = verba.evento === 'PROVENTO' ? '+' : '−';
  return `${sinal} ${reais(Math.abs(verba.valor))}`;
}

export function rotuloVerba(codigo: string): {
  codigo: string;
  descricao: string;
} {
  return ROTULOS_VERBA[codigo] ?? { codigo, descricao: codigo };
}

/** Incidência em texto curto: quais bases a verba alimenta. */
export function incidenciaVerba(tratamento: TratamentoVerba): string {
  const partes: string[] = [];
  if (tratamento.tributavelInss) partes.push('INSS');
  if (tratamento.tributavelIrrf) partes.push('IRRF');
  if (tratamento.baseFgts) partes.push('FGTS');
  if (partes.length === 0)
    return tratamento.indenizavel ? 'Indenizatória' : 'Sem incidência';
  return partes.join(' · ');
}

export function ehLiquidoNegativo(linha: { liquido: number }): boolean {
  return linha.liquido < 0;
}

export function liquidoTotal(linhas: { liquido: number }[]): number {
  return linhas.reduce((soma, linha) => soma + linha.liquido, 0);
}

export type TotaisDaFolha = {
  proventos: number;
  deducoes: number;
  liquido: number;
};

export function totaisDasLinhas(
  linhas: { verbas: Pick<VerbaFolha, 'evento' | 'valor'>[]; liquido: number }[],
): TotaisDaFolha {
  const somar = (evento: VerbaFolha['evento']) =>
    linhas.reduce(
      (soma, linha) =>
        soma +
        linha.verbas
          .filter((verba) => verba.evento === evento)
          .reduce((parcial, verba) => parcial + verba.valor, 0),
      0,
    );
  return {
    proventos: somar('PROVENTO'),
    deducoes: somar('DEDUCAO'),
    liquido: liquidoTotal(linhas),
  };
}

export function numeroDeLinhasComAviso(linhas: { avisos: string[] }[]): number {
  return linhas.reduce((soma, linha) => soma + linha.avisos.length, 0);
}

export type MesDoAno = {
  mes: number;
  numero: string;
  nome: string;
  competencia: Competencia | null;
};

/** Os doze meses do ano, com a competência de cada um quando já existe. */
export function mesesDoAno(competencias: Competencia[]): MesDoAno[] {
  return Array.from({ length: 12 }, (_, indice) => {
    const mes = indice + 1;
    return {
      mes,
      numero: numeroMes(mes),
      nome: nomeMes(mes),
      competencia: competencias.find((c) => c.mes === mes) ?? null,
    };
  });
}

export type AcaoMes =
  'Criar' | 'Consolidar' | 'Conferir' | 'Calcular' | 'Fechar' | 'Ver';

export function acaoDoMes(competencia: Competencia | null): AcaoMes {
  if (!competencia) return 'Criar';
  const acoes: Record<EstadoCompetencia, AcaoMes> = {
    ABERTA: 'Consolidar',
    CONSOLIDADA: 'Conferir',
    CALCULADA: 'Fechar',
    FECHADA: 'Ver',
  };
  return acoes[competencia.estado];
}

export type SituacaoPasso = 'feito' | 'agora' | 'bloqueado';

export type PassoCompetencia = {
  numero: string;
  titulo: string;
  situacao: SituacaoPasso;
};

/** Quatro etapas da competência. Pendências por pessoa não têm leitura no backend (ver relatório). */
export function passosDaCompetencia(
  estado: EstadoCompetencia,
  liquidoNegativo = false,
): PassoCompetencia[] {
  const i = ESTADOS_COMPETENCIA.indexOf(estado);
  const feitoOuAgora = (feitoEm: number): SituacaoPasso =>
    i >= feitoEm ? 'feito' : 'agora';
  const aPartirDeConsolidada = (feitoEm: number): SituacaoPasso =>
    i === 0 ? 'bloqueado' : feitoOuAgora(feitoEm);
  const fechar = (): SituacaoPasso => {
    if (i === 3) return 'feito';
    return i === 2 && !liquidoNegativo ? 'agora' : 'bloqueado';
  };
  return [
    { numero: '01', titulo: 'Consolidar', situacao: feitoOuAgora(1) },
    { numero: '02', titulo: 'Conferir', situacao: aPartirDeConsolidada(2) },
    { numero: '03', titulo: 'Calcular', situacao: aPartirDeConsolidada(2) },
    { numero: '04', titulo: 'Fechar', situacao: fechar() },
  ];
}

const FUSO_SAO_PAULO = 'America/Sao_Paulo';

/** Data e hora do carimbo da competência, no fuso do escritório: 03/12 às 16:40. */
export function dataHoraCurta(iso: string): string {
  const partes = new Intl.DateTimeFormat('pt-BR', {
    timeZone: FUSO_SAO_PAULO,
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(iso));
  const valor = (tipo: string) =>
    partes.find((p) => p.type === tipo)?.value ?? '';
  return `${valor('day')}/${valor('month')} às ${valor('hour')}:${valor('minute')}`;
}
