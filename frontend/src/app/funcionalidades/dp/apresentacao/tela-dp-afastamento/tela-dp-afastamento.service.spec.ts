/* eslint-disable @typescript-eslint/require-await -- dublês assíncronos dos casos de uso */
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  EncerrarAfastamentoUseCase,
  ObterPrazoAfastamentoUseCase,
  ProrrogarAfastamentoUseCase,
} from '../../aplicacao/afastamentos.use-cases';
import { ListarCatsUseCase } from '../../aplicacao/cats.use-cases';
import { PessoasDoDp } from '../../aplicacao/pessoas-do-dp';
import { TelaDpAfastamentoService } from './tela-dp-afastamento.service';

const pessoas = {
  porVinculo: new Map([
    [
      'v1',
      {
        pessoaId: 'p1',
        nome: 'Ana Souza',
        cargo: 'Analista',
        empresaClienteId: 'e1',
      },
    ],
  ]),
  nomeDaEmpresa: new Map([['e1', 'Acme']]),
};

const aberto = {
  id: 'a1',
  empresaClienteId: 'e1',
  vinculoId: 'v1',
  ausenciaOrigemId: null,
  especie: 'ACIDENTE_TRABALHO',
  inicio: '2026-12-01',
  fim: null,
  observacao: 'Retorno combinado.',
  criadoEm: '2026-12-01T00:00:00Z',
  prazo: {
    codigo: 'CONCESSAO_MAIOR_15',
    descricao: 'Dia 16 da ocorrência.',
    venceEm: '2026-12-16',
  },
  alertaCat: false,
};

const cat = (
  id: string,
  afastamentoId: string | null,
  enviadoEm: string | null,
) => ({
  id,
  empresaClienteId: 'e1',
  vinculoId: 'v1',
  afastamentoId,
  ocorridoEm: '2026-12-01T09:15:00.000Z',
  tipo: 'TRABALHO',
  natureza: 'x',
  prazoEnvio: '2026-12-02',
  enviadoEm,
});

describe('TelaDpAfastamentoService', () => {
  let obter: ReturnType<typeof vi.fn>;
  let encerrar: ReturnType<typeof vi.fn>;
  let prorrogar: ReturnType<typeof vi.fn>;
  let listarCats: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 14, 12));
    obter = vi.fn(async () => aberto);
    encerrar = vi.fn(async () => ({
      ...aberto,
      fim: '2026-12-08',
      prazo: null,
    }));
    prorrogar = vi.fn(async () => ({ ...aberto, fim: '2026-12-18' }));
    listarCats = vi.fn(async () => ({
      itens: [
        cat('c1', 'a1', null),
        cat('c2', 'outro', null),
        cat('c3', 'a1', '2026-12-02T10:00'),
      ],
      ilegiveis: 0,
    }));
    TestBed.configureTestingModule({
      providers: [
        TelaDpAfastamentoService,
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: { get: () => 'a1' } } },
        },
        {
          provide: ObterPrazoAfastamentoUseCase,
          useValue: { executar: obter },
        },
        {
          provide: EncerrarAfastamentoUseCase,
          useValue: { executar: encerrar },
        },
        {
          provide: ProrrogarAfastamentoUseCase,
          useValue: { executar: prorrogar },
        },
        { provide: ListarCatsUseCase, useValue: { executar: listarCats } },
        { provide: PessoasDoDp, useValue: { carregar: async () => pessoas } },
      ],
    });
  });

  afterEach(() => vi.useRealTimers());

  it('carrega pelo id da rota: pessoa, período, prazo e só as CAT deste afastamento', async () => {
    const servico = TestBed.inject(TelaDpAfastamentoService);
    await servico.iniciar();
    expect(obter).toHaveBeenCalledWith('a1');
    expect(servico.nome()).toBe('Ana Souza');
    expect(servico.pessoaEVinculo()).toBe('Ana Souza · Analista · Acme');
    expect(servico.especie()).toBe('Acidente de trabalho');
    expect(servico.periodo()).toBe('desde 01/12/2026');
    expect(servico.prazo()).toMatchObject({
      nome: 'Concessão acima de 15 dias',
      calculo: 'Dia 16 da ocorrência.',
      data: '16/12/2026',
    });
    expect(servico.prazo()?.urgencia.texto).toBe('Faltam 2 dias');
    expect(servico.catsLigadas()?.map((c) => [c.id, c.rotulo])).toEqual([
      ['c1', 'Em aberto'],
      ['c3', 'Enviada'],
    ]);
    expect(servico.catsLigadas()?.[0]?.ocorrencia).toBe(
      'Ocorrência em 01/12/2026 09:15',
    );
  });

  it('afastamento não encontrado vira erro com o texto do design', async () => {
    obter.mockRejectedValue({
      status: 404,
      mensagem: 'vinculo nao encontrado',
    });
    const servico = TestBed.inject(TelaDpAfastamentoService);
    await servico.iniciar();
    expect(servico.erro()).toBe('Vínculo não encontrado.');
    expect(servico.afastamento()).toBeNull();
  });

  it('falha só nas CAT não derruba a tela', async () => {
    listarCats.mockRejectedValue(new Error('rede'));
    const servico = TestBed.inject(TelaDpAfastamentoService);
    await servico.iniciar();
    expect(servico.erro()).toBeNull();
    expect(servico.catsLigadas()).toBeNull();
  });

  it('sem prazo e sem CAT: estados vazios', async () => {
    obter.mockResolvedValue({ ...aberto, prazo: null });
    listarCats.mockResolvedValue({ itens: [], ilegiveis: 0 });
    const servico = TestBed.inject(TelaDpAfastamentoService);
    await servico.iniciar();
    expect(servico.prazo()).toBeNull();
    expect(servico.catsLigadas()).toEqual([]);
  });

  it('encerra: o recibo substitui o afastamento e o prazo some', async () => {
    const servico = TestBed.inject(TelaDpAfastamentoService);
    await servico.iniciar();
    servico.abrirModal('encerrar');
    await servico.encerrarAfastamento('2026-12-08');
    expect(encerrar).toHaveBeenCalledWith('a1', '2026-12-08');
    expect(servico.aberto()).toBe(false);
    expect(servico.fim()).toBe('08/12/2026');
    expect(servico.prazo()).toBeNull();
    expect(servico.modal()).toBeNull();
    expect(servico.aviso()).toBe('Afastamento encerrado.');
  });

  it('prorroga: manda as datas e mostra o novo fim', async () => {
    obter.mockResolvedValue({ ...aberto, fim: '2026-12-08' });
    const servico = TestBed.inject(TelaDpAfastamentoService);
    await servico.iniciar();
    await servico.prorrogarAfastamento({
      inicio: '2026-12-09',
      fim: '2026-12-18',
    });
    expect(prorrogar).toHaveBeenCalledWith('a1', {
      inicio: '2026-12-09',
      fim: '2026-12-18',
    });
    expect(servico.fim()).toBe('18/12/2026');
    expect(servico.aviso()).toBe('Prorrogação registrada.');
  });

  it('erro de regra na prorrogação fica no modal, traduzido', async () => {
    prorrogar.mockRejectedValue({
      status: 400,
      mensagem: 'prorrogacao nao avanca o fim',
    });
    const servico = TestBed.inject(TelaDpAfastamentoService);
    await servico.iniciar();
    servico.abrirModal('prorrogar');
    await servico.prorrogarAfastamento({
      inicio: '2026-12-09',
      fim: '2026-12-10',
    });
    expect(servico.modal()).toBe('prorrogar');
    expect(servico.avisoModal()?.titulo).toBe('Prorrogação não avança o fim.');
    expect(servico.afastamento()?.fim).toBeNull();
  });

  it('resultado desconhecido ao encerrar: avisa para conferir, sem repetir', async () => {
    encerrar.mockRejectedValue({ status: 502, mensagem: 'x' });
    const servico = TestBed.inject(TelaDpAfastamentoService);
    await servico.iniciar();
    await servico.encerrarAfastamento('2026-12-08');
    expect(servico.avisoModal()?.desconhecido).toBe(true);
    expect(encerrar).toHaveBeenCalledTimes(1);
  });

  it('fechar depois de resultado desconhecido relê o afastamento, sem repetir o encerramento', async () => {
    encerrar.mockRejectedValue({ status: 502, mensagem: 'x' });
    const servico = TestBed.inject(TelaDpAfastamentoService);
    await servico.iniciar();
    await servico.encerrarAfastamento('2026-12-08');
    const leiturasAntes = obter.mock.calls.length;
    servico.fecharModal();
    expect(obter).toHaveBeenCalledTimes(leiturasAntes + 1);
    expect(encerrar).toHaveBeenCalledTimes(1);
  });
});
