/* eslint-disable @typescript-eslint/require-await -- dublês assíncronos dos casos de uso */
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ListarAfastamentosUseCase } from '../../aplicacao/afastamentos.use-cases';
import {
  EnviarCatUseCase,
  ListarCatsUseCase,
  RegistrarCatUseCase,
} from '../../aplicacao/cats.use-cases';
import { PessoasDoDp } from '../../aplicacao/pessoas-do-dp';
import type { CatDto } from '../../dominio/cat';
import type { FormularioCat } from '../../dominio/formularios/formulario-cat';
import { TelaDpCatService } from './tela-dp-cat.service';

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

const cat = (id: string, extra: Partial<CatDto> = {}): CatDto => ({
  id,
  empresaClienteId: 'e1',
  vinculoId: 'v1',
  afastamentoId: null,
  ocorridoEm: '2026-12-11T08:40:00.000Z',
  tipo: 'TRAJE',
  natureza: 'Queda',
  prazoEnvio: '2026-12-14',
  enviadoEm: null,
  ...extra,
});

const formulario: FormularioCat = {
  vinculoId: 'v1',
  dataHora: '11/12/2026 08:40',
  tipo: 'TRABALHO',
  natureza: '  Corte no dedo  ',
  afastamentoId: '',
};

describe('TelaDpCatService', () => {
  let listar: ReturnType<typeof vi.fn>;
  let registrar: ReturnType<typeof vi.fn>;
  let enviar: ReturnType<typeof vi.fn>;
  let listarAfastamentos: ReturnType<typeof vi.fn>;

  function servico(): TelaDpCatService {
    TestBed.configureTestingModule({
      providers: [
        TelaDpCatService,
        { provide: ListarCatsUseCase, useValue: { executar: listar } },
        { provide: RegistrarCatUseCase, useValue: { executar: registrar } },
        { provide: EnviarCatUseCase, useValue: { executar: enviar } },
        {
          provide: ListarAfastamentosUseCase,
          useValue: { executar: listarAfastamentos },
        },
        { provide: PessoasDoDp, useValue: { carregar: async () => pessoas } },
      ],
    });
    return TestBed.inject(TelaDpCatService);
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 14, 12));
    listar = vi.fn(async () => ({
      itens: [
        cat('c1', { prazoEnvio: '2026-12-17' }),
        cat('c2', { prazoEnvio: '2026-12-10' }),
        cat('c3', { enviadoEm: '2026-12-02', prazoEnvio: '2026-12-02' }),
        cat('c4', { enviadoEm: '2026-12-12', prazoEnvio: '2026-12-08' }),
      ],
      ilegiveis: 1,
    }));
    registrar = vi.fn(async () => cat('c9', { prazoEnvio: '2026-12-15' }));
    enviar = vi.fn(async () => cat('c1', { enviadoEm: '2026-12-14' }));
    listarAfastamentos = vi.fn(async () => ({
      itens: [
        {
          id: 'a1',
          vinculoId: 'v1',
          inicio: '2026-12-01',
          fim: '2026-12-10',
        },
        { id: 'a2', vinculoId: 'v1', inicio: '2026-12-12', fim: null },
      ],
      ilegiveis: 0,
    }));
  });

  afterEach(() => vi.useRealTimers());

  it('lista as em aberto pelo prazo mais vencido, com pessoa, ocorrência e urgência', async () => {
    const s = servico();
    await s.iniciar();
    expect(s.carregando()).toBe(false);
    expect(s.ilegiveis()).toBe(1);
    expect(s.linhas().map((l) => l.id)).toEqual(['c2', 'c1']);
    expect(s.linhas()[0]).toMatchObject({
      nome: 'Ana Souza',
      cargo: 'Analista',
      tipo: 'Trajeto',
      ocorrencia: '11/12/2026 08:40',
      rotuloPrazo: 'Prazo',
      prazo: 'Envie até 10/12/2026',
      rotuloEstado: 'Em aberto',
    });
    expect(s.linhas()[0]?.urgencia?.texto).toBe('Vencido há 4 dias');
    expect(s.linhas()[1]?.urgencia?.texto).toBe('Faltam 3 dias');
  });

  it('enviadas: mais recente primeiro, sem urgência, com a data do envio', async () => {
    const s = servico();
    await s.iniciar();
    s.escolherAba('enviadas');
    expect(s.linhas().map((l) => l.id)).toEqual(['c4', 'c3']);
    expect(s.linhas()[0]).toMatchObject({
      enviada: true,
      urgencia: null,
      rotuloPrazo: 'Enviada',
      prazo: 'em 12/12/2026',
      rotuloEstado: 'Enviada',
    });
  });

  it('as abas mostram a contagem', async () => {
    const s = servico();
    await s.iniciar();
    expect(s.opcoesAba().map((o) => o.rotulo)).toEqual([
      'Em aberto (2)',
      'Enviadas (2)',
    ]);
  });

  it('falha ao listar vira erro; sem nomes não deixa registrar; afastamentos que falham não derrubam', async () => {
    listarAfastamentos.mockRejectedValue({ status: 500 });
    const s = servico();
    await s.iniciar();
    expect(s.erro()).toBeNull();
    expect(s.opcoesAfastamento()).toEqual([]);
    listar.mockRejectedValue({ status: 500, mensagem: 'x' });
    await s.iniciar();
    expect(s.erro()).toBe('Não foi possível carregar as CAT.');
  });

  it('opções de afastamento: período fechado ou "desde"', async () => {
    const s = servico();
    await s.iniciar();
    expect(s.opcoesAfastamento().map((o) => o.rotulo)).toEqual([
      '01/12/2026 a 10/12/2026',
      'desde 12/12/2026',
    ]);
  });

  it('registra: AAAA-MM-DDTHH:mm, natureza aparada, sem afastamento vazio; o recibo entra na lista sem recarregar', async () => {
    const s = servico();
    await s.iniciar();
    s.escolherAba('enviadas');
    s.abrirModal();
    await s.registrarCat(formulario);
    expect(registrar).toHaveBeenCalledWith({
      vinculoId: 'v1',
      ocorridoEm: '2026-12-11T08:40',
      tipo: 'TRABALHO',
      natureza: 'Corte no dedo',
    });
    expect(s.modalAberto()).toBe(false);
    expect(s.aviso()).toBe('CAT registrada.');
    expect(s.aba()).toBe('abertas');
    expect(s.linhas().map((l) => l.id)).toContain('c9');
    expect(listar).toHaveBeenCalledTimes(1);
  });

  it('manda o afastamento ligado quando escolhido', async () => {
    const s = servico();
    await s.iniciar();
    await s.registrarCat({ ...formulario, afastamentoId: 'a1' });
    expect(registrar.mock.calls[0]?.[0]).toMatchObject({ afastamentoId: 'a1' });
  });

  it('erro do servidor fica no modal, traduzido, e não grava na lista', async () => {
    registrar.mockRejectedValue({
      status: 400,
      mensagem: 'natureza com conteudo clinico',
    });
    const s = servico();
    await s.iniciar();
    s.abrirModal();
    await s.registrarCat(formulario);
    expect(s.modalAberto()).toBe(true);
    expect(s.avisoModal()?.titulo).toBe('Natureza com conteúdo clínico.');
    expect(s.total()).toBe(4);
  });

  it('resultado desconhecido não fecha nem repete; fechar relê a lista', async () => {
    registrar.mockRejectedValue({ status: 0, mensagem: 'rede' });
    const s = servico();
    await s.iniciar();
    s.abrirModal();
    await s.registrarCat(formulario);
    expect(s.avisoModal()?.desconhecido).toBe(true);
    expect(s.modalAberto()).toBe(true);
    expect(registrar).toHaveBeenCalledTimes(1);
    s.fecharModal();
    await vi.waitFor(() => expect(listar).toHaveBeenCalledTimes(2));
    expect(s.modalAberto()).toBe(false);
  });

  it('marcar como enviada: o recibo troca a linha, sem recarregar', async () => {
    const s = servico();
    await s.iniciar();
    s.abrirEnvio('c1');
    expect(s.paraEnviar()?.nome).toBe('Ana Souza');
    await s.confirmarEnvio();
    expect(enviar).toHaveBeenCalledWith('c1');
    expect(s.paraEnviar()).toBeNull();
    expect(s.aviso()).toBe('CAT marcada como enviada.');
    expect(s.linhas().map((l) => l.id)).toEqual(['c2']);
    expect(listar).toHaveBeenCalledTimes(1);
  });

  it('CAT já enviada (409): mostra o texto do design e relê a lista', async () => {
    enviar.mockRejectedValue({ status: 409, mensagem: 'cat ja enviada' });
    const s = servico();
    await s.iniciar();
    s.abrirEnvio('c1');
    await s.confirmarEnvio();
    expect(s.avisoModal()?.titulo).toBe('CAT já enviada.');
    expect(s.paraEnviar()).not.toBeNull();
    await vi.waitFor(() => expect(listar).toHaveBeenCalledTimes(2));
  });

  it('envio com resultado desconhecido não repete', async () => {
    enviar.mockRejectedValue({ status: 503, mensagem: 'x' });
    const s = servico();
    await s.iniciar();
    s.abrirEnvio('c1');
    await s.confirmarEnvio();
    expect(s.avisoModal()?.desconhecido).toBe(true);
    expect(enviar).toHaveBeenCalledTimes(1);
  });

  it('falha ao reler a lista depois de um resultado desconhecido não vira erro de tela', async () => {
    registrar.mockRejectedValue({ status: 0, mensagem: 'rede' });
    const s = servico();
    await s.iniciar();
    await s.registrarCat(formulario);
    listar.mockRejectedValue({ status: 500 });
    s.fecharModal();
    await vi.waitFor(() => expect(listar).toHaveBeenCalledTimes(2));
    expect(s.erro()).toBeNull();
    expect(s.total()).toBe(4);
  });
});
