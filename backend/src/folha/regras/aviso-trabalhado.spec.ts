import { JORNADA_PADRAO, type Jornada } from '../../ponto/regras/jornada';
import type { Ausencia } from '../../ponto/regras/calendario';
import type { MarcacaoDoDia } from '../../ponto/regras/banco';
import { consolidarPonto } from './consolidacao-ponto';
import { efeitoDoAviso, type AvisoDoPeriodo } from './aviso-trabalhado';
import type { PeriodoCompetencia } from './entrada';

const NOVEMBRO: PeriodoCompetencia = { de: '2026-11-01', ate: '2026-11-30' };
const VINCULO = {
  id: 'v1',
  dataAdmissao: '2026-01-01',
  dataDesligamento: null,
};
const aviso = (
  reducao: string,
  inicio = '2026-11-01',
  fim = '2026-11-30',
  tipo = 'TRABALHADO',
): AvisoDoPeriodo => ({ tipo, inicio, fim, reducao });
const falta = (dia: string): Ausencia => ({
  tipo: 'FALTA',
  inicio: dia,
  fim: dia,
});
const batida = (
  dia: string,
  saida: number,
  entrada = 540,
): [string, MarcacaoDoDia] => [
  dia,
  { dia, entrada, saidaIntervalo: null, retornoIntervalo: null, saida },
];
const visao = (
  ausencias: Ausencia[] = [],
  marcacoes: [string, MarcacaoDoDia][] = [],
  jornada: Jornada = JORNADA_PADRAO,
) => ({
  vinculo: VINCULO,
  jornada,
  ctx: { diasNaoUteis: new Set<string>(), ausencias },
  marcacoes: new Map(marcacoes),
  ajustesMin: 0,
});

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

describe('consolidarPonto com aviso trabalhado', () => {
  it('sem aviso o snapshot segue igual (falta conta)', () => {
    const s = consolidarPonto(visao([falta('2026-11-25')]), NOVEMBRO);
    expect(s.faltasInjustificadas).toBe(1);
  });

  it('aviso INDENIZADO nao muda faltas', () => {
    const s = consolidarPonto(
      visao([falta('2026-11-25')]),
      NOVEMBRO,
      undefined,
      0,
      [],
      0,
      aviso('SETE_DIAS_CORRIDOS', '2026-11-01', '2026-11-30', 'INDENIZADO'),
    );
    expect(s.faltasInjustificadas).toBe(1);
  });

  it('SETE_DIAS_CORRIDOS: falta nos 7 ultimos dias nao conta; antes deles conta', () => {
    const s = consolidarPonto(
      visao([falta('2026-11-25'), falta('2026-11-23')]),
      NOVEMBRO,
      undefined,
      0,
      [],
      0,
      aviso('SETE_DIAS_CORRIDOS'),
    );
    expect(s.faltasInjustificadas).toBe(1);
  });

  it('SETE_DIAS_CORRIDOS: fim de semana abonado nao gera credito nem falta', () => {
    const s = consolidarPonto(
      visao([falta('2026-11-28')]),
      NOVEMBRO,
      undefined,
      0,
      [],
      0,
      aviso('SETE_DIAS_CORRIDOS'),
    );
    expect(s.faltasInjustificadas).toBe(0);
    expect(s.faltasDescartadas).toBe(0);
  });

  it('SETE_DIAS_CORRIDOS: batida real no dia abonado conta como horas trabalhadas', () => {
    const s = consolidarPonto(
      visao([], [batida('2026-11-24', 1020)]),
      NOVEMBRO,
      undefined,
      0,
      [],
      0,
      aviso('SETE_DIAS_CORRIDOS'),
    );
    expect(s.horasTrabalhadasMinutos).toBe(480);
    expect(s.faltasInjustificadas).toBe(0);
  });

  it('DUAS_HORAS_POR_DIA: jornada de 8 h vira 6 h, trabalhar 6 h nao gera hora extra', () => {
    const s = consolidarPonto(
      visao([], [batida('2026-11-10', 900)]),
      NOVEMBRO,
      undefined,
      0,
      [],
      0,
      aviso('DUAS_HORAS_POR_DIA'),
    );
    expect(s.minutosHe50 + s.minutosHe100).toBe(0);
  });

  it('DUAS_HORAS_POR_DIA: jornada menor que 2 h nao fica negativa', () => {
    const curta: Jornada = { ...JORNADA_PADRAO, jornadaDiariaMin: 90 };
    const s = consolidarPonto(
      visao([], [batida('2026-11-10', 630)], curta),
      NOVEMBRO,
      undefined,
      0,
      [],
      0,
      aviso('DUAS_HORAS_POR_DIA'),
    );
    expect(s.minutosHe50 + s.minutosHe100).toBe(90);
  });

  it('DUAS_HORAS_POR_DIA nao vale em dia de folga', () => {
    const s = consolidarPonto(
      visao([], [batida('2026-11-08', 900)]),
      NOVEMBRO,
      undefined,
      0,
      [],
      0,
      aviso('DUAS_HORAS_POR_DIA'),
    );
    expect(s.minutosHe50 + s.minutosHe100).toBe(360);
  });

  it('aviso de outro mes fora da janela nao altera o periodo', () => {
    const s = consolidarPonto(
      visao([falta('2026-11-25')]),
      NOVEMBRO,
      undefined,
      0,
      [],
      0,
      aviso('SETE_DIAS_CORRIDOS', '2026-12-01', '2026-12-31'),
    );
    expect(s.faltasInjustificadas).toBe(1);
  });
});

describe('aviso encerrado e dia abonado com batida', () => {
  const DEZEMBRO: PeriodoCompetencia = { de: '2026-12-01', ate: '2026-12-31' };

  it('aviso encerrado em novembro continua reduzindo o banco de dezembro', () => {
    const s = consolidarPonto(
      visao([], [batida('2026-11-10', 900)]),
      DEZEMBRO,
      undefined,
      0,
      [],
      0,
      aviso('DUAS_HORAS_POR_DIA'),
    );
    expect(s.bancoHorasMinutos).toBe(0);
  });

  it('dia abonado com batida: sem atraso, trabalhado vira extra', () => {
    const s = consolidarPonto(
      visao([], [batida('2026-11-24', 1080, 600)]),
      NOVEMBRO,
      undefined,
      0,
      [],
      0,
      aviso('SETE_DIAS_CORRIDOS'),
    );
    expect(s.atrasosMinutos).toBe(0);
    expect(s.minutosHe50 + s.minutosHe100).toBe(480);
  });
});

describe('banco de horas com aviso trabalhado', () => {
  const banco = (
    marcacoes: [string, MarcacaoDoDia][],
    aviso: AvisoDoPeriodo | null,
  ) =>
    consolidarPonto(visao([], marcacoes), NOVEMBRO, undefined, 0, [], 0, aviso)
      .bancoHorasMinutos;

  it('sem aviso: 6 h em jornada de 8 h gera -120', () => {
    expect(banco([batida('2026-11-10', 900)], null)).toBe(-120);
  });

  it('DUAS_HORAS: cumprir a jornada reduzida (6 h) deixa o saldo em 0', () => {
    expect(
      banco([batida('2026-11-10', 900)], aviso('DUAS_HORAS_POR_DIA')),
    ).toBe(0);
  });

  it('DUAS_HORAS: trabalhar a jornada cheia (8 h) credita +120', () => {
    expect(
      banco([batida('2026-11-10', 1020)], aviso('DUAS_HORAS_POR_DIA')),
    ).toBe(120);
  });

  it('SETE_DIAS_CORRIDOS: dia abonado sem batida nao gera debito', () => {
    expect(banco([], aviso('SETE_DIAS_CORRIDOS'))).toBe(0);
  });

  it('SETE_DIAS_CORRIDOS: batida no dia abonado credita o trabalhado', () => {
    expect(
      banco([batida('2026-11-24', 1020)], aviso('SETE_DIAS_CORRIDOS')),
    ).toBe(480);
  });
});
