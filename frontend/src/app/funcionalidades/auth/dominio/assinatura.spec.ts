import { describe, expect, it } from 'vitest';
import {
  ACESSO_LIBERADO,
  acessoDo,
  diasParaProximaSituacao,
  lerDadosSuspensao,
  textoDias,
  urlPagamentoSegura,
  type Acesso,
} from './assinatura';

const aviso = (diasDeAtraso: number): Acesso => ({
  situacao: 'AVISO',
  diasDeAtraso,
  urlPagamento: null,
});
const leitura = (diasDeAtraso: number): Acesso => ({
  situacao: 'SOMENTE_LEITURA',
  diasDeAtraso,
  urlPagamento: null,
});

describe('diasParaProximaSituacao', () => {
  it('aviso: dias até virar somente leitura (dia 2)', () => {
    expect(diasParaProximaSituacao(aviso(0))).toBe(2);
    expect(diasParaProximaSituacao(aviso(1))).toBe(1);
  });

  it('somente leitura: dias até bloqueio (dia 5)', () => {
    expect(diasParaProximaSituacao(leitura(2))).toBe(3);
    expect(diasParaProximaSituacao(leitura(3))).toBe(2);
    expect(diasParaProximaSituacao(leitura(4))).toBe(1);
  });

  it('nunca zero: fora da faixa vira 1', () => {
    expect(diasParaProximaSituacao(leitura(5))).toBe(1);
  });

  it('liberada e bloqueada não têm próxima situação', () => {
    expect(diasParaProximaSituacao(ACESSO_LIBERADO)).toBeNull();
    expect(
      diasParaProximaSituacao({
        situacao: 'BLOQUEADO',
        diasDeAtraso: 6,
        urlPagamento: null,
      }),
    ).toBeNull();
  });
});

describe('textoDias', () => {
  it('singular para 1 dia e plural para os demais', () => {
    expect(textoDias(1)).toBe('1 dia');
    expect(textoDias(2)).toBe('2 dias');
  });
});

describe('urlPagamentoSegura', () => {
  it('aceita só https', () => {
    expect(urlPagamentoSegura('https://pagamento.exemplo/fatura/1')).toBe(
      'https://pagamento.exemplo/fatura/1',
    );
    expect(urlPagamentoSegura('http://pagamento.exemplo')).toBeNull();
    expect(urlPagamentoSegura('javascript:alert(1)')).toBeNull();
    expect(urlPagamentoSegura('não é url')).toBeNull();
    expect(urlPagamentoSegura(undefined)).toBeNull();
    expect(urlPagamentoSegura(42)).toBeNull();
  });
});

describe('acessoDo', () => {
  it('perfil sem acesso (sem assinatura) conta como liberado', () => {
    expect(acessoDo({})).toEqual(ACESSO_LIBERADO);
    expect(acessoDo(null)).toEqual(ACESSO_LIBERADO);
  });

  it('usa o acesso do perfil quando vem', () => {
    expect(acessoDo({ acesso: aviso(1) })).toEqual(aviso(1));
  });
});

describe('lerDadosSuspensao', () => {
  it('sem estado (recarregou sem dado) não inventa código nem link', () => {
    expect(lerDadosSuspensao(null)).toEqual({
      codigo: null,
      urlPagamento: null,
    });
  });

  it('lê código e link https do estado', () => {
    expect(
      lerDadosSuspensao({
        codigo: 'ASSINATURA_CANCELADA',
        urlPagamento: 'https://p.exemplo',
      }),
    ).toEqual({
      codigo: 'ASSINATURA_CANCELADA',
      urlPagamento: 'https://p.exemplo',
    });
  });

  it('descarta link que não é https', () => {
    expect(
      lerDadosSuspensao({ codigo: 'X', urlPagamento: 'http://p.exemplo' })
        .urlPagamento,
    ).toBeNull();
  });
});
