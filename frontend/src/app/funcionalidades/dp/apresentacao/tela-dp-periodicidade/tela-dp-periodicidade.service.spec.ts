/* eslint-disable @typescript-eslint/require-await -- dublês assíncronos dos casos de uso */
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SessaoStore } from '../../../auth/aplicacao/sessao.store';
import { ListarTodasEmpresasUseCase } from '../../../empresas/aplicacao/listar-todas-empresas.use-case';
import {
  ObterPeriodicidadeAplicavelUseCase,
  RegistrarOverridePeriodicidadeUseCase,
} from '../../aplicacao/periodicidade.use-cases';
import type {
  OverridePeriodicidade,
  PeriodicidadeAplicavel,
} from '../../dominio/periodicidade';
import { TelaDpPeriodicidadeService } from './tela-dp-periodicidade.service';

const override = (
  id: string,
  extra: Partial<OverridePeriodicidade> = {},
): OverridePeriodicidade => ({
  id,
  empresaClienteId: 'e1',
  codigo: 'PERIODICO_EXPOSTO',
  vigenteDesde: '2026-06-01',
  assinadoPorId: 'u1',
  assinadoEm: '2026-05-30T10:00:00.000Z',
  ...extra,
});

const padrao: PeriodicidadeAplicavel = {
  aplicavel: { codigo: 'PERIODICO_PADRAO', mesesValidade: 12 },
  overrides: [],
};
const exposto: PeriodicidadeAplicavel = {
  aplicavel: { codigo: 'PERIODICO_EXPOSTO', mesesValidade: 6 },
  overrides: [override('o1')],
};

const erroApi = (status: number, mensagem = 'falha') =>
  Object.assign(new Error(mensagem), { status, mensagem });

describe('TelaDpPeriodicidadeService', () => {
  const empresas = vi.fn();
  const obter = vi.fn();
  const registrar = vi.fn();

  function servico(admin = true): TelaDpPeriodicidadeService {
    TestBed.configureTestingModule({
      providers: [
        TelaDpPeriodicidadeService,
        {
          provide: ListarTodasEmpresasUseCase,
          useValue: { executar: empresas },
        },
        {
          provide: ObterPeriodicidadeAplicavelUseCase,
          useValue: { executar: obter },
        },
        {
          provide: RegistrarOverridePeriodicidadeUseCase,
          useValue: { executar: registrar },
        },
        { provide: SessaoStore, useValue: { ehAdmin: () => admin } },
      ],
    });
    return TestBed.inject(TelaDpPeriodicidadeService);
  }

  beforeEach(() => {
    for (const m of [empresas, obter, registrar]) m.mockReset();
    empresas.mockResolvedValue([
      { id: 'e1', nome: 'Acme' },
      { id: 'e2', nome: 'Padaria' },
    ]);
    obter.mockImplementation(async (id: string) =>
      id === 'e1' ? exposto : padrao,
    );
  });

  it('lista a regra vigente por empresa e as alterações (mais recente primeiro)', async () => {
    const s = servico();
    await s.iniciar();
    expect(s.regras()).toEqual([
      {
        id: 'e1',
        empresa: 'Acme',
        regra: 'Periódico exposto',
        validade: '6 meses',
      },
      {
        id: 'e2',
        empresa: 'Padaria',
        regra: 'Periódico padrão',
        validade: '12 meses',
      },
    ]);
    expect(s.alteracoes()).toEqual([
      {
        id: 'o1',
        empresa: 'Acme',
        regra: 'Periódico exposto',
        vigenteDesde: '01/06/2026',
      },
    ]);
  });

  it('empresa cuja leitura falhou aparece como não lida, sem derrubar a tela', async () => {
    obter.mockImplementation(async (id: string) => {
      if (id === 'e2') throw erroApi(500);
      return exposto;
    });
    const s = servico();
    await s.iniciar();
    expect(s.falhas()).toBe(1);
    expect(s.regras()[1]?.regra).toBe('Não foi possível ler');
    expect(s.erro()).toBeNull();
  });

  it('falha ao listar empresas vira erro de tela', async () => {
    empresas.mockRejectedValue(erroApi(500));
    const s = servico();
    await s.iniciar();
    expect(s.erro()).toBeTruthy();
  });

  it('registrar converte a data, o recibo entra na lista e a regra vigente é relida', async () => {
    const recibo = override('o2', {
      empresaClienteId: 'e2',
      vigenteDesde: '2026-12-20',
    });
    registrar.mockImplementation(async () => {
      obter.mockImplementation(async (id: string) =>
        id === 'e1' ? exposto : { ...padrao, overrides: [recibo] },
      );
      return recibo;
    });
    const s = servico();
    await s.iniciar();
    s.abrirModal();
    await s.registrar({
      empresaClienteId: 'e2',
      codigo: 'PERIODICO_EXPOSTO',
      vigenteDesde: '20/12/2026',
    });
    expect(registrar).toHaveBeenCalledWith({
      empresaClienteId: 'e2',
      codigo: 'PERIODICO_EXPOSTO',
      vigenteDesde: '2026-12-20',
    });
    expect(s.modalAberto()).toBe(false);
    expect(s.aviso()).toBe('Alteração registrada.');
    expect(s.alteracoes().map((a) => a.id)).toEqual(['o2', 'o1']);
    await vi.waitFor(() => expect(obter).toHaveBeenCalledTimes(3));
  });

  it('releitura depois da gravação que falha não desfaz o sucesso', async () => {
    registrar.mockResolvedValue(
      override('o2', { empresaClienteId: 'e2', vigenteDesde: '2026-12-20' }),
    );
    const s = servico();
    await s.iniciar();
    obter.mockRejectedValue(erroApi(500));
    await s.registrar({
      empresaClienteId: 'e2',
      codigo: 'PERIODICO_EXPOSTO',
      vigenteDesde: '20/12/2026',
    });
    await vi.waitFor(() => expect(obter).toHaveBeenCalledTimes(3));
    expect(s.aviso()).toBe('Alteração registrada.');
    expect(s.alteracoes().map((a) => a.id)).toContain('o2');
  });

  it('mesma empresa e mesma data: avisa no cliente e não chama o servidor', async () => {
    const s = servico();
    await s.iniciar();
    await s.registrar({
      empresaClienteId: 'e1',
      codigo: 'PERIODICO_PADRAO',
      vigenteDesde: '01/06/2026',
    });
    expect(registrar).not.toHaveBeenCalled();
    expect(s.avisoModal()?.titulo).toBe('Override já existente.');
  });

  it('409 do servidor: texto do design com explicação, sem desconhecido', async () => {
    registrar.mockRejectedValue(erroApi(409, 'override ja existente'));
    const s = servico();
    await s.iniciar();
    await s.registrar({
      empresaClienteId: 'e2',
      codigo: 'PERIODICO_PADRAO',
      vigenteDesde: '20/12/2026',
    });
    expect(s.avisoModal()).toMatchObject({
      titulo: 'Override já existente.',
      desconhecido: false,
    });
    expect(s.avisoModal()?.detalhe).not.toBe('');
  });

  it('resultado desconhecido: não repete e, ao fechar, relê as empresas', async () => {
    registrar.mockRejectedValue(erroApi(0));
    const s = servico();
    await s.iniciar();
    s.abrirModal();
    await s.registrar({
      empresaClienteId: 'e2',
      codigo: 'PERIODICO_PADRAO',
      vigenteDesde: '20/12/2026',
    });
    expect(s.avisoModal()?.desconhecido).toBe(true);
    expect(s.modalAberto()).toBe(true);
    s.fecharModal();
    await vi.waitFor(() => expect(obter).toHaveBeenCalledTimes(4));
    expect(registrar).toHaveBeenCalledTimes(1);
  });

  it('expõe o papel do usuário', () => {
    expect(servico(false).ehAdmin()).toBe(false);
  });
});
