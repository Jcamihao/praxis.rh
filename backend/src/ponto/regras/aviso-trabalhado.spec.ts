import { efeitoDoAviso, type AvisoDoPeriodo } from './aviso-trabalhado';

const aviso = (
  reducao: string,
  inicio = '2026-11-01',
  fim = '2026-11-30',
  tipo = 'TRABALHADO',
): AvisoDoPeriodo => ({ tipo, inicio, fim, reducao });

describe('efeitoDoAviso', () => {
  it('reducao de 2 h vale em todo dia do aviso e nao abona', () => {
    const a = aviso('DUAS_HORAS_POR_DIA');
    expect(efeitoDoAviso(a, '2026-11-10')).toEqual({
      reducaoJornadaMin: 120,
      diaAbonado: false,
    });
    expect(efeitoDoAviso(a, '2026-12-01')).toEqual({
      reducaoJornadaMin: 0,
      diaAbonado: false,
    });
  });

  it('SETE_DIAS_CORRIDOS abona so os 7 ultimos dias corridos', () => {
    const a = aviso('SETE_DIAS_CORRIDOS');
    expect(efeitoDoAviso(a, '2026-11-24').diaAbonado).toBe(true);
    expect(efeitoDoAviso(a, '2026-11-30').diaAbonado).toBe(true);
    expect(efeitoDoAviso(a, '2026-11-23').diaAbonado).toBe(false);
    expect(efeitoDoAviso(a, '2026-11-24').reducaoJornadaMin).toBe(0);
  });

  it('INDENIZADO e reducao NENHUMA devolvem zeros', () => {
    const zero = { reducaoJornadaMin: 0, diaAbonado: false };
    expect(efeitoDoAviso(aviso('NENHUMA'), '2026-11-24')).toEqual(zero);
    expect(
      efeitoDoAviso(
        aviso('SETE_DIAS_CORRIDOS', '2026-11-01', '2026-11-30', 'INDENIZADO'),
        '2026-11-24',
      ),
    ).toEqual(zero);
    expect(
      efeitoDoAviso(
        aviso('DUAS_HORAS_POR_DIA', '2026-11-01', '2026-11-30', 'INDENIZADO'),
        '2026-11-10',
      ),
    ).toEqual(zero);
  });

  it('aviso de 1 dia e aviso com menos de 7 dias abonam todos os dias', () => {
    expect(
      efeitoDoAviso(
        aviso('SETE_DIAS_CORRIDOS', '2026-11-10', '2026-11-10'),
        '2026-11-10',
      ).diaAbonado,
    ).toBe(true);
    const curto = aviso('SETE_DIAS_CORRIDOS', '2026-11-28', '2026-11-30');
    expect(efeitoDoAviso(curto, '2026-11-28').diaAbonado).toBe(true);
    expect(efeitoDoAviso(curto, '2026-11-27').diaAbonado).toBe(false);
  });

  it('aviso que comeca antes do mes e termina dentro: os 7 ultimos dias ficam no fim', () => {
    const a = aviso('SETE_DIAS_CORRIDOS', '2026-10-20', '2026-11-05');
    expect(efeitoDoAviso(a, '2026-11-01').diaAbonado).toBe(true);
    expect(efeitoDoAviso(a, '2026-11-01').reducaoJornadaMin).toBe(0);
    expect(efeitoDoAviso(a, '2026-10-30').diaAbonado).toBe(true);
    expect(efeitoDoAviso(a, '2026-10-29').diaAbonado).toBe(false);
  });
});
