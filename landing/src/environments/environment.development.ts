/* Configuração de desenvolvimento (`ng serve`, `ng build --configuration development`, testes).
   Aceita placeholders: os botões abrem uma nova aba, nada é enviado. */
export const environment: {
  readonly producao: boolean;
  readonly linksFormularios: { testeGratis: string; aviso: string };
} = {
  producao: false,
  linksFormularios: {
    testeGratis: 'https://forms.gle/SEU_ID_TESTE_GRATIS',
    aviso: 'https://forms.gle/SEU_ID_AVISO',
  },
};
