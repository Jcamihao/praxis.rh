import { diasDoIntervalo } from '../../ponto/regras/dias';
import { cindirMes, parteDoDia, type AfastamentoFolha } from './afastamentos';

const dias = (de: string, ate: string) => diasDoIntervalo(de, ate);

// Auxilio-doenca de 25 dias corridos: 10/04 a 04/05/2026. Abril: 10 a 30 (21 dias). Maio: 1 a 4 (4 dias).
const auxilio: AfastamentoFolha = {
  especie: 'AUXILIO_DOENCA',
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

  it('acidente de trabalho segue a mesma regra de 15 dias', () => {
    const acidente = { ...auxilio, especie: 'ACIDENTE_TRABALHO' };
    expect(parteDoDia('2026-04-24', [acidente])).toBe('EMPRESA');
    expect(parteDoDia('2026-04-25', [acidente])).toBe('INSS');
  });

  it('maternidade vai inteira para MATERNIDADE e outra especie fica sem remuneracao', () => {
    const maternidade = {
      especie: 'MATERNIDADE',
      inicio: '2026-04-15',
      fim: '2026-08-12',
    };
    expect(
      cindirMes(dias('2026-04-01', '2026-04-30'), [maternidade]).MATERNIDADE,
    ).toBe(16);
    expect(
      parteDoDia('2026-04-20', [
        { especie: 'OUTRA', inicio: '2026-04-20', fim: null },
      ]),
    ).toBe('SEM_REMUNERACAO');
  });

  it('afastamento com fim em aberto cobre os dias seguintes', () => {
    const aberto = { especie: 'OUTRA', inicio: '2026-04-20', fim: null };
    expect(parteDoDia('2026-12-31', [aberto])).toBe('SEM_REMUNERACAO');
  });

  it('dia fora de qualquer afastamento nao tem parte', () => {
    expect(parteDoDia('2026-04-09', [auxilio])).toBeNull();
  });

  it('especie desconhecida e erro de programacao', () => {
    expect(() =>
      parteDoDia('2026-04-10', [
        { especie: 'XPTO', inicio: '2026-04-10', fim: null },
      ]),
    ).toThrow('especie de afastamento invalida');
  });
});
