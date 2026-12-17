import {
  ResendTransporte,
  TransporteDesligado,
  type TransporteEmail,
} from '../mensageria/transporte';

// Transporte escolhido por env: sem PRAXIS_RH_RESEND_API_KEY vira TransporteDesligado (nada quebra).
export function criarTransporteDoEnv(env: NodeJS.ProcessEnv): TransporteEmail {
  const apiKey = env.PRAXIS_RH_RESEND_API_KEY;
  if (!apiKey) return new TransporteDesligado();
  return new ResendTransporte({
    url: env.PRAXIS_RH_RESEND_URL ?? 'https://api.resend.com/emails',
    apiKey,
    de: env.PRAXIS_RH_MENSAGERIA_DE ?? 'no-reply@praxishq.com.br',
  });
}
