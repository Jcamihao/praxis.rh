import { diasDoIntervalo } from '../../ponto/regras/dias';
import type { AfastamentoSnapshot } from './entrada';
import {
  categoriaDaEspecie,
  cindirMes,
  ordenarAfastamentos,
  parteDoDia,
  prorrogacaoSuspeita,
} from './afastamentos';

const dias = (de: string, ate: string) => diasDoIntervalo(de, ate);
const MES_ABRIL = { de: '2026-04-01', ate: '2026-04-30' };

// Auxilio-doenca de 25 dias corridos: 10/04 a 04/05/2026. Abril: 10 a 30 (21 dias). Maio: 1 a 4 (4 dias).
const auxilio: AfastamentoSnapshot = {
  categoria: 'EMPRESA_15_DIAS',
  inicio: '2026-04-10',
  fim: '2026-05-04',
};

describe('cindimento de afastamento', () => {
  it('abril: 15 dias da empresa (10 a 24/04) e 6 do INSS (25 a 30/04)', () => {
    expect(cindirMes(dias('2026-04-01', '2026-04-30'), [auxilio])).toEqual({
      EMPRESA: 15,
      INSS: 6,
      MATERNIDADE: 0,
      SEM_REMUNERACAO: 0,
    });
  });

  it('maio: afastamento iniciado em abril nao tem mais dias da empresa, so INSS (1 a 4/05)', () => {
    expect(cindirMes(dias('2026-05-01', '2026-05-31'), [auxilio])).toEqual({
      EMPRESA: 0,
      INSS: 4,
      MATERNIDADE: 0,
      SEM_REMUNERACAO: 0,
    });
  });

  it('o 15o dia corrido ainda e da empresa; o 16o ja e do INSS', () => {
    expect(parteDoDia('2026-04-24', [auxilio])).toBe('EMPRESA');
    expect(parteDoDia('2026-04-25', [auxilio])).toBe('INSS');
  });

  it('afastamento que começa no ultimo dia do mes: 1 dia da empresa, sem dia seguinte no mes', () => {
    const ultimoDia = {
      categoria: 'EMPRESA_15_DIAS' as const,
      inicio: '2026-04-30',
      fim: null,
    };
    expect(cindirMes(dias('2026-04-01', '2026-04-30'), [ultimoDia])).toEqual({
      EMPRESA: 1,
      INSS: 0,
      MATERNIDADE: 0,
      SEM_REMUNERACAO: 0,
    });
  });

  it('maternidade vai inteira para MATERNIDADE e a categoria sem remuneracao nao paga', () => {
    const maternidade: AfastamentoSnapshot = {
      categoria: 'MATERNIDADE_EMPRESA',
      inicio: '2026-04-15',
      fim: '2026-08-12',
    };
    expect(
      cindirMes(dias(MES_ABRIL.de, MES_ABRIL.ate), [maternidade]).MATERNIDADE,
    ).toBe(16);
    expect(
      parteDoDia('2026-04-20', [
        { categoria: 'SEM_REMUNERACAO', inicio: '2026-04-20', fim: null },
      ]),
    ).toBe('SEM_REMUNERACAO');
  });

  it('afastamento com fim em aberto cobre os dias seguintes', () => {
    const aberto: AfastamentoSnapshot = {
      categoria: 'SEM_REMUNERACAO',
      inicio: '2026-04-20',
      fim: null,
    };
    expect(parteDoDia('2026-12-31', [aberto])).toBe('SEM_REMUNERACAO');
  });

  it('dia fora de qualquer afastamento nao tem parte', () => {
    expect(parteDoDia('2026-04-09', [auxilio])).toBeNull();
  });

  it('dois afastamentos no mesmo dia: a ordem nao muda o resultado (inicio, fim, categoria)', () => {
    const a: AfastamentoSnapshot = {
      categoria: 'INSS',
      inicio: '2026-04-05',
      fim: '2026-04-12',
    };
    const b: AfastamentoSnapshot = {
      categoria: 'SEM_REMUNERACAO',
      inicio: '2026-04-05',
      fim: '2026-04-06',
    };
    expect(parteDoDia('2026-04-05', [a, b])).toBe(
      parteDoDia('2026-04-05', [b, a]),
    );
    // Ordem fixa: o de fim mais cedo (b) vale primeiro; o ultimo da ordem nao decide.
    expect(parteDoDia('2026-04-05', [a, b])).toBe('SEM_REMUNERACAO');
    expect(ordenarAfastamentos([a, b]).map((x) => x.categoria)).toEqual([
      'SEM_REMUNERACAO',
      'INSS',
    ]);
  });
});

describe('especie clinica vira categoria (a especie nao sai da folha)', () => {
  it.each([
    ['AUXILIO_DOENCA', 'EMPRESA_15_DIAS'],
    ['ACIDENTE_TRABALHO', 'EMPRESA_15_DIAS'],
    ['MATERNIDADE', 'MATERNIDADE_EMPRESA'],
    ['OUTRA', 'SEM_REMUNERACAO'],
  ])('%s vira %s', (especie, categoria) => {
    expect(categoriaDaEspecie(especie)).toBe(categoria);
  });

  it('especie desconhecida e erro de programacao', () => {
    expect(() => categoriaDaEspecie('XPTO')).toThrow(
      'especie de afastamento invalida',
    );
    expect(() => categoriaDaEspecie('constructor')).toThrow(
      'especie de afastamento invalida',
    );
  });
});

describe('prorrogacao: doenca que volta ate 60 dias depois', () => {
  const periodo = MES_ABRIL;
  const antes = {
    categoria: 'EMPRESA_15_DIAS' as const,
    inicio: '2026-02-01',
    fim: '2026-02-20',
  };

  it('volta 60 dias depois do fim: suspeita (pede confirmacao)', () => {
    // 20/02 -> 21/04 e 60 dias
    const depois = {
      categoria: 'EMPRESA_15_DIAS' as const,
      inicio: '2026-04-21',
      fim: null,
    };
    expect(prorrogacaoSuspeita([antes, depois], periodo)).toBe(true);
  });

  it('volta 61 dias depois do fim: nao e prorrogacao', () => {
    const depois = {
      categoria: 'EMPRESA_15_DIAS' as const,
      inicio: '2026-04-22',
      fim: null,
    };
    expect(prorrogacaoSuspeita([antes, depois], periodo)).toBe(false);
  });

  it('afastamento de maternidade ou sem remuneracao nunca e prorrogacao', () => {
    const maternidade = {
      categoria: 'MATERNIDADE_EMPRESA' as const,
      inicio: '2026-04-05',
      fim: null,
    };
    expect(prorrogacaoSuspeita([antes, maternidade], periodo)).toBe(false);
  });

  it('so compara quem comeca no periodo: afastamento antigo sem novo inicio nao gera pendencia', () => {
    const depois = {
      categoria: 'EMPRESA_15_DIAS' as const,
      inicio: '2026-03-01',
      fim: '2026-03-10',
    };
    expect(prorrogacaoSuspeita([antes, depois], periodo)).toBe(false);
  });
});
