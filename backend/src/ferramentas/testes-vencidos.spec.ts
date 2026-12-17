import { todasFalharam, formatarSaida, executar } from './testes-vencidos';
import { ErroDeUso } from './criar-escritorio';
import type { TransporteEmail } from '../mensageria/transporte';

describe('todasFalharam (codigo de saida)', () => {
  it('nenhuma falha: ok', () => {
    expect(
      todasFalharam({
        vencidas: 2,
        avisadas: 2,
        falhas: 0,
        semDestinatario: 0,
      }),
    ).toBe(false);
  });

  it('uma avisada e uma falha: ok (so sai 1 se nenhuma deu certo)', () => {
    expect(
      todasFalharam({
        vencidas: 2,
        avisadas: 1,
        falhas: 1,
        semDestinatario: 0,
      }),
    ).toBe(false);
  });

  it('todas falharam: sai 1', () => {
    expect(
      todasFalharam({
        vencidas: 2,
        avisadas: 0,
        falhas: 2,
        semDestinatario: 0,
      }),
    ).toBe(true);
  });

  it('so sem destinatario: nao e falha', () => {
    expect(
      todasFalharam({
        vencidas: 1,
        avisadas: 0,
        falhas: 0,
        semDestinatario: 1,
      }),
    ).toBe(false);
  });
});

describe('formatarSaida (escritorio:testes-vencidos)', () => {
  it('so contagens, sem e-mail nem id', () => {
    expect(
      formatarSaida({
        vencidas: 3,
        avisadas: 2,
        falhas: 1,
        semDestinatario: 0,
      }),
    ).toBe('vencidas=3 avisadas=2 falhas=1 sem destinatario=0');
  });
});

describe('executar (escritorio:testes-vencidos)', () => {
  it('sem DATABASE_URL_OWNER: erro de configuracao antes de tocar o banco', async () => {
    const transporte: TransporteEmail = { enviar: jest.fn() };
    const erro: unknown = await executar({}, transporte).catch(
      (e: unknown) => e,
    );
    expect(erro).toBeInstanceOf(ErroDeUso);
    expect((erro as Error).message).toBe(
      'DATABASE_URL_OWNER ausente (papel praxis_rh_owner)',
    );
  });
});
