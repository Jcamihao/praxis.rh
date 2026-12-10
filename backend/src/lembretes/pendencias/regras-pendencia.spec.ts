import {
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
    expect(r).toEqual({ criar: [], resolver: [] });
  });

  it('SUGERIDA cuja chave sumiu da coleta vira resolver', () => {
    const r = sincronizar(
      [],
      [{ id: 'p1', chave: 'DOC:1:2027-02-01', estado: 'SUGERIDA' }],
    );
    expect(r).toEqual({ criar: [], resolver: ['p1'] });
  });

  it('ACEITA, DISPENSADA e RESOLVIDA nunca sao resolvidas nem recriadas', () => {
    const existentes: { id: string; chave: string; estado: EstadoPendencia }[] =
      [
        { id: 'a', chave: 'K-A', estado: 'ACEITA' },
        { id: 'd', chave: 'K-D', estado: 'DISPENSADA' },
        { id: 'r', chave: 'K-R', estado: 'RESOLVIDA' },
      ];
    const r = sincronizar([cand('K-A'), cand('K-D'), cand('K-R')], existentes);
    expect(r).toEqual({ criar: [], resolver: [] });
    const semCandidatos = sincronizar([], existentes);
    expect(semCandidatos).toEqual({ criar: [], resolver: [] });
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
    expect(r).toEqual({ criar: [], resolver: ['p2'] });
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
