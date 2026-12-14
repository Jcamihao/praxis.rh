/* eslint-disable @typescript-eslint/require-await -- dublês assíncronos dos casos de uso */
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SessaoStore } from '../../../auth/aplicacao/sessao.store';
import {
  CarregarPgrDasEmpresasUseCase,
  RegistrarPgrUseCase,
} from '../../aplicacao/pgr.use-cases';
import type { FormularioPgr } from '../../dominio/formularios/formulario-pgr';
import type { PgrDto } from '../../dominio/pgr';
import { TelaDpPgrService } from './tela-dp-pgr.service';

const pgr = (id: string, extra: Partial<PgrDto> = {}): PgrDto => ({
  id,
  empresaClienteId: 'e1',
  cargo: null,
  risco: 'GRAU_2',
  agentes: 'Ruído.',
  atualizadoEm: '2026-12-01T12:00:00.000Z',
  ...extra,
});

const formulario: FormularioPgr = {
  empresaClienteId: 'e1',
  cargo: '  Padeiro  ',
  risco: 'GRAU_3',
  agentes: '  Calor do forno.  ',
};

describe('TelaDpPgrService', () => {
  let carregar: ReturnType<typeof vi.fn>;
  let registrar: ReturnType<typeof vi.fn>;

  function servico(admin = true): TelaDpPgrService {
    TestBed.configureTestingModule({
      providers: [
        TelaDpPgrService,
        { provide: SessaoStore, useValue: { ehAdmin: signal(admin) } },
        {
          provide: CarregarPgrDasEmpresasUseCase,
          useValue: { executar: carregar },
        },
        { provide: RegistrarPgrUseCase, useValue: { executar: registrar } },
      ],
    });
    return TestBed.inject(TelaDpPgrService);
  }

  beforeEach(() => {
    carregar = vi.fn(async () => ({
      itens: [
        pgr('p1', { empresaClienteId: 'e2', cargo: 'Padeiro' }),
        pgr('p2', { empresaClienteId: 'e2' }),
        pgr('p3'),
      ],
      ilegiveis: 1,
      nomeDaEmpresa: new Map([
        ['e1', 'Acme'],
        ['e2', 'Padaria'],
      ]),
      empresasComFalha: 1,
    }));
    registrar = vi.fn(async () => pgr('p9', { cargo: 'Padeiro' }));
  });

  it('analista: não chama a API de PGR e só vê o estado de acesso negado', async () => {
    const s = servico(false);
    await s.iniciar();
    expect(s.negado()).toBe(true);
    expect(s.carregando()).toBe(false);
    expect(carregar).not.toHaveBeenCalled();
    expect(s.total()).toBe(0);
  });

  it('admin: linhas por empresa e cargo, com grau e data de atualização', async () => {
    const s = servico();
    await s.iniciar();
    expect(s.negado()).toBe(false);
    expect(s.ilegiveis()).toBe(1);
    expect(s.empresasComFalha()).toBe(1);
    expect(s.linhas().map((l) => l.id)).toEqual(['p3', 'p1', 'p2']);
    expect(s.linhas()[0]).toMatchObject({
      empresa: 'Acme',
      cargo: 'Todos os cargos',
      atualizadoEm: '01/12/2026',
      risco: 'GRAU_2',
      empresaClienteId: 'e1',
    });
    expect(s.opcoesEmpresa().map((o) => o.nome)).toEqual(['Acme', 'Padaria']);
  });

  it('falha ao carregar vira estado de erro', async () => {
    carregar.mockRejectedValue({ status: 500, mensagem: 'x' });
    const s = servico();
    await s.iniciar();
    expect(s.erro()).toBe('Não foi possível carregar o PGR.');
    expect(s.carregando()).toBe(false);
  });

  it('registra: cargo e agentes aparados, cargo em branco não é enviado, o recibo entra na lista sem recarregar', async () => {
    const s = servico();
    await s.iniciar();
    s.abrirModal();
    await s.registrarPgr(formulario);
    expect(registrar).toHaveBeenCalledWith({
      empresaClienteId: 'e1',
      cargo: 'Padeiro',
      risco: 'GRAU_3',
      agentes: 'Calor do forno.',
    });
    expect(s.modalAberto()).toBe(false);
    expect(s.aviso()).toBe('PGR salvo.');
    expect(s.total()).toBe(4);
    expect(carregar).toHaveBeenCalledTimes(1);
    await s.registrarPgr({ ...formulario, cargo: '   ' });
    expect(registrar.mock.calls[1]?.[0]).not.toHaveProperty('cargo');
  });

  it('erro do servidor fica no modal, traduzido', async () => {
    registrar.mockRejectedValue({
      status: 400,
      mensagem: 'agentes com conteudo clinico',
    });
    const s = servico();
    await s.iniciar();
    s.abrirModal();
    await s.registrarPgr(formulario);
    expect(s.modalAberto()).toBe(true);
    expect(s.avisoModal()?.titulo).toBe('Agentes com conteúdo clínico.');
    expect(s.total()).toBe(3);
  });

  it('resultado desconhecido não fecha nem repete', async () => {
    registrar.mockRejectedValue({ status: 0, mensagem: 'rede' });
    const s = servico();
    await s.iniciar();
    s.abrirModal();
    await s.registrarPgr(formulario);
    expect(s.avisoModal()?.desconhecido).toBe(true);
    expect(s.modalAberto()).toBe(true);
    expect(registrar).toHaveBeenCalledTimes(1);
  });

  it('fechar depois de resultado desconhecido relê a lista, sem repetir o registro', async () => {
    registrar.mockRejectedValue({ status: 0, mensagem: 'rede' });
    const s = servico();
    await s.iniciar();
    s.abrirModal();
    await s.registrarPgr(formulario);
    const leiturasAntes = carregar.mock.calls.length;
    s.fecharModal();
    expect(carregar).toHaveBeenCalledTimes(leiturasAntes + 1);
    expect(registrar).toHaveBeenCalledTimes(1);
  });
});
