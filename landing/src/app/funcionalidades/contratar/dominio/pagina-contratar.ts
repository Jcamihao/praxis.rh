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
    'Preencha o formulário para testar o Praxis RH grátis por 14 dias.',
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
      'Preencha o formulário para testar grátis por 14 dias.',
    ),
    propriedade('og:image', URL_IMAGEM_COMPARTILHAMENTO),
  ],
  canonical: `${URL_SITE}/contratar/`,
  preloadsFonte: [],
};
