import { Location } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SessaoStore } from '../../../auth/aplicacao/sessao.store';
import {
  carregarServico,
  casos,
  configurarTela,
  detalheExemplo,
  vinculoExemplo,
} from './apoio-testes';
import { TelaPessoaDetalhe } from './tela-pessoa-detalhe';
import { TelaPessoaDetalheService } from './tela-pessoa-detalhe.service';

describe('TelaPessoaDetalheService', () => {
  beforeEach(configurarTela);
  afterEach(() => vi.restoreAllMocks());

  it('carrega o detalhe pelo id', async () => {
    const servico = await carregarServico();
    expect(casos.obter).toHaveBeenCalledWith('p1');
    expect(servico.detalhe()?.nome).toBe('Ana Souza');
    expect(servico.aba()).toBe('dados');
  });

  it('erro 403 de módulo vira mensagem da tela', async () => {
    casos.obter.mockRejectedValue({ status: 403, mensagem: 'x' });
    const servico = TestBed.inject(TelaPessoaDetalheService);
    await servico.carregar('p1');
    expect(servico.erro()).toBe(
      'Você não tem acesso a este módulo. Fale com o administrador.',
    );
  });

  it('pede as empresas em páginas de no máximo 50 (teto da API; 100 dava 400 e a tela não abria)', async () => {
    const servico = await carregarServico();
    expect(casos.listar).toHaveBeenCalled();
    for (const [, limite] of casos.listar.mock.calls)
      expect(limite).toBeLessThanOrEqual(50);
    expect(servico.erro()).toBeNull();
  });

  it('o hero resume o vínculo ativo; sem ativo, o primeiro', async () => {
    const encerrado = {
      ...vinculoExemplo,
      id: 'v0',
      cargo: 'Antigo',
      situacao: 'DESLIGADO' as const,
      dataDesligamento: '2025-01-01',
    };
    const servico = await carregarServico(
      detalheExemplo({ vinculos: [encerrado, vinculoExemplo] }),
    );
    expect(servico.vinculoDoHero()?.id).toBe('v1');
    const so = await carregarServico(detalheExemplo({ vinculos: [encerrado] }));
    expect(so.vinculoDoHero()?.id).toBe('v0');
  });

  it('o aviso some sozinho depois de 3,6 s', async () => {
    vi.useFakeTimers();
    try {
      const servico = await carregarServico();
      servico.mostrarAviso('Dados salvos.');
      expect(servico.aviso()).toBe('Dados salvos.');
      vi.advanceTimersByTime(3600);
      expect(servico.aviso()).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('TelaPessoaDetalhe', () => {
  beforeEach(configurarTela);
  afterEach(() => vi.restoreAllMocks());

  async function abrir(estado: unknown = null) {
    TestBed.overrideProvider(ActivatedRoute, {
      useValue: { snapshot: { paramMap: convertToParamMap({ id: 'p1' }) } },
    });
    vi.spyOn(TestBed.inject(Location), 'getState').mockReturnValue(estado);
    const fixture = TestBed.createComponent(TelaPessoaDetalhe);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    // Sem whenStable: ele esperaria o timer de 3,6 s do toast.
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(el.querySelector('[role=tab], .estado')).not.toBeNull();
    });
    return { fixture, el };
  }

  it('hero: voltar, nome com ponto, "cargo · empresa" e as abas com contagem real', async () => {
    casos.obter.mockResolvedValue(
      detalheExemplo({
        admissoes: [
          {
            id: 'a1',
            cargo: 'Vendedora',
            status: 'EM_CONFERENCIA',
            dataInicio: '2026-12-15',
          },
        ],
      }),
    );
    const { el } = await abrir();
    expect(el.querySelector('.voltar')?.textContent).toContain('Pessoas');
    expect(el.querySelector('h1')?.textContent?.replace(/\s+/g, '')).toBe(
      'AnaSouza.',
    );
    expect(el.querySelector('.subtitulo')?.textContent?.trim()).toBe(
      'Vendedora · Padaria Trigo',
    );
    const abas = [...el.querySelectorAll('[role=tab]')].map((a) =>
      a.textContent?.replace(/\s+/g, ' ').trim(),
    );
    expect(abas).toEqual([
      'Dados',
      'Vínculos1',
      'Admissões ligadas1',
      'Folha',
      'Panorama',
    ]);
    expect(
      el.querySelector('[role=tab][aria-selected=true]')?.textContent,
    ).toContain('Dados');
  });

  it('com o módulo DP, a aba Saúde e afastamentos aparece e abre a seção; sem o DP, não', async () => {
    casos.obter.mockResolvedValue(detalheExemplo());
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: SessaoStore, useValue: { temModulo: () => true } },
      ],
    });
    const { fixture, el } = await abrir();
    const abas = [...el.querySelectorAll<HTMLButtonElement>('[role=tab]')];
    expect(abas.map((a) => a.textContent?.replace(/\s+/g, ' ').trim())).toEqual(
      [
        'Dados',
        'Vínculos1',
        'Admissões ligadas0',
        'Folha',
        'Panorama',
        'Saúde e afastamentos',
      ],
    );
    abas[5].click();
    fixture.detectChanges();
    expect(el.querySelector('prax-secao-saude')).not.toBeNull();
  });

  it('clicar numa aba troca o conteúdo', async () => {
    casos.obter.mockResolvedValue(detalheExemplo());
    const { fixture, el } = await abrir();
    expect(el.querySelector('prax-secao-dados')).not.toBeNull();
    const abas = el.querySelectorAll<HTMLButtonElement>('[role=tab]');
    abas[1].click();
    fixture.detectChanges();
    expect(el.querySelector('prax-secao-vinculos')).not.toBeNull();
    expect(el.querySelector('prax-secao-dados')).toBeNull();
    abas[2].click();
    fixture.detectChanges();
    expect(el.querySelector('prax-secao-admissoes')).not.toBeNull();
  });

  it('erro de carga mostra o cartão rosa e Tentar de novo recarrega', async () => {
    casos.obter.mockRejectedValueOnce({ status: 500 });
    casos.obter.mockResolvedValue(detalheExemplo());
    const { fixture, el } = await abrir();
    expect(el.querySelector('.estado.erro')?.textContent).toContain(
      'Não deu para carregar a pessoa. Tente de novo.',
    );
    (el.querySelector('.contorno') as HTMLButtonElement).click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(el.querySelector('prax-secao-dados')).not.toBeNull();
    });
  });

  it('mostra o esqueleto enquanto carrega', () => {
    casos.obter.mockReturnValue(new Promise(() => undefined));
    TestBed.overrideProvider(ActivatedRoute, {
      useValue: { snapshot: { paramMap: convertToParamMap({ id: 'p1' }) } },
    });
    const fixture = TestBed.createComponent(TelaPessoaDetalhe);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('prax-esqueleto-lista')).not.toBeNull();
    expect(el.querySelector('[role=tablist]')).toBeNull();
  });

  it('vindo do cadastro, mostra o toast "Pessoa cadastrada."', async () => {
    casos.obter.mockResolvedValue(detalheExemplo());
    const { el } = await abrir({ aviso: 'Pessoa cadastrada.' });
    expect(el.querySelector('prax-toast')?.textContent).toContain(
      'Pessoa cadastrada.',
    );
  });
});
