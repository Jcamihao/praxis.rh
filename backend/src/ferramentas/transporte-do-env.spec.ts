import { criarTransporteDoEnv } from './transporte-do-env';
import {
  ResendTransporte,
  TransporteDesligado,
} from '../mensageria/transporte';

describe('criarTransporteDoEnv', () => {
  it('sem chave: transporte desligado', () => {
    expect(criarTransporteDoEnv({})).toBeInstanceOf(TransporteDesligado);
  });

  it('com chave: Resend', () => {
    expect(
      criarTransporteDoEnv({ PRAXIS_RH_RESEND_API_KEY: 'k' }),
    ).toBeInstanceOf(ResendTransporte);
  });
});
