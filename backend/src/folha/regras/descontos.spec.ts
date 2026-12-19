import {
  autorizacaoValida,
  descontosConferem,
  descontosDaLinha,
  descontosDasVerbas,
  descricaoValida,
  limiteDeDescontos,
  AVISO_LIMITE_DESCONTOS,
  isTipoDesconto,
} from './descontos';

describe('limite de descontos sobre o bruto (hipotese 30%, CLT art. 462)', () => {
  it('limite e 30% do bruto, arredondado para baixo', () => {
    expect(limiteDeDescontos(100_000)).toBe(30_000);
    expect(limiteDeDescontos(333)).toBe(99);
  });

  it('exatamente no teto: aplica tudo, sem aviso', () => {
    const r = descontosDaLinha(100_000, [
      { tipo: 'UNIFORME', valor: 10_000 },
      { tipo: 'PLANO_SAUDE', valor: 20_000 },
    ]);
    expect(r.verbas).toEqual([
      { codigo: 'DESCONTO_UNIFORME', evento: 'DEDUCAO', valor: 10_000 },
      { codigo: 'DESCONTO_PLANO_SAUDE', evento: 'DEDUCAO', valor: 20_000 },
    ]);
    expect(r.avisos).toEqual([]);
  });

  it('um centavo acima do teto: o excedente nao e aplicado e sai com aviso', () => {
    const r = descontosDaLinha(100_000, [
      { tipo: 'UNIFORME', valor: 10_000 },
      { tipo: 'PLANO_SAUDE', valor: 20_001 },
    ]);
    expect(r.verbas).toEqual([
      { codigo: 'DESCONTO_UNIFORME', evento: 'DEDUCAO', valor: 10_000 },
      { codigo: 'DESCONTO_PLANO_SAUDE', evento: 'DEDUCAO', valor: 20_000 },
    ]);
    expect(r.avisos).toEqual([AVISO_LIMITE_DESCONTOS]);
  });

  it('um desconto so, acima do teto: aplica o que cabe e avisa', () => {
    const r = descontosDaLinha(10_000, [{ tipo: 'OUTROS', valor: 5_000 }]);
    expect(r.verbas).toEqual([
      { codigo: 'DESCONTO_OUTROS', evento: 'DEDUCAO', valor: 3_000 },
    ]);
    expect(r.avisos).toEqual([AVISO_LIMITE_DESCONTOS]);
  });

  it('sem aprovados: nada, sem aviso', () => {
    expect(descontosDaLinha(100_000, [])).toEqual({ verbas: [], avisos: [] });
  });

  it('dois uniformes aprovados somam na mesma verba', () => {
    const r = descontosDaLinha(100_000, [
      { tipo: 'UNIFORME', valor: 4_000 },
      { tipo: 'UNIFORME', valor: 6_000 },
    ]);
    expect(r.verbas).toEqual([
      { codigo: 'DESCONTO_UNIFORME', evento: 'DEDUCAO', valor: 10_000 },
    ]);
  });

  it('valor fora da faixa ou bruto invalido: erro', () => {
    expect(() =>
      descontosDaLinha(100_000, [{ tipo: 'UNIFORME', valor: 0 }]),
    ).toThrow('desconto invalido');
    expect(() => descontosDaLinha(-1, [])).toThrow('bruto invalido');
  });
});

describe('base do teto e liquido', () => {
  const salario = {
    codigo: 'SALARIO_BASE',
    evento: 'PROVENTO',
    valor: 100_000,
  };
  const familia = {
    codigo: 'SALARIO_FAMILIA',
    evento: 'PROVENTO',
    valor: 10_000,
  };

  it('salario-familia nao entra no bruto do teto', () => {
    const r = descontosDasVerbas(
      [salario, familia],
      [{ tipo: 'UNIFORME', valor: 30_001 }],
    );
    expect(r.verbas).toEqual([
      { codigo: 'DESCONTO_UNIFORME', evento: 'DEDUCAO', valor: 30_000 },
    ]);
    expect(r.avisos).toEqual([AVISO_LIMITE_DESCONTOS]);
  });

  it('desconto nunca passa do liquido que sobra: liquido nao fica negativo', () => {
    const r = descontosDasVerbas(
      [salario, { codigo: 'ADIANTAMENTO', evento: 'DEDUCAO', valor: 95_000 }],
      [{ tipo: 'OUTROS', valor: 20_000 }],
    );
    expect(r.verbas).toEqual([
      { codigo: 'DESCONTO_OUTROS', evento: 'DEDUCAO', valor: 5_000 },
    ]);
    expect(r.avisos).toEqual([AVISO_LIMITE_DESCONTOS]);
  });

  it('liquido ja zerado ou negativo: nada aplicado, com aviso', () => {
    const r = descontosDasVerbas(
      [salario, { codigo: 'ADIANTAMENTO', evento: 'DEDUCAO', valor: 120_000 }],
      [{ tipo: 'OUTROS', valor: 1 }],
    );
    expect(r).toEqual({ verbas: [], avisos: [AVISO_LIMITE_DESCONTOS] });
  });

  it('bruto zero: nada aplicado, com aviso; sem aprovados, sem aviso', () => {
    expect(descontosDaLinha(0, [{ tipo: 'UNIFORME', valor: 1 }])).toEqual({
      verbas: [],
      avisos: [AVISO_LIMITE_DESCONTOS],
    });
    expect(descontosDaLinha(0, [])).toEqual({ verbas: [], avisos: [] });
  });

  it('ordem fixa e corte parcial no meio: UNIFORME inteiro, PLANO_SAUDE cortado, OUTROS zero', () => {
    const r = descontosDaLinha(100_000, [
      { tipo: 'OUTROS', valor: 5_000 },
      { tipo: 'PLANO_SAUDE', valor: 25_000 },
      { tipo: 'UNIFORME', valor: 10_000 },
    ]);
    expect(r.verbas).toEqual([
      { codigo: 'DESCONTO_UNIFORME', evento: 'DEDUCAO', valor: 10_000 },
      { codigo: 'DESCONTO_PLANO_SAUDE', evento: 'DEDUCAO', valor: 20_000 },
    ]);
  });

  it('ignora descontos ja gravados na linha ao reconstruir a base', () => {
    const r = descontosDasVerbas(
      [
        salario,
        { codigo: 'DESCONTO_UNIFORME', evento: 'DEDUCAO', valor: 9_999 },
      ],
      [{ tipo: 'UNIFORME', valor: 5_000 }],
    );
    expect(r.verbas[0].valor).toBe(5_000);
  });

  it('conferencia: salario-familia fora do bruto muda o esperado', () => {
    expect(
      descontosConferem(
        [
          salario,
          familia,
          { codigo: 'DESCONTO_UNIFORME', evento: 'DEDUCAO', valor: 33_000 },
        ],
        [{ tipo: 'UNIFORME', valor: 33_000 }],
      ),
    ).toBe(false);
  });
});

describe('conferencia do fechamento', () => {
  const proventos = {
    codigo: 'SALARIO_BASE',
    evento: 'PROVENTO',
    valor: 100_000,
  };

  it('confere quando a linha tem o que os aprovados dariam', () => {
    expect(
      descontosConferem(
        [
          proventos,
          { codigo: 'DESCONTO_UNIFORME', evento: 'DEDUCAO', valor: 5_000 },
        ],
        [{ tipo: 'UNIFORME', valor: 5_000 }],
      ),
    ).toBe(true);
  });

  it('nao confere: aprovado depois do calculo', () => {
    expect(
      descontosConferem([proventos], [{ tipo: 'UNIFORME', valor: 5_000 }]),
    ).toBe(false);
  });

  it('nao confere: cancelado depois do calculo (linha ainda tem o desconto)', () => {
    expect(
      descontosConferem(
        [
          proventos,
          { codigo: 'DESCONTO_PLANO_SAUDE', evento: 'DEDUCAO', valor: 2_000 },
        ],
        [],
      ),
    ).toBe(false);
  });

  it('nao confere: composicao trocada com o mesmo total', () => {
    expect(
      descontosConferem(
        [
          proventos,
          { codigo: 'DESCONTO_UNIFORME', evento: 'DEDUCAO', valor: 2_000 },
        ],
        [{ tipo: 'PLANO_SAUDE', valor: 2_000 }],
      ),
    ).toBe(false);
  });
});

describe('regras de entrada', () => {
  it('OUTROS exige descricao; os demais nao', () => {
    expect(descricaoValida('OUTROS', undefined)).toBe(false);
    expect(descricaoValida('OUTROS', '   ')).toBe(false);
    expect(descricaoValida('OUTROS', 'Caneca')).toBe(true);
    expect(descricaoValida('UNIFORME', undefined)).toBe(true);
  });

  it('autorizacao: data real e nao futura', () => {
    expect(autorizacaoValida('2026-12-18', '2026-12-19')).toBe(true);
    expect(autorizacaoValida('2026-12-19', '2026-12-19')).toBe(true);
    expect(autorizacaoValida('2026-12-20', '2026-12-19')).toBe(false);
    expect(autorizacaoValida('2026-02-30', '2026-12-19')).toBe(false);
  });

  it('tipo fora do catalogo e recusado', () => {
    expect(isTipoDesconto('UNIFORME')).toBe(true);
    expect(isTipoDesconto('PIX')).toBe(false);
  });
});
