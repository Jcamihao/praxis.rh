import { isoParaBr } from '../../../compartilhado/data-br';
import type { CustoInicio, EmpresaFolhaInicio } from './inicio';
import type {
  FormaPilulaDp,
  TomPilulaDp,
} from '../../../compartilhado/pilula-status/pilula-status';
import {
  ESTADOS_COMPETENCIA,
  NOMES_MESES,
  rotuloEstado,
  type EstadoCompetencia,
} from '../../folha/dominio/folha';

export type MarcaEstadoFolha = {
  rotulo: string;
  tom: TomPilulaDp;
  forma: FormaPilulaDp;
};

// Cores e formas das "Folha states" do brandbook. Rótulo vem do mapeamento de folha.
const MARCA_POR_ESTADO: Record<
  EstadoCompetencia,
  Pick<MarcaEstadoFolha, 'tom' | 'forma'>
> = {
  ABERTA: { tom: 'amarelo', forma: 'cheio' },
  CONSOLIDADA: { tom: 'azul', forma: 'cheio' },
  CALCULADA: { tom: 'oliva', forma: 'cheio' },
  FECHADA: { tom: 'periwinkle', forma: 'quadrado' },
};

function ehEstadoCompetencia(estado: string): estado is EstadoCompetencia {
  return (ESTADOS_COMPETENCIA as readonly string[]).includes(estado);
}

/** Rótulo, tom e forma da pílula de estado. Estado desconhecido ou sem competência: null (sem pílula). */
export function mapearEstadoFolha(estado: string): MarcaEstadoFolha | null {
  if (!ehEstadoCompetencia(estado)) return null;
  return { rotulo: rotuloEstado(estado), ...MARCA_POR_ESTADO[estado] };
}

export function semCompetencia(estado: string): boolean {
  return estado === 'SEM_COMPETENCIA';
}

/** "Novembro/2026". Mês fora de 1 a 12: texto vazio. */
export function formatarCompetencia(ano: number, mes: number): string {
  const nome = NOMES_MESES[mes - 1] as string | undefined;
  return nome ? `${nome}/${ano}` : '';
}

/** Dia e mês de uma data ISO AAAA-MM-DD, como "07/12". */
export function prazoCurto(iso: string): string {
  return isoParaBr(iso).slice(0, 5);
}

export type LinhaFolhaInicio = {
  chave: string;
  nome: string;
  competencia: string;
  semCompetencia: boolean;
  /** Pílula de estado; null quando não há competência ou o estado é desconhecido. */
  marca: MarcaEstadoFolha | null;
  /** Texto da pílula "Atrasada"; null quando não está atrasada ou não há competência. */
  atrasada: string | null;
};

/** Uma linha por empresa, com o texto da competência, a pílula de estado e a de atraso. */
export function montarLinhasFolha(
  empresas: readonly EmpresaFolhaInicio[],
): LinhaFolhaInicio[] {
  return empresas.map((empresa) => {
    const semComp = semCompetencia(empresa.estado);
    return {
      chave: empresa.empresaClienteId,
      nome: empresa.nome,
      competencia: semComp
        ? 'Nenhuma competência criada'
        : formatarCompetencia(empresa.ano, empresa.mes),
      semCompetencia: semComp,
      marca: mapearEstadoFolha(empresa.estado),
      atrasada:
        !semComp && empresa.atrasada
          ? `Atrasada · prazo era ${prazoCurto(empresa.prazo)}`
          : null,
    };
  });
}

export type VisaoCusto = {
  competencia: string;
  /** N em "N de M empresas". */
  empresasComFolha: number;
  /** M em "N de M empresas". */
  empresasNaCompetencia: number;
  valor: string;
  indicadores: { rotulo: string; valor: string }[];
  /** Nota "Sem dados para calcular." quando nenhum indicador em porcentagem tem dado. */
  notaSemDados: string;
  parcial: boolean;
  avisoParcial: string;
};

/** Visão do cartão de custo: textos já formatados e a faixa de estado parcial (N menor que M). */
export function montarVisaoCusto(custo: CustoInicio): VisaoCusto {
  const { empresasComFolha: n, empresasNaCompetencia: m } = custo;
  const parcial = n < m;
  const semDados =
    custo.absenteismoBps === null && custo.rotatividade12mBps === null;
  return {
    competencia: formatarCompetencia(
      custo.competencia.ano,
      custo.competencia.mes,
    ),
    empresasComFolha: n,
    empresasNaCompetencia: m,
    valor: formatarCentavos(custo.heCentavos),
    indicadores: [
      { rotulo: 'Absenteísmo', valor: formatarBps(custo.absenteismoBps) },
      {
        rotulo: 'Rotatividade em 12 meses',
        valor: formatarBps(custo.rotatividade12mBps),
      },
    ],
    notaSemDados: semDados ? 'Sem dados para calcular.' : '',
    parcial,
    avisoParcial: parcial
      ? `Parcial: só ${n} de ${m} empresas fecharam este mês.`
      : '',
  };
}

const FORMATO_PERCENTUAL = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Pontos-base para porcentagem com vírgula e 2 casas: 235 vira "2,35%". Null vira "—". */
export function formatarBps(bps: number | null): string {
  if (bps === null) return '—';
  return `${FORMATO_PERCENTUAL.format(bps / 100)}%`;
}

const FORMATO_REAL = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

/** Centavos para reais: 481237 vira "R$ 4.812,37" (espaço comum, não o espaço fino do Intl). Null vira "—". */
export function formatarCentavos(centavos: number | null): string {
  if (centavos === null) return '—';
  return FORMATO_REAL.format(centavos / 100).replace(/\u00A0/g, ' ');
}
