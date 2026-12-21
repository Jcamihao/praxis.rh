import {
  classificarVinculo,
  conflitoDeSobreposicao,
  type PeriodoColetivo,
  type VinculoParaColetiva,
} from './regras-coletivas';

// Regra pura da aplicacao: quem recebe a ausencia coletiva, quem tem conflito e quem fica de fora.
// Vinculo ja aplicado (jaAplicados) conta como criado e nao volta a ser checado contra a propria ausencia.
// Quem nao recebeu a ausencia (conflito, bloqueio do DP ou campanha ja aplicada sem ele) vai em comConflito:
// integrais + proporcionais + comConflito + inelegiveis = vinculos da empresa que chegaram ao plano.

export type VinculoParaPlano = VinculoParaColetiva & {
  id: string;
  empresaClienteId: string;
};

export type ContagensColetiva = {
  integrais: number;
  proporcionais: number;
  inelegiveis: number;
  comConflito: number;
};

export type VinculoACriar = {
  vinculoId: string;
  classificacao: 'INTEGRAL' | 'PROPORCIONAL';
};

export type PlanoColetiva = {
  aCriar: VinculoACriar[];
  vinculoIdsComConflito: string[];
  contagens: ContagensColetiva;
};

export function planejarColetiva(
  campanha: PeriodoColetivo & { empresaClienteId: string },
  vinculos: VinculoParaPlano[],
  ocupacoes: ReadonlyMap<string, PeriodoColetivo[]>,
  jaAplicados: ReadonlySet<string>,
  criarAusencias: boolean,
  bloqueados: ReadonlySet<string> = new Set(),
): PlanoColetiva {
  const plano: PlanoColetiva = {
    aCriar: [],
    vinculoIdsComConflito: [],
    contagens: {
      integrais: 0,
      proporcionais: 0,
      inelegiveis: 0,
      comConflito: 0,
    },
  };
  for (const vinculo of vinculos) {
    if (vinculo.empresaClienteId !== campanha.empresaClienteId) continue;
    const classificacao = classificarVinculo(vinculo, campanha);
    if (classificacao === 'INELEGIVEL') {
      plano.contagens.inelegiveis += 1;
      continue;
    }
    const jaAplicado = jaAplicados.has(vinculo.id);
    if (
      !jaAplicado &&
      (!criarAusencias ||
        bloqueados.has(vinculo.id) ||
        conflitoDeSobreposicao(campanha, ocupacoes.get(vinculo.id) ?? []))
    ) {
      plano.contagens.comConflito += 1;
      plano.vinculoIdsComConflito.push(vinculo.id);
      continue;
    }
    if (classificacao === 'INTEGRAL') {
      plano.contagens.integrais += 1;
    } else {
      plano.contagens.proporcionais += 1;
    }
    if (!jaAplicado)
      plano.aCriar.push({ vinculoId: vinculo.id, classificacao });
  }
  return plano;
}
