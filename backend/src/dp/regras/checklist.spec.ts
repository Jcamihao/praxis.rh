import {
  instanciar,
  PARAMETRO_NEUTRO,
  TEMPLATE_ADMISSAO,
  TEMPLATE_DESLIGAMENTO,
  type ParametroEmpresa,
} from './checklist';

// Golden do template de admissao: offsets da spec B, e as duas regras do parâmetro da
// empresa (desligar passo e substituir offset). Datas civis: nada depende do relogio.

describe('TEMPLATE_ADMISSAO', () => {
  it('sao os 5 passos da spec B com os offsets combinados', () => {
    expect(TEMPLATE_ADMISSAO.codigo).toBe('ADMISSAO');
    expect(
      TEMPLATE_ADMISSAO.passos.map((p) => [p.codigo, p.offsetDias]),
    ).toEqual([
      ['ASO_ADMISSIONAL', 0],
      ['CONTRATO_ASSINADO', 2],
      ['CADASTRO_CBO_SINDICATO', 3],
      ['BENEFICIOS', 5],
      ['COMUNICACAO_GESTOR', 0],
    ]);
  });

  it('nenhum passo do template do sistema nasce sem prazo ou sem papel', () => {
    for (const passo of TEMPLATE_ADMISSAO.passos) {
      expect(Number.isInteger(passo.offsetDias)).toBe(true);
      expect(passo.offsetDias).toBeGreaterThanOrEqual(0);
      expect(['ADMIN', 'ANALISTA']).toContain(passo.papel);
      expect(passo.titulo.trim().length).toBeGreaterThan(0);
      expect(passo.codigo.trim().length).toBeGreaterThan(0);
    }
  });
});

describe('instanciar', () => {
  const evento = {
    template: TEMPLATE_ADMISSAO,
    eventoId: 'adm-1',
    dataEvento: '2026-12-10',
  };

  it('parametro neutro instancia os 5 passos com alvo = evento + offset', () => {
    expect(instanciar(evento, PARAMETRO_NEUTRO)).toEqual([
      {
        codigo: 'ASO_ADMISSIONAL',
        titulo: 'ASO admissional',
        alvoEm: '2026-12-10',
        papel: 'ANALISTA',
      },
      {
        codigo: 'CONTRATO_ASSINADO',
        titulo: 'Contrato assinado',
        alvoEm: '2026-12-12',
        papel: 'ADMIN',
      },
      {
        codigo: 'CADASTRO_CBO_SINDICATO',
        titulo: 'Cadastro CBO/sindicato',
        alvoEm: '2026-12-13',
        papel: 'ANALISTA',
      },
      {
        codigo: 'BENEFICIOS',
        titulo: 'Beneficios',
        alvoEm: '2026-12-15',
        papel: 'ANALISTA',
      },
      {
        codigo: 'COMUNICACAO_GESTOR',
        titulo: 'Comunicacao ao gestor',
        alvoEm: '2026-12-10',
        papel: 'ADMIN',
      },
    ]);
  });

  it('ASO admissional vence no proprio dia do evento (admissional antes do primeiro dia)', () => {
    const aso = instanciar(evento, PARAMETRO_NEUTRO).find(
      (p) => p.codigo === 'ASO_ADMISSIONAL',
    );
    expect(aso?.alvoEm).toBe(evento.dataEvento);
  });

  it('parametro da empresa desativa um passo e remapeia o offset de outro', () => {
    const parametro: ParametroEmpresa = {
      desativados: ['BENEFICIOS'],
      offsetsDias: { CONTRATO_ASSINADO: 10 },
    };
    const passos = instanciar(evento, parametro);
    expect(passos.map((p) => p.codigo)).toEqual([
      'ASO_ADMISSIONAL',
      'CONTRATO_ASSINADO',
      'CADASTRO_CBO_SINDICATO',
      'COMUNICACAO_GESTOR',
    ]);
    expect(passos.find((p) => p.codigo === 'CONTRATO_ASSINADO')?.alvoEm).toBe(
      '2026-12-20',
    );
  });

  it('offset para codigo que nao existe no template e ignorado em seguranca', () => {
    const parametro: ParametroEmpresa = {
      desativados: ['PASSO_QUE_NAO_EXISTE'],
      offsetsDias: { PASSO_QUE_NAO_EXISTE: 99 },
    };
    expect(instanciar(evento, parametro)).toHaveLength(5);
  });

  it('offset zero da empresa substitui o offset do template (antecipar contrato para o dia)', () => {
    const passos = instanciar(evento, {
      desativados: [],
      offsetsDias: { CONTRATO_ASSINADO: 0 },
    });
    expect(passos.find((p) => p.codigo === 'CONTRATO_ASSINADO')?.alvoEm).toBe(
      '2026-12-10',
    );
  });

  it('virada de mes no offset: T+5 de 28-12 cai em janeiro', () => {
    const passos = instanciar(
      { ...evento, dataEvento: '2026-12-28' },
      PARAMETRO_NEUTRO,
    );
    expect(passos.find((p) => p.codigo === 'BENEFICIOS')?.alvoEm).toBe(
      '2027-01-02',
    );
  });
});

// Template de desligamento (DP fase 4, bloco H): os quatro passos da spec, contados do FATO
// (dataDesligamento). O passo do eSocial nasce com o offset-base do template; a instancia do
// H substitui pelo 7o dia util do mes seguinte (parametroComEsocial), entao aqui so se cobra
// que o motor o trate como qualquer outro passo.
describe('TEMPLATE_DESLIGAMENTO', () => {
  it('sao os 4 passos do design H com os offsets do fato', () => {
    expect(TEMPLATE_DESLIGAMENTO.codigo).toBe('DESLIGAMENTO');
    expect(
      TEMPLATE_DESLIGAMENTO.passos.map((p) => [p.codigo, p.offsetDias]),
    ).toEqual([
      ['VERBAS_RESCISORIAS', 10],
      ['FGTS_LIBERACAO', 10],
      ['DOCUMENTOS_COMPROVANTES', 10],
      ['ESOCIAL_S2299', 10],
    ]);
  });

  it('nenhum passo nasce sem prazo ou sem papel', () => {
    for (const passo of TEMPLATE_DESLIGAMENTO.passos) {
      expect(Number.isInteger(passo.offsetDias)).toBe(true);
      expect(passo.offsetDias).toBeGreaterThanOrEqual(0);
      expect(['ADMIN', 'ANALISTA']).toContain(passo.papel);
      expect(passo.titulo.trim().length).toBeGreaterThan(0);
      expect(passo.codigo.trim().length).toBeGreaterThan(0);
    }
  });

  it('instancia os 4 passos com alvo = fato + offset', () => {
    const passos = instanciar(
      {
        template: TEMPLATE_DESLIGAMENTO,
        eventoId: 'vinc-1#2026-12-10',
        dataEvento: '2026-12-10',
      },
      PARAMETRO_NEUTRO,
    );
    expect(passos.map((p) => [p.codigo, p.alvoEm])).toEqual([
      ['VERBAS_RESCISORIAS', '2026-12-20'],
      ['FGTS_LIBERACAO', '2026-12-20'],
      ['DOCUMENTOS_COMPROVANTES', '2026-12-20'],
      ['ESOCIAL_S2299', '2026-12-20'],
    ]);
  });

  it('a empresa desliga passo e substitui offset aqui como em admissao', () => {
    const passos = instanciar(
      {
        template: TEMPLATE_DESLIGAMENTO,
        eventoId: 'vinc-1#2026-12-10',
        dataEvento: '2026-12-10',
      },
      {
        desativados: ['DOCUMENTOS_COMPROVANTES'],
        offsetsDias: { VERBAS_RESCISORIAS: 12 },
      },
    );
    expect(passos.map((p) => [p.codigo, p.alvoEm])).toEqual([
      ['VERBAS_RESCISORIAS', '2026-12-22'],
      ['FGTS_LIBERACAO', '2026-12-20'],
      ['ESOCIAL_S2299', '2026-12-20'],
    ]);
  });
});
