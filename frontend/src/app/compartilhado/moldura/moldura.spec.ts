import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type MockInstance,
} from 'vitest';
import type { Perfil } from '../../funcionalidades/auth/dominio/perfil';
import { RepositorioSessao } from '../../funcionalidades/auth/aplicacao/repositorio-sessao';
import { SessaoStore } from '../../funcionalidades/auth/aplicacao/sessao.store';
import { Moldura } from './moldura';

describe('Moldura', () => {
  const base: Perfil = {
    id: 'u1',
    nome: 'Ana',
    email: 'ana@escritorio.com',
    papel: 'ANALISTA',
    escritorio: { id: 'e1', nome: 'Escritório' },
    modulos: ['PESSOAS', 'ADMISSAO'],
  };
  const sair = vi.fn<() => Promise<void>>();
  let irPara: MockInstance<Router['navigate']>;

  beforeEach(() => {
    sair.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: RepositorioSessao, useValue: { sair } },
      ],
    });
    irPara = vi
      .spyOn(TestBed.inject(Router), 'navigate')
      .mockResolvedValue(true);
  });

  const montar = (perfil: Perfil) => {
    TestBed.inject(SessaoStore).definir(perfil);
    const fixture = TestBed.createComponent(Moldura);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it('mostra Admissões e Empresas com o módulo ativo', () => {
    const painel = montar(base);
    const links = [...painel.querySelectorAll('.pill a')].map((a) =>
      a.textContent?.trim(),
    );

    expect(links).toEqual([
      'Início',
      'Pessoas',
      'Admissões',
      'Empresas',
      'Lembretes',
    ]);
    expect(painel.querySelector('.nome')?.textContent?.trim()).toBe('Ana');
    expect(painel.querySelector('.papel')?.textContent?.trim()).toBe(
      'Analista',
    );
  });

  it('sem módulo, esconde as áreas e mantém só Lembretes (não depende de módulo)', () => {
    const painel = montar({ ...base, modulos: [] });
    const links = [...painel.querySelectorAll('.pill a')].map((a) =>
      a.textContent?.trim(),
    );

    expect(links).toEqual(['Lembretes']);
  });

  it('mostra o papel de administrador', () => {
    const painel = montar({ ...base, papel: 'ADMIN' });

    expect(painel.querySelector('.papel')?.textContent?.trim()).toBe(
      'Administrador',
    );
  });

  it('sair chama o servidor, limpa a sessão e vai ao login', async () => {
    const painel = montar(base);

    (painel.querySelector('.sair') as HTMLButtonElement).click();
    await new Promise((resolver) => setTimeout(resolver, 0));

    expect(sair).toHaveBeenCalledTimes(1);
    expect(TestBed.inject(SessaoStore).autenticado()).toBe(false);
    expect(irPara).toHaveBeenCalledWith(['/login']);
  });

  const montarComAviso = (aviso: string | null) => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: RepositorioSessao, useValue: { sair } },
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: of(convertToParamMap(aviso ? { aviso } : {})),
            snapshot: {
              queryParamMap: convertToParamMap(aviso ? { aviso } : {}),
            },
          },
        },
      ],
    });
    TestBed.inject(SessaoStore).definir(base);
    const fixture = TestBed.createComponent(Moldura);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it('mostra o aviso de acesso quando a guarda devolve com aviso=acesso', () => {
    const painel = montarComAviso('acesso');

    expect(painel.querySelector('.aviso-acesso')?.textContent).toContain(
      'Este módulo não está liberado para você. Fale com o administrador.',
    );
  });

  it('sem o parâmetro, não mostra aviso', () => {
    const painel = montarComAviso(null);

    expect(painel.querySelector('.aviso-acesso')).toBeNull();
  });
});
