import { describe, expect, it } from 'vitest';
import {
  agruparLembretes,
  hojeIsoSaoPaulo,
  rotuloPrazo,
  validarNovoLembrete,
  type Lembrete,
} from './lembrete';

const lembrete = (extra: Partial<Lembrete>): Lembrete => ({
  id: 'l1',
  titulo: 'Cobrar RG',
  venceEm: '2026-12-05',
  admissaoId: null,
  situacao: 'ABERTO',
  atrasado: false,
  diasAteVencer: 0,
  criadoEm: '2026-12-01T10:00:00.000Z',
  concluidoEm: null,
  ...extra,
});

describe('agruparLembretes', () => {
  it('separa atrasados, hoje, próximos e concluídos sem recalcular datas', () => {
    const grupos = agruparLembretes(
      [
        lembrete({ id: 'a', atrasado: true, diasAteVencer: -2 }),
        lembrete({ id: 'b', diasAteVencer: 0 }),
        lembrete({ id: 'c', diasAteVencer: 3 }),
      ],
      [
        lembrete({
          id: 'd',
          situacao: 'CONCLUIDO',
          concluidoEm: '2026-12-04T10:00:00.000Z',
        }),
      ],
    );
    expect(grupos.atrasados.map((l) => l.id)).toEqual(['a']);
    expect(grupos.hoje.map((l) => l.id)).toEqual(['b']);
    expect(grupos.proximos.map((l) => l.id)).toEqual(['c']);
    expect(grupos.concluidos.map((l) => l.id)).toEqual(['d']);
  });
});

describe('rotuloPrazo', () => {
  it('usa os dias da API', () => {
    expect(rotuloPrazo(lembrete({ diasAteVencer: 0 }))).toBe('Vence hoje.');
    expect(rotuloPrazo(lembrete({ diasAteVencer: 1 }))).toBe('Vence amanhã.');
    expect(rotuloPrazo(lembrete({ diasAteVencer: 4 }))).toBe(
      'Vence em 4 dias.',
    );
    expect(
      rotuloPrazo(
        lembrete({ atrasado: true, diasAteVencer: -2, venceEm: '2026-12-03' }),
      ),
    ).toBe('Venceu em 03/12/2026.');
    expect(
      rotuloPrazo(
        lembrete({
          situacao: 'CONCLUIDO',
          concluidoEm: '2026-12-04T10:00:00.000Z',
        }),
      ),
    ).toBe('Concluído.');
  });
});

describe('validarNovoLembrete', () => {
  it('recusa título vazio, longo demais e data ausente', () => {
    expect(validarNovoLembrete('   ', '2026-12-05')).toBe(
      'Escreva o que precisa ser feito.',
    );
    expect(validarNovoLembrete('x'.repeat(121), '2026-12-05')).toBe(
      'Use até 120 caracteres.',
    );
    expect(validarNovoLembrete('Ligar', '')).toBe('Informe a data.');
  });

  it('aceita título de 120 caracteres', () => {
    expect(validarNovoLembrete('x'.repeat(120), '2026-12-05')).toBeNull();
  });
});

describe('hojeIsoSaoPaulo', () => {
  it('usa o dia civil de São Paulo, não o UTC', () => {
    // 02:30 UTC de 5/12 ainda é 23:30 de 4/12 em São Paulo (UTC-3).
    expect(hojeIsoSaoPaulo(new Date('2026-12-05T02:30:00Z'))).toBe(
      '2026-12-04',
    );
    expect(hojeIsoSaoPaulo(new Date('2026-12-05T15:00:00Z'))).toBe(
      '2026-12-05',
    );
  });

  it('não muda com o fuso do aparelho (Tóquio, UTC)', () => {
    // 20:00 UTC de 4/12 já é 05:00 de 5/12 em Tóquio, mas 17:00 de 4/12 em São Paulo.
    expect(hojeIsoSaoPaulo(new Date('2026-12-04T20:00:00Z'))).toBe(
      '2026-12-04',
    );
  });
});
