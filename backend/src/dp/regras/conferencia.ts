// Regras puras da conferencia antes do fechamento (DP fase 3, bloco G). O servico monta os
// insumos (ja filtrados por empresa e competencia); aqui so a severidade e a ordem. Regras
// numericas com base legal: pagamento da rescisao em 10 dias (CLT art. 477 par. 6o) e alerta
// a partir do setimo dia. "Feito sem conferencia nao conta" tambem vale aqui: BLOQUEIO
// interdita o fechamento administrativo na leitura, nunca no banco (o DP cobra, nao bloqueia).

export const SEVERIDADES_CHECAGEM = ['AVISO', 'BLOQUEIO'] as const;
export type SeveridadeChecagem = (typeof SEVERIDADES_CHECAGEM)[number];

export const CODIGOS_CHECAGEM = [
  'SEM_ASO_VALIDO',
  'DOCUMENTO_VENCENDO',
  'AFASTADO_SEM_FIM',
  'AFASTADO_PRAZO_VENCIDO',
  'DESLIGAMENTO_PAGAMENTO_PROXIMO',
  'DESLIGAMENTO_PAGAMENTO_ATRASADO',
  'SEM_MESTRE_FOLHA',
  'SEM_CONVENCAO',
  'CHECKLIST_VENCIDO',
  'PONTO_NAO_CONSOLIDADO',
] as const;
export type CodigoChecagem = (typeof CODIGOS_CHECAGEM)[number];

// CLT art. 477 par. 6o: verbas rescisorias em ate 10 dias do desligamento.
export const PRAZO_PAGAMENTO_RESCISAO_DIAS = 10;
// Alerta uma semana antes do vencimento.
export const ALERTA_RESCISAO_DIAS = 7;
// 30 dias cobrem o atrasado (que interessa) sem arrastar historia velha: janela do scorecard
// do G e da fonte DESLIGAMENTO_PRAZO do H (promovida do service na fase 4 -- fonte unica).
export const JANELA_DESLIGAMENTOS_DIAS = 30;

export type Checagem = {
  codigo: CodigoChecagem;
  severidade: SeveridadeChecagem;
  objetoId: string;
  descricao: string;
};

export type InsumosConferencia = {
  // Vinculos sem ASO valido (SEM_ASO, ASO_VENCIDO ou RETORNO_PENDENTE).
  semAso: readonly string[];
  documentosVencendo: readonly { documentoId: string; tipo: string }[];
  // Afastamento aberto na competencia; prazoVencido vem do motor de prazos (tabela 18).
  afastadosSemFim: readonly { afastamentoId: string; prazoVencido: boolean }[];
  // So com FOLHA: ativos sem mestre; ativos com mestre sem convencao (propria ou padrao).
  semMestre: readonly string[];
  semConvencao: readonly string[];
  // Checklists com passo vencido (alvo antes de hoje, cortado pelo fim da competencia,
  // jamais feito).
  checklistVencido: readonly { checklistId: string; templateCodigo: string }[];
  // So com FOLHA: ativos sem snapshot de consolidacao na competencia (com FOLHA mas sem
  // competencia aberta o servico manda lista vazia).
  semConsolidacao: readonly string[];
  // Desligamentos com data entre (hoje - 30) e hoje; diasDesde >= 0.
  desligamentos: readonly { vinculoId: string; diasDesde: number }[];
};

export function montarChecagens(i: InsumosConferencia): Checagem[] {
  const saida: Checagem[] = [];
  for (const vinculoId of i.semAso) {
    saida.push({
      codigo: 'SEM_ASO_VALIDO',
      severidade: 'AVISO',
      objetoId: vinculoId,
      descricao: 'vinculo sem ASO valido (saude ocupacional)',
    });
  }
  for (const doc of i.documentosVencendo) {
    saida.push({
      codigo: 'DOCUMENTO_VENCENDO',
      severidade: 'AVISO',
      objetoId: doc.documentoId,
      descricao: `documento ${doc.tipo} com validade vencendo`,
    });
  }
  for (const af of i.afastadosSemFim) {
    saida.push(
      af.prazoVencido
        ? {
            codigo: 'AFASTADO_PRAZO_VENCIDO',
            severidade: 'BLOQUEIO',
            objetoId: af.afastamentoId,
            descricao: 'afastamento aberto alem do prazo da tabela',
          }
        : {
            codigo: 'AFASTADO_SEM_FIM',
            severidade: 'AVISO',
            objetoId: af.afastamentoId,
            descricao: 'afastamento sem data de fim',
          },
    );
  }
  for (const d of i.desligamentos) {
    if (d.diasDesde >= PRAZO_PAGAMENTO_RESCISAO_DIAS) {
      saida.push({
        codigo: 'DESLIGAMENTO_PAGAMENTO_ATRASADO',
        severidade: 'BLOQUEIO',
        objetoId: d.vinculoId,
        descricao: 'pagamento da rescisao atrasado (CLT art. 477 par. 6o)',
      });
    } else if (d.diasDesde >= ALERTA_RESCISAO_DIAS) {
      saida.push({
        codigo: 'DESLIGAMENTO_PAGAMENTO_PROXIMO',
        severidade: 'AVISO',
        objetoId: d.vinculoId,
        descricao: 'pagamento da rescisao vence em menos de uma semana',
      });
    }
  }
  for (const vinculoId of i.semMestre) {
    saida.push({
      codigo: 'SEM_MESTRE_FOLHA',
      severidade: 'BLOQUEIO',
      objetoId: vinculoId,
      descricao: 'ativo sem mestre de folha',
    });
  }
  for (const vinculoId of i.semConvencao) {
    saida.push({
      codigo: 'SEM_CONVENCAO',
      severidade: 'AVISO',
      objetoId: vinculoId,
      descricao: 'mestre sem convencao (nem padrao da empresa)',
    });
  }
  for (const c of i.checklistVencido) {
    saida.push({
      codigo: 'CHECKLIST_VENCIDO',
      severidade: 'AVISO',
      objetoId: c.checklistId,
      descricao: `checklist ${c.templateCodigo} com passo vencido`,
    });
  }
  for (const vinculoId of i.semConsolidacao) {
    saida.push({
      codigo: 'PONTO_NAO_CONSOLIDADO',
      severidade: 'BLOQUEIO',
      objetoId: vinculoId,
      descricao: 'ponto do periodo nao consolidado no mestre',
    });
  }
  return saida.sort(
    (a, b) =>
      (a.severidade === 'BLOQUEIO' ? 0 : 1) -
        (b.severidade === 'BLOQUEIO' ? 0 : 1) ||
      a.codigo.localeCompare(b.codigo) ||
      a.objetoId.localeCompare(b.objetoId),
  );
}

export function resumirChecagens(checagens: readonly Checagem[]): {
  total: number;
  bloqueios: number;
  avisos: number;
} {
  const bloqueios = checagens.filter((c) => c.severidade === 'BLOQUEIO').length;
  return {
    total: checagens.length,
    bloqueios,
    avisos: checagens.length - bloqueios,
  };
}
