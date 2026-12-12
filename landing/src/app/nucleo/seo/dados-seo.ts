export const URL_SITE = 'https://rh.praxishq.com.br';
export const URL_IMAGEM_COMPARTILHAMENTO = `${URL_SITE}/assets/img/og-image.png`;

export interface TagMeta {
  readonly chave: 'name' | 'property';
  readonly nome: string;
  readonly conteudo: string;
}

export interface DadosSeo {
  readonly titulo: string;
  readonly metas: readonly TagMeta[];
  readonly canonical?: string;
  readonly preloadsFonte: readonly string[];
  readonly jsonLd?: object;
}

export const nome = (nome: string, conteudo: string): TagMeta => ({
  chave: 'name',
  nome,
  conteudo,
});

export const propriedade = (nome: string, conteudo: string): TagMeta => ({
  chave: 'property',
  nome,
  conteudo,
});
