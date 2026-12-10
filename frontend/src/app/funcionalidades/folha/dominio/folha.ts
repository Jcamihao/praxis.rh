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
  verbas: VerbaFolha[];
};

export type LinhasDaCompetencia = {
  competenciaId: string;
  estado: EstadoCompetencia;
  linhas: LinhaFolha[];
};

export type ResultadoCalculo = { linhas: number; recalculei: boolean };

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
  SALARIO_BASE: { codigo: 'SAL_BASE', descricao: 'Salário base' },
  HE50: { codigo: 'HE50', descricao: 'Horas extras 50%' },
  HE100: { codigo: 'HE100', descricao: 'Horas extras 100%' },
  ADICIONAL_NOTURNO: { codigo: 'ADIC_NOT', descricao: 'Adicional noturno' },
  INSALUBRIDADE: { codigo: 'INSALUB', descricao: 'Insalubridade' },
  PERICULOSIDADE: { codigo: 'PERICULOS', descricao: 'Periculosidade' },
  DSR_HE: { codigo: 'DSR_HE', descricao: 'DSR sobre horas extras' },
  FERIAS: { codigo: 'FERIAS', descricao: 'Férias' },
  TERCO_FERIAS: {
    codigo: 'TERCO_FER',
    descricao: 'Terço constitucional de férias',
  },
  ABONO_FERIAS: { codigo: 'ABONO_FER', descricao: 'Abono de férias' },
  SALARIO_FAMILIA: { codigo: 'SAL_FAMIL', descricao: 'Salário-família' },
  AFASTAMENTO_EMPRESA: {
    codigo: 'AFAST_EMP',
    descricao: 'Afastamento pago pela empresa',
  },
  SALARIO_MATERNIDADE: {
    codigo: 'SAL_MATERN',
    descricao: 'Salário-maternidade',
  },
  INDENIZADO: { codigo: 'INDENIZADO', descricao: 'Indenizado' },
  INSS: { codigo: 'INSS', descricao: 'INSS' },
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
  return `${centavos < 0 ? '-' : ''}R$ ${texto}`;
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
): PassoCompetencia[] {
  const i = ESTADOS_COMPETENCIA.indexOf(estado);
  const situacao = (concluidaEm: number, atualEm: number): SituacaoPasso => {
    if (i >= concluidaEm) return 'feito';
    if (i === atualEm) return 'agora';
    return 'bloqueado';
  };
  return [
    { numero: '01', titulo: 'Consolidar', situacao: situacao(1, 0) },
    { numero: '02', titulo: 'Conferir', situacao: situacao(2, 1) },
    { numero: '03', titulo: 'Calcular', situacao: situacao(2, 1) },
    { numero: '04', titulo: 'Fechar', situacao: situacao(3, 2) },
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
