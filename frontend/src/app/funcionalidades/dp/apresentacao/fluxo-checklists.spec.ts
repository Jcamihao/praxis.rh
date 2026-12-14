import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ListarChecklistsUseCase,
  MarcarPassoChecklistUseCase,
} from '../aplicacao/checklists.use-cases';
import {
  chaveDoPasso,
  type ChecklistDto,
  type PassoChecklistDto,
} from '../dominio/checklist';
import { FluxoChecklists } from './fluxo-checklists';

const passo = (codigo: string, extra: Partial<PassoChecklistDto> = {}) => ({
  codigo,
  titulo: codigo,
  alvoEm: '2026-12-20',
  papel: 'ANALISTA' as const,
  feitoEm: null,
  feitoPorId: null,
  vencido: false,
  ...extra,
});

const checklist: ChecklistDto = {
  id: 'c1',
  evento: 'ADMISSAO',
  eventoId: 'a1',
  empresaClienteId: 'e1',
  passos: [passo('A'), passo('B')],
};

const erroApi = (status: number, mensagem = 'falha') =>
  Object.assign(new Error(mensagem), { status, mensagem });

describe('FluxoChecklists', () => {
  const listar = vi.fn();
  const marcar = vi.fn();

  function fluxo(): FluxoChecklists {
    TestBed.configureTestingModule({
      providers: [
        FluxoChecklists,
        { provide: ListarChecklistsUseCase, useValue: { executar: listar } },
        {
          provide: MarcarPassoChecklistUseCase,
          useValue: { executar: marcar },
        },
      ],
    });
    return TestBed.inject(FluxoChecklists);
  }

  beforeEach(() => {
    listar.mockReset();
    marcar.mockReset();
    listar.mockResolvedValue({ itens: [checklist], ilegiveis: 2 });
  });

  it('carrega os checklists de admissão', async () => {
    const f = fluxo();
    await f.carregar();
    expect(listar).toHaveBeenCalledWith('ADMISSAO');
    expect(f.checklists()).toEqual([checklist]);
    expect(f.ilegiveis()).toBe(2);
    expect(f.carregando()).toBe(false);
  });

  it('falha ao carregar mostra o erro e destrava o carregando', async () => {
    listar.mockRejectedValue(erroApi(500));
    const f = fluxo();
    await f.carregar();
    expect(f.erro()).toBeTruthy();
    expect(f.carregando()).toBe(false);
  });

  it('marcar: o recibo do servidor entra sem recarregar', async () => {
    marcar.mockResolvedValue(
      passo('A', { feitoEm: '2026-12-14T10:00:00.000Z' }),
    );
    const f = fluxo();
    await f.carregar();
    await f.marcar('c1', 'A', true);
    expect(marcar).toHaveBeenCalledWith('c1', 'A', true);
    expect(listar).toHaveBeenCalledTimes(1);
    expect(f.checklists()[0]?.passos[0]?.feitoEm).toBe(
      '2026-12-14T10:00:00.000Z',
    );
    expect(f.confirmacao()).toBe('Passo marcado como feito.');
    expect(f.ocupado()).toBeNull();
  });

  it('desfazer confirma com o texto de desfeito', async () => {
    marcar.mockResolvedValue(passo('A'));
    const f = fluxo();
    await f.carregar();
    await f.marcar('c1', 'A', false);
    expect(f.confirmacao()).toBe('Passo desfeito.');
  });

  it('não grava dois passos ao mesmo tempo', async () => {
    marcar.mockReturnValue(new Promise(() => undefined));
    const f = fluxo();
    await f.carregar();
    void f.marcar('c1', 'A', true);
    void f.marcar('c1', 'B', true);
    expect(marcar).toHaveBeenCalledTimes(1);
    expect(f.ocupado()).toBe(chaveDoPasso('c1', 'A'));
  });

  it('não gravou (409): texto do design, relê a lista', async () => {
    marcar.mockRejectedValue(erroApi(409, 'passo ja concluido'));
    const f = fluxo();
    await f.carregar();
    await f.marcar('c1', 'A', true);
    expect(f.aviso()).toEqual({
      texto: 'Passo já concluído.',
      desconhecido: false,
    });
    expect(f.confirmacao()).toBeNull();
    await vi.waitFor(() => expect(listar).toHaveBeenCalledTimes(2));
  });

  it('resultado desconhecido: pede para conferir, não repete a gravação e relê a lista', async () => {
    marcar.mockRejectedValue(erroApi(0));
    const f = fluxo();
    await f.carregar();
    await f.marcar('c1', 'A', true);
    expect(f.aviso()?.desconhecido).toBe(true);
    expect(f.aviso()?.texto).toContain('Confira a tela');
    expect(marcar).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(listar).toHaveBeenCalledTimes(2));
  });

  it('releitura que falha não vira erro de tela', async () => {
    marcar.mockRejectedValue(erroApi(500));
    const f = fluxo();
    await f.carregar();
    listar.mockRejectedValue(erroApi(500));
    await f.marcar('c1', 'A', true);
    await vi.waitFor(() => expect(listar).toHaveBeenCalledTimes(2));
    expect(f.erro()).toBeNull();
    expect(f.checklists()).toEqual([checklist]);
  });
});
