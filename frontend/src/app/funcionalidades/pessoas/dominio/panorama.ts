import { isoParaBr } from '../../../compartilhado/data-br';
import type { VinculoPessoa } from './cadastro';

/** GET /pessoas/:id/panorama, bloco do vínculo. Null = módulo desligado ou bloco que não se aplica. */
export type BlocoPonto = {
  saldoBancoMin: number;
  qtdPendencias: number;
};

export type BlocoFerias = {
  saldoDias: number;
  emFerias: boolean;
  pedidosPendentes: number;
};

export type AfastamentoAberto = {
  id: string;
  especie: string;
  inicio: string;
  fim: string | null;
  alertaCat: boolean;
};

export type BlocoAfastamentos = {
  abertos: AfastamentoAberto[];
  ilegiveis: number;
};

export type PanoramaVinculo = {
  vinculoId: string;
  empresaClienteId: string;
  ponto: BlocoPonto | null;
  ferias: BlocoFerias | null;
  afastamentos: BlocoAfastamentos | null;
};

export type Panorama = {
  /** AAAA-MM-DD, hoje em São Paulo. */
  data: string;
  porVinculo: PanoramaVinculo[];
};

export type BlocoPanorama = 'ponto' | 'ferias' | 'afastamentos';

/** Só os blocos que vieram (não nulos), na ordem do design. */
export function blocosVisiveis(vinculo: PanoramaVinculo): BlocoPanorama[] {
  const blocos: BlocoPanorama[] = [];
  if (vinculo.ponto) blocos.push('ponto');
  if (vinculo.ferias) blocos.push('ferias');
  if (vinculo.afastamentos) blocos.push('afastamentos');
  return blocos;
}

/** Saldo do banco em H:MM com sinal: +6:00, 0:00, -1:30. */
export function formatarSaldoBanco(minutos: number): string {
  const sinal = minutos > 0 ? '+' : minutos < 0 ? '-' : '';
  const absoluto = Math.abs(minutos);
  const horas = Math.floor(absoluto / 60);
  const resto = String(absoluto % 60).padStart(2, '0');
  return `${sinal}${horas}:${resto}`;
}

/** Início mais antigo entre os afastamentos abertos, em dd/mm/aaaa. Sem aberto = null. */
export function desdeDosAbertos(abertos: AfastamentoAberto[]): string | null {
  if (abertos.length === 0) return null;
  const inicio = abertos
    .map((a) => a.inicio)
    .reduce((menor, data) => (data < menor ? data : menor));
  return isoParaBr(inicio);
}

export type CartaoPanorama = {
  vinculoId: string;
  empresa: string;
  /** "Cargo · desde dd/mm/aaaa". */
  funcao: string;
  ponto: { saldo: string; pendencias: number } | null;
  ferias: { emFerias: string; saldo: string; pedidos: number } | null;
  afastamentos: { abertos: number; desde: string | null } | null;
};

/** Um cartão por vínculo do panorama, com os valores já em texto. Vínculo sem dado no detalhe = sem cartão. */
export function montarCartoes(
  detalhe: { vinculos: VinculoPessoa[]; panorama: Panorama },
  nomeEmpresa: (empresaClienteId: string) => string,
): CartaoPanorama[] {
  const vinculos = new Map(detalhe.vinculos.map((v) => [v.id, v]));
  return detalhe.panorama.porVinculo.flatMap((p) => {
    const vinculo = vinculos.get(p.vinculoId);
    if (!vinculo) return [];
    return [
      {
        vinculoId: p.vinculoId,
        empresa: nomeEmpresa(p.empresaClienteId),
        funcao: `${vinculo.cargo} · desde ${isoParaBr(vinculo.dataAdmissao)}`,
        ponto: p.ponto
          ? {
              saldo: formatarSaldoBanco(p.ponto.saldoBancoMin),
              pendencias: p.ponto.qtdPendencias,
            }
          : null,
        ferias: p.ferias
          ? {
              emFerias: p.ferias.emFerias ? 'Sim' : 'Não',
              saldo: `${p.ferias.saldoDias} dias`,
              pedidos: p.ferias.pedidosPendentes,
            }
          : null,
        afastamentos: p.afastamentos
          ? {
              abertos: p.afastamentos.abertos.length,
              desde: desdeDosAbertos(p.afastamentos.abertos),
            }
          : null,
      },
    ];
  });
}
