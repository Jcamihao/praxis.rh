import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import type { Pagina } from '../../../../compartilhado/pagina';
import type { AdmissaoPainel } from '../../dominio/admissao-painel';
import { ListarAdmissoesUseCase } from '../../aplicacao/listar-admissoes.use-case';
import { CarregarIndicadoresAdmissoesUseCase } from '../../aplicacao/carregar-indicadores-admissoes.use-case';
import { ObterAdmissaoUseCase } from '../../aplicacao/obter-admissao.use-case';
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
  const obter = vi.fn();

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
    obter.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ListarAdmissoesUseCase, useValue: { executar } },
        { provide: ObterAdmissaoUseCase, useValue: { executar: obter } },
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
    const { elemento, estabilizar, texto } = montar();
    expect(elemento.querySelector('.subtitulo')?.textContent?.trim()).toBe(
      'Admissões de todas as empresas-clientes.',
    );
    await estabilizar();

    expect(executar).toHaveBeenCalledWith({ pagina: 1, limite: 20 }, '');
    expect(texto()).toContain('Maria Teste');
    expect(elemento.querySelector('.subtitulo')?.textContent?.trim()).toBe(
      '30 admissões',
    );
  });

  it('não mostra busca na lista', async () => {
    const t = montar();
    await t.estabilizar();
    expect(t.elemento.querySelector('input[type="search"]')).toBeNull();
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

  it('lista vazia mostra o estado vazio com botão de nova', async () => {
    executar.mockResolvedValue({ itens: [], total: 0, limitado: false });
    const { elemento, texto, estabilizar } = montar();
    await estabilizar();

    expect(texto()).toContain('Nenhuma admissão ainda. Crie a primeira.');
    expect(elemento.querySelector('.subtitulo')?.textContent?.trim()).toBe(
      'Admissões de todas as empresas-clientes.',
    );
    expect(elemento.querySelector('a[href="/admissoes/nova"]')).toBeTruthy();
  });

  it('erro mostra a mensagem genérica com tentar de novo', async () => {
    executar
      .mockRejectedValueOnce({ status: 500, mensagem: 'Erro interno' })
      .mockResolvedValue(paginaCheia);
    const t = montar();
    await t.estabilizar();

    expect(t.elemento.querySelector('.subtitulo')?.textContent?.trim()).toBe(
      'Admissões de todas as empresas-clientes.',
    );

    const alerta = t.elemento.querySelector('[role="alert"]');
    expect(alerta?.textContent).toContain('Não foi possível carregar a lista.');
    expect(alerta?.textContent).not.toContain('Erro interno');

    t.buscarBotao('Tentar de novo')!.click();
    await t.estabilizar();
    expect(t.texto()).toContain('Maria Teste');
  });
  it('Nova admissão no hero com lista cheia e vazia', async () => {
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
      vazia.elemento.querySelector(
        '.vazio-principal a[href="/admissoes/nova"]',
      ),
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

  it('distingue filtro sem resultados de lista sem admissões', async () => {
    const t = montar();
    await t.estabilizar();
    executar.mockResolvedValue({ itens: [], total: 0, limitado: false });
    for (const nome of [
      'Aguardando candidato',
      'Em conferência',
      'Completa',
      'Exportada',
      'Cancelada',
    ]) {
      t.buscarBotao(nome)!.click();
      await t.estabilizar();
      expect(
        t.elemento.querySelector('.vazio-filtrado')?.textContent,
      ).toContain('Nenhuma admissão com esse status.');
      expect(t.elemento.querySelector('.vazio-principal')).toBeNull();
    }
    t.buscarBotao('Todas')!.click();
    await t.estabilizar();
    expect(t.elemento.querySelector('.vazio-principal')).toBeTruthy();
  });

  it('exibe o rótulo de cada status nos dois layouts', async () => {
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

    for (const layout of ['.lista-desktop', '.lista-celular']) {
      const etiquetas = [
        ...t.elemento.querySelectorAll(`${layout} .etiqueta`),
      ].map((etiqueta) => etiqueta.textContent?.trim());
      expect(etiquetas).toEqual([
        'Aguardando candidato',
        'Em conferência',
        'Completa',
        'Exportada',
        'Cancelada',
      ]);
    }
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
    expect(texto).toContain('1 com documento para conferir');
  });

  it('só mostra contagem por status quando recebeu a lista completa', async () => {
    const t = montar();
    await t.estabilizar();
    expect(t.buscarBotao('Todas')?.textContent?.trim()).toMatch(/^Todas\s+30$/);
    expect(t.buscarBotao('Em conferência')?.textContent?.trim()).toBe(
      'Em conferência',
    );

    executar.mockResolvedValue({ ...paginaCheia, total: 2 });
    const completa = montar();
    await completa.estabilizar();
    expect(completa.buscarBotao('Em conferência')?.textContent?.trim()).toMatch(
      /^Em conferência\s+1$/,
    );
    expect(completa.texto()).toContain('2 admissões em 1 empresa.');
  });

  it('expande a linha com o detalhe real e mantém o link do candidato', async () => {
    obter.mockResolvedValue({
      documentos: [
        { tipo: 'CPF', obrigatorio: true, status: 'ILEGIVEL' },
        { tipo: 'RG', obrigatorio: false, status: 'PENDENTE' },
        { tipo: 'Foto', obrigatorio: false, status: 'ENVIADO' },
      ],
      linksGerados: 4,
    });
    const t = montar();
    await t.estabilizar();
    const botao = t.elemento.querySelector<HTMLButtonElement>('.expandir')!;
    botao.click();
    await t.estabilizar();

    expect(obter).toHaveBeenCalledWith('a1');
    expect(botao.getAttribute('aria-expanded')).toBe('true');
    const resumo = t.elemento.querySelector('.resumo');
    expect(resumo?.textContent).toContain('CPF (ilegível)');
    expect(resumo?.textContent).toContain('Foto');
    expect(resumo?.textContent).not.toContain('RG');
    expect(resumo?.textContent).toMatch(/Links gerados\s*4/);
    expect(resumo?.querySelector('a')?.getAttribute('href')).toBe(
      '/admissoes/a1',
    );
    botao.click();
    t.fixture.detectChanges();
    expect(t.elemento.querySelector('.resumo')).toBeNull();
  });
});
