import { describe, expect, it } from 'vitest';
import { faixaDeAcesso } from './faixa-acesso';
import { ACESSO_LIBERADO, type Acesso } from '../dominio/assinatura';

const LINK = 'https://pagamento.exemplo/fatura/1';

describe('faixaDeAcesso', () => {
  it('liberada não tem faixa', () => {
    expect(faixaDeAcesso(ACESSO_LIBERADO, true)).toBeNull();
  });

  it('bloqueada não tem faixa (a tela própria cuida)', () => {
    const bloqueada: Acesso = {
      situacao: 'BLOQUEADO',
      diasDeAtraso: 6,
      urlPagamento: LINK,
    };
    expect(faixaDeAcesso(bloqueada, true)).toBeNull();
  });

  it('aviso para administrador com Pagar e contagem até leitura', () => {
    expect(
      faixaDeAcesso(
        { situacao: 'AVISO', diasDeAtraso: 0, urlPagamento: LINK },
        true,
      ),
    ).toEqual({
      texto: 'Fatura em atraso. Em 2 dias a conta vira somente leitura.',
      alerta: false,
      urlPagamento: LINK,
    });
  });

  it('somente leitura usa alerta e conta até o bloqueio, no singular no último dia', () => {
    expect(
      faixaDeAcesso(
        { situacao: 'SOMENTE_LEITURA', diasDeAtraso: 4, urlPagamento: LINK },
        true,
      ),
    ).toEqual({
      texto: 'Conta somente para leitura. Em 1 dia será bloqueada.',
      alerta: true,
      urlPagamento: LINK,
    });
  });

  it('outros papéis veem o texto de administrador e nenhum botão Pagar', () => {
    const faixa = faixaDeAcesso(
      { situacao: 'AVISO', diasDeAtraso: 1, urlPagamento: LINK },
      false,
    );
    expect(faixa?.texto).toBe(
      'Fatura em atraso. Em 1 dia a conta vira somente leitura. Fale com o administrador da conta.',
    );
    expect(faixa?.urlPagamento).toBeNull();
  });

  it('link sem https não vai para o botão', () => {
    const faixa = faixaDeAcesso(
      { situacao: 'AVISO', diasDeAtraso: 0, urlPagamento: 'http://x.exemplo' },
      true,
    );
    expect(faixa?.urlPagamento).toBeNull();
  });
});
