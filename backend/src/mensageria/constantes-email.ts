// Constantes de identidade dos e-mails do sistema (fonte unica; contato provisorio).
export const EMAIL_CONTATO = 'tech.praxis.hq@gmail.com';
export const SITE_PRAXIS = 'praxishq.com.br';
export const SITE_APP = 'rh.praxishq.com.br';
export const URL_BASE_APP_PADRAO = 'https://rh.praxishq.com.br';

// Lida em tempo de chamada (o e2e pode apontar outro valor).
export function urlBaseApp(): string {
  return (process.env.PRAXIS_RH_URL_APP ?? URL_BASE_APP_PADRAO).replace(
    /\/+$/,
    '',
  );
}
