import { BadRequestException, ConflictException } from '@nestjs/common';
import {
  modoDoCalendario,
  motivoRecusaValido,
  SITUACOES_QUE_OCUPAM,
  validarAusencia,
  validarPedido,
} from './regras';

const AGORA = new Date('2026-06-01T15:00:00Z');
const VINCULO = { dataAdmissao: '2024-01-15', dataDesligamento: null };
const FERIAS_OCUPANDO = {
  id: 'outra',
  tipo: 'FERIAS' as const,
  inicio: '2025-03-01',
  fim: '2025-03-14',
};

describe('pedido: regras sem sobreposicao', () => {
  it('pedido sobre periodo ja ocupado passa (sobreposicao so vale na aprovacao)', () => {
    expect(() =>
      validarPedido(
        { tipo: 'ATESTADO', inicio: '2025-03-05', fim: '2025-03-06' },
        VINCULO,
        AGORA,
        [FERIAS_OCUPANDO],
      ),
    ).not.toThrow();
  });

  it('aprovacao (validarAusencia) do mesmo periodo: 409 por sobreposicao', () => {
    expect(() =>
      validarAusencia(
        { tipo: 'ATESTADO', inicio: '2025-03-05', fim: '2025-03-06' },
        VINCULO,
        AGORA,
        [FERIAS_OCUPANDO],
      ),
    ).toThrow(ConflictException);
  });

  it('pedido de ferias ainda valida 30 dias e fracionamento', () => {
    expect(() =>
      validarPedido(
        { tipo: 'FERIAS', inicio: '2026-01-01', fim: '2026-01-31' },
        VINCULO,
        AGORA,
        [],
      ),
    ).toThrow(BadRequestException);
  });

  it('pedido de ferias antes de 12 meses: 400', () => {
    expect(() =>
      validarPedido(
        { tipo: 'FERIAS', inicio: '2024-06-01', fim: '2024-06-10' },
        VINCULO,
        AGORA,
        [],
      ),
    ).toThrow('ferias so apos 12 meses de vinculo');
  });

  it('pedido de ferias para vinculo desligado: 400', () => {
    expect(() =>
      validarPedido(
        { tipo: 'FERIAS', inicio: '2026-02-01', fim: '2026-02-14' },
        { dataAdmissao: '2024-01-15', dataDesligamento: '2026-03-01' },
        AGORA,
        [],
      ),
    ).toThrow('ferias so para vinculo ativo');
  });

  it('ocupam o vinculo so PREVISTA e REGISTRADA', () => {
    expect(SITUACOES_QUE_OCUPAM).toEqual(['PREVISTA', 'REGISTRADA']);
  });
});

describe('modoDoCalendario', () => {
  it('so mes: modo mes (formato antigo)', () => {
    expect(modoDoCalendario({ mes: '2026-12' })).toEqual({
      modo: 'mes',
      mes: '2026-12',
    });
  });

  it('de e ate: modo janela', () => {
    expect(modoDoCalendario({ de: '2026-12-01', ate: '2026-12-31' })).toEqual({
      modo: 'janela',
      de: '2026-12-01',
      ate: '2026-12-31',
    });
  });

  it('mes junto com de ou ate: 400', () => {
    expect(() =>
      modoDoCalendario({ mes: '2026-12', de: '2026-12-01' }),
    ).toThrow('use mes ou de e ate, nao os dois');
  });

  it('sem nenhum dos dois, ou so de, ou so ate: 400', () => {
    expect(() => modoDoCalendario({})).toThrow('informe mes, ou de e ate');
    expect(() => modoDoCalendario({ de: '2026-12-01' })).toThrow(
      'informe mes, ou de e ate',
    );
    expect(() => modoDoCalendario({ ate: '2026-12-01' })).toThrow(
      'informe mes, ou de e ate',
    );
  });

  it('ate antes do de: 400', () => {
    expect(() =>
      modoDoCalendario({ de: '2026-12-10', ate: '2026-12-01' }),
    ).toThrow('ate anterior ao de');
  });

  it('janela de exatamente 92 dias passa; 93 dias: 400', () => {
    expect(modoDoCalendario({ de: '2026-01-01', ate: '2026-04-02' }).modo).toBe(
      'janela',
    );
    expect(() =>
      modoDoCalendario({ de: '2026-01-01', ate: '2026-04-03' }),
    ).toThrow('janela de calendario maior que 92 dias');
  });
});

describe('motivoRecusaValido', () => {
  it('vazio vira null; aparado; teto de 200 sem ecoar o texto', () => {
    expect(motivoRecusaValido('   ')).toBeNull();
    expect(motivoRecusaValido('  falta de cobertura  ')).toBe(
      'falta de cobertura',
    );
    expect(() => motivoRecusaValido('x'.repeat(201))).toThrow(
      'motivo deve ter ate 200 caracteres',
    );
    expect(() => motivoRecusaValido(42)).toThrow('motivo invalida');
  });
});
