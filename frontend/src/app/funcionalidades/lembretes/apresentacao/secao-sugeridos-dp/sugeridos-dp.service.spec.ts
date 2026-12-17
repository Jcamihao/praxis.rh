import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PessoasDoDp } from '../../../dp/aplicacao/pessoas-do-dp';
import {
  AceitarPendenciaDpUseCase,
  DispensarPendenciaDpUseCase,
  ListarPendenciasDpUseCase,
} from '../../../dp/aplicacao/pendencias-dp.use-cases';
import type {
  EstadoPendencia,
  ListaSugerida,
  PendenciaDto,
} from '../../../dp/dominio/pendencia';
import { SugeridosDpService } from './sugeridos-dp.service';

const pendencia = (extra: Partial<PendenciaDto>): PendenciaDto => ({
  id: 'x1',
  origem: 'ASO_VENCENDO',
  titulo: 'ASO periodico vence em 18/12/2099',
  venceEm: '2099-12-18',
  estado: 'SUGERIDA',
  empresaClienteId: 'e1',
  pessoaId: 'p1',
  vinculoId: 'v1',
  lembreteId: null,
  decididoEm: null,
  resolvidoEm: null,
  ...extra,
});

describe('SugeridosDpService', () => {
  const listar =
    vi.fn<(e: EstadoPendencia) => Promise<ListaSugerida>>();
  const aceitar = vi.fn();
  const dispensar = vi.fn();
  const carregarPessoas = vi.fn();
  let porEstado: Partial<Record<EstadoPendencia, PendenciaDto[]>>;

  beforeEach(() => {
    vi.resetAllMocks();
    porEstado = { SUGERIDA: [pendencia({})] };
    listar.mockImplementation((estado) =>
      Promise.resolve({ itens: porEstado[estado] ?? [], ilegiveis: 0 }),
    );
    carregarPessoas.mockResolvedValue({
      porVinculo: new Map([
        [
          'v1',
          {
            pessoaId: 'p1',
            nome: 'Ana Souza',
            cargo: 'Dev',
            empresaClienteId: 'e1',
          },
        ],
      ]),
      nomeDaEmpresa: new Map(),
    });
    TestBed.configureTestingModule({
      providers: [
        SugeridosDpService,
        { provide: ListarPendenciasDpUseCase, useValue: { executar: listar } },
        { provide: AceitarPendenciaDpUseCase, useValue: { executar: aceitar } },
        {
          provide: DispensarPendenciaDpUseCase,
          useValue: { executar: dispensar },
        },
        { provide: PessoasDoDp, useValue: { carregar: carregarPessoas } },
      ],
    });
  });

  const iniciar = async () => {
    const servico = TestBed.inject(SugeridosDpService);
    await servico.iniciar();
    await Promise.resolve();
    return servico;
  };

  it('carrega os quatro estados e resolve o nome da pessoa', async () => {
    const servico = await iniciar();
    expect(listar).toHaveBeenCalledTimes(4);
    expect(servico.carregando()).toBe(false);
    expect(servico.sugeridas()).toHaveLength(1);
    expect(servico.sugeridas()[0]).toMatchObject({
      quem: 'Ana Souza',
      quando: 'Até 18/12/2099',
      podeAceitar: true,
      podeDispensar: true,
      destino: { rotulo: 'Ver ASO', rota: '/dp/aso' },
    });
  });

  it('sem os nomes a lista aparece do mesmo jeito', async () => {
    carregarPessoas.mockRejectedValue(new Error('x'));
    const servico = await iniciar();
    expect(servico.sugeridas()[0].quem).toBeNull();
  });

  it('soma os ilegíveis dos estados e avisa discreto (um ou vários)', async () => {
    listar.mockImplementation((estado) =>
      Promise.resolve({
        itens: [],
        ilegiveis: estado === 'SUGERIDA' ? 1 : 0,
      }),
    );
    const servico = await iniciar();
    expect(servico.avisoIlegiveis()).toBe(
      '1 sugestão chegou ilegível e ficou fora da lista.',
    );

    listar.mockImplementation((estado) =>
      Promise.resolve({
        itens: [],
        ilegiveis: estado === 'SUGERIDA' ? 2 : 1,
      }),
    );
    const outro = TestBed.inject(SugeridosDpService);
    await outro.iniciar();
    expect(outro.avisoIlegiveis()).toBe(
      '5 sugestões chegaram ilegíveis e ficaram fora da lista.',
    );
  });

  it('prazo passado vira "Era até" e decididas ficam recolhidas até pedir', async () => {
    porEstado = {
      SUGERIDA: [pendencia({ venceEm: '2020-01-02' })],
      ACEITA: [pendencia({ id: 'x2', estado: 'ACEITA' })],
    };
    const servico = await iniciar();
    expect(servico.sugeridas()[0].quando).toBe('Era até 02/01/2020');
    expect(servico.visiveis()).toHaveLength(1);
    servico.alternarDecididas();
    expect(servico.visiveis().map((c) => c.estado)).toEqual([
      'SUGERIDA',
      'ACEITA',
    ]);
  });

  it('erro ao carregar mostra o texto e permite tentar de novo', async () => {
    listar.mockRejectedValueOnce({ status: 500 });
    const servico = TestBed.inject(SugeridosDpService);
    await servico.iniciar();
    expect(servico.erro()).toBe(
      'Não deu para carregar as sugestões do DP. Tente de novo.',
    );
    await servico.iniciar();
    expect(servico.erro()).toBeNull();
  });

  it('aceitar usa o recibo do servidor, sem recarregar', async () => {
    aceitar.mockResolvedValue({
      pendenciaId: 'x1',
      estado: 'ACEITA',
      lembrete: { id: 'l1', titulo: 't', venceEm: '2099-12-18' },
    });
    const servico = await iniciar();
    listar.mockClear();
    expect(await servico.aceitar('x1')).toBe(true);
    expect(listar).not.toHaveBeenCalled();
    expect(servico.aviso()).toBe('Lembrete aceito.');
    expect(servico.sugeridas()).toHaveLength(0);
    expect(servico.decididas()[0]).toMatchObject({
      estado: 'ACEITA',
      podeAceitar: false,
      podeDispensar: true,
    });
  });

  it('dispensar usa o recibo e libera Aceitar de novo', async () => {
    dispensar.mockResolvedValue({
      pendenciaId: 'x1',
      estado: 'DISPENSADA',
      decididoEm: '2099-12-01T10:00:00.000Z',
    });
    const servico = await iniciar();
    expect(await servico.dispensar('x1')).toBe(true);
    expect(servico.aviso()).toBe('Lembrete dispensado.');
    expect(servico.decididas()[0]).toMatchObject({
      estado: 'DISPENSADA',
      podeAceitar: true,
      podeDispensar: false,
    });
  });

  it('não gravou (4xx): texto da ação, cartão intacto, pode tentar de novo', async () => {
    aceitar.mockRejectedValue({ status: 404, mensagem: 'x' });
    const servico = await iniciar();
    expect(await servico.aceitar('x1')).toBe(false);
    expect(servico.falha()).toEqual({
      texto: 'Não deu para aceitar. Tente de novo.',
      desconhecido: false,
    });
    expect(servico.sugeridas()[0].podeAceitar).toBe(true);
  });

  it('resultado desconhecido (rede ou 5xx): não repete e trava o cartão até conferir', async () => {
    dispensar.mockRejectedValue({ status: 0 });
    const servico = await iniciar();
    expect(await servico.dispensar('x1')).toBe(false);
    expect(servico.falha()?.desconhecido).toBe(true);
    expect(servico.sugeridas()[0]).toMatchObject({
      incerto: true,
      podeAceitar: false,
      podeDispensar: false,
    });
    await servico.iniciar();
    expect(servico.sugeridas()[0].podeAceitar).toBe(true);
  });

  it('uma gravação por vez', async () => {
    let soltar: (v: unknown) => void = () => undefined;
    aceitar.mockReturnValue(new Promise((r) => (soltar = r)));
    const servico = await iniciar();
    const primeira = servico.aceitar('x1');
    expect(await servico.dispensar('x1')).toBe(false);
    expect(dispensar).not.toHaveBeenCalled();
    soltar({
      pendenciaId: 'x1',
      estado: 'ACEITA',
      lembrete: { id: 'l', titulo: 't', venceEm: '2099-12-18' },
    });
    expect(await primeira).toBe(true);
  });

  it('aceite com resultado desconhecido: avisa que não confirmou e recarrega a lista', async () => {
    aceitar.mockRejectedValue({ status: 0 });
    const servico = await iniciar();
    listar.mockClear();
    expect(await servico.aceitar('x1')).toBe(false);
    expect(servico.falha()).toEqual({
      texto:
        'Não confirmamos o aceite. Atualizamos a lista com o que está salvo.',
      desconhecido: false,
    });
    expect(listar).toHaveBeenCalledTimes(4);
  });

  it('origens novas da folha têm rótulo e destino', async () => {
    porEstado = {
      SUGERIDA: [
        pendencia({ id: 'a', origem: 'FOLHA_ATRASADA', vinculoId: null }),
        pendencia({ id: 'b', origem: 'OBRIGACAO_VENCENDO', vinculoId: null }),
        pendencia({ id: 'c', origem: 'OBRIGACAO_VENCENDO', vinculoId: 'v9' }),
        pendencia({ id: 'd', origem: 'FOLHA_TETO_HE' }),
      ],
    };
    const servico = await iniciar();
    const cartoes = servico.sugeridas();
    expect(cartoes.map((c) => c.rotuloOrigem)).toEqual([
      'Folha atrasada',
      'Obrigação vencendo',
      'Obrigação vencendo',
      'Horas extras acima do teto',
    ]);
    expect(cartoes.map((c) => c.destino?.rotulo)).toEqual([
      'Ver competência',
      'Ver folha',
      'Ver ausência',
      'Conferir na folha',
    ]);
  });
});
