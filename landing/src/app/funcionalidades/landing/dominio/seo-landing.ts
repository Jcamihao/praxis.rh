import {
  nome,
  propriedade,
  URL_IMAGEM_COMPARTILHAMENTO,
  URL_SITE,
  type DadosSeo,
} from '../../../nucleo/seo/dados-seo';
import { EMAIL_CONTATO } from './contato';
import { PERGUNTAS } from './perguntas';

const TITULO =
  'Praxis RH · RH organizado, do primeiro dia ao ponto de cada mês';
const DESCRICAO_CURTA =
  'Admissão, cadastro de pessoas, férias e ponto num só lugar, feito para quem cuida de gente.';
const DESCRICAO = `${DESCRICAO_CURTA} Agende uma demonstração do Praxis RH.`;
const URL_PAGINA = `${URL_SITE}/`;
const ID_ORGANIZACAO = `${URL_SITE}/#org`;

const jsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization',
      '@id': ID_ORGANIZACAO,
      name: 'Praxis',
      url: URL_PAGINA,
      email: EMAIL_CONTATO,
      logo: `${URL_SITE}/assets/img/apple-touch-icon.png`,
    },
    {
      '@type': 'SoftwareApplication',
      name: 'Praxis RH',
      url: URL_PAGINA,
      applicationCategory: 'BusinessApplication',
      operatingSystem: 'Navegador',
      inLanguage: 'pt-BR',
      description: DESCRICAO_CURTA,
      publisher: { '@id': ID_ORGANIZACAO },
    },
    {
      '@type': 'FAQPage',
      mainEntity: PERGUNTAS.map((item) => ({
        '@type': 'Question',
        name: item.pergunta,
        acceptedAnswer: { '@type': 'Answer', text: item.resposta },
      })),
    },
  ],
};

export const SEO_LANDING: DadosSeo = {
  titulo: TITULO,
  metas: [
    nome('description', DESCRICAO),
    nome('robots', 'index, follow'),
    propriedade('og:url', URL_PAGINA),
    propriedade('og:title', TITULO),
    propriedade('og:description', DESCRICAO_CURTA),
    propriedade('og:image', URL_IMAGEM_COMPARTILHAMENTO),
    propriedade('og:image:width', '1200'),
    propriedade('og:image:height', '630'),
    propriedade(
      'og:image:alt',
      'praxis.rh: RH organizado, do primeiro dia ao ponto de cada mês.',
    ),
    nome('twitter:title', TITULO),
    nome('twitter:description', DESCRICAO_CURTA),
    nome('twitter:image', URL_IMAGEM_COMPARTILHAMENTO),
  ],
  canonical: URL_PAGINA,
  preloadsFonte: ['red-hat-text-latin-400-normal.woff2'],
  jsonLd,
};
