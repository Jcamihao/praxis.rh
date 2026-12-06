import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SessaoStore } from '../../../auth/aplicacao/sessao.store';
import type { Perfil } from '../../../auth/dominio/perfil';
import { CriarEmpresaUseCase } from '../../aplicacao/criar-empresa.use-case';
import { ListarEmpresasUseCase } from '../../aplicacao/listar-empresas.use-case';
import type { Empresa } from '../../dominio/empresa';
import { TelaListaEmpresas } from './tela-lista-empresas';

const empresa: Empresa = {
  id: 'e1',
  nome: 'Acme Ltda',
  cnpj: '11222333000181',
  criadoEm: '2026-12-01T12:00:00.000Z',
};

const perfil = (papel: Perfil['papel']): Perfil => ({
  id: 'u1',
  nome: 'Ana',
  email: 'ana@exemplo.com',
  papel,
  escritorio: { id: 'x1', nome: 'Escritório' },
  modulos: ['ADMISSAO'],
});

describe('TelaListaEmpresas', () => {
  const listar = vi.fn();

  const montar = async (papel: Perfil['papel']) => {
    TestBed.inject(SessaoStore).definir(perfil(papel));
    const fixture = TestBed.createComponent(TelaListaEmpresas);
    const elemento = fixture.nativeElement as HTMLElement;
    const estabilizar = async () => {
      await fixture.whenStable();
      fixture.detectChanges();
    };
    fixture.detectChanges();
    await estabilizar();
    return {
      elemento,
      estabilizar,
      texto: () => elemento.textContent ?? '',
      botao: (rotulo: string) =>
        [...elemento.querySelectorAll('button')].find((b) =>
          (b.textContent ?? '').includes(rotulo),
        ),
    };
  };

  beforeEach(() => {
    listar.mockReset();
    listar.mockResolvedValue({ itens: [empresa], total: 1 });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ListarEmpresasUseCase, useValue: { executar: listar } },
        { provide: CriarEmpresaUseCase, useValue: { executar: vi.fn() } },
      ],
    });
  });

  it('lista a empresa com CNPJ formatado e link para o modelo', async () => {
    const t = await montar('ADMIN');

    expect(listar).toHaveBeenCalledWith(1, 20);
    expect(t.texto()).toContain('Acme Ltda');
    expect(t.texto()).toContain('11.222.333/0001-81');
    expect(
      t.elemento.querySelector('a[href="/empresas/e1/modelo"]'),
    ).toBeTruthy();
  });

  it('ADMIN vê Nova empresa', async () => {
    const t = await montar('ADMIN');

    expect(t.botao('Nova empresa')).toBeTruthy();
  });

  it('ANALISTA não vê Nova empresa', async () => {
    const t = await montar('ANALISTA');

    expect(t.botao('Nova empresa')).toBeUndefined();
  });

  it('lista vazia mostra o estado vazio', async () => {
    listar.mockResolvedValue({ itens: [], total: 0 });
    const t = await montar('ADMIN');

    expect(t.texto()).toContain('Nenhuma empresa ainda. Cadastre a primeira.');
  });

  it('Nova empresa abre o formulário inline e Cancelar fecha', async () => {
    const t = await montar('ADMIN');
    expect(t.elemento.querySelector('form')).toBeNull();

    t.botao('Nova empresa')!.click();
    await t.estabilizar();
    expect(t.elemento.querySelector('form')).toBeTruthy();
    expect(t.elemento.querySelector('[role="dialog"]')).toBeNull();

    t.botao('Cancelar')!.click();
    await t.estabilizar();
    expect(t.elemento.querySelector('form')).toBeNull();
  });

  it('mostra o resumo de posição da paginação', async () => {
    const t = await montar('ADMIN');

    expect(t.texto()).toContain('Mostrando 1–1 de 1 · até 20 por página');
  });

  it('erro mostra mensagem genérica e tentar de novo recarrega', async () => {
    listar.mockRejectedValueOnce({ status: 500, mensagem: 'Erro interno' });
    const t = await montar('ADMIN');

    const alerta = t.elemento.querySelector('[role="alert"]');
    expect(alerta?.textContent).toContain(
      'Não deu para carregar as empresas. Tente de novo.',
    );
    expect(alerta?.textContent).not.toContain('Erro interno');

    t.botao('Tentar de novo')!.click();
    await t.estabilizar();
    expect(t.texto()).toContain('Acme Ltda');
  });
});
