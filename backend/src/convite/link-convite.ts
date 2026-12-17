// Link do convite: "<urlApp sem barra final>/convite/<token>". Usado pelo service Nest e pelo terminal.
export const linkDoConvite = (token: string, urlApp: string): string =>
  `${urlApp.replace(/\/+$/, '')}/convite/${token}`;
