import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import type { Pagina } from '../../../../compartilhado/pagina';
import type { AdmissaoPainel } from '../../dominio/admissao-painel';
import { ListarAdmissoesUseCase } from '../../aplicacao/listar-admissoes.use-case';
import { CarregarIndicadoresAdmissoesUseCase } from '../../aplicacao/carregar-indicadores-admissoes.use-case';
import { TelaListaAdmissoes } from './tela-lista-admissoes';

type Resultado = Pagina<AdmissaoPainel> & { limitado: boolean };

const item = (
  id: string,
  extra: Partial<AdmissaoPainel> = {},
): AdmissaoPainel => ({
  id,
  empresaNome: 'Acme Ltda',
  pessoaNome: 'Maria Teste',
  cargo: 'Auxiliar',
  dataInicio: '2026-12-15',
  status: 'AGUARDANDO_CANDIDATO',
  diasAteInicio: 3,
  pendentes: 1,
  paraConferir: 2,
  ...extra,
});

const paginaCheia: Resultado = {
  itens: [item('a1'), item('a2', { status: 'EM_CONFERENCIA' })],
  total: 30,
  limitado: false,
};

describe('TelaListaAdmissoes', () => {
  const executar = vi.fn<(...args: unknown[]) => Promise<Resultado>>();

  /**
   * Espera a promessa que o componente está aguardando. As reações de uma
   * promessa rodam na ordem em que foram registradas, então a continuação do
   * componente (que grava a lista e encerra o carregando) roda antes da nossa.
   */
  const aguardarUltimaConsulta = async () => {
    const ultima = executar.mock.results.at(-1)?.value as
      Promise<unknown> | undefined;
    await ultima?.catch(() => undefined);
  };

  const montar = () => {
    const fixture = TestBed.createComponent(TelaListaAdmissoes);
    fixture.detectChanges();
    const elemento = fixture.nativeElement as HTMLElement;
    return {
      fixture,
      elemento,
      texto: () => elemento.textContent ?? '',
      buscarBotao: (rotulo: string) =>
        [...elemento.querySelectorAll('button')].find((b) =>
          (b.textContent ?? '').trim().startsWith(rotulo),
        ),
      digitar: (valor: string) => {
        const campo = elemento.querySelector<HTMLInputElement>(
          'input[type="search"]',
        )!;
        campo.value = valor;
        campo.dispatchEvent(new Event('input'));
      },
      estabilizar: async () => {
        await vi.advanceTimersByTimeAsync(350);
        await aguardarUltimaConsulta();
        fixture.detectChanges();
      },
    };
  };

  beforeEach(() => {
    vi.useFakeTimers();
    executar.mockReset();
    executar.mockResolvedValue(paginaCheia);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ListarAdmissoesUseCase, useValue: { executar } },
        {
          provide: CarregarIndicadoresAdmissoesUseCase,
          useValue: {
            executar: () =>
              Promise.resolve({
                abertas: 4,
                comecamEm7Dias: 2,
                paraConferir: 1,
              }),
          },
        },
      ],
    });
  });

  afterEach(() => vi.useRealTimers());

  it('abre listando sem termo na página 1', async () => {
    const { estabilizar, texto } = montar();
    await estabilizar();

    expect(executar).toHaveBeenCalledWith({ pagina: 1, limite: 20 }, '');
    expect(texto()).toContain('Maria Teste');
  });

  it('digitar espera 300 ms e faz uma chamada por pausa', async () => {
    const t = montar();
    await t.estabilizar();
    executar.mockClear();

    t.digitar('jo');
    await vi.advanceTimersByTimeAsync(100);
    t.digitar('jos');
    await vi.advanceTimersByTimeAsync(100);
    t.digitar('josé');
    await t.estabilizar();

    expect(executar).toHaveBeenCalledTimes(1);
    expect(executar).toHaveBeenCalledWith({ pagina: 1, limite: 20 }, 'josé');
  });

  it('trocar o filtro volta para a página 1', async () => {
    const t = montar();
    await t.estabilizar();

    t.buscarBotao('Próxima')!.click();
    await t.estabilizar();
    expect(executar).toHaveBeenLastCalledWith({ pagina: 2, limite: 20 }, '');

    t.buscarBotao('Em conferência')!.click();
    await t.estabilizar();
    expect(executar).toHaveBeenLastCalledWith(
      { status: 'EM_CONFERENCIA', pagina: 1, limite: 20 },
      '',
    );
  });

  it('limitado mostra o pedido de refinar a busca', async () => {
    executar.mockResolvedValue({
      itens: [item('a1')],
      total: 500,
      limitado: true,
    });
    const { texto, estabilizar } = montar();
    await estabilizar();

    expect(texto()).toContain('refine a busca');
  });

  it('lista vazia mostra o estado vazio com botão de nova', async () => {
    executar.mockResolvedValue({ itens: [], total: 0, limitado: false });
    const { elemento, texto, estabilizar } = montar();
    await estabilizar();

    expect(texto()).toContain('Nenhuma admissão ainda. Crie a primeira.');
    expect(elemento.querySelector('a[href="/admissoes/nova"]')).toBeTruthy();
  });

  it('erro mostra a mensagem genérica com tentar de novo', async () => {
    executar
      .mockRejectedValueOnce({ status: 500, mensagem: 'Erro interno' })
      .mockResolvedValue(paginaCheia);
    const t = montar();
    await t.estabilizar();

    const alerta = t.elemento.querySelector('[role="alert"]');
    expect(alerta?.textContent).toContain(
      'Não deu para carregar a lista. Tente de novo.',
    );
    expect(alerta?.textContent).not.toContain('Erro interno');

    t.buscarBotao('Tentar de novo')!.click();
    await t.estabilizar();
    expect(t.texto()).toContain('Maria Teste');
  });
  it('Nova admissão no hero com lista cheia, vazia e com busca', async () => {
    const cheia = montar();
    await cheia.estabilizar();
    expect(
      cheia.elemento.querySelector('.hero a[href="/admissoes/nova"]'),
    ).toBeTruthy();

    executar.mockResolvedValue({ itens: [], total: 0, limitado: false });
    const vazia = montar();
    await vazia.estabilizar();
    expect(
      vazia.elemento.querySelector('.hero a[href="/admissoes/nova"]'),
    ).toBeTruthy();
    expect(
      vazia.elemento.querySelector('.vazio + a[href="/admissoes/nova"]'),
    ).toBeTruthy();

    executar.mockResolvedValue(paginaCheia);
    const busca = montar();
    await busca.estabilizar();
    busca.digitar('jo');
    await busca.estabilizar();
    expect(
      busca.elemento.querySelector('.hero a[href="/admissoes/nova"]'),
    ).toBeTruthy();
  });

  it('resposta antiga chegando depois não sobrescreve a mais recente', async () => {
    let liberarPrimeira!: (resultado: Resultado) => void;
    executar.mockReturnValueOnce(
      new Promise<Resultado>((resolver) => (liberarPrimeira = resolver)),
    );
    const t = montar();
    executar.mockResolvedValueOnce({
      itens: [item('nova', { pessoaNome: 'Pessoa Nova' })],
      total: 1,
      limitado: false,
    });
    t.buscarBotao('Completa')!.click();
    await t.estabilizar();

    liberarPrimeira({
      itens: [item('velha', { pessoaNome: 'Pessoa Velha' })],
      total: 1,
      limitado: false,
    });
    await t.estabilizar();

    expect(t.texto()).toContain('Pessoa Nova');
    expect(t.texto()).not.toContain('Pessoa Velha');
  });

  it('indicadores dizem que valem só para a página', async () => {
    const t = montar();
    await t.estabilizar();

    expect(t.texto()).toContain('abertas');
    expect(t.texto()).not.toContain('nesta página');
    expect(t.texto()).toContain('para conferir');
  });

  it('busca por termo volta à página 1', async () => {
    const t = montar();
    await t.estabilizar();
    t.buscarBotao('Próxima')!.click();
    await t.estabilizar();
    expect(executar).toHaveBeenLastCalledWith({ pagina: 2, limite: 20 }, '');

    t.digitar('jo');
    await t.estabilizar();

    expect(executar).toHaveBeenLastCalledWith({ pagina: 1, limite: 20 }, 'jo');
  });

  it('cada status tem uma forma própria na bolinha', async () => {
    executar.mockResolvedValue({
      itens: [
        item('a1', { status: 'AGUARDANDO_CANDIDATO' }),
        item('a2', { status: 'EM_CONFERENCIA' }),
        item('a3', { status: 'COMPLETA' }),
        item('a4', { status: 'EXPORTADA' }),
        item('a5', { status: 'CANCELADA' }),
      ],
      total: 5,
      limitado: false,
    });
    const t = montar();
    await t.estabilizar();

    const formas = [
      ...t.elemento.querySelectorAll('.pill-status .bolinha'),
    ].map((bolinha) => bolinha.className.replace('bolinha', '').trim());
    expect(formas).toEqual([
      'anel',
      'disco',
      'quadrado',
      'quadrado-duplo',
      'traco',
    ]);
  });

  it('indicadores mostram os números da rota do escritório, não a conta da página', async () => {
    const t = montar();
    await t.estabilizar();

    const texto = (
      t.elemento.querySelector('.indicadores')?.textContent ?? ''
    ).replace(/\s+/g, ' ');
    // A página tem 2 abertas e 4 para conferir; a rota diz 4, 2 e 1.
    expect(texto).toContain('4 abertas');
    expect(texto).toContain('2 começam em até 7 dias');
    expect(texto).toContain('1 para conferir');
  });
});
