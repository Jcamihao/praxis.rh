import { describe, expect, it } from 'vitest';
import {
  cartaoDaPessoa,
  diasDeAjusteTardio,
  temAvisoAjusteTardio,
  type ConsolidacaoPessoa,
} from './consolidacao';

describe('cartaoDaPessoa', () => {
  const pessoa = { nome: 'Ana Souza', cargo: 'Padreiro' };

  it('monta o cartão com os números da consolidação', () => {
    const cartao = cartaoDaPessoa(
      {
        vinculoId: 'v1',
        dados: {
          vinculoId: 'v1',
          horasCompensadasMinutos: 130,
          horasExcedentesMinutos: 60,
          minutosHeAcimaDoTeto: 90,
          ajustesTardios: 2,
        },
      },
      pessoa,
      'Acme Ltda',
    );
    expect(cartao).toEqual({
      vinculoId: 'v1',
      nome: 'Ana Souza',
      funcao: 'Padreiro · Acme Ltda',
      compensadas: '2:10',
      excedentes: '1:00',
      acimaDoTeto: '1:30',
      temAcimaDoTeto: true,
      ajustesTardios: '2 dias',
    });
  });

  it('dado antigo sem os campos novos conta zero, nunca NaN', () => {
    const consolidacao = {
      vinculoId: 'v1',
      dados: { vinculoId: 'v1' },
    } as ConsolidacaoPessoa;
    const cartao = cartaoDaPessoa(consolidacao, pessoa, 'Acme Ltda');
    expect(cartao.compensadas).toBe('0:00');
    expect(cartao.excedentes).toBe('0:00');
    expect(cartao.acimaDoTeto).toBe('0:00');
    expect(cartao.temAcimaDoTeto).toBe(false);
    expect(cartao.ajustesTardios).toBe(diasDeAjusteTardio(0));
  });
});

describe('temAvisoAjusteTardio', () => {
  it('reconhece o aviso do servidor, em qualquer caixa', () => {
    expect(
      temAvisoAjusteTardio(['Ajuste tardio de 2026-11: acertar por estorno']),
    ).toBe(true);
    expect(temAvisoAjusteTardio(['competencia consolidada'])).toBe(false);
  });
});
