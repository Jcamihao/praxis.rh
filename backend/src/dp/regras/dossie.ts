import { escreverCsv } from '../../exportacao/csv-escrita';

// Dossie de referencia do desligamento (DP fase 4, bloco H): CSV so com ids, datas, tipos e
// status. Nunca conteudo: especie de afastamento, resultado de ASO, observacao e dinheiro ficam
// fora dos tipos de entrada, entao nao chegam ao arquivo. Cada secao tem teto de linhas.
export const DOSSIE_LINHAS_POR_SECAO = 500;
const CABECALHO = ['secao', 'data', 'titulo', 'detalhe'];

export type LinhaDossie = {
  secao: string;
  data: string;
  titulo: string;
  detalhe: string;
};

export type DadosDossie = {
  fato: {
    dataAdmissao: string;
    cargo: string;
    empresa: string;
    dataDesligamento: string;
    motivo: string | null;
    aviso: { tipo: string; inicio: string; fim: string } | null;
  };
  documentos: { tipo: string; status: string; validade: string | null }[];
  asos: { tipo: string; realizadaEm: string; corrigindoId: string | null }[];
  afastamentos: { inicio: string; fim: string | null }[];
  ausencias: { tipo: string; inicio: string; fim: string; situacao: string }[];
  checklists: {
    evento: string;
    passos: { titulo: string; alvoEm: string | null; feito: boolean }[];
  }[];
  consolidacoes: {
    id: string;
    competencia: string;
    corrigidoEm: string | null;
  }[];
};

function linha(
  secao: string,
  data: string,
  titulo: string,
  detalhe: string,
): LinhaDossie {
  return { secao, data, titulo, detalhe };
}

export function linhasDaSecao(
  secao: string,
  linhas: readonly LinhaDossie[],
): LinhaDossie[] {
  if (linhas.length <= DOSSIE_LINHAS_POR_SECAO) return [...linhas];
  return [
    ...linhas.slice(0, DOSSIE_LINHAS_POR_SECAO),
    linha(
      secao,
      '',
      'TRUNCADO',
      `mais de ${DOSSIE_LINHAS_POR_SECAO} linhas nesta secao`,
    ),
  ];
}

export function linhasDoDossie(dados: DadosDossie): LinhaDossie[] {
  return [
    ...linhasDaSecao('FATO', linhasDoFato(dados.fato)),
    ...linhasDaSecao(
      'DOCUMENTOS',
      dados.documentos.map((d) =>
        linha('DOCUMENTOS', d.validade ?? '', d.tipo, d.status),
      ),
    ),
    ...linhasDaSecao(
      'ASOS',
      dados.asos.map((a) =>
        linha(
          'ASOS',
          a.realizadaEm,
          a.tipo,
          a.corrigindoId ? `correcao de ${a.corrigindoId}` : '',
        ),
      ),
    ),
    ...linhasDaSecao(
      'AFASTAMENTOS',
      dados.afastamentos.map((a) =>
        linha(
          'AFASTAMENTOS',
          a.inicio,
          'afastamento',
          a.fim === null ? 'aberto' : 'encerrado',
        ),
      ),
    ),
    ...linhasDaSecao(
      'AUSENCIAS',
      dados.ausencias.map((a) =>
        linha('AUSENCIAS', a.inicio, a.tipo, `fim ${a.fim} (${a.situacao})`),
      ),
    ),
    ...linhasDaSecao('CHECKLISTS', linhasDosChecklists(dados.checklists)),
    ...linhasDaSecao(
      'PONTO',
      dados.consolidacoes.map((c) =>
        linha(
          'PONTO',
          c.competencia,
          `consolidacao ${c.id}`,
          c.corrigidoEm ? `corrigida em ${c.corrigidoEm}` : '',
        ),
      ),
    ),
  ];
}

function linhasDoFato(fato: DadosDossie['fato']): LinhaDossie[] {
  const linhas = [
    linha('FATO', fato.dataAdmissao, 'admissao', fato.cargo),
    linha('FATO', fato.dataDesligamento, 'desligamento', fato.empresa),
    linha('FATO', '', 'motivo', fato.motivo ?? 'sem motivo'),
  ];
  if (fato.aviso) {
    linhas.push(
      linha(
        'FATO',
        fato.aviso.inicio,
        `aviso ${fato.aviso.tipo}`,
        `fim ${fato.aviso.fim}`,
      ),
    );
  }
  return linhas;
}

function linhasDosChecklists(
  checklists: DadosDossie['checklists'],
): LinhaDossie[] {
  return checklists.flatMap((c) =>
    c.passos.map((p) =>
      linha(
        'CHECKLISTS',
        p.alvoEm ?? '',
        `${c.evento}: ${p.titulo}`,
        p.feito ? 'feito' : 'nao feito',
      ),
    ),
  );
}

export function gerarCsvDossie(linhas: readonly LinhaDossie[]): string {
  return escreverCsv(
    CABECALHO,
    linhas.map((l) => [l.secao, l.data, l.titulo, l.detalhe]),
  );
}
