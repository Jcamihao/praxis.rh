import { describe, expect, it } from 'vitest';
import {
  encerrarConvencao,
  FORMULARIO_CONVENCAO_VAZIO,
  montarConvencao,
  type ConvencaoFolha,
} from './convencao-folha';

const convencao: ConvencaoFolha = {
  id: 'c1',
  nome: 'CCT Padarias SP 2025/2026',
  de: '2025-05-01',
  ate: null,
  parametros: { adicionalHe50Bps: 5000 },
  empresaClienteId: 'e1',
  arquivoId: null,
};

describe('montarConvencao', () => {
  it('monta data ISO e parâmetros em centavos e bps', () => {
    const r = montarConvencao({
      ...FORMULARIO_CONVENCAO_VAZIO,
      nome: 'CCT 2027',
      de: '01/05/2027',
    });
    expect(r).toEqual({
      ok: true,
      valor: {
        nome: 'CCT 2027',
        de: '2027-05-01',
        parametros: {
          adicionalHe50Bps: 5000,
          adicionalHe100Bps: 10000,
          adicionalNoturnoBps: 2000,
          pisoSalarialCentavos: 205000,
          limiteHeMensalMinutos: 2640,
          diasAvisoPrevio: 30,
        },
      },
    });
  });

  it('nome curto e data de início incompleta são recusados', () => {
    expect(
      montarConvencao({
        ...FORMULARIO_CONVENCAO_VAZIO,
        nome: 'CC',
        de: '01/05/2027',
      }),
    ).toEqual({
      ok: false,
      erro: 'Nome da convenção precisa de 3 letras ou mais.',
    });
    expect(
      montarConvencao({
        ...FORMULARIO_CONVENCAO_VAZIO,
        nome: 'CCT 2027',
        de: '01/05',
      }),
    ).toEqual({
      ok: false,
      erro: 'Informe a data de início completa.',
    });
  });
});

describe('encerrarConvencao', () => {
  it('só troca a data fim e mantém os parâmetros', () => {
    const r = encerrarConvencao(convencao, '30/04/2026');
    expect(r).toEqual({
      ok: true,
      valor: {
        nome: convencao.nome,
        de: convencao.de,
        ate: '2026-04-30',
        parametros: convencao.parametros,
      },
    });
  });

  it('data fim antes do início é recusada', () => {
    expect(
      encerrarConvencao({ ...convencao, de: '2026-01-01' }, '30/04/2025'),
    ).toEqual({
      ok: false,
      erro: 'A data fim vem antes do início.',
    });
  });
});
