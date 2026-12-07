import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { TelaInicioAdmissoes } from './tela-inicio-admissoes';

describe('TelaInicioAdmissoes', () => {
  it('exibe o estado vazio e permite iniciar uma admissão', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    const fixture = TestBed.createComponent(TelaInicioAdmissoes);
    fixture.detectChanges();
    TestBed.inject(HttpTestingController)
      .expectOne('/admissoes/inicio')
      .flush({
        total: 0,
        indicadores: {
          abertas: 0,
          comecamEm7Dias: 0,
          comDocumentoParaConferir: 0,
          atrasadas: 0,
        },
        fila: [],
        estados: [],
        empresas: [],
      });
    await fixture.whenStable();
    fixture.detectChanges();
    const html = fixture.nativeElement as HTMLElement;
    expect(html.textContent).toContain('Nenhuma admissão por aqui ainda.');
    expect(html.querySelector('a')?.getAttribute('href')).toBe(
      '/admissoes/nova',
    );
    TestBed.inject(HttpTestingController).verify();
  });
  it('mostra erro e permite tentar novamente', async () => {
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
    http
      .expectOne('/admissoes/inicio')
      .flush({}, { status: 500, statusText: 'Erro' });
    await fixture.whenStable();
    fixture.detectChanges();
    const html = fixture.nativeElement as HTMLElement;
    expect(html.textContent).toContain('Não foi possível carregar o Início.');
    html.querySelector('button')?.click();
    http.expectOne('/admissoes/inicio').flush({
      total: 0,
      indicadores: {
        abertas: 0,
        comecamEm7Dias: 0,
        comDocumentoParaConferir: 0,
        atrasadas: 0,
      },
      fila: [],
      estados: [],
      empresas: [],
    });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(html.textContent).toContain('Nenhuma admissão por aqui ainda.');
    http.verify();
  });
});
