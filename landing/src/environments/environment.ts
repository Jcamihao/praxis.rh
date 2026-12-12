/* Build de produção (padrão do `ng build`). Troque os dois links pelos dos Google Forms do dono.
   O build FALHA enquanto algum link for placeholder ("SEU_ID") ou não for do Google Forms. */
export const environment: {
  readonly producao: boolean;
  readonly linksFormularios: { demonstracao: string; aviso: string };
} = {
  producao: true,
  linksFormularios: {
    demonstracao: 'https://forms.gle/SEU_ID_DEMONSTRACAO',
    aviso: 'https://forms.gle/SEU_ID_AVISO',
  },
};
