import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CarregarInicioUseCase } from '../../aplicacao/carregar-inicio.use-case';
import type { Inicio } from '../../dominio/inicio';
import { DecidirPedidoUseCase } from '../../../ausencias/aplicacao/decidir-pedido.use-case';
import { LembrarPendenciaPontoUseCase } from '../../../ponto/aplicacao/acoes-ponto.use-cases';
import { hojeSaoPaulo, somarDias } from '../../../ausencias/dominio/ausencias';
import { Viewport } from '../../../../compartilhado/viewport';
import { TelaInicio } from './tela-inicio';

const hoje = hojeSaoPaulo(new Date());
const pedido = (inicio: string) => ({
  id: 'a1',
  vinculoId: 'v2',
  nome: 'Camila Duarte',
  tipo: 'FERIAS',
  inicio,
  fim: somarDias(inicio, 5),
  dias: 6,
  motivo: null,
});
const pendencia = {
  vinculoId: 'v3',
  nome: 'Isabela Rocha',
  dia: '2026-12-04',
  descricao: 'Sem registro',
};

const inicioVazio: Inicio = {
  data: '2026-12-05',
  naEmpresa: { presentes: 2, total: 4 },
  atrasos: 1,
  ausentes: 0,
  pedidos: 1,
  chegadas: [
    {
      vinculoId: 'v1',
      nome: 'Ana Souza',
      iniciais: 'AS',
      entrada: '08:02',
      atrasado: true,
    },
  ],
  pedidosPendentes: [],
  pendenciasPonto: [],
  lembretes: { atrasados: 0, hoje: 1, proximos7Dias: 2 },
};

describe('TelaInicio', () => {
  const executar = vi.fn<() => Promise<Inicio>>();
  const decidir = vi.fn<(id: string, acao: string) => Promise<unknown>>();
  const lembrar = vi.fn<(vinculoId: string, dia: string) => Promise<void>>();

  const montarCom = async (dados: Partial<Inicio>) => {
    executar.mockResolvedValue({ ...inicioVazio, ...dados });
    const fixture = TestBed.createComponent(TelaInicio);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const elemento = fixture.nativeElement as HTMLElement;
    const botao = (nome: string) =>
      [...elemento.querySelectorAll('button')].find(
        (b) => b.getAttribute('aria-label') === nome,
      );
    const clicar = async (nome: string) => {
      botao(nome)?.click();
      // Sem whenStable: ele espera o temporizador do aviso (2,4 s) e o aviso some antes da checagem.
      await new Promise((r) => setTimeout(r, 20));
      fixture.detectChanges();
    };
    return { elemento, botao, clicar };
  };

  const montar = async () => {
    const fixture = TestBed.createComponent(TelaInicio);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  beforeEach(() => {
    executar.mockReset();
    decidir.mockReset();
    lembrar.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: DecidirPedidoUseCase, useValue: { executar: decidir } },
        {
          provide: LembrarPendenciaPontoUseCase,
          useValue: { executar: lembrar },
        },
        { provide: CarregarInicioUseCase, useValue: { executar } },
      ],
    });
  });

  afterEach(() => vi.restoreAllMocks());

  it('mostra as frases e a chegada atrasada com texto, não só cor', async () => {
    executar.mockResolvedValue(inicioVazio);
    const elemento = await montar();
    expect(elemento.textContent).toContain('2 de 4 na empresa.');
    expect(elemento.textContent).toContain('1 atraso.');
    expect(elemento.textContent).toContain('Atrasado');
    expect(elemento.textContent).toContain('Ana Souza');
  });

  it('esconde a frase de módulo desligado (nulo) em vez de mostrar zero', async () => {
    executar.mockResolvedValue({
      ...inicioVazio,
      naEmpresa: null,
      ausentes: null,
    });
    const elemento = await montar();
    expect(elemento.textContent).not.toContain('na empresa.');
    expect(elemento.textContent).not.toContain('ausente');
  });

  it('monta a linha do tempo com link para a pessoa e marca o atraso com texto', async () => {
    executar.mockResolvedValue(inicioVazio);
    const elemento = await montar();
    const link = elemento.querySelector<HTMLAnchorElement>('.linha .entrada a');
    expect(link?.getAttribute('href')).toBe('/pessoas?pessoa=v1');
    expect(link?.getAttribute('title')).toBe('Ana Souza · 08:02');
    expect(elemento.querySelectorAll('.escala span')).toHaveLength(4);
    expect(elemento.querySelector('.linha .etiqueta')?.textContent).toContain(
      'Atrasado',
    );
  });

  it('mostra pedidos com período curto e tipo legível, e pendências com avatar', async () => {
    executar.mockResolvedValue({
      ...inicioVazio,
      chegadas: [],
      pedidosPendentes: [
        {
          id: 'a1',
          vinculoId: 'v2',
          nome: 'Camila Duarte',
          tipo: 'FERIAS',
          inicio: '2027-01-05',
          fim: '2027-01-16',
          dias: 12,
          motivo: 'Viagem em família',
        },
      ],
      pendenciasPonto: [
        {
          vinculoId: 'v3',
          nome: 'Isabela Rocha',
          dia: '2026-12-04',
          descricao: 'Sem registro',
        },
      ],
    });
    const elemento = await montar();
    expect(elemento.querySelector('.periodo')?.textContent).toBe(
      '05/01 – 16/01',
    );
    expect(elemento.textContent).toContain('Férias · 12 dias');
    expect(elemento.textContent).toContain('Sem registro em 04/12.');
    expect(elemento.querySelector('.cartoes prax-avatar')).not.toBeNull();
    expect(elemento.textContent).toContain('Ninguém registrou entrada hoje.');
  });

  it('mostra os vazios das seções sem pedidos nem pendências', async () => {
    executar.mockResolvedValue({ ...inicioVazio, chegadas: [] });
    const elemento = await montar();
    expect(elemento.textContent).toContain('Nenhum pedido pendente.');
    expect(elemento.textContent).toContain('Nenhum registro faltando.');
  });

  it('mostra o carregando antes da resposta', () => {
    executar.mockReturnValue(new Promise(() => undefined));
    const fixture = TestBed.createComponent(TelaInicio);
    fixture.detectChanges();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.esqueleto'),
    ).not.toBeNull();
  });

  it('mostra erro com tentar de novo quando a carga falha', async () => {
    executar.mockRejectedValue({ status: 429, retryAfterSegundos: 30 });
    const elemento = await montar();
    expect(elemento.querySelector('[role="alert"]')?.textContent).toContain(
      'Tente de novo em 30 segundos.',
    );
    expect(elemento.textContent).toContain('Tentar de novo');
  });

  it('aceitar chama a rota de aprovar e mostra Aceito com Desfazer', async () => {
    decidir.mockResolvedValue({});
    const { elemento, botao, clicar } = await montarCom({
      pedidosPendentes: [pedido(somarDias(hoje, 10))],
    });
    await clicar('Aceitar pedido de Camila Duarte');
    expect(decidir).toHaveBeenCalledWith('a1', 'aprovar');
    expect(elemento.querySelector('.estado')?.textContent).toBe('Aceito');
    expect(botao('Desfazer decisão do pedido de Camila Duarte')).toBeDefined();
  });

  it('recusar chama a rota de recusar e desfazer chama desfazer-decisao', async () => {
    decidir.mockResolvedValue({});
    const { elemento, clicar } = await montarCom({
      pedidosPendentes: [pedido(somarDias(hoje, 10))],
    });
    await clicar('Recusar pedido de Camila Duarte');
    expect(decidir).toHaveBeenLastCalledWith('a1', 'recusar');
    expect(elemento.querySelector('.estado')?.textContent).toBe('Recusado');
    await clicar('Desfazer decisão do pedido de Camila Duarte');
    expect(decidir).toHaveBeenLastCalledWith('a1', 'desfazer-decisao');
  });

  it('não oferece Desfazer quando o período do pedido já começou', async () => {
    decidir.mockResolvedValue({});
    const { elemento, botao, clicar } = await montarCom({
      pedidosPendentes: [pedido(hoje)],
    });
    await clicar('Aceitar pedido de Camila Duarte');
    expect(elemento.querySelector('.estado')?.textContent).toBe('Aceito');
    expect(
      botao('Desfazer decisão do pedido de Camila Duarte'),
    ).toBeUndefined();
  });

  it('mostra o texto do 409 e não marca o pedido como decidido', async () => {
    decidir.mockRejectedValue({
      status: 409,
      mensagem: 'Já existe uma decisão oposta. Desfaça antes.',
    });
    const { elemento, clicar } = await montarCom({
      pedidosPendentes: [pedido(somarDias(hoje, 10))],
    });
    await clicar('Aceitar pedido de Camila Duarte');
    expect(elemento.querySelector('prax-aviso-erro')?.textContent).toContain(
      'Já existe uma decisão oposta. Desfaça antes.',
    );
    expect(elemento.querySelector('.estado')).toBeNull();
  });

  it('falha de ação mostra o aviso com tom de erro, não de sucesso', async () => {
    decidir.mockRejectedValue({ status: 409, mensagem: 'Desfaça antes.' });
    const { elemento, clicar } = await montarCom({
      pedidosPendentes: [pedido(somarDias(hoje, 10))],
    });
    await clicar('Aceitar pedido de Camila Duarte');
    const aviso = elemento.querySelector('prax-aviso-erro');
    expect(aviso?.getAttribute('role')).toBe('alert');
    expect(aviso?.querySelector('prax-icone')).not.toBeNull();
    expect(elemento.querySelector('prax-toast')).toBeNull();
  });

  it('mostra a mensagem de 403 de módulo ao decidir', async () => {
    decidir.mockRejectedValue({ status: 403 });
    const { elemento, clicar } = await montarCom({
      pedidosPendentes: [pedido(somarDias(hoje, 10))],
    });
    await clicar('Aceitar pedido de Camila Duarte');
    expect(elemento.textContent).toContain(
      'Você não tem acesso a este módulo. Fale com o administrador.',
    );
  });

  it('Lembrar registra e passa a mostrar Lembrado, desabilitado', async () => {
    lembrar.mockResolvedValue();
    const { botao, clicar } = await montarCom({ pendenciasPonto: [pendencia] });
    await clicar('Lembrar Isabela Rocha');
    expect(lembrar).toHaveBeenCalledWith('v3', '2026-12-04');
    const feito = botao('Lembrado: Isabela Rocha');
    expect(feito?.textContent?.trim()).toBe('Lembrado');
    expect(feito?.disabled).toBe(true);
  });

  it('429 ao lembrar mostra os segundos e não marca como lembrado', async () => {
    lembrar.mockRejectedValue({ status: 429, retryAfterSegundos: 12 });
    const { elemento, botao, clicar } = await montarCom({
      pendenciasPonto: [pendencia],
    });
    await clicar('Lembrar Isabela Rocha');
    expect(elemento.textContent).toContain('Tente de novo em 12 segundos.');
    expect(botao('Lembrar Isabela Rocha')?.disabled).toBe(false);
  });

  it('desktop: seções Chegadas 01, Pedidos 02 e Ponto 03, e o hero diz que tudo foi revisado', async () => {
    executar.mockResolvedValue({ ...inicioVazio, pedidos: 0 });
    const elemento = await montar();
    expect(
      [...elemento.querySelectorAll('.numero')].map((n) => n.textContent),
    ).toEqual(['01', '02', '03']);
    expect(
      [...elemento.querySelectorAll('h2')].map((h) => h.textContent?.trim()),
    ).toEqual(['Chegadas.', 'Pedidos.', 'Ponto.']);
    expect(elemento.querySelector('.revisar')?.textContent).toBe(
      'Tudo revisado.',
    );
  });

  it('hero mostra quantos pedidos esperam revisão', async () => {
    executar.mockResolvedValue({ ...inicioVazio, pedidos: 2 });
    const elemento = await montar();
    expect(elemento.querySelector('.revisar')?.textContent).toBe(
      '2 para revisar',
    );
  });

  it('celular: Pedidos 01, Chegadas 02 em lista com até seis entradas e Pendências 03', async () => {
    TestBed.inject(Viewport).celular.set(true);
    const chegadas = Array.from({ length: 8 }, (_, i) => ({
      vinculoId: 'v' + i,
      nome: 'Pessoa ' + i,
      iniciais: 'P' + i,
      entrada: '08:0' + i,
      atrasado: i === 1,
    }));
    executar.mockResolvedValue({ ...inicioVazio, pedidos: 1, chegadas });
    const elemento = await montar();
    expect(
      [...elemento.querySelectorAll('h2')].map((h) => h.textContent?.trim()),
    ).toEqual(['Pedidos.', 'Chegadas.', 'Pendências.']);
    expect(
      [...elemento.querySelectorAll('.numero')].map((n) => n.textContent),
    ).toEqual(['01', '02', '03']);
    expect(elemento.querySelectorAll('.lista a')).toHaveLength(6);
    expect(elemento.querySelector('.lista .etiqueta')?.textContent).toContain(
      'Atrasado',
    );
    expect(elemento.querySelector('.todas')?.textContent).toContain(
      'Ver as 8 entradas',
    );
    expect(elemento.querySelector('.lado')?.textContent).toContain(
      '1 para revisar',
    );
  });

  const folhaComDados = {
    empresas: [
      {
        empresaClienteId: 'e1',
        nome: 'Padaria Trigo Bom Ltda.',
        ano: 2026,
        mes: 11,
        estado: 'CONSOLIDADA' as const,
        prazo: '2026-12-07',
        atrasada: true,
      },
    ],
    truncado: false,
  };
  const custoAdmin = {
    competencia: { ano: 2026, mes: 11 },
    empresasNaCompetencia: 5,
    empresasComFolha: 3,
    heCentavos: 481237,
    absenteismoBps: 235,
    rotatividade12mBps: null,
  };
  const titulos = (elemento: HTMLElement) =>
    [...elemento.querySelectorAll('h2')].map((h) => h.textContent?.trim());

  it('ADMIN com FOLHA ligada: seções 04, 05 e 06 na ordem do design', async () => {
    executar.mockResolvedValue({
      ...inicioVazio,
      folha: folhaComDados,
      obrigacoes: [
        {
          codigo: 'DCTFWEB',
          rotulo: 'Entrega da DCTFWeb',
          venceEm: '2026-12-15',
        },
      ],
      custo: custoAdmin,
    });
    const elemento = await montar();
    expect(titulos(elemento)).toEqual([
      'Chegadas.',
      'Pedidos.',
      'Ponto.',
      'Folha por empresa.',
      'Obrigações do mês.',
      'Custo.',
    ]);
    expect(elemento.textContent).toContain('Parcial: só 3 de 5 empresas');
  });

  it('ANALISTA (custo null): sem a seção 06, com as 04 e 05', async () => {
    executar.mockResolvedValue({
      ...inicioVazio,
      folha: folhaComDados,
      obrigacoes: [],
      custo: null,
    });
    const elemento = await montar();
    expect(titulos(elemento)).toContain('Folha por empresa.');
    expect(titulos(elemento)).toContain('Obrigações do mês.');
    expect(titulos(elemento)).not.toContain('Custo.');
    expect(elemento.textContent).not.toContain('Só administradores veem.');
  });

  it('FOLHA desligada (campos nulos): nenhuma seção 04 a 06 e nenhum erro', async () => {
    executar.mockResolvedValue({
      ...inicioVazio,
      folha: null,
      obrigacoes: null,
      custo: null,
    });
    const elemento = await montar();
    expect(titulos(elemento)).not.toContain('Folha por empresa.');
    expect(titulos(elemento)).not.toContain('Obrigações do mês.');
    expect(titulos(elemento)).not.toContain('Custo.');
    expect(elemento.querySelector('prax-aviso-erro')).toBeNull();
  });
});
