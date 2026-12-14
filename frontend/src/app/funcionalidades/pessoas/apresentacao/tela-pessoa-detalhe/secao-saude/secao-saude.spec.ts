import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { SecaoSaude } from './secao-saude';

const aso = (extra: object) => ({
  id: 'a1',
  vinculoId: 'v1',
  tipo: 'PERIODICO',
  realizadaEm: '2025-12-31',
  resultado: 'APTO',
  emissor: 'Dra. Ana CRM 123',
  observacao: null,
  arquivoId: null,
  corrigida: false,
  corrigindoId: null,
  derive: { venceEm: '2026-12-31', adiadoPara: null, causaAdiamento: null },
  ...extra,
});

describe('SecaoSaude', () => {
  async function montar(respostas: {
    asos?: object[];
    afastamentos?: object[];
    cats?: object[];
    falha?: boolean;
  }) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(SecaoSaude);
    fixture.componentRef.setInput('vinculoId', 'v1');
    fixture.detectChanges();
    const corpo = (itens: object[] = []) => ({ itens, ilegiveis: 0 });
    const asos = http.expectOne((r) => r.url === '/dp/asos');
    const afast = http.expectOne((r) => r.url === '/dp/afastamentos');
    const cats = http.expectOne((r) => r.url === '/dp/cats');
    expect(asos.request.params.get('vinculoId')).toBe('v1');
    expect(afast.request.params.get('vinculoId')).toBe('v1');
    if (respostas.falha) {
      asos.flush(null, { status: 500, statusText: 'x' });
    } else {
      asos.flush(corpo(respostas.asos));
    }
    afast.flush(corpo(respostas.afastamentos));
    cats.flush(corpo(respostas.cats));
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  const linhas = (el: HTMLElement, secao: string) =>
    [
      ...el
        .querySelector(`[aria-labelledby="${secao}"]`)!
        .querySelectorAll('prax-linha-pessoa-dp'),
    ].map((l) => l.textContent?.replace(/\s+/g, ' ').trim());

  it('mostra ASO (sem os corrigidos), afastamento e só as CAT do vínculo', async () => {
    const { el } = await montar({
      asos: [aso({}), aso({ id: 'a0', corrigida: true })],
      afastamentos: [
        {
          id: 'f1',
          vinculoId: 'v1',
          especie: 'ACIDENTE_TRABALHO',
          inicio: '2026-12-01',
          fim: null,
        },
      ],
      cats: [
        {
          id: 'c1',
          vinculoId: 'v1',
          tipo: 'TRABALHO',
          ocorridoEm: '2026-12-01T09:15:00.000Z',
          enviadoEm: null,
        },
        {
          id: 'c2',
          vinculoId: 'outro',
          tipo: 'TRAJE',
          ocorridoEm: '2026-12-02T09:15:00.000Z',
          enviadoEm: null,
        },
      ],
    });

    expect(linhas(el, 'titulo-saude-afastamentos')).toEqual([
      expect.stringContaining('Acidente de trabalho'),
    ]);
    expect(linhas(el, 'titulo-saude-afastamentos')[0]).toContain(
      'Desde 01/12/2026',
    );
    expect(linhas(el, 'titulo-saude-afastamentos')[0]).toContain('Aberto');
    const asoLinhas = linhas(el, 'titulo-saude-aso');
    expect(asoLinhas).toHaveLength(1);
    expect(asoLinhas[0]).toContain('Periódico');
    expect(asoLinhas[0]).toContain('31/12/2025');
    expect(asoLinhas[0]).toContain('31/12/2026');
    expect(asoLinhas[0]).toContain('Apto');
    const cat = linhas(el, 'titulo-saude-cat');
    expect(cat).toHaveLength(1);
    expect(cat[0]).toContain('01/12/2026 09:15');
    expect(cat[0]).toContain('Em aberto');
  });

  it('links levam às telas do DP e Registrar ASO leva o vínculo', async () => {
    const { el } = await montar({
      asos: [aso({})],
      afastamentos: [
        {
          id: 'f1',
          vinculoId: 'v1',
          especie: 'OUTRA',
          inicio: '2026-12-01',
          fim: '2026-12-10',
        },
      ],
    });
    const href = (rotulo: string) =>
      [...el.querySelectorAll('a')]
        .find((a) => a.getAttribute('aria-label')?.startsWith(rotulo))
        ?.getAttribute('href');
    expect(href('Ver afastamento')).toBe('/dp/afastamentos/f1');
    expect(href('Ver ASO')).toBe('/dp/aso/a1');
    const registrar = [...el.querySelectorAll('a')].find((a) =>
      a.textContent?.includes('Registrar ASO'),
    );
    expect(registrar?.getAttribute('href')).toBe('/dp/aso?novo=v1');
  });

  it('rótulo "Dado de saúde" em afastamentos e ASO', async () => {
    const { el } = await montar({});
    expect(el.querySelectorAll('prax-rotulo-saude')).toHaveLength(2);
  });

  it('sem nada: estados vazios e Registrar ASO', async () => {
    const { el } = await montar({});
    const texto = el.textContent ?? '';
    expect(texto).toContain('Nenhum afastamento.');
    expect(texto).toContain('Nenhum ASO.');
    expect(texto).toContain('Nenhuma CAT.');
    expect(texto).toContain('Registrar ASO');
  });

  it('erro de carga mostra o aviso e Tentar de novo', async () => {
    const { el } = await montar({ falha: true });
    expect(el.textContent).toContain(
      'Não deu para carregar a saúde da pessoa. Tente de novo.',
    );
    expect(el.textContent).toContain('Tentar de novo');
  });
});
