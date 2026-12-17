import {
  competenciaValida,
  diaDeReferenciaDaCompetencia,
  transicaoDeEstado,
  type Carimbos,
} from './calendario';

const SEM = (estado: Carimbos['estado']): Carimbos => ({
  estado,
  conferidoEm: null,
  conferidoPorId: null,
  transmitidoEm: null,
  transmitidoPorId: null,
});
const CONFERIDA = (estado: Carimbos['estado'] = 'CONFERIDO'): Carimbos => ({
  estado,
  conferidoEm: '2026-12-01T10:00:00.000Z',
  conferidoPorId: 'u-conferiu',
  transmitidoEm: null,
  transmitidoPorId: null,
});
const TRANSMITIDA: Carimbos = {
  estado: 'TRANSMITIDO',
  conferidoEm: '2026-12-01T10:00:00.000Z',
  conferidoPorId: 'u-conferiu',
  transmitidoEm: '2026-12-02T10:00:00.000Z',
  transmitidoPorId: 'u-transmitiu',
};

const AGORA = '2026-12-15T12:00:00.000Z';

describe('competencia', () => {
  it('aceita o formato AAAA-MM e so', () => {
    expect(competenciaValida('2026-12')).toBe(true);
    expect(competenciaValida('2027-01')).toBe(true);
    expect(competenciaValida('2026-00')).toBe(false);
    expect(competenciaValida('2026-13')).toBe(false);
    expect(competenciaValida('2026-1')).toBe(false);
    expect(competenciaValida('2026/12')).toBe(false);
    expect(competenciaValida('2026-12-01')).toBe(false);
  });

  it('a referencia cai no meio do mes do vencimento', () => {
    expect(diaDeReferenciaDaCompetencia('2026-12')).toBe('2026-12-15');
  });
});

describe('transicao de estado', () => {
  it('mesmo estado e idempotente (mesmo)', () => {
    for (const estado of ['A_FAZER', 'CONFERIDO', 'TRANSMITIDO'] as const) {
      const linha = estado === 'A_FAZER' ? SEM(estado) : CONFERIDA(estado);
      expect(transicaoDeEstado(linha, estado, 'ADMIN', 'u', AGORA).tipo).toBe(
        'mesmo',
      );
    }
  });

  it('A_FAZER -> CONFERIDO poe o carimbo de conferencia', () => {
    const r = transicaoDeEstado(
      SEM('A_FAZER'),
      'CONFERIDO',
      'ANALISTA',
      'u2',
      AGORA,
    );
    expect(r).toEqual({
      tipo: 'valida',
      dados: {
        estado: 'CONFERIDO',
        conferidoEm: AGORA,
        conferidoPorId: 'u2',
        transmitidoEm: null,
        transmitidoPorId: null,
      },
    });
  });

  it('CONFERIDO -> A_FAZER limpa os carimbos (para qualquer papel)', () => {
    for (const papel of ['ADMIN', 'ANALISTA'] as const) {
      const r = transicaoDeEstado(CONFERIDA(), 'A_FAZER', papel, 'u', AGORA);
      expect(r.tipo).toBe('valida');
      if (r.tipo === 'valida') expect(r.dados).toEqual(SEM('A_FAZER'));
    }
  });

  it('CONFERIDO -> TRANSMITIDO conserva a conferencia e poe a transcricao', () => {
    const r = transicaoDeEstado(
      CONFERIDA(),
      'TRANSMITIDO',
      'ANALISTA',
      'u9',
      AGORA,
    );
    expect(r).toEqual({
      tipo: 'valida',
      dados: {
        estado: 'TRANSMITIDO',
        conferidoEm: '2026-12-01T10:00:00.000Z',
        conferidoPorId: 'u-conferiu',
        transmitidoEm: AGORA,
        transmitidoPorId: 'u9',
      },
    });
  });

  it('nao se pula a conferencia: A_FAZER -> TRANSMITIDO e proibida', () => {
    for (const papel of ['ADMIN', 'ANALISTA'] as const) {
      expect(
        transicaoDeEstado(SEM('A_FAZER'), 'TRANSMITIDO', papel, 'u', AGORA)
          .tipo,
      ).toBe('proibida');
    }
  });

  it('TRANSMITIDO volta a CONFERIDO so para o ADMIN', () => {
    const analista = transicaoDeEstado(
      TRANSMITIDA,
      'CONFERIDO',
      'ANALISTA',
      'u',
      AGORA,
    );
    expect(analista.tipo).toBe('proibida');
    const admin = transicaoDeEstado(
      TRANSMITIDA,
      'CONFERIDO',
      'ADMIN',
      'u',
      AGORA,
    );
    expect(admin.tipo).toBe('valida');
    if (admin.tipo === 'valida') {
      expect(admin.dados).toEqual({
        estado: 'CONFERIDO',
        conferidoEm: '2026-12-01T10:00:00.000Z',
        conferidoPorId: 'u-conferiu',
        transmitidoEm: null,
        transmitidoPorId: null,
      });
    }
  });

  it('TRANSMITIDO nao vai direto a A_FAZER (nem o ADMIN)', () => {
    for (const papel of ['ADMIN', 'ANALISTA'] as const) {
      expect(
        transicaoDeEstado(TRANSMITIDA, 'A_FAZER', papel, 'u', AGORA).tipo,
      ).toBe('proibida');
    }
  });
});
