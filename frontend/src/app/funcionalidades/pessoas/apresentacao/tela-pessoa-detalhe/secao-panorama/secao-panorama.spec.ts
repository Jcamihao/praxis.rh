import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CarregarPanoramaUseCase } from '../../../aplicacao/carregar-panorama.use-case';
import {
  carregarServico,
  configurarTela,
  detalheExemplo,
  vinculoExemplo,
} from '../apoio-testes';
import { SecaoPanorama } from './secao-panorama';

const panoramaExemplo = {
  ...detalheExemplo({
    vinculos: [
      {
        ...vinculoExemplo,
        id: 'v1',
        empresaClienteId: 'e1',
        cargo: 'Dev back-end',
        dataAdmissao: '2024-01-10',
      },
      {
        ...vinculoExemplo,
        id: 'v2',
        empresaClienteId: 'e1',
        cargo: 'Garçom',
        dataAdmissao: '2026-05-05',
        dataDesligamento: null,
      },
    ],
  }),
  panorama: {
    data: '2026-12-11',
    porVinculo: [
      {
        vinculoId: 'v1',
        empresaClienteId: 'e1',
        ponto: { saldoBancoMin: 360, qtdPendencias: 1 },
        ferias: { saldoDias: 30, emFerias: false, pedidosPendentes: 0 },
        afastamentos: {
          abertos: [
            {
              id: 'x',
              especie: 'ACIDENTE',
              inicio: '2026-12-01',
              fim: null,
              alertaCat: true,
            },
          ],
          ilegiveis: 0,
        },
      },
      {
        vinculoId: 'v2',
        empresaClienteId: 'e1',
        ponto: { saldoBancoMin: 0, qtdPendencias: 0 },
        ferias: null,
        afastamentos: null,
      },
    ],
  },
};

describe('SecaoPanorama', () => {
  const panorama = vi.fn();

  beforeEach(() => {
    configurarTela();
    panorama.mockReset();
    TestBed.configureTestingModule({
      providers: [
        { provide: CarregarPanoramaUseCase, useValue: { executar: panorama } },
      ],
    });
  });
  afterEach(() => vi.restoreAllMocks());

  async function montar() {
    await carregarServico(detalheExemplo());
    const fixture = TestBed.createComponent(SecaoPanorama);
    fixture.componentRef.setInput('pessoaId', 'p1');
    const el = fixture.nativeElement as HTMLElement;
    // Cada volta de espera roda a detecção de mudanças: o estado chega por sinal, não por evento.
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(el.querySelector('prax-esqueleto-lista')).toBeNull();
    });
    return { el, fixture };
  }

  it('um cartão por vínculo, com data de hoje e o cargo desde a admissão', async () => {
    panorama.mockResolvedValue(panoramaExemplo);
    const { el } = await montar();
    expect(el.textContent).toContain(
      'Só leitura, em 11/12/2026. Um cartão por vínculo.',
    );
    const cartoes = el.querySelectorAll('.cartao');
    expect(cartoes).toHaveLength(2);
    expect(cartoes[0].querySelector('.empresa')?.textContent).toBe(
      'Padaria Trigo',
    );
    expect(cartoes[0].querySelector('.funcao')?.textContent).toBe(
      'Dev back-end · desde 10/01/2024',
    );
  });

  it('Ponto com saldo em H:MM, pendência com pílula; afastamento aberto com desde e pílula', async () => {
    panorama.mockResolvedValue(panoramaExemplo);
    const { el } = await montar();
    const primeiro = el.querySelector('.cartao') as HTMLElement;
    expect(primeiro.textContent).toContain('Saldo do banco+6:00');
    expect(primeiro.textContent).toContain('Pendente');
    expect(primeiro.textContent).toContain('Em férias');
    expect(primeiro.textContent).toContain('Saldo30 dias');
    expect(primeiro.textContent).toContain('Desde01/12/2026');
    expect(primeiro.querySelectorAll('prax-pilula-dp').length).toBe(2);
  });

  it('módulo desligado (ferias e afastamentos null) não mostra esses blocos e não fica vazio', async () => {
    panorama.mockResolvedValue(panoramaExemplo);
    const { el } = await montar();
    const segundo = el.querySelectorAll('.cartao')[1] as HTMLElement;
    expect(segundo.querySelectorAll('.bloco')).toHaveLength(1);
    expect(segundo.textContent).not.toContain('Férias');
    expect(segundo.textContent).not.toContain('Afastamentos');
    expect(segundo.textContent).toContain('Saldo do banco0:00');
    expect(segundo.querySelector('prax-pilula-dp')).toBeNull();
  });

  it('falha mostra o aviso e Tentar de novo chama a API outra vez', async () => {
    panorama.mockRejectedValueOnce({ status: 500 });
    const { el, fixture } = await montar();
    expect(el.querySelector('prax-aviso-erro')?.textContent).toContain(
      'Não deu para carregar o panorama. Tente de novo.',
    );
    panorama.mockResolvedValue(panoramaExemplo);
    (el.querySelector('.estado button') as HTMLButtonElement).click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(el.querySelectorAll('.cartao')).toHaveLength(2);
    });
    expect(panorama).toHaveBeenCalledTimes(2);
  });

  it('carregando mostra o esqueleto', async () => {
    panorama.mockReturnValue(new Promise(() => undefined));
    await carregarServico(detalheExemplo());
    const fixture = TestBed.createComponent(SecaoPanorama);
    fixture.componentRef.setInput('pessoaId', 'p1');
    fixture.detectChanges();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector(
        'prax-esqueleto-lista',
      ),
    ).not.toBeNull();
  });
});
