import { TestBed } from '@angular/core/testing';
import {
  ActivatedRoute,
  convertToParamMap,
  provideRouter,
} from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SessaoStore } from '../../../auth/aplicacao/sessao.store';
import type { Perfil } from '../../../auth/dominio/perfil';
import { ListarConvencoesFolhaUseCase } from '../../../folha/aplicacao/convencoes-folha.use-cases';
import { ObterEmpresaUseCase } from '../../aplicacao/obter-empresa.use-case';
import { SalvarPerfilFiscalUseCase } from '../../aplicacao/salvar-perfil-fiscal.use-case';
import { TelaPerfilFiscalEmpresa } from './tela-perfil-fiscal-empresa';

const empresa = (perfilContabil?: unknown) => ({
  id: 'e1',
  nome: 'Padaria Trigo Bom Ltda',
  cnpj: '12345678000190',
  criadoEm: '',
  perfilContabil,
});

const convencoes = [
  { id: 'c1', nome: 'Comerciários SP 2026/2027' },
  { id: 'c2', nome: 'Panificação SP 2026/2027' },
];

const perfil = (
  papel: Perfil['papel'],
  modulos: string[] = ['ADMISSAO', 'FOLHA'],
): Perfil => ({
  id: 'u1',
  nome: 'Ana',
  email: 'ana@exemplo.com',
  papel,
  escritorio: { id: 'x1', nome: 'Escritório' },
  modulos,
});

describe('TelaPerfilFiscalEmpresa', () => {
  const obter = vi.fn();
  const listar = vi.fn();
  const salvar = vi.fn();

  beforeEach(() => {
    obter.mockReset();
    listar.mockReset();
    salvar.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ id: 'e1' }) } },
        },
        { provide: ObterEmpresaUseCase, useValue: { executar: obter } },
        {
          provide: ListarConvencoesFolhaUseCase,
          useValue: { executar: listar },
        },
        { provide: SalvarPerfilFiscalUseCase, useValue: { executar: salvar } },
      ],
    });
  });

  const montar = async (papel: Perfil['papel'], modulos?: string[]) => {
    TestBed.inject(SessaoStore).definir(perfil(papel, modulos));
    const fixture = TestBed.createComponent(TelaPerfilFiscalEmpresa);
    const elemento = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(
        elemento.querySelector('form.campos') ??
          elemento.querySelector('[role="alert"]'),
      ).not.toBeNull();
    });
    const botao = (rotulo: string) =>
      [...elemento.querySelectorAll('button')].find((b) =>
        (b.textContent ?? '').includes(rotulo),
      );
    const campo = (nome: string) =>
      elemento.querySelector<HTMLInputElement | HTMLSelectElement>(
        `[name="${nome}"]`,
      );
    const preencher = (nome: string, valor: string) => {
      const alvo = campo(nome)!;
      alvo.value = valor;
      alvo.dispatchEvent(
        new Event(alvo.tagName === 'SELECT' ? 'change' : 'input'),
      );
      fixture.detectChanges();
    };
    return { elemento, fixture, botao, campo, preencher };
  };

  it('mostra o título com a empresa e as convenções da Folha', async () => {
    obter.mockResolvedValue(
      empresa({
        regimeTributario: 'SIMPLES',
        grauRisco: 2,
        fap: '1.2345',
        convencaoPadraoId: 'c2',
      }),
    );
    listar.mockResolvedValue(convencoes);
    const tela = await montar('ADMIN');

    expect(tela.elemento.querySelector('h1')?.textContent).toContain(
      'Padaria Trigo Bom Ltda',
    );
    expect(tela.elemento.textContent).toContain('CNPJ 12.345.678/0001-90');
    expect(listar).toHaveBeenCalledWith('e1');
    expect((tela.campo('fap') as HTMLInputElement).value).toBe('1.2345');
    expect((tela.campo('grauRisco') as HTMLSelectElement).value).toBe('2');
    expect((tela.campo('convencaoPadraoId') as HTMLSelectElement).value).toBe(
      'c2',
    );
  });

  it('oferece grau 1 a 3 e não oferece grau 4', async () => {
    obter.mockResolvedValue(empresa(null));
    listar.mockResolvedValue([]);
    const tela = await montar('ADMIN');
    const opcoes = [
      ...(tela.campo('grauRisco') as HTMLSelectElement).options,
    ].map((o) => o.textContent?.trim());
    expect(opcoes).toEqual(['Selecione', 'Grau 1', 'Grau 2', 'Grau 3']);
  });

  it('salva com FAP vazio como null e o regime escolhido', async () => {
    obter.mockResolvedValue(empresa(null));
    listar.mockResolvedValue(convencoes);
    salvar.mockResolvedValue({});
    const tela = await montar('ADMIN');

    tela.preencher('regimeTributario', 'OUTRO');
    tela.botao('Salvar perfil fiscal')!.click();
    await vi.waitFor(() => {
      tela.fixture.detectChanges();
      expect(tela.elemento.textContent).toContain('Perfil fiscal salvo.');
    });
    expect(salvar).toHaveBeenCalledWith('e1', {
      regimeTributario: 'OUTRO',
      grauRisco: null,
      fap: null,
      convencaoPadraoId: null,
    });
  });

  it('não envia quando o FAP está fora da faixa', async () => {
    obter.mockResolvedValue(empresa(null));
    listar.mockResolvedValue([]);
    const tela = await montar('ADMIN');

    tela.preencher('fap', '3.5');
    tela.botao('Salvar perfil fiscal')!.click();
    await vi.waitFor(() => {
      tela.fixture.detectChanges();
      expect(
        tela.elemento.querySelector('[role="alert"]')?.textContent,
      ).toContain('entre 0,5 e 2,0');
    });
    expect(salvar).not.toHaveBeenCalled();
  });

  it('repreenche o formulário com o FAP normalizado do recibo', async () => {
    obter.mockResolvedValue(empresa(null));
    listar.mockResolvedValue([]);
    salvar.mockResolvedValue({
      regimeTributario: 'SIMPLES',
      grauRisco: 2,
      fap: '1.5000',
      convencaoPadraoId: null,
    });
    const tela = await montar('ADMIN');

    tela.preencher('fap', '1.5');
    tela.botao('Salvar perfil fiscal')!.click();
    await vi.waitFor(() => {
      tela.fixture.detectChanges();
      expect(tela.elemento.textContent).toContain('Perfil fiscal salvo.');
    });
    expect((tela.campo('fap') as HTMLInputElement).value).toBe('1.5000');
    expect((tela.campo('grauRisco') as HTMLSelectElement).value).toBe('2');
  });

  it('mostra a mensagem de erro quando a carga falha', async () => {
    obter.mockRejectedValue({ status: 500 });
    listar.mockResolvedValue([]);
    const tela = await montar('ADMIN');
    expect(
      tela.elemento.querySelector('[role="alert"]')?.textContent,
    ).toContain('Não foi possível abrir o perfil fiscal.');
    expect(tela.botao('Tentar de novo')).toBeDefined();
  });

  it('usuário não administrador vê os campos desabilitados e sem botão de salvar', async () => {
    obter.mockResolvedValue(empresa(null));
    listar.mockResolvedValue([]);
    const tela = await montar('ANALISTA');
    expect(tela.elemento.textContent).toContain(
      'Só administradores alteram o perfil fiscal.',
    );
    expect(tela.botao('Salvar perfil fiscal')).toBeUndefined();
    expect((tela.campo('fap') as HTMLInputElement).readOnly).toBe(true);
  });

  it('não pede convenções e abre a tela com a Folha desligada', async () => {
    obter.mockResolvedValue(empresa(null));
    listar.mockRejectedValue({ status: 403 });
    const tela = await montar('ADMIN', ['ADMISSAO']);
    expect(listar).not.toHaveBeenCalled();
    expect(tela.elemento.querySelector('form.campos')).not.toBeNull();
    expect(tela.elemento.querySelector('[role="alert"]')).toBeNull();
  });

  it('trata falha ao listar convenções como lista vazia', async () => {
    obter.mockResolvedValue(empresa({ regimeTributario: 'SIMPLES' }));
    listar.mockRejectedValue({ status: 403 });
    const tela = await montar('ADMIN');
    expect(listar).toHaveBeenCalledWith('e1');
    expect(tela.elemento.querySelector('form.campos')).not.toBeNull();
    expect(tela.elemento.querySelector('[role="alert"]')).toBeNull();
  });
});
