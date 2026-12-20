import {
  competenciaParaData,
  decidirPagamento,
  ErroDeRegraFatura,
  inicioDoDiaCivilSP,
  podeEstenderVencimento,
  validarDiaCivil,
  validarMotivo,
  validarUrlHttps,
  validarValorCentavos,
} from './regras-fatura';

describe('validarValorCentavos', () => {
  it('aceita 1 e o maximo de 32 bits', () => {
    expect(validarValorCentavos('1')).toBe(1);
    expect(validarValorCentavos('2147483647')).toBe(2147483647);
  });

  it.each(['0', '-5', '1.5', 'abc', '', '2147483648'])(
    'recusa %p sem ecoar o valor',
    (texto) => {
      expect(() => validarValorCentavos(texto)).toThrow(ErroDeRegraFatura);
    },
  );
});

describe('validarDiaCivil', () => {
  it('aceita dia real, inclusive 29/02 em ano bissexto', () => {
    expect(validarDiaCivil('2028-02-29', 'vencimento')).toBe('2028-02-29');
  });

  it.each(['2026-02-29', '2026-13-01', '2026-1-5', '20260105'])(
    'recusa %p',
    (texto) => {
      expect(() => validarDiaCivil(texto, 'vencimento')).toThrow(
        ErroDeRegraFatura,
      );
    },
  );
});

describe('validarUrlHttps', () => {
  it('aceita https', () => {
    expect(validarUrlHttps('https://pagamento.test/x')).toBe(
      'https://pagamento.test/x',
    );
  });

  it('recusa url com mais de 2048 caracteres', () => {
    expect(() => validarUrlHttps('https://a.test/' + 'x'.repeat(2048))).toThrow(
      ErroDeRegraFatura,
    );
  });

  it.each(['http://pagamento.test/x', 'pagamento.test', 'javascript:1'])(
    'recusa %p',
    (texto) => {
      expect(() => validarUrlHttps(texto)).toThrow(ErroDeRegraFatura);
    },
  );
});

describe('validarMotivo', () => {
  it('apara espacos e recusa vazio, quebra de linha e mais de 200 caracteres', () => {
    expect(validarMotivo('  acordo  ')).toBe('acordo');
    expect(() => validarMotivo('   ')).toThrow(ErroDeRegraFatura);
    expect(() => validarMotivo('a\nb')).toThrow(ErroDeRegraFatura);
    expect(() => validarMotivo('x'.repeat(201))).toThrow(ErroDeRegraFatura);
  });
});

describe('decidirPagamento', () => {
  it.each([
    ['ABERTA', 'PAGAR'],
    ['VENCIDA', 'PAGAR'],
    ['PAGA', 'JA_PAGA'],
    ['CANCELADA', 'RECUSAR'],
  ])('%s -> %s', (situacao, esperado) => {
    expect(decidirPagamento(situacao)).toBe(esperado);
  });
});

describe('podeEstenderVencimento', () => {
  const vence = new Date('2026-12-10T00:00:00.000Z');
  const depois = new Date('2026-12-11T00:00:00.000Z');

  it('so para frente, em fatura em aberto', () => {
    expect(podeEstenderVencimento('VENCIDA', vence, depois)).toBe(true);
    expect(podeEstenderVencimento('ABERTA', vence, vence)).toBe(false);
    expect(podeEstenderVencimento('ABERTA', vence, new Date(0))).toBe(false);
    expect(podeEstenderVencimento('PAGA', vence, depois)).toBe(false);
    expect(podeEstenderVencimento('CANCELADA', vence, depois)).toBe(false);
  });
});

describe('datas do contrato', () => {
  it('competencia vira dia 1 em UTC e meia-noite de SP vira 03:00 UTC', () => {
    expect(competenciaParaData('2026-12').toISOString()).toBe(
      '2026-12-01T00:00:00.000Z',
    );
    expect(inicioDoDiaCivilSP('2026-12-10').toISOString()).toBe(
      '2026-12-10T03:00:00.000Z',
    );
  });
});
