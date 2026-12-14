/* Build de produção (padrão do `ng build`). Troque os dois links pelos dos Google Forms do dono.
   O build FALHA enquanto algum link for placeholder ("SEU_ID") ou não for do Google Forms. */
export const environment: {
  readonly producao: boolean;
  readonly linksFormularios: { testeGratis: string; aviso: string };
} = {
  producao: true,
  linksFormularios: {
    testeGratis: 'https://forms.gle/LkfLgJAQBQ8Lq6Gr7',
    aviso: 'https://forms.gle/z1mjhcvTZZnwgCtJ8',
  },
};
