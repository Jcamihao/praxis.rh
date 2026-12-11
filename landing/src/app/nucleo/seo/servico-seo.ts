import { DOCUMENT } from '@angular/common';
import { inject, Injectable, Renderer2, RendererFactory2 } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import type { DadosSeo } from './dados-seo';
import { serializarJsonLd } from './serializar-json-ld';

const MARCA = 'data-prax-seo';
const PREFIXO_FONTE = '/assets/fonts/';

@Injectable({ providedIn: 'root' })
export class ServicoSeo {
  private readonly documento = inject(DOCUMENT);
  private readonly titulo = inject(Title);
  private readonly meta = inject(Meta);
  private readonly renderizador: Renderer2 = inject(
    RendererFactory2,
  ).createRenderer(null, null);

  aplicar(dados: DadosSeo): void {
    this.titulo.setTitle(dados.titulo);
    for (const tag of dados.metas) {
      this.meta.updateTag({ [tag.chave]: tag.nome, content: tag.conteudo });
    }
    this.removerMarcados();
    if (dados.canonical) {
      this.adicionarLink({ rel: 'canonical', href: dados.canonical });
    }
    for (const arquivo of dados.preloadsFonte) {
      this.adicionarLink({
        rel: 'preload',
        href: `${PREFIXO_FONTE}${arquivo}`,
        as: 'font',
        type: 'font/woff2',
        crossorigin: '',
      });
    }
    if (dados.jsonLd) {
      this.adicionarJsonLd(dados.jsonLd);
    }
  }

  private removerMarcados(): void {
    const marcados = this.documento.head.querySelectorAll(`[${MARCA}]`);
    marcados.forEach((elemento) =>
      this.renderizador.removeChild(this.documento.head, elemento),
    );
  }

  private adicionarLink(atributos: Readonly<Record<string, string>>): void {
    const link = this.documento.createElement('link');
    for (const [chave, valor] of Object.entries(atributos)) {
      this.renderizador.setAttribute(link, chave, valor);
    }
    this.anexar(link);
  }

  private adicionarJsonLd(dados: object): void {
    const script = this.documento.createElement('script');
    this.renderizador.setAttribute(script, 'type', 'application/ld+json');
    this.renderizador.appendChild(
      script,
      this.renderizador.createText(serializarJsonLd(dados)),
    );
    this.anexar(script);
  }

  private anexar(elemento: Element): void {
    this.renderizador.setAttribute(elemento, MARCA, '');
    this.renderizador.appendChild(this.documento.head, elemento);
  }
}
