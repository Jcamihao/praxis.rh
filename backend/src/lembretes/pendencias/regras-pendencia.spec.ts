import {
  type PendenciaExistente,
  podeDecidir,
  sincronizar,
  tituloDaPendencia,
  TAMANHO_TITULO_PENDENCIA,
} from './regras-pendencia';
import type { CandidatoPendencia, EstadoPendencia } from './tipos';

const cand = (
  chave: string,
  titulo = 'Documento RG de Ana vence em 01/02/2027',
): CandidatoPendencia => ({
  chave,
  titulo,
  venceEm: '2027-02-01',
});

describe('tituloDaPendencia', () => {
  it('devolve o texto igual quando cabe em 120', () => {
    const exato = 'a'.repeat(TAMANHO_TITULO_PENDENCIA);
    expect(tituloDaPendencia(exato)).toBe(exato);
  });

  it('corta em 120 com reticencias quando passa', () => {
    const titulo = tituloDaPendencia('b'.repeat(121));
    expect(titulo).toHaveLength(TAMANHO_TITULO_PENDENCIA);
    expect(titulo).toBe('b'.repeat(117) + '...');
  });

  it('corte por ponto de codigo: emoji nao e partido ao meio', () => {
    const titulo = tituloDaPendencia('😀'.repeat(121));
    expect(titulo).toBe('😀'.repeat(117) + '...');
    expect(Array.from(titulo)).toHaveLength(TAMANHO_TITULO_PENDENCIA);
  });

  it('e determinista: a mesma entrada da a mesma saida', () => {
    const longo = 'Documento x '.repeat(30);
    expect(tituloDaPendencia(longo)).toBe(tituloDaPendencia(longo));
  });
});

describe('sincronizar', () => {
  it('chave nova vira criacao', () => {
    const r = sincronizar([cand('DOC:1:2027-02-01')], []);
    expect(r.criar.map((c) => c.chave)).toEqual(['DOC:1:2027-02-01']);
    expect(r.resolver).toEqual([]);
  });

  it('chave repetida em SUGERIDA nao cria de novo nem resolve', () => {
    const r = sincronizar(
      [cand('DOC:1:2027-02-01')],
      [{ id: 'p1', chave: 'DOC:1:2027-02-01', estado: 'SUGERIDA' }],
    );
    expect(r).toEqual({ criar: [], reabrir: [], resolver: [] });
  });

  it('SUGERIDA cuja chave sumiu da coleta vira resolver', () => {
    const r = sincronizar(
      [],
      [{ id: 'p1', chave: 'DOC:1:2027-02-01', estado: 'SUGERIDA' }],
    );
    expect(r).toEqual({ criar: [], reabrir: [], resolver: ['p1'] });
  });

  it('ACEITA e DISPENSADA nunca sao resolvidas nem recriadas; RESOLVIDA com chave de volta reabre', () => {
    const existentes: { id: string; chave: string; estado: EstadoPendencia }[] =
      [
        { id: 'a', chave: 'K-A', estado: 'ACEITA' },
        { id: 'd', chave: 'K-D', estado: 'DISPENSADA' },
        { id: 'r', chave: 'K-R', estado: 'RESOLVIDA' },
      ];
    const r = sincronizar([cand('K-A'), cand('K-D'), cand('K-R')], existentes);
    expect(r).toEqual({ criar: [], reabrir: ['r'], resolver: [] });
    const semCandidatos = sincronizar([], existentes);
    expect(semCandidatos).toEqual({ criar: [], reabrir: [], resolver: [] });
  });

  it('chave repetida na coleta cria uma vez so', () => {
    const r = sincronizar([cand('K-1'), cand('K-1')], []);
    expect(r.criar).toHaveLength(1);
  });

  it('criacoes saem ordenadas pela chave (ordem fixa evita deadlock entre escritas)', () => {
    const r = sincronizar([cand('K-2'), cand('K-1'), cand('K-3')], []);
    expect(r.criar.map((c) => c.chave)).toEqual(['K-1', 'K-2', 'K-3']);
  });

  it('nao resolve SUGERIDA de outra chave que continua na coleta', () => {
    const r = sincronizar(
      [cand('K-1')],
      [
        { id: 'p1', chave: 'K-1', estado: 'SUGERIDA' },
        { id: 'p2', chave: 'K-2', estado: 'SUGERIDA' },
      ],
    );
    expect(r).toEqual({ criar: [], reabrir: [], resolver: ['p2'] });
  });
});

describe('sincronizar com existentes filtradas (consulta do repositorio)', () => {
  const historico: { id: string; chave: string; estado: EstadoPendencia }[] = [
    { id: 'h1', chave: 'K-1', estado: 'DISPENSADA' },
    { id: 'h2', chave: 'K-2', estado: 'ACEITA' },
    { id: 'h3', chave: 'K-3', estado: 'RESOLVIDA' },
    { id: 's1', chave: 'K-4', estado: 'SUGERIDA' },
    { id: 's2', chave: 'K-5', estado: 'SUGERIDA' },
    { id: 'x1', chave: 'K-9', estado: 'ACEITA' },
  ];
  const coleta = [cand('K-1'), cand('K-2'), cand('K-4'), cand('K-6')];
  const filtradas = historico.filter(
    (e) => coleta.some((c) => c.chave === e.chave) || e.estado === 'SUGERIDA',
  );

  it('mesmo criar e mesmo resolver com o conjunto filtrado', () => {
    expect(sincronizar(coleta, filtradas)).toEqual(
      sincronizar(coleta, historico),
    );
    expect(sincronizar(coleta, filtradas)).toEqual({
      criar: [cand('K-6')],
      reabrir: [],
      resolver: ['s2'],
    });
  });
});

describe('sincronizar: reabrir', () => {
  it('RESOLVIDA cuja chave voltou na coleta volta a SUGERIDA (id em reabrir, sem criar)', () => {
    const r = sincronizar(
      [cand('K-1')],
      [{ id: 'r1', chave: 'K-1', estado: 'RESOLVIDA' }],
    );
    expect(r).toEqual({ criar: [], reabrir: ['r1'], resolver: [] });
  });

  it('ACEITA e DISPENSADA com a chave de volta continuam fixas (nada a fazer)', () => {
    const existentes: PendenciaExistente[] = [
      { id: 'a1', chave: 'K-1', estado: 'ACEITA' },
      { id: 'd1', chave: 'K-2', estado: 'DISPENSADA' },
    ];
    expect(sincronizar([cand('K-1'), cand('K-2')], existentes)).toEqual({
      criar: [],
      reabrir: [],
      resolver: [],
    });
  });

  it('RESOLVIDA sem a chave na coleta nao reabre', () => {
    const r = sincronizar(
      [],
      [{ id: 'r1', chave: 'K-1', estado: 'RESOLVIDA' }],
    );
    expect(r).toEqual({ criar: [], reabrir: [], resolver: [] });
  });

  it('validade A -> B -> A: a chave A volta e reabre a pendencia antiga', () => {
    const antiga = { id: 'A1', chave: 'DOC:1:A', estado: 'RESOLVIDA' as const };
    const r = sincronizar(
      [cand('DOC:1:A')],
      [antiga, { id: 'B1', chave: 'DOC:1:B', estado: 'SUGERIDA' }],
    );
    expect(r).toEqual({ criar: [], reabrir: ['A1'], resolver: ['B1'] });
  });
});

describe('podeDecidir', () => {
  it('so SUGERIDA pode ser aceita ou dispensada', () => {
    expect(podeDecidir('SUGERIDA')).toBe(true);
    expect(podeDecidir('ACEITA')).toBe(false);
    expect(podeDecidir('DISPENSADA')).toBe(false);
    expect(podeDecidir('RESOLVIDA')).toBe(false);
  });
});
