import { describe, expect, it } from 'vitest';
import {
  acaoDoMes,
  dataHoraCurta,
  ehLiquidoNegativo,
  incidenciaVerba,
  centavosDoTexto,
  liquidoTotal,
  totaisDasLinhas,
  mesesDoAno,
  passosDaCompetencia,
  reais,
  reaisComSinal,
  rotuloVerba,
  type Competencia,
} from './folha';

const comp = (mes: number, estado: Competencia['estado']): Competencia => ({
  id: `c${mes}`,
  empresaClienteId: 'e1',
  ano: 2026,
  mes,
  estado,
  consolidadaEm: null,
  fechadaEm: null,
  motivoReabertura: null,
});

describe('dinheiro em centavos', () => {
  it('formata só na apresentação, com separador brasileiro', () => {
    expect(reais(123456)).toBe('R$ 1.234,56');
    expect(reais(5)).toBe('R$ 0,05');
    expect(reais(-1050)).toBe('−R$ 10,50');
  });

  it('mostra proventos com + e deduções com −', () => {
    const provento = {
      codigo: 'SALARIO_BASE',
      evento: 'PROVENTO' as const,
      valor: 230000,
      base: null,
      tratamento: tratamentoPadrao,
    };
    const deducao = { ...provento, evento: 'DEDUCAO' as const, valor: 4050 };
    expect(reaisComSinal(provento)).toBe('+ R$ 2.300,00');
    expect(reaisComSinal(deducao)).toBe('− R$ 40,50');
  });

  it('soma líquidos e reconhece líquido negativo', () => {
    const linhas = [{ liquido: 100 }, { liquido: -30 }];
    expect(liquidoTotal(linhas)).toBe(70);
    expect(ehLiquidoNegativo({ liquido: -1 })).toBe(true);
    expect(ehLiquidoNegativo({ liquido: 0 })).toBe(false);
  });
});

const tratamentoPadrao = {
  tributavelInss: true,
  tributavelIrrf: true,
  baseFgts: true,
  indenizavel: false,
  compensavel: false,
};

describe('incidência da verba', () => {
  it('lista as bases que a verba alimenta', () => {
    expect(incidenciaVerba(tratamentoPadrao)).toBe('INSS · IRRF · FGTS');
    expect(
      incidenciaVerba({
        ...tratamentoPadrao,
        tributavelInss: false,
        tributavelIrrf: false,
        baseFgts: false,
        indenizavel: true,
      }),
    ).toBe('Indenizatória');
    expect(
      incidenciaVerba({
        ...tratamentoPadrao,
        tributavelInss: false,
        tributavelIrrf: false,
        baseFgts: false,
      }),
    ).toBe('Sem incidência');
  });
});

describe('meses e ações', () => {
  it('monta os doze meses e deixa vazio o que não foi criado', () => {
    const meses = mesesDoAno([comp(3, 'FECHADA')]);
    expect(meses).toHaveLength(12);
    expect(meses[2]?.competencia?.estado).toBe('FECHADA');
    expect(meses[0]?.competencia).toBeNull();
    expect(meses[11]?.nome).toBe('Dezembro');
  });

  it('o próximo passo muda com o estado', () => {
    expect(acaoDoMes(null)).toBe('Criar');
    expect(acaoDoMes(comp(1, 'ABERTA'))).toBe('Consolidar');
    expect(acaoDoMes(comp(1, 'CONSOLIDADA'))).toBe('Conferir');
    expect(acaoDoMes(comp(1, 'CALCULADA'))).toBe('Fechar');
    expect(acaoDoMes(comp(1, 'FECHADA'))).toBe('Ver');
  });
});

describe('totais das linhas', () => {
  it('soma proventos e deduções separados e o líquido', () => {
    const linhas = [
      {
        liquido: 7000,
        verbas: [
          { evento: 'PROVENTO' as const, valor: 10000 },
          { evento: 'DEDUCAO' as const, valor: 3000 },
        ],
      },
      { liquido: -500, verbas: [{ evento: 'PROVENTO' as const, valor: 500 }] },
    ];
    expect(totaisDasLinhas(linhas)).toEqual({
      proventos: 10500,
      deducoes: 3000,
      liquido: 6500,
    });
  });
});

describe('texto em centavos', () => {
  it('lê reais com ou sem máscara', () => {
    expect(centavosDoTexto('R$ 1.234,56')).toBe(123456);
    expect(centavosDoTexto('50')).toBe(5000);
    expect(centavosDoTexto('0,5')).toBe(50);
  });

  it('recusa vazio, zero e mais de duas casas', () => {
    expect(centavosDoTexto('')).toBeNull();
    expect(centavosDoTexto('0')).toBeNull();
    expect(centavosDoTexto('1,234')).toBeNull();
  });
});

describe('etapas da competência', () => {
  it('ABERTA: consolidar agora e o resto bloqueado', () => {
    expect(passosDaCompetencia('ABERTA').map((p) => p.situacao)).toEqual([
      'agora',
      'bloqueado',
      'bloqueado',
      'bloqueado',
    ]);
  });

  it('CONSOLIDADA: conferir e calcular agora, fechar bloqueado', () => {
    expect(passosDaCompetencia('CONSOLIDADA').map((p) => p.situacao)).toEqual([
      'feito',
      'agora',
      'agora',
      'bloqueado',
    ]);
  });

  it('CALCULADA: consolidar, conferir e calcular feitos; fechar agora', () => {
    expect(passosDaCompetencia('CALCULADA').map((p) => p.situacao)).toEqual([
      'feito',
      'feito',
      'feito',
      'agora',
    ]);
  });

  it('CALCULADA com líquido negativo: fechar fica bloqueado', () => {
    expect(
      passosDaCompetencia('CALCULADA', true).map((p) => p.situacao),
    ).toEqual(['feito', 'feito', 'feito', 'bloqueado']);
  });

  it('FECHADA: tudo feito', () => {
    expect(
      passosDaCompetencia('FECHADA').every((p) => p.situacao === 'feito'),
    ).toBe(true);
  });
});

describe('carimbo de data', () => {
  it('usa o fuso do escritório, não o do navegador', () => {
    // 2026-12-03T19:40Z é 16:40 em São Paulo (UTC-3).
    expect(dataHoraCurta('2026-12-03T19:40:00.000Z')).toBe('03/12 às 16:40');
  });
});

describe('rotuloVerba', () => {
  const codigosDoCatalogo = [
    'SALARIO_BASE',
    'HE50',
    'HE100',
    'ADICIONAL_NOTURNO',
    'INSALUBRIDADE',
    'PERICULOSIDADE',
    'DSR_HE',
    'FERIAS',
    'TERCO_FERIAS',
    'ABONO_FERIAS',
    'SALARIO_FAMILIA',
    'AFASTAMENTO_EMPRESA',
    'SALARIO_MATERNIDADE',
    'INDENIZADO',
    'INSS',
    'IRRF',
    'PENSAO',
    'FALTA',
    'DSR_FALTA',
    'VT',
    'BENEFICIO',
    'ADIANTAMENTO',
    'ESTORNO_FOLHA',
    'DECIMO_1A_PARCELA',
    'DECIMO_2A_PARCELA',
    'DECIMO_PROPORCIONAL',
    'DECIMO_INSS',
    'DECIMO_IRRF',
    'FERIAS_VENCIDAS',
    'FERIAS_PROPORCIONAIS',
    'AVISO_INDENIZADO',
    'AVISO_DESCONTADO',
    'SALDO_SALARIO',
  ];
  it('tem rótulo em português para toda verba do catálogo do servidor', () => {
    for (const codigo of codigosDoCatalogo) {
      // Fora do mapa o fallback devolve o código cru como código de exibição.
      expect(rotuloVerba(codigo).codigo, codigo).not.toBe(codigo);
    }
  });

  // Palavra por palavra iguais ao holerite-rotulos.ts do servidor (backend/src/folha).
  it('bate com o catálogo do holerite do servidor nas 11 verbas novas', () => {
    const esperado: Record<string, { codigo: string; descricao: string }> = {
      ESTORNO_FOLHA: { codigo: 'ESTORNO', descricao: 'Estorno de folha' },
      DECIMO_1A_PARCELA: {
        codigo: 'DEC_1A',
        descricao: '13º salário - 1ª parcela',
      },
      DECIMO_2A_PARCELA: {
        codigo: 'DEC_2A',
        descricao: '13º salário - 2ª parcela',
      },
      DECIMO_PROPORCIONAL: {
        codigo: 'DEC_PROP',
        descricao: '13º salário proporcional',
      },
      DECIMO_INSS: { codigo: 'DEC_INSS', descricao: 'INSS sobre 13º salário' },
      DECIMO_IRRF: { codigo: 'DEC_IRRF', descricao: 'IRRF sobre 13º salário' },
      FERIAS_VENCIDAS: { codigo: 'FER_VENC', descricao: 'Férias vencidas' },
      FERIAS_PROPORCIONAIS: {
        codigo: 'FER_PROP',
        descricao: 'Férias proporcionais',
      },
      AVISO_INDENIZADO: {
        codigo: 'AVISO_IND',
        descricao: 'Aviso prévio indenizado',
      },
      AVISO_DESCONTADO: {
        codigo: 'AVISO_DESC',
        descricao: 'Aviso prévio descontado',
      },
      SALDO_SALARIO: { codigo: 'SALDO_SAL', descricao: 'Saldo de salário' },
    };
    for (const [chave, rotulo] of Object.entries(esperado)) {
      expect(rotuloVerba(chave), chave).toEqual(rotulo);
    }
  });
});
