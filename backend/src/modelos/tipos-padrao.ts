// Tipos padrao de documento (contrato 2.3). Todo modelo novo nasce com estes sete, nesta ordem.
export const TIPOS_PADRAO: readonly { tipo: string; obrigatorio: boolean }[] = [
  { tipo: 'RG_CNH', obrigatorio: true },
  { tipo: 'CPF', obrigatorio: true },
  { tipo: 'COMPROVANTE_RESIDENCIA', obrigatorio: true },
  { tipo: 'FOTO_3X4', obrigatorio: false },
  { tipo: 'CTPS', obrigatorio: true },
  { tipo: 'TITULO_ELEITOR', obrigatorio: false },
  { tipo: 'CERTIDAO', obrigatorio: true },
];
