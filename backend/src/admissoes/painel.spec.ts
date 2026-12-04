import {
  contarDocumentos,
  DIAS_VENCIMENTO,
  diasAteInicio,
  faixaComecaAte,
} from './painel';

// 15:00 UTC = 12:00 em São Paulo, 1 de dezembro de 2026.
const MEIO_DIA_SP = new Date('2026-12-01T15:00:00Z');

describe('diasAteInicio', () => {
  it('hoje e 0', () => {
    expect(diasAteInicio('2026-12-01', MEIO_DIA_SP)).toBe(0);
  });

  it('amanha e 1', () => {
    expect(diasAteInicio('2026-12-02', MEIO_DIA_SP)).toBe(1);
  });

  it('ontem e -1', () => {
    expect(diasAteInicio('2026-11-30', MEIO_DIA_SP)).toBe(-1);
  });

  it('daqui a 400 dias', () => {
    expect(diasAteInicio('2028-01-05', MEIO_DIA_SP)).toBe(400);
  });

  it('23:30 em São Paulo e 02:30 UTC do dia seguinte dao o mesmo resultado', () => {
    const noite = new Date('2026-12-01T23:30:00-03:00');
    const madrugadaUtc = new Date('2026-12-02T02:30:00Z');
    expect(diasAteInicio('2026-12-15', noite)).toBe(14);
    expect(diasAteInicio('2026-12-15', madrugadaUtc)).toBe(14);
  });
});

describe('contarDocumentos', () => {
  it('pendentes: obrigatorios em PENDENTE ou ILEGIVEL; paraConferir: ENVIADO', () => {
    expect(
      contarDocumentos([
        { obrigatorio: true, status: 'PENDENTE' },
        { obrigatorio: true, status: 'ILEGIVEL' },
        { obrigatorio: false, status: 'PENDENTE' },
        { obrigatorio: true, status: 'ENVIADO' },
        { obrigatorio: false, status: 'ENVIADO' },
        { obrigatorio: true, status: 'APROVADO' },
      ]),
    ).toEqual({ pendentes: 2, paraConferir: 2 });
  });
});

describe('faixaComecaAte', () => {
  it('comeca na meia-noite UTC do dia paulistano e fecha em hoje + dias', () => {
    const { inicio, fim } = faixaComecaAte(MEIO_DIA_SP, DIAS_VENCIMENTO);
    expect(inicio.toISOString()).toBe('2026-12-01T00:00:00.000Z');
    expect(fim.toISOString()).toBe('2026-12-08T00:00:00.000Z');
  });

  it('usa o dia de Sao Paulo: 23h de 01/12 (02h UTC de 02/12) ainda comeca em 01/12', () => {
    const { inicio } = faixaComecaAte(new Date('2026-12-02T02:00:00Z'), 7);
    expect(inicio.toISOString()).toBe('2026-12-01T00:00:00.000Z');
  });

  it('dias 0 fecha no proprio dia', () => {
    const { inicio, fim } = faixaComecaAte(MEIO_DIA_SP, 0);
    expect(fim).toEqual(inicio);
  });

  it('DIAS_VENCIMENTO e 7 (a janela do indicador)', () => {
    expect(DIAS_VENCIMENTO).toBe(7);
  });
});
