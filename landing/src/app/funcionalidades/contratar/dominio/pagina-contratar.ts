import {
  nome,
  propriedade,
  URL_IMAGEM_COMPARTILHAMENTO,
  URL_SITE,
  type DadosSeo,
} from '../../../nucleo/seo/dados-seo';

export const PAGINA_CONTRATAR = {
  titulo: 'Contratar · Praxis RH',
  descricao:
    'Envie os dados da sua empresa para abrirmos a sua conta no Praxis RH.',
  robots: 'noindex, nofollow',
} as const;

export const SEO_CONTRATAR: DadosSeo = {
  titulo: PAGINA_CONTRATAR.titulo,
  metas: [
    nome('description', PAGINA_CONTRATAR.descricao),
    nome('robots', PAGINA_CONTRATAR.robots),
    nome('referrer', 'no-referrer'),
    propriedade('og:title', 'Contratar o Praxis RH'),
    propriedade(
      'og:description',
      'Envie os dados da sua empresa para abrirmos a sua conta.',
    ),
    propriedade('og:image', URL_IMAGEM_COMPARTILHAMENTO),
  ],
  canonical: `${URL_SITE}/contratar/`,
  preloadsFonte: [],
};
