import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { Meta, Title } from '@angular/platform-browser';
import { beforeEach, describe, expect, it } from 'vitest';
import { SEO_CONTRATAR } from '../../funcionalidades/contratar/dominio/pagina-contratar';
import { PERGUNTAS } from '../../funcionalidades/landing/dominio/perguntas';
import { SEO_LANDING } from '../../funcionalidades/landing/dominio/seo-landing';
import { nome, type DadosSeo } from './dados-seo';
import { ServicoSeo } from './servico-seo';

interface Bloco {
  '@type': string;
  mainEntity: { name: string }[];
}

describe('ServicoSeo', () => {
  let servico: ServicoSeo;
  let cabeca: HTMLHeadElement;

  const conteudo = (seletor: string): string | null | undefined =>
    TestBed.inject(Meta).getTag(seletor)?.content;
  const jsonLds = (): Element[] => [
    ...cabeca.querySelectorAll('script[type="application/ld+json"]'),
  ];

  beforeEach(() => {
    servico = TestBed.inject(ServicoSeo);
    cabeca = TestBed.inject(DOCUMENT).head;
    cabeca.querySelectorAll('[data-prax-seo]').forEach((el) => el.remove());
  });

  it('landing: título, descrição, robots index e canonical absoluto', () => {
    servico.aplicar(SEO_LANDING);
    expect(TestBed.inject(Title).getTitle()).toBe(SEO_LANDING.titulo);
    expect(conteudo('name="robots"')).toBe('index, follow');
    expect(conteudo('name="description"')).toContain(
      'Teste grátis por 14 dias',
    );
    expect(conteudo('property="og:url"')).toBe('https://rh.praxishq.com.br/');
    expect(
      cabeca.querySelector('link[rel="canonical"]')?.getAttribute('href'),
    ).toBe('https://rh.praxishq.com.br/');
  });

  it('landing: 3 blocos JSON-LD num só script parseável, FAQ vem de PERGUNTAS', () => {
    servico.aplicar(SEO_LANDING);
    const scripts = jsonLds();
    expect(scripts.length).toBe(1);
    const grafo = (
      JSON.parse(scripts[0].textContent ?? '') as { '@graph': Bloco[] }
    )['@graph'];
    expect(grafo.map((b) => b['@type'])).toEqual([
      'Organization',
      'SoftwareApplication',
      'FAQPage',
    ]);
    expect(grafo[2].mainEntity.length).toBe(PERGUNTAS.length);
    expect(grafo[2].mainEntity[0].name).toBe(PERGUNTAS[0].pergunta);
  });

  it('contratar: noindex, sem JSON-LD, canonical da própria página', () => {
    servico.aplicar(SEO_LANDING);
    servico.aplicar(SEO_CONTRATAR);
    expect(TestBed.inject(Title).getTitle()).toBe('Contratar · Praxis RH');
    expect(conteudo('name="robots"')).toBe('noindex, nofollow');
    expect(conteudo('name="referrer"')).toBe('no-referrer');
    expect(jsonLds().length).toBe(0);
    expect(cabeca.querySelectorAll('link[rel="canonical"]').length).toBe(1);
    expect(
      cabeca.querySelector('link[rel="canonical"]')?.getAttribute('href'),
    ).toBe('https://rh.praxishq.com.br/contratar/');
    expect(cabeca.querySelectorAll('link[rel="preload"]').length).toBe(0);
  });

  it('escapa < no JSON-LD sem quebrar o script', () => {
    const dados: DadosSeo = {
      titulo: 't',
      metas: [nome('description', 'd')],
      preloadsFonte: [],
      jsonLd: { texto: '</script><img src=x>' },
    };
    servico.aplicar(dados);
    const script = jsonLds()[0];
    expect(script.textContent).not.toContain('<');
    expect(script.querySelector('img')).toBeNull();
    expect(
      (JSON.parse(script.textContent ?? '') as { texto: string }).texto,
    ).toBe('</script><img src=x>');
  });
});
