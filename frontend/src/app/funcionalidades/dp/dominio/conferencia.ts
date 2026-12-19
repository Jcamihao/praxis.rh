/** Conferência antes do fechamento: scorecard do mês, situação de cada item e histórico de indicadores. */
export type SeveridadeChecagem = 'AVISO' | 'BLOQUEIO';

export type Checagem = {
  codigo: string;
  severidade: SeveridadeChecagem;
  objetoId: string;
  descricao: string;
};

export type ResumoConferencia = {
  total: number;
  bloqueios: number;
  avisos: number;
};

/** GET dp/conferencia/:empresa/:competencia. Campos extras do backend (hoje, etc.) são ignorados aqui. */
export type Conferencia = {
  empresaClienteId: string;
  competencia: string;
  resumo: ResumoConferencia;
  checagens: Checagem[];
};

export type ItemIndicador = {
  codigo: string;
  severidade: SeveridadeChecagem;
  qtd: number;
};

/** Retrato gravado pelo escritório. Campos de quem registrou servem só para comparar gravações. */
export type IndicadorMes = {
  competencia: string;
  fechadaNoPrazo: boolean;
  reprocessadas: number;
  eventosForaPrazo: number;
  pendenciasAbertas: number;
  bloqueios: number;
  avisos: number;
  itens: ItemIndicador[];
  registradoPorId: string;
  registradoEm: string;
};

export type SerieIndicadores = {
  empresaClienteId: string;
  itens: IndicadorMes[];
};

export type SituacaoItem = 'OK' | 'AVISO' | 'BLOQUEIO';

export type ItemScorecard = {
  codigo: string;
  rotulo: string;
  situacao: SituacaoItem;
  qtd: number;
};

/** Desfecho de uma gravação com resultado desconhecido, depois de reler a lista. */
export type DesfechoRegistro = 'SALVOU' | 'NAO_SALVOU' | 'INCERTO';

const ITENS_DO_SCORECARD: readonly { codigo: string; rotulo: string }[] = [
  { codigo: 'SEM_ASO_VALIDO', rotulo: 'Sem ASO válido' },
  { codigo: 'DOCUMENTO_VENCENDO', rotulo: 'Documento vencendo' },
  { codigo: 'AFASTADO_SEM_FIM', rotulo: 'Afastamento sem data de fim' },
  { codigo: 'AFASTADO_PRAZO_VENCIDO', rotulo: 'Afastamento além do prazo' },
  {
    codigo: 'DESLIGAMENTO_PAGAMENTO_PROXIMO',
    rotulo: 'Rescisão vence em menos de uma semana',
  },
  {
    codigo: 'DESLIGAMENTO_PAGAMENTO_ATRASADO',
    rotulo: 'Rescisão com pagamento atrasado',
  },
  { codigo: 'SEM_MESTRE_FOLHA', rotulo: 'Sem mestre de folha' },
  { codigo: 'SEM_CONVENCAO', rotulo: 'Sem convenção' },
  { codigo: 'CHECKLIST_VENCIDO', rotulo: 'Checklist com passo vencido' },
  { codigo: 'PONTO_NAO_CONSOLIDADO', rotulo: 'Ponto não consolidado' },
];

const ROTULO_DE_CODIGO_DESCONHECIDO = 'Outra pendência';

/** Uma linha por item do scorecard, na ordem fixa; código novo do backend entra no fim. */
export function scorecard(checagens: readonly Checagem[]): ItemScorecard[] {
  const conhecidos = ITENS_DO_SCORECARD.map(({ codigo, rotulo }) =>
    montarItem(codigo, rotulo, checagens),
  );
  const conhecidosSet = new Set(ITENS_DO_SCORECARD.map((i) => i.codigo));
  const desconhecidos = [...new Set(checagens.map((c) => c.codigo))]
    .filter((codigo) => !conhecidosSet.has(codigo))
    .map((codigo) =>
      montarItem(codigo, ROTULO_DE_CODIGO_DESCONHECIDO, checagens),
    );
  return [...conhecidos, ...desconhecidos];
}

/** Itens que bloqueiam o fechamento, com a quantidade de cada um. */
export function bloqueantes(itens: readonly ItemScorecard[]): ItemScorecard[] {
  return itens.filter((item) => item.situacao === 'BLOQUEIO');
}

export function indicadorDaCompetencia(
  itens: readonly IndicadorMes[],
  competencia: string,
): IndicadorMes | null {
  return itens.find((item) => item.competencia === competencia) ?? null;
}

/**
 * Compara a lista antes e depois de uma gravação com resultado desconhecido.
 * Sem linha antes e com linha depois: salvou. Igual ao que havia antes: não dá para afirmar.
 */
export function desfechoDoRegistro(
  antes: IndicadorMes | null,
  depois: IndicadorMes | null,
): DesfechoRegistro {
  if (depois === null) return antes === null ? 'NAO_SALVOU' : 'INCERTO';
  if (antes === null) return 'SALVOU';
  return assinaturaDoIndicador(antes) === assinaturaDoIndicador(depois)
    ? 'INCERTO'
    : 'SALVOU';
}

/** AAAA-MM para MM/AAAA. */
export function rotuloCompetencia(competencia: string): string {
  return `${competencia.slice(5, 7)}/${competencia.slice(0, 4)}`;
}

const FORMATO_INSTANTE = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

/** Instante ISO para dd/mm/aaaa hh:mm no horário de São Paulo; vazio se não for data. */
export function formatarRegistradoEm(iso: string): string {
  const instante = new Date(iso);
  return Number.isNaN(instante.getTime())
    ? ''
    : FORMATO_INSTANTE.format(instante);
}

function montarItem(
  codigo: string,
  rotulo: string,
  checagens: readonly Checagem[],
): ItemScorecard {
  const doCodigo = checagens.filter((c) => c.codigo === codigo);
  const situacao: SituacaoItem = doCodigo.some(
    (c) => c.severidade === 'BLOQUEIO',
  )
    ? 'BLOQUEIO'
    : doCodigo.length > 0
      ? 'AVISO'
      : 'OK';
  return { codigo, rotulo, situacao, qtd: doCodigo.length };
}

function assinaturaDoIndicador(indicador: IndicadorMes): string {
  return JSON.stringify([
    indicador.registradoPorId,
    indicador.registradoEm,
    indicador.fechadaNoPrazo,
    indicador.reprocessadas,
    indicador.eventosForaPrazo,
    indicador.pendenciasAbertas,
    indicador.bloqueios,
    indicador.avisos,
    indicador.itens,
  ]);
}
