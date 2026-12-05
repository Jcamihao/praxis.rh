import {
  BadRequestException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  areaValida,
  cargoValido,
  desligamentoAposAdmissao,
  diaCivilValido,
  situacaoDoVinculo,
} from './regras';

// 2026-12-04 15:00 em Sao Paulo (UTC-3): hoje = 2026-12-04.
const AGORA = new Date('2026-12-04T18:00:00Z');

describe('diaCivilValido', () => {
  it('aceita AAAA-MM-DD que existe', () => {
    expect(diaCivilValido('2026-12-04', 'dataAdmissao')).toBe('2026-12-04');
  });

  it('data inexistente, outro formato ou nao-texto = 400 com o nome do campo', () => {
    expect(() => diaCivilValido('2026-02-30', 'dataAdmissao')).toThrow(
      BadRequestException,
    );
    expect(() => diaCivilValido('04/12/2026', 'dataAdmissao')).toThrow(
      'dataAdmissao invalido',
    );
    expect(() => diaCivilValido(20261204, 'dataAdmissao')).toThrow(
      BadRequestException,
    );
  });
});

describe('cargoValido', () => {
  it('apara espacos e aceita ate 120 caracteres', () => {
    expect(cargoValido('  Analista  ')).toBe('Analista');
    expect(cargoValido('a'.repeat(120))).toBe('a'.repeat(120));
  });

  it('vazio, so espacos, 121 caracteres ou nao-texto = 400', () => {
    expect(() => cargoValido('   ')).toThrow(BadRequestException);
    expect(() => cargoValido('a'.repeat(121))).toThrow(BadRequestException);
    expect(() => cargoValido(undefined)).toThrow(BadRequestException);
  });
});

describe('situacaoDoVinculo', () => {
  it('sem data de desligamento = ATIVO', () => {
    expect(situacaoDoVinculo(null, AGORA)).toBe('ATIVO');
  });

  it('desligamento hoje ou no futuro = ATIVO', () => {
    expect(situacaoDoVinculo('2026-12-04', AGORA)).toBe('ATIVO');
    expect(situacaoDoVinculo('2027-01-10', AGORA)).toBe('ATIVO');
  });

  it('desligamento antes de hoje = DESLIGADO', () => {
    expect(situacaoDoVinculo('2026-12-03', AGORA)).toBe('DESLIGADO');
  });
});

describe('desligamentoAposAdmissao', () => {
  it('desligamento antes da admissao = 422', () => {
    expect(() => desligamentoAposAdmissao('2026-06-01', '2026-05-31')).toThrow(
      UnprocessableEntityException,
    );
  });

  it('desligamento igual a admissao ou depois = ok', () => {
    expect(() =>
      desligamentoAposAdmissao('2026-06-01', '2026-06-01'),
    ).not.toThrow();
    expect(() =>
      desligamentoAposAdmissao('2026-06-01', '2026-07-01'),
    ).not.toThrow();
  });
});

describe('mensagens de erro nao ecoam o valor digitado', () => {
  const mensagem = (fn: () => unknown): string => {
    try {
      fn();
    } catch (e) {
      return (e as Error).message;
    }
    return '';
  };

  it('data invalida e cargo invalido', () => {
    const m1 = mensagem(() =>
      diaCivilValido('2026-02-30-SEGREDO', 'dataAdmissao'),
    );
    const m2 = mensagem(() => diaCivilValido('2026-02-30', 'dataAdmissao'));
    const m3 = mensagem(() => cargoValido('x'.repeat(121)));
    expect(m1).toBe('dataAdmissao invalido');
    expect(m2).toBe('dataAdmissao invalido');
    expect(m3).not.toContain('xxxx');
  });
});

describe('areaValida', () => {
  it('null limpa; texto e aparado; vazio ou com mais de 60 = 400 sem ecoar o valor', () => {
    expect(areaValida(null)).toBeNull();
    expect(areaValida('  Contábil ')).toBe('Contábil');
    expect(areaValida('a'.repeat(60))).toHaveLength(60);
    for (const ruim of ['', '   ', 'x'.repeat(61), 42]) {
      expect(() => areaValida(ruim)).toThrow(BadRequestException);
    }
    expect(() => areaValida('Segredo' + 'x'.repeat(61))).toThrow(
      'area deve ter de 1 a 60 caracteres',
    );
  });
});
