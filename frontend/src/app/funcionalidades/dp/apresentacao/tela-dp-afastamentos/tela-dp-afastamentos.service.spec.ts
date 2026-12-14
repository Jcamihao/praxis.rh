/* eslint-disable @typescript-eslint/require-await -- dublês assíncronos dos casos de uso */
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ListarAfastamentosUseCase,
  RegistrarAfastamentoUseCase,
} from '../../aplicacao/afastamentos.use-cases';
import { PessoasDoDp } from '../../aplicacao/pessoas-do-dp';
import type { FormularioAfastamento } from '../../dominio/formularios/formulario-afastamento';
import { TelaDpAfastamentosService } from './tela-dp-afastamentos.service';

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
    [
      'v2',
      {
        pessoaId: 'p2',
        nome: 'Bruno Lima',
        cargo: 'Dev',
        empresaClienteId: 'e1',
      },
    ],
  ]),
  nomeDaEmpresa: new Map([['e1', 'Acme']]),
};

const dto = (
  id: string,
  vinculoId: string,
  inicio: string,
  fim: string | null,
  extra = {},
) => ({
  id,
  vinculoId,
  empresaClienteId: 'e1',
  ausenciaOrigemId: null,
  especie: 'AUXILIO_DOENCA',
  inicio,
  fim,
  observacao: null,
  criadoEm: '2026-12-01T00:00:00Z',
  prazo: null,
  alertaCat: false,
  ...extra,
});

const formulario: FormularioAfastamento = {
  vinculoId: 'v1',
  especie: 'ACIDENTE_TRABALHO',
  inicio: '01/12/2026',
  fim: '',
  observacao: '  Retorno combinado.  ',
};

describe('TelaDpAfastamentosService', () => {
  let listar: ReturnType<typeof vi.fn>;
  let registrar: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 14, 12));
    listar = vi.fn(async () => ({
      itens: [
        dto('a1', 'v1', '2026-12-01', null, {
          prazo: {
            codigo: 'CONCESSAO_MAIOR_15',
            descricao: 'x',
            venceEm: '2026-12-16',
          },
          alertaCat: true,
        }),
        dto('a2', 'v2', '2026-11-03', '2026-11-05'),
      ],
      ilegiveis: 0,
    }));
    registrar = vi.fn(async () => dto('a3', 'v1', '2026-12-01', null));
    TestBed.configureTestingModule({
      providers: [
        TelaDpAfastamentosService,
        { provide: ListarAfastamentosUseCase, useValue: { executar: listar } },
        {
          provide: RegistrarAfastamentoUseCase,
          useValue: { executar: registrar },
        },
        { provide: PessoasDoDp, useValue: { carregar: async () => pessoas } },
      ],
    });
  });

  afterEach(() => vi.useRealTimers());

  it('carrega a lista com nome, espécie, período em aberto e urgência do prazo', async () => {
    const servico = TestBed.inject(TelaDpAfastamentosService);
    await servico.iniciar();
    expect(servico.carregando()).toBe(false);
    const [primeira, segunda] = servico.linhas();
    expect(primeira).toMatchObject({
      nome: 'Ana Souza',
      cargo: 'Analista',
      especie: 'Auxílio-doença',
      inicio: '01/12/2026',
      fim: 'em aberto',
      aberto: true,
      alertaCat: true,
    });
    expect(primeira?.prazo?.texto).toBe('Faltam 2 dias');
    expect(segunda).toMatchObject({
      fim: '05/11/2026',
      aberto: false,
      prazo: null,
    });
  });

  it('filtra por aba e por pessoa, e conta cada aba', async () => {
    const servico = TestBed.inject(TelaDpAfastamentosService);
    await servico.iniciar();
    expect(servico.contagens()).toEqual({ todos: 2, abertos: 1, fechados: 1 });
    servico.escolherAba('fechados');
    expect(servico.linhas().map((l) => l.id)).toEqual(['a2']);
    servico.escolherAba('todos');
    servico.escolherPessoa('v1');
    expect(servico.linhas().map((l) => l.id)).toEqual(['a1']);
    expect(servico.opcoesPessoa().map((o) => o.rotulo)).toEqual([
      'Todas',
      'Ana Souza',
      'Bruno Lima',
    ]);
  });

  it('lista vazia não é erro', async () => {
    listar.mockResolvedValue({ itens: [], ilegiveis: 0 });
    const servico = TestBed.inject(TelaDpAfastamentosService);
    await servico.iniciar();
    expect(servico.erro()).toBeNull();
    expect(servico.contagens().todos).toBe(0);
  });

  it('falha ao listar vira estado de erro', async () => {
    listar.mockRejectedValue({ status: 500, mensagem: 'x' });
    const servico = TestBed.inject(TelaDpAfastamentosService);
    await servico.iniciar();
    expect(servico.erro()).toBe('Não foi possível carregar os afastamentos.');
  });

  it('sem os nomes, a lista segue e a tela avisa', async () => {
    TestBed.overrideProvider(PessoasDoDp, {
      useValue: { carregar: async () => Promise.reject(new Error('x')) },
    });
    const servico = TestBed.inject(TelaDpAfastamentosService);
    await servico.iniciar();
    expect(servico.erro()).toBeNull();
    expect(servico.semNomes()).toBe(true);
    expect(servico.linhas()[0]?.nome).toBe('Pessoa');
  });

  it('registra: manda datas em AAAA-MM-DD, observação aparada, e o recibo entra na lista', async () => {
    const servico = TestBed.inject(TelaDpAfastamentosService);
    await servico.iniciar();
    servico.abrirModal();
    await servico.registrarAfastamento(formulario);
    expect(registrar).toHaveBeenCalledWith({
      vinculoId: 'v1',
      especie: 'ACIDENTE_TRABALHO',
      inicio: '2026-12-01',
      observacao: 'Retorno combinado.',
    });
    expect(servico.modalAberto()).toBe(false);
    expect(servico.aviso()).toBe('Afastamento registrado.');
    expect(servico.contagens().todos).toBe(3);
    expect(listar).toHaveBeenCalledTimes(1);
  });

  it('manda o fim quando informado', async () => {
    const servico = TestBed.inject(TelaDpAfastamentosService);
    await servico.iniciar();
    await servico.registrarAfastamento({
      ...formulario,
      fim: '05/12/2026',
      observacao: '',
    });
    expect(registrar).toHaveBeenCalledWith({
      vinculoId: 'v1',
      especie: 'ACIDENTE_TRABALHO',
      inicio: '2026-12-01',
      fim: '2026-12-05',
    });
  });

  it('afastamento sobreposto fica no modal, com a explicação', async () => {
    registrar.mockRejectedValue({
      status: 409,
      mensagem: 'afastamento sobreposto',
    });
    const servico = TestBed.inject(TelaDpAfastamentosService);
    await servico.iniciar();
    servico.abrirModal();
    await servico.registrarAfastamento(formulario);
    expect(servico.modalAberto()).toBe(true);
    expect(servico.avisoModal()).toMatchObject({
      titulo: 'Afastamento sobreposto.',
      detalhe: 'Ana Souza já tem um afastamento neste período.',
    });
    expect(servico.contagens().todos).toBe(2);
  });

  it('conflito com férias vira o aviso do design, com o nome', async () => {
    registrar.mockRejectedValue({
      status: 409,
      mensagem: 'vinculo tem ferias agendada ou em gozo',
    });
    const servico = TestBed.inject(TelaDpAfastamentosService);
    await servico.iniciar();
    await servico.registrarAfastamento(formulario);
    expect(servico.avisoModal()?.titulo).toBe(
      'Este período cruza as férias de Ana Souza.',
    );
    expect(servico.avisoModal()?.detalhe).toContain('Ausências');
  });

  it('resultado desconhecido não fecha nem repete: pede para conferir a tela', async () => {
    registrar.mockRejectedValue({ status: 0, mensagem: 'rede' });
    const servico = TestBed.inject(TelaDpAfastamentosService);
    await servico.iniciar();
    servico.abrirModal();
    await servico.registrarAfastamento(formulario);
    expect(servico.avisoModal()?.desconhecido).toBe(true);
    expect(servico.modalAberto()).toBe(true);
    expect(servico.avisoModal()?.titulo).toContain('Confira a tela');
    expect(registrar).toHaveBeenCalledTimes(1);
  });

  it('ignora o envio se o início não converte (defesa; o modal já valida)', async () => {
    const servico = TestBed.inject(TelaDpAfastamentosService);
    await servico.iniciar();
    await servico.registrarAfastamento({ ...formulario, inicio: '31/02/2026' });
    expect(registrar).not.toHaveBeenCalled();
  });

  it('fechar depois de resultado desconhecido relê a lista, sem repetir o registro', async () => {
    registrar.mockRejectedValue({ status: 0, mensagem: 'rede' });
    const servico = TestBed.inject(TelaDpAfastamentosService);
    await servico.iniciar();
    servico.abrirModal();
    await servico.registrarAfastamento(formulario);
    const leiturasAntes = listar.mock.calls.length;
    servico.fecharModal();
    expect(listar).toHaveBeenCalledTimes(leiturasAntes + 1);
    expect(registrar).toHaveBeenCalledTimes(1);
  });
});
