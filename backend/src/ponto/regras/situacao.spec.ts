import { ContextoDias } from './calendario';
import { JORNADA_PADRAO } from './jornada';
import { situacaoDoDia } from './situacao';

const vazio: ContextoDias = { diasNaoUteis: new Set(), ausencias: [] };
const seg = '2026-12-07';
const sab = '2026-12-05';

describe('situacaoDoDia', () => {
  it('entrada no horario e PRESENTE; entrada depois da prevista e ATRASADO', () => {
    expect(situacaoDoDia(540, 0, seg, JORNADA_PADRAO, vazio)).toBe('PRESENTE');
    expect(situacaoDoDia(600, 60, seg, JORNADA_PADRAO, vazio)).toBe('ATRASADO');
  });

  it('dia util sem entrada e AUSENTE; fim de semana sem entrada e NAO_UTIL', () => {
    expect(situacaoDoDia(null, 0, seg, JORNADA_PADRAO, vazio)).toBe('AUSENTE');
    expect(situacaoDoDia(null, 0, sab, JORNADA_PADRAO, vazio)).toBe('NAO_UTIL');
  });

  it('feriado do escritorio num dia de semana vira NAO_UTIL', () => {
    const ctx = { diasNaoUteis: new Set([seg]), ausencias: [] };
    expect(situacaoDoDia(null, 0, seg, JORNADA_PADRAO, ctx)).toBe('NAO_UTIL');
  });

  it('ferias cobrindo o dia = EM_FERIAS; licenca cobrindo = AUSENTE (conta como ausencia)', () => {
    const ferias = {
      diasNaoUteis: new Set<string>(),
      ausencias: [{ tipo: 'FERIAS', inicio: '2026-12-01', fim: '2026-12-10' }],
    };
    const licenca = {
      diasNaoUteis: new Set<string>(),
      ausencias: [{ tipo: 'LICENCA', inicio: '2026-12-01', fim: '2026-12-10' }],
    };
    expect(situacaoDoDia(null, 0, seg, JORNADA_PADRAO, ferias)).toBe(
      'EM_FERIAS',
    );
    expect(situacaoDoDia(null, 0, seg, JORNADA_PADRAO, licenca)).toBe(
      'AUSENTE',
    );
  });

  it('dia abonado (aviso trabalhado) sem batida nao e AUSENTE: vira NAO_UTIL', () => {
    expect(situacaoDoDia(null, 0, seg, JORNADA_PADRAO, vazio, true)).toBe(
      'NAO_UTIL',
    );
    expect(situacaoDoDia(540, 0, seg, JORNADA_PADRAO, vazio, true)).toBe(
      'PRESENTE',
    );
    const ferias = {
      diasNaoUteis: new Set<string>(),
      ausencias: [{ tipo: 'FERIAS', inicio: '2026-12-01', fim: '2026-12-10' }],
    };
    expect(situacaoDoDia(null, 0, seg, JORNADA_PADRAO, ferias, true)).toBe(
      'EM_FERIAS',
    );
  });
});
