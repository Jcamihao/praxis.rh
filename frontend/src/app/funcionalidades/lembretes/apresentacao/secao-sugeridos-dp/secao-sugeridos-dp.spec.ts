import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { PessoasDoDp } from '../../../dp/aplicacao/pessoas-do-dp';
import type { PendenciaDto } from '../../../dp/dominio/pendencia';
import { SecaoSugeridosDp } from './secao-sugeridos-dp';

const sugerida: PendenciaDto = {
  id: '11111111-1111-4111-8111-111111111111',
  origem: 'ASO_RETORNO',
  titulo: 'ASO de retorno pendente',
  venceEm: '2099-12-18',
  estado: 'SUGERIDA',
  empresaClienteId: 'e1',
  pessoaId: 'p1',
  vinculoId: 'v1',
  lembreteId: null,
  decididoEm: null,
  resolvidoEm: null,
};

describe('SecaoSugeridosDp', () => {
  async function montar() {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: PessoasDoDp,
          useValue: { carregar: () => Promise.reject(new Error('x')) },
        },
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(SecaoSugeridosDp);
    const aceitou = vi.fn();
    fixture.componentInstance.aceitou.subscribe(aceitou);
    fixture.detectChanges();
    const pedidos = http.match((r) => r.url === '/lembretes/sugeridos');
    for (const p of pedidos)
      p.flush(p.request.params.get('estado') === 'SUGERIDA' ? [sugerida] : []);
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, http, aceitou, el: fixture.nativeElement as HTMLElement };
  }

  it('pede os quatro estados e mostra o cartão com link, Aceitar e Dispensar', async () => {
    const { el } = await montar();
    expect(el.querySelector('h2')?.textContent).toContain('Sugeridos');
    expect(el.querySelector('article h3')?.textContent).toContain(
      'ASO de retorno pendente',
    );
    expect(el.querySelector('prax-pilula-dp')?.textContent).toContain(
      'Sugerida',
    );
    const link = el.querySelector('a.acao-linha') as HTMLAnchorElement;
    expect(link.textContent?.trim()).toBe('Registrar ASO');
    expect(link.getAttribute('href')).toBe('/dp/aso?novo=v1');
    const botoes = [...el.querySelectorAll('button.acao-linha')].map((b) =>
      b.textContent?.trim(),
    );
    expect(botoes).toEqual(['Aceitar', 'Dispensar']);
  });

  it('aceitar grava, mostra o recibo sem recarregar e avisa a tela', async () => {
    const { http, el, fixture, aceitou } = await montar();
    (el.querySelector('button.acao-linha') as HTMLButtonElement).click();
    const aceite = http.expectOne(
      `/lembretes/sugeridos/${sugerida.id}/aceitar`,
    );
    aceite.flush({
      pendenciaId: sugerida.id,
      estado: 'ACEITA',
      lembrete: { id: 'l1', titulo: 't', venceEm: '2099-12-18' },
    });
    await fixture.whenStable();
    fixture.detectChanges();
    http.expectNone((r) => r.url === '/lembretes/sugeridos');
    expect(aceitou).toHaveBeenCalledTimes(1);
    expect(el.querySelector('[role=status]')?.textContent).toContain(
      'Lembrete aceito.',
    );
    expect(el.textContent).toContain('Nenhuma pendência do DP.');
    expect(el.textContent).toContain('Mostrar 1 decididas');
  });

  it('resultado desconhecido: avisa, trava o cartão e oferece conferir a lista', async () => {
    const { http, el, fixture, aceitou } = await montar();
    (el.querySelectorAll('button.acao-linha')[1] as HTMLButtonElement).click();
    http
      .expectOne(`/lembretes/sugeridos/${sugerida.id}/dispensar`)
      .error(new ProgressEvent('error'), { status: 0 });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(aceitou).not.toHaveBeenCalled();
    expect(el.querySelector('[role=alert]')?.textContent).toContain(
      'Não deu para confirmar se salvou.',
    );
    const botoes = [...el.querySelectorAll('button.acao-linha')].map((b) =>
      b.textContent?.trim(),
    );
    expect(botoes).toEqual(['Conferir a lista']);
  });

  it('renderiza as origens novas da folha com o botão de cada uma', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: PessoasDoDp,
          useValue: { carregar: () => Promise.reject(new Error('x')) },
        },
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(SecaoSugeridosDp);
    fixture.detectChanges();
    const lista: PendenciaDto[] = [
      { ...sugerida, id: 'a', origem: 'FOLHA_ATRASADA', vinculoId: null },
      { ...sugerida, id: 'b', origem: 'OBRIGACAO_VENCENDO', vinculoId: null },
      { ...sugerida, id: 'c', origem: 'OBRIGACAO_VENCENDO', vinculoId: 'v9' },
      { ...sugerida, id: 'd', origem: 'FOLHA_TETO_HE' },
      { ...sugerida, id: 'e', origem: 'FOLHA_MESTRE_INCOMPLETO' },
    ];
    for (const p of http.match((r) => r.url === '/lembretes/sugeridos'))
      p.flush(p.request.params.get('estado') === 'SUGERIDA' ? lista : []);
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const links = [...el.querySelectorAll('a.acao-linha')].map((a) => [
      a.textContent?.trim(),
      a.getAttribute('href'),
    ]);
    expect(links).toEqual([
      ['Ver competência', '/folha'],
      ['Ver folha', '/folha'],
      ['Ver ausência', '/ausencias'],
      ['Conferir na folha', '/pessoas/p1'],
      ['Abrir mestre', '/pessoas/p1'],
    ]);
    expect(el.textContent).toContain('Obrigação vencendo');
    expect(el.textContent).toContain('Mestre de folha incompleto');
  });
});
