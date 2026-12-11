/** Seletores iguais nos dois lados: o Angular precisa reproduzir a estrutura da referência. */
export type MapaSecoes = Readonly<Record<string, string>>;

export const SECOES_LANDING: MapaSecoes = {
  navbar: '#topo-nav',
  topo: 'main > .hero',
  problema: '#problema',
  modulos: '#modulos',
  'como-funciona': '#como-funciona',
  'em-breve': '#em-breve',
  seguranca: '#seguranca',
  perguntas: '#perguntas',
  'chamada-final': 'main > .cta',
  rodape: 'footer',
};

export const SECOES_CONTRATAR: MapaSecoes = {
  navbar: '#topo-nav',
  cabecalho: '.page-head',
  formulario: '.form-wrap',
  rodape: 'footer',
};

export const ROTAS = [
  { rota: '/', nome: 'landing', secoes: SECOES_LANDING },
  { rota: '/contratar/', nome: 'contratar', secoes: SECOES_CONTRATAR },
] as const;
