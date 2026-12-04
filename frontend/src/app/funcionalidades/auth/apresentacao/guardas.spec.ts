import { TestBed } from '@angular/core/testing';
import type {
  ActivatedRouteSnapshot,
  RouterStateSnapshot,
} from '@angular/router';
import { provideRouter, Router, UrlTree } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Perfil } from '../dominio/perfil';
import { ObterPerfilUseCase } from '../aplicacao/obter-perfil.use-case';
import { SessaoStore } from '../aplicacao/sessao.store';
import { exigeAdmin, exigeModulo, exigeSessao } from './guardas';
import { RouterTestingHarness } from '@angular/router/testing';
import type { Routes } from '@angular/router';

describe('guardas de rota', () => {
  const rota = {} as ActivatedRouteSnapshot;
  const estado = {} as RouterStateSnapshot;
  const perfil: Perfil = {
    id: 'usuario-1',
    nome: 'Ana',
    email: 'ana@escritorio.com',
    papel: 'ANALISTA',
    escritorio: { id: 'escritorio-1', nome: 'Escritorio' },
    modulos: ['PESSOAS'],
  };
  const obterPerfil = { executar: vi.fn<() => Promise<Perfil>>() };

  beforeEach(() => {
    obterPerfil.executar.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ObterPerfilUseCase, useValue: obterPerfil },
      ],
    });
  });

  const ativar = (guarda: ReturnType<typeof exigeModulo>) =>
    TestBed.runInInjectionContext(() => guarda(rota, estado));

  describe('exigeModulo', () => {
    it('esconde a rota quando o módulo não está ativo', () => {
      TestBed.inject(SessaoStore).definir(perfil);

      expect(ativar(exigeModulo('ADMISSAO'))).toEqual(
        TestBed.inject(Router).parseUrl('/sem-acesso?aviso=acesso'),
      );
    });

    it('libera a rota quando o módulo está ativo', () => {
      TestBed.inject(SessaoStore).definir({ ...perfil, modulos: ['ADMISSAO'] });

      expect(ativar(exigeModulo('ADMISSAO'))).toBe(true);
    });
  });

  describe('exigeAdmin', () => {
    it('libera o ADMIN', () => {
      TestBed.inject(SessaoStore).definir({ ...perfil, papel: 'ADMIN' });

      expect(
        TestBed.runInInjectionContext(() => exigeAdmin(rota, estado)),
      ).toBe(true);
    });

    it('bloqueia o ANALISTA', () => {
      TestBed.inject(SessaoStore).definir(perfil);

      expect(
        TestBed.runInInjectionContext(() => exigeAdmin(rota, estado)),
      ).toEqual(TestBed.inject(Router).parseUrl('/admissoes?aviso=acesso'));
    });
  });

  describe('navegação de URL direta', () => {
    const rotas: Routes = [
      { path: 'login', children: [] },
      { path: 'sem-acesso', children: [] },
      {
        path: 'admissoes',
        canActivate: [exigeModulo('ADMISSAO')],
        children: [],
      },
      { path: 'so-admin', canActivate: [exigeAdmin], children: [] },
    ];

    const irPara = async (url: string, perfilAtual: Perfil | null) => {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          provideRouter(rotas),
          { provide: ObterPerfilUseCase, useValue: obterPerfil },
        ],
      });
      if (perfilAtual) TestBed.inject(SessaoStore).definir(perfilAtual);
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl(url);
      return TestBed.inject(Router).url;
    };

    it('ANALISTA sem o módulo ADMISSAO cai em /sem-acesso com aviso', async () => {
      expect(
        await irPara('/admissoes', { ...perfil, modulos: ['PESSOAS'] }),
      ).toBe('/sem-acesso?aviso=acesso');
    });

    it('sem sessão, a URL direta vai ao login', async () => {
      expect(await irPara('/admissoes', null)).toBe('/login');
    });

    it('ANALISTA em rota só de ADMIN volta a /admissoes com aviso', async () => {
      expect(
        await irPara('/so-admin', { ...perfil, modulos: ['ADMISSAO'] }),
      ).toBe('/admissoes?aviso=acesso');
    });

    it('ADMIN entra na rota só de ADMIN', async () => {
      expect(
        await irPara('/so-admin', {
          ...perfil,
          papel: 'ADMIN',
          modulos: ['ADMISSAO'],
        }),
      ).toBe('/so-admin');
    });
  });

  describe('exigeSessao', () => {
    it('com perfil no store, libera sem chamar o servidor', async () => {
      TestBed.inject(SessaoStore).definir(perfil);

      await expect(
        TestBed.runInInjectionContext(() => exigeSessao(rota, estado)),
      ).resolves.toBe(true);
      expect(obterPerfil.executar).not.toHaveBeenCalled();
    });

    it('sem perfil no store, carrega o perfil e libera', async () => {
      obterPerfil.executar.mockResolvedValue(perfil);

      await expect(
        TestBed.runInInjectionContext(() => exigeSessao(rota, estado)),
      ).resolves.toBe(true);
      expect(obterPerfil.executar).toHaveBeenCalledTimes(1);
    });

    it('sem sessão, manda para o login', async () => {
      obterPerfil.executar.mockRejectedValue({
        status: 401,
        mensagem: 'Credenciais invalidas',
      });
      const router = TestBed.inject(Router);

      const resultado = await TestBed.runInInjectionContext(() =>
        exigeSessao(rota, estado),
      );

      expect(resultado).toBeInstanceOf(UrlTree);
      expect(router.serializeUrl(resultado as UrlTree)).toBe('/login');
    });
  });
});
