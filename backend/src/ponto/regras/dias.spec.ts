import { diaDaSemana, diasDoIntervalo, faixaDoMes, somarDias } from './dias';

describe('dias', () => {
  it('dia da semana: 0 = domingo, 1 = segunda (2026-12-07 e segunda)', () => {
    expect(diaDaSemana('2026-12-07')).toBe(1);
    expect(diaDaSemana('2026-12-06')).toBe(0);
    expect(diaDaSemana('2026-12-05')).toBe(6);
  });

  it('soma dias sem erro de fuso e atravessa fevereiro', () => {
    expect(somarDias('2026-02-28', 1)).toBe('2026-03-01');
    expect(somarDias('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('faixa do mes respeita ano bissexto', () => {
    expect(faixaDoMes('2026-02')).toEqual({
      de: '2026-02-01',
      ate: '2026-02-28',
    });
    expect(faixaDoMes('2028-02')).toEqual({
      de: '2028-02-01',
      ate: '2028-02-29',
    });
    expect(faixaDoMes('2026-12')).toEqual({
      de: '2026-12-01',
      ate: '2026-12-31',
    });
  });

  it('mes invalido = 400 com mensagem fixa', () => {
    expect(() => faixaDoMes('2026-13')).toThrow('mes invalido');
    expect(() => faixaDoMes('26-03')).toThrow('mes invalido');
  });

  it('intervalo invertido e vazio; intervalo inclusivo nas duas pontas', () => {
    expect(diasDoIntervalo('2026-12-05', '2026-12-04')).toEqual([]);
    expect(diasDoIntervalo('2026-12-03', '2026-12-05')).toEqual([
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
    ]);
  });
});
