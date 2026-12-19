import {
  DOSSIE_LINHAS_POR_SECAO,
  gerarCsvDossie,
  linhasDaSecao,
  linhasDoDossie,
  type DadosDossie,
  type LinhaDossie,
} from './dossie';

const BOM = String.fromCharCode(0xfeff);

const linhaQualquer = (i: number): LinhaDossie => ({
  secao: 'ASOS',
  data: '2026-01-01',
  titulo: `asos ${i}`,
  detalhe: '',
});

const DADOS_VAZIOS: DadosDossie = {
  fato: {
    dataAdmissao: '2024-02-01',
    cargo: 'Operador',
    empresa: 'Empresa X',
    dataDesligamento: '2026-12-01',
    motivo: null,
    aviso: null,
  },
  documentos: [],
  asos: [],
  afastamentos: [],
  ausencias: [],
  checklists: [],
  consolidacoes: [],
};

describe('linhasDaSecao', () => {
  it('mantem a secao inteira ate o teto', () => {
    const linhas = Array.from({ length: DOSSIE_LINHAS_POR_SECAO }, (_, i) =>
      linhaQualquer(i),
    );
    const saida = linhasDaSecao('ASOS', linhas);
    expect(saida).toHaveLength(DOSSIE_LINHAS_POR_SECAO);
    expect(saida.some((l) => l.titulo === 'TRUNCADO')).toBe(false);
  });

  it('acima do teto corta e acrescenta a linha TRUNCADO da secao', () => {
    const linhas = Array.from({ length: 503 }, (_, i) => linhaQualquer(i));
    const saida = linhasDaSecao('ASOS', linhas);
    expect(saida).toHaveLength(DOSSIE_LINHAS_POR_SECAO + 1);
    expect(saida[DOSSIE_LINHAS_POR_SECAO]).toEqual({
      secao: 'ASOS',
      data: '',
      titulo: 'TRUNCADO',
      detalhe: 'mais de 500 linhas nesta secao',
    });
  });
});

describe('gerarCsvDossie', () => {
  it('emite BOM, cabecalho fixo e escapa virgula no detalhe', () => {
    const csv = gerarCsvDossie([
      { secao: 'FATO', data: '2026-12-01', titulo: 'motivo', detalhe: 'a, b' },
    ]);
    expect(csv).toBe(
      BOM + 'secao,data,titulo,detalhe\r\nFATO,2026-12-01,motivo,"a, b"\r\n',
    );
  });
});

describe('linhasDoDossie', () => {
  it('sem nada alem do fato, so a secao FATO aparece', () => {
    const secoes = [
      ...new Set(linhasDoDossie(DADOS_VAZIOS).map((l) => l.secao)),
    ];
    expect(secoes).toEqual(['FATO']);
  });

  it('monta as secoes na ordem fixa do dossie', () => {
    const completo = linhasDoDossie({
      ...DADOS_VAZIOS,
      documentos: [{ tipo: 'RG', status: 'APROVADO', validade: null }],
      asos: [
        { tipo: 'DEMISSIONAL', realizadaEm: '2026-11-30', corrigindoId: null },
      ],
      afastamentos: [{ inicio: '2026-06-01', fim: null }],
      ausencias: [
        {
          tipo: 'FERIAS',
          inicio: '2026-07-01',
          fim: '2026-07-30',
          situacao: 'REGISTRADA',
        },
      ],
      checklists: [
        {
          evento: 'DESLIGAMENTO',
          passos: [{ titulo: 'TRCT', alvoEm: '2026-12-10', feito: false }],
        },
      ],
      consolidacoes: [{ id: 'c1', competencia: '2026-11', corrigidoEm: null }],
    });
    const ordem = [...new Set(completo.map((l) => l.secao))];
    expect(ordem).toEqual([
      'FATO',
      'DOCUMENTOS',
      'ASOS',
      'AFASTAMENTOS',
      'AUSENCIAS',
      'CHECKLISTS',
      'PONTO',
    ]);
  });

  it('ASO corrigenda aponta o original e afastamento so diz aberto ou encerrado', () => {
    const linhas = linhasDoDossie({
      ...DADOS_VAZIOS,
      asos: [
        {
          tipo: 'PERIODICO',
          realizadaEm: '2026-10-01',
          corrigindoId: 'aso-orig',
        },
      ],
      afastamentos: [{ inicio: '2026-06-01', fim: '2026-06-30' }],
    });
    expect(linhas).toContainEqual(
      expect.objectContaining({
        secao: 'ASOS',
        detalhe: 'correcao de aso-orig',
      }),
    );
    expect(linhas).toContainEqual(
      expect.objectContaining({ secao: 'AFASTAMENTOS', detalhe: 'encerrado' }),
    );
  });

  it('o CSV de um dossie cheio nao carrega conteudo: so ids, datas, tipos e status', () => {
    const csv = gerarCsvDossie(
      linhasDoDossie({
        ...DADOS_VAZIOS,
        fato: { ...DADOS_VAZIOS.fato, motivo: 'SEM_JUSTA_CAUSA' },
        documentos: [{ tipo: 'CTPS', status: 'APROVADO', validade: null }],
      }),
    );
    expect(csv).toContain('SEM_JUSTA_CAUSA');
    expect(csv).not.toMatch(/R\$|observacao|especie|resultado/i);
  });
});
