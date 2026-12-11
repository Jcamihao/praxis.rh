import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { TelaInicioAdmissoes } from './tela-inicio-admissoes';

const VAZIO = {
  total: 0,
  exportadasSemana: 0,
  indicadores: {
    abertas: 0,
    comecamEm7Dias: 0,
    comDocumentoParaConferir: 0,
    atrasadas: 0,
  },
  fila: [],
  estados: [],
  empresas: [],
};

const CHEIO = {
  total: 2,
  exportadasSemana: 2,
  indicadores: {
    abertas: 2,
    comecamEm7Dias: 1,
    comDocumentoParaConferir: 1,
    atrasadas: 1,
  },
  fila: [
    {
      id: '1',
      pessoaNome: 'Juliana Prado',
      empresaNome: 'Clínica Vida Plena',
      cargo: 'Recepcionista',
      diasAteInicio: -2,
      pendentes: 5,
      paraConferir: 0,
    },
    {
      id: '2',
      pessoaNome: 'Lucas Ferreira',
      empresaNome: 'Padaria Trigo Bom Ltda.',
      cargo: 'Auxiliar de padeiro',
      diasAteInicio: 4,
      pendentes: 3,
      paraConferir: 3,
    },
  ],
  estados: [
    { status: 'AGUARDANDO_CANDIDATO', total: 3 },
    { status: 'EM_CONFERENCIA', total: 5 },
    { status: 'COMPLETA', total: 1 },
    { status: 'EXPORTADA', total: 2 },
  ],
  empresas: [
    { id: 'e1', nome: 'Clínica Vida Plena', abertas: 2, atrasadas: 1 },
  ],
};

function montar() {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
    ],
  });
  const fixture = TestBed.createComponent(TelaInicioAdmissoes);
  fixture.detectChanges();
  const http = TestBed.inject(HttpTestingController);
  const request = http.expectOne('/admissoes/inicio');
  const html = fixture.nativeElement as HTMLElement;
  return { fixture, http, request, html };
}

async function assentar(fixture: {
  whenStable: () => Promise<unknown>;
  detectChanges: () => void;
}) {
  await fixture.whenStable();
  fixture.detectChanges();
}

describe('TelaInicioAdmissoes', () => {
  it('mostra o esqueleto enquanto carrega', () => {
    const { fixture, http, html } = montar();
    expect(html.querySelector('.esqueleto')?.getAttribute('aria-busy')).toBe(
      'true',
    );
    http.verify();
    fixture.destroy();
  });

  it('exibe o estado vazio e permite iniciar uma admissão', async () => {
    const { fixture, http, request, html } = montar();
    request.flush(VAZIO);
    await assentar(fixture);
    expect(html.textContent).toContain('Nenhuma admissão por aqui ainda.');
    expect(html.querySelector('a')?.getAttribute('href')).toBe(
      '/admissoes/nova',
    );
    http.verify();
  });

  it('mostra erro e permite tentar novamente', async () => {
    const { fixture, http, request, html } = montar();
    request.flush({}, { status: 500, statusText: 'Erro' });
    await assentar(fixture);
    expect(html.textContent).toContain('Não foi possível carregar o Início.');
    html.querySelector('button')?.click();
    http.expectOne('/admissoes/inicio').flush(VAZIO);
    await assentar(fixture);
    expect(html.textContent).toContain('Nenhuma admissão por aqui ainda.');
    http.verify();
  });

  it('renderiza os números, a fila, as barras e as empresas', async () => {
    const { fixture, http, request, html } = montar();
    request.flush(CHEIO);
    await assentar(fixture);

    const kpis = html.querySelectorAll<HTMLAnchorElement>('.kpi');
    expect(kpis).toHaveLength(4);
    expect(kpis[0].getAttribute('href')).toBe('/admissoes?filtro=abertas');
    expect(kpis[1].getAttribute('href')).toBe('/admissoes?filtro=em7');
    expect(kpis[2].getAttribute('href')).toBe('/admissoes?filtro=conferir');
    expect(kpis[3].getAttribute('href')).toBe('/admissoes?filtro=atrasadas');
    expect(kpis[3].querySelector('strong')?.textContent?.trim()).toBe('1');
    expect(kpis[3].textContent).toContain('Atrasadas');

    const fila = html.querySelectorAll('.fila .linha');
    expect(fila).toHaveLength(2);
    const atrasada = fila[0].querySelector('.prazo');
    expect(atrasada?.textContent?.trim()).toBe('atrasada há 2 dias');
    expect(atrasada?.className).toContain('destaque');
    expect(atrasada?.className).toContain('atrasado');
    const proxima = fila[1].querySelector('.prazo');
    expect(proxima?.textContent?.trim()).toBe('começa em 4 dias');
    expect(proxima?.className).toContain('destaque');
    expect(
      fila[0].querySelector<HTMLAnchorElement>('.abrir')?.getAttribute('href'),
    ).toBe('/admissoes/1');
    expect(html.querySelector<HTMLAnchorElement>('.ver-todas')?.href).toContain(
      '/admissoes?filtro=abertas',
    );

    const barras = html.querySelectorAll('.barra');
    expect(barras).toHaveLength(4);
    const maisCheia = barras[1];
    expect(
      maisCheia.querySelector<HTMLElement>('.trilho span')?.style.width,
    ).toBe('100%');
    expect(maisCheia.querySelector('strong')?.textContent?.trim()).toBe('5');
    expect(html.querySelector('.exportadas strong')?.textContent?.trim()).toBe(
      '2',
    );
    expect(html.querySelector('.exportadas span')?.textContent?.trim()).toBe(
      'exportadas nesta semana',
    );

    const chip = html.querySelector('.empresas .chip');
    expect(chip?.className).toContain('atraso');
    expect(chip?.textContent?.trim()).toBe('1 atrasada');

    http.verify();
  });

  it('troca o rótulo de atrasadas quando não há atraso', async () => {
    const { fixture, http, request, html } = montar();
    request.flush({
      ...CHEIO,
      indicadores: { ...CHEIO.indicadores, atrasadas: 0 },
    });
    await assentar(fixture);
    const atrasadas = html.querySelectorAll<HTMLAnchorElement>('.kpi')[3];
    expect(atrasadas.querySelector('strong')?.className).toContain('sem-cor');
    expect(atrasadas.querySelector('.rotulo')?.className).toContain('negrito');
    expect(atrasadas.textContent).toContain('Nada atrasado.');
    http.verify();
  });
});
