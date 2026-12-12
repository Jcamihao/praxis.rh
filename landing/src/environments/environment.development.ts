/* Configuração de desenvolvimento (`ng serve`, `ng build --configuration development`, testes).
   Aceita placeholders: os botões abrem uma nova aba, nada é enviado. */
export const environment: {
  readonly producao: boolean;
  readonly linksFormularios: { demonstracao: string; aviso: string };
} = {
  producao: false,
  linksFormularios: {
    demonstracao: 'https://forms.gle/SEU_ID_DEMONSTRACAO',
    aviso: 'https://forms.gle/SEU_ID_AVISO',
  },
};
