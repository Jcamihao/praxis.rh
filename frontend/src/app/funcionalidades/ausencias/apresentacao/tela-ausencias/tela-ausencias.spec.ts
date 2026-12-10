import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CarregarAusenciasUseCase,
  type PainelAusencias,
} from '../../aplicacao/carregar-ausencias.use-case';
import { CarregarSaldoFeriasUseCase } from '../../aplicacao/carregar-saldo-ferias.use-case';
import { CriarPedidoAusenciaUseCase } from '../../aplicacao/criar-pedido-ausencia.use-case';
import { DecidirPedidoUseCase } from '../../aplicacao/decidir-pedido.use-case';
import { hojeSaoPaulo, inicioJanela, somarDias } from '../../dominio/ausencias';
import { TelaAusencias } from './tela-ausencias';

const hoje = hojeSaoPaulo(new Date());
const de = inicioJanela(hoje);

const painel = (): PainelAusencias => ({
  resumo: { pedidos: 1, emFeriasAgora: 2, comAtestadoAgora: 1 },
  pedidos: [
    {
      id: 'p1',
      vinculoId: 'v1',
      tipo: 'FERIAS',
      inicio: somarDias(hoje, 15),
      fim: somarDias(hoje, 24),
      dias: 10,
      situacao: 'PEDIDA',
      origem: 'PEDIDO',
      observacao: null,
      criadoEm: '2026-12-01T10:00:00Z',
      decididoEm: null,
      motivoRecusa: null,
    },
  ],
  calendario: [
    {
      id: 'c1',
      vinculoId: 'v2',
      tipo: 'ATESTADO',
      inicio: somarDias(de, 2),
      fim: somarDias(de, 3),
      situacao: 'REGISTRADA',
    },
  ],
  saldos: [{ vinculoId: 'v1', saldoDias: 18 }],
  nomes: new Map([
    ['v1', 'Ana Souza'],
    ['v2', 'Caio Lima'],
  ]),
  pessoas: [
    {
      vinculoId: 'v1',
      nome: 'Ana Souza',
      cargo: 'Analista',
      dataAdmissao: '2022-03-10',
    },
    {
      vinculoId: 'v2',
      nome: 'Caio Lima',
      cargo: 'Auxiliar',
      dataAdmissao: '2024-01-02',
    },
  ],
});

describe('TelaAusencias', () => {
  const executar =
    vi.fn<(de: string, ate: string) => Promise<PainelAusencias>>();
  const decidir = vi.fn<(id: string, acao: string) => Promise<unknown>>();
  const criar = vi.fn<(pedido: unknown) => Promise<unknown>>();
  const saldo = vi.fn<(vinculoId: string) => Promise<unknown>>();

  const montar = async () => {
    const fixture = TestBed.createComponent(TelaAusencias);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const elemento = fixture.nativeElement as HTMLElement;
    const botao = (nome: string) =>
      [...elemento.querySelectorAll('button')].find(
        (b) =>
          b.getAttribute('aria-label') === nome ||
          (b.textContent ?? '').trim() === nome,
      );
    return { fixture, elemento, botao };
  };

  beforeEach(() => {
    executar.mockReset();
    decidir.mockReset();
    criar.mockReset();
    saldo.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: CarregarAusenciasUseCase, useValue: { executar } },
        { provide: DecidirPedidoUseCase, useValue: { executar: decidir } },
        { provide: CriarPedidoAusenciaUseCase, useValue: { executar: criar } },
        {
          provide: CarregarSaldoFeriasUseCase,
          useValue: { executar: saldo },
        },
      ],
    });
  });

  afterEach(() => vi.restoreAllMocks());

  it('mostra o esqueleto enquanto carrega', async () => {
    executar.mockReturnValue(new Promise(() => {}));
    const { elemento } = await montar();
    expect(elemento.querySelector('[aria-busy="true"]')).not.toBeNull();
  });

  it('carrega a janela de 49 dias e mostra pedidos, calendário e saldos', async () => {
    executar.mockResolvedValue(painel());
    const { elemento } = await montar();
    expect(executar).toHaveBeenCalledWith(de, somarDias(de, 48));
    expect(elemento.textContent).toContain('Ana Souza');
    expect(elemento.textContent).toContain('Caio Lima');
    expect(
      elemento.querySelector('.cartao .numero-grande')?.textContent,
    ).toContain('18');
  });

  it('mostra o estado vazio dos pedidos', async () => {
    executar.mockResolvedValue({
      ...painel(),
      pedidos: [],
      calendario: [],
      saldos: [],
    });
    const { elemento } = await montar();
    expect(elemento.textContent).toContain('Nenhum pedido esperando decisão.');
    expect(elemento.textContent).toContain('Nenhuma ausência neste período.');
    expect(elemento.textContent).toContain('Ninguém com saldo de férias.');
  });

  it('mostra erro com tentar de novo e recarrega ao clicar', async () => {
    executar.mockRejectedValueOnce({ status: 500, mensagem: 'x' });
    const { botao, fixture } = await montar();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Não deu para carregar as ausências. Tente de novo.',
    );
    executar.mockResolvedValue(painel());
    botao('Tentar de novo')?.click();
    await fixture.whenStable();
    expect(executar).toHaveBeenCalledTimes(2);
  });

  it('aceitar envia a decisão e mostra o pedido como aceito, com desfazer', async () => {
    executar.mockResolvedValue(painel());
    decidir.mockResolvedValue({});
    const { botao, fixture, elemento } = await montar();
    botao('Aceitar pedido de Ana Souza')?.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(decidir).toHaveBeenCalledWith('p1', 'aprovar');
    expect(elemento.querySelector('.estado-decisao')?.textContent?.trim()).toBe(
      'Aceito',
    );
    expect(botao('Desfazer decisão do pedido de Ana Souza')).toBeDefined();
  });

  it('desfazer chama a API com desfazer-decisao', async () => {
    executar.mockResolvedValue(painel());
    decidir.mockResolvedValue({});
    const { botao, fixture } = await montar();
    botao('Recusar pedido de Ana Souza')?.click();
    await fixture.whenStable();
    fixture.detectChanges();
    botao('Desfazer decisão do pedido de Ana Souza')?.click();
    await fixture.whenStable();
    expect(decidir).toHaveBeenLastCalledWith('p1', 'desfazer-decisao');
  });

  it('o diálogo Novo pedido valida antes de enviar', async () => {
    executar.mockResolvedValue(painel());
    const { botao, fixture, elemento } = await montar();
    botao('Novo pedido')?.click();
    fixture.detectChanges();
    const enviar = [...elemento.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Criar pedido',
    );
    enviar?.click();
    fixture.detectChanges();
    expect(elemento.textContent).toContain('Escolha a pessoa.');
    expect(criar).not.toHaveBeenCalled();
  });

  it('oferece Novo pedido após o conteúdo e mostra o texto da seção Pedidos', async () => {
    executar.mockResolvedValue(painel());
    const { elemento } = await montar();
    expect(elemento.querySelector('.hero')?.textContent).not.toContain(
      'Novo pedido',
    );
    expect(elemento.querySelector('.acoes-da-pagina')?.textContent).toContain(
      'Novo pedido',
    );
    expect(elemento.textContent).toContain(
      'Você decide. A pessoa recebe o aviso na hora.',
    );
  });

  it('ao escolher a pessoa no diálogo, lê os períodos de férias dela', async () => {
    executar.mockResolvedValue(painel());
    saldo.mockResolvedValue([]);
    const { botao, fixture, elemento } = await montar();
    botao('Novo pedido')?.click();
    fixture.detectChanges();
    const busca = elemento.querySelector<HTMLInputElement>('#pedido-busca');
    if (!busca) throw new Error('sem busca');
    busca.value = 'ana';
    busca.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    [...elemento.querySelectorAll('button')]
      .find((b) => (b.textContent ?? '').includes('Ana Souza'))
      ?.click();
    await fixture.whenStable();
    expect(saldo).toHaveBeenCalledWith('v1');
  });

  it('reabre a busca sem mostrar o saldo pendente de quem foi selecionado antes', async () => {
    executar.mockResolvedValue(painel());
    saldo.mockReturnValue(new Promise(() => {}));
    const { botao, fixture, elemento } = await montar();
    botao('Novo pedido')?.click();
    fixture.detectChanges();
    const busca = elemento.querySelector<HTMLInputElement>('#pedido-busca');
    if (!busca) throw new Error('sem busca');
    busca.value = 'ana';
    busca.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    elemento.querySelector<HTMLButtonElement>('.resultados button')?.click();
    fixture.detectChanges();
    expect(
      elemento.querySelector('[aria-label="Carregando saldo de férias"]'),
    ).not.toBeNull();
    botao('Fechar')?.click();
    fixture.detectChanges();
    botao('Novo pedido')?.click();
    fixture.detectChanges();
    expect(elemento.querySelector('#pedido-busca')).not.toBeNull();
    expect(
      elemento.querySelector('[aria-label="Carregando saldo de férias"]'),
    ).toBeNull();
  });

  const clicar = async (
    fixture: { detectChanges(): void },
    botao: (n: string) => HTMLButtonElement | undefined,
    nome: string,
  ) => {
    botao(nome)?.click();
    // Sem whenStable: ele espera o temporizador do aviso e o aviso some antes da checagem.
    await new Promise((r) => setTimeout(r, 20));
    fixture.detectChanges();
  };

  it('não oferece Desfazer quando o período do pedido já começou', async () => {
    executar.mockResolvedValue({
      ...painel(),
      pedidos: [
        { ...painel().pedidos[0], inicio: hoje, fim: somarDias(hoje, 3) },
      ],
    });
    decidir.mockResolvedValue({});
    const { botao, fixture, elemento } = await montar();
    await clicar(fixture, botao, 'Aceitar pedido de Ana Souza');
    expect(elemento.querySelector('.estado-decisao')?.textContent?.trim()).toBe(
      'Aceito',
    );
    expect(botao('Desfazer decisão do pedido de Ana Souza')).toBeUndefined();
  });

  it('mostra o texto do 409 e mantém o pedido pendente', async () => {
    executar.mockResolvedValue(painel());
    decidir.mockRejectedValue({
      status: 409,
      mensagem: 'Já existe uma decisão oposta. Desfaça antes.',
    });
    const { botao, fixture, elemento } = await montar();
    await clicar(fixture, botao, 'Aceitar pedido de Ana Souza');
    expect(elemento.querySelector('[role="alert"]')?.textContent).toContain(
      'Já existe uma decisão oposta. Desfaça antes.',
    );
    expect(elemento.querySelector('.estado-decisao')).toBeNull();
    expect(botao('Aceitar pedido de Ana Souza')).toBeDefined();
  });

  it('mostra a mensagem de 403 de módulo ao carregar e ao decidir', async () => {
    executar.mockRejectedValueOnce({ status: 403 });
    const primeira = await montar();
    expect(primeira.elemento.textContent).toContain(
      'Você não tem acesso a este módulo. Fale com o administrador.',
    );
    executar.mockResolvedValue(painel());
    decidir.mockRejectedValue({ status: 429, retryAfterSegundos: 9 });
    const { botao, fixture, elemento } = await montar();
    await clicar(fixture, botao, 'Recusar pedido de Ana Souza');
    expect(elemento.textContent).toContain('Tente de novo em 9 segundos.');
  });

  it('falha de ação mostra o aviso com tom de erro, não de sucesso', async () => {
    executar.mockResolvedValue(painel());
    decidir.mockRejectedValue({ status: 409, mensagem: 'Desfaça antes.' });
    const { botao, fixture, elemento } = await montar();
    await clicar(fixture, botao, 'Aceitar pedido de Ana Souza');
    const aviso = elemento.querySelector('prax-aviso-erro');
    expect(aviso?.getAttribute('role')).toBe('alert');
    expect(aviso?.querySelector('prax-icone')).not.toBeNull();
    expect(elemento.querySelector('.aviso-acao')).toBeNull();
  });

  it('o nome no calendário mostra tipo e situação, como no design', async () => {
    executar.mockResolvedValue(painel());
    const { elemento } = await montar();
    expect(elemento.querySelector('.linha .tipo')?.textContent).toContain(
      'Atestado',
    );
    expect(
      elemento.querySelector('.barra')?.getAttribute('aria-label'),
    ).toContain('aprovada');
  });

  it('mostra a data fora da barra quando o trilho é estreito demais', async () => {
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(330);
    const dados = painel();
    dados.calendario[0].fim = somarDias(dados.calendario[0].inicio, 6);
    executar.mockResolvedValue(dados);
    const { elemento, fixture } = await montar();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(elemento.querySelector('.barra')?.textContent?.trim()).toBe('');
    expect(elemento.querySelector('.rotulo.desktop')?.textContent).toContain(
      ' – ',
    );
  });
});
