/* eslint-disable @typescript-eslint/require-await -- dublês assíncronos dos casos de uso */
import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SessaoStore } from '../../../auth/aplicacao/sessao.store';
import { ListarTodasEmpresasUseCase } from '../../../empresas/aplicacao/listar-todas-empresas.use-case';
import { ListarResponsaveisUseCase } from '../../../usuarios/aplicacao/usuarios.use-cases';
import {
  DefinirEstadoObrigacaoUseCase,
  DefinirResponsavelObrigacaoUseCase,
  ObterPainelCalendarioUseCase,
} from '../../aplicacao/calendario.use-cases';
import type {
  LinhaCalendario,
  PainelCalendario,
} from '../../dominio/calendario';
import { TelaDpCalendarioService } from './tela-dp-calendario.service';

const linha = (
  codigo: string,
  extra: Partial<LinhaCalendario> = {},
): LinhaCalendario => ({
  codigo,
  rotulo: 'Obrigação ' + codigo,
  vencimento: '2027-01-20',
  estado: 'A_FAZER',
  responsavelId: null,
  ...extra,
});

const painel = (linhas: LinhaCalendario[]): PainelCalendario => ({
  empresaClienteId: 'x',
  competencia: '2027-01',
  linhas,
});

const erroApi = (status: number, mensagem = 'falha') =>
  Object.assign(new Error(mensagem), { status, mensagem });

function adiada<T>() {
  let resolver!: (valor: T) => void;
  let rejeitar!: (falha: unknown) => void;
  const promessa = new Promise<T>((res, rej) => {
    resolver = res;
    rejeitar = rej;
  });
  return { promessa, resolver, rejeitar };
}

const esperar = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('TelaDpCalendarioService', () => {
  const empresas = vi.fn();
  const responsaveis = vi.fn();
  const obter = vi.fn();
  const definirEstado = vi.fn();
  const definirResponsavel = vi.fn();
  const admin = signal(true);

  function servico(): TelaDpCalendarioService {
    TestBed.configureTestingModule({
      providers: [
        TelaDpCalendarioService,
        {
          provide: ListarTodasEmpresasUseCase,
          useValue: { executar: empresas },
        },
        {
          provide: ListarResponsaveisUseCase,
          useValue: { executar: responsaveis },
        },
        {
          provide: ObterPainelCalendarioUseCase,
          useValue: { executar: obter },
        },
        {
          provide: DefinirEstadoObrigacaoUseCase,
          useValue: { executar: definirEstado },
        },
        {
          provide: DefinirResponsavelObrigacaoUseCase,
          useValue: { executar: definirResponsavel },
        },
        { provide: SessaoStore, useValue: { ehAdmin: admin } },
      ],
    });
    return TestBed.inject(TelaDpCalendarioService);
  }

  beforeEach(() => {
    for (const m of [
      empresas,
      responsaveis,
      obter,
      definirEstado,
      definirResponsavel,
    ]) {
      m.mockReset();
    }
    admin.set(true);
    empresas.mockResolvedValue([
      { id: 'e1', nome: 'Acme' },
      { id: 'e2', nome: 'Padaria' },
    ]);
    responsaveis.mockResolvedValue([{ id: 'u1', nome: 'Ana' }]);
    obter.mockImplementation(async (empresaId: string) =>
      empresaId === 'e1' ? painel([linha('DCTFWEB')]) : painel([linha('GPS')]),
    );
  });

  it('carrega empresas, responsáveis e o calendário da primeira empresa', async () => {
    const s = servico();
    await s.iniciar();
    expect(s.empresaId()).toBe('e1');
    expect(obter).toHaveBeenCalledWith('e1', s.competencia());
    expect(s.linhas().map((l) => l.codigo)).toEqual(['DCTFWEB']);
    expect(s.responsaveis()).toEqual([{ id: 'u1', nome: 'Ana' }]);
  });

  it('sem empresas mostra o vazio e não lê calendário', async () => {
    empresas.mockResolvedValue([]);
    const s = servico();
    await s.iniciar();
    expect(s.semEmpresas()).toBe(true);
    expect(obter).not.toHaveBeenCalled();
  });

  it('falha ao carregar o calendário mostra o erro da tela', async () => {
    obter.mockRejectedValue(erroApi(500));
    const s = servico();
    await s.iniciar();
    expect(s.erro()).toBe('Não foi possível carregar o calendário.');
  });

  it('responsáveis indisponíveis avisa sem derrubar a tela', async () => {
    responsaveis.mockRejectedValue(erroApi(500));
    const s = servico();
    await s.iniciar();
    expect(s.responsaveisIndisponiveis()).toBe(true);
    expect(s.linhas()).toHaveLength(1);
  });

  it('competência inválida não dispara leitura', async () => {
    const s = servico();
    await s.iniciar();
    s.escolherCompetencia('2027-13');
    expect(obter).toHaveBeenCalledTimes(1);
  });

  it('resposta de empresa anterior não escreve na tela da nova', async () => {
    const lenta = adiada<PainelCalendario>();
    obter.mockImplementationOnce(() => lenta.promessa);
    const s = servico();
    const inicio = s.iniciar();
    await esperar();
    s.escolherEmpresa('e2');
    await esperar();
    lenta.resolver(painel([linha('DCTFWEB')]));
    await inicio;
    expect(s.empresaId()).toBe('e2');
    expect(s.linhas().map((l) => l.codigo)).toEqual(['GPS']);
  });

  it('grava o estado e troca a linha pela resposta do servidor', async () => {
    definirEstado.mockResolvedValue(linha('DCTFWEB', { estado: 'CONFERIDO' }));
    const s = servico();
    await s.iniciar();
    await s.mudarEstado('DCTFWEB', 'CONFERIDO');
    expect(definirEstado).toHaveBeenCalledWith(
      'e1',
      s.competencia(),
      'DCTFWEB',
      'CONFERIDO',
    );
    expect(s.linhas()[0]).toMatchObject({
      estado: 'CONFERIDO',
      pilula: { rotulo: 'Conferida', tom: 'azul', forma: 'cheio' },
      ocupada: false,
    });
  });

  it('duplo clique não envia a mesma gravação duas vezes', async () => {
    const gravacao = adiada<LinhaCalendario>();
    definirEstado.mockReturnValue(gravacao.promessa);
    const s = servico();
    await s.iniciar();
    const primeiro = s.mudarEstado('DCTFWEB', 'CONFERIDO');
    const segundo = s.mudarEstado('DCTFWEB', 'CONFERIDO');
    expect(definirEstado).toHaveBeenCalledTimes(1);
    gravacao.resolver(linha('DCTFWEB', { estado: 'CONFERIDO' }));
    await Promise.all([primeiro, segundo]);
  });

  it('ANALISTA não vê desfazer transmissão; ADMIN vê', async () => {
    obter.mockResolvedValue(
      painel([linha('DCTFWEB', { estado: 'TRANSMITIDO' })]),
    );
    const s = servico();
    admin.set(false);
    await s.iniciar();
    expect(s.linhas()[0]?.acoes).toEqual([]);
    admin.set(true);
    expect(s.linhas()[0]?.acoes).toEqual([
      { para: 'CONFERIDO', rotulo: 'Desfazer transmissão' },
    ]);
  });

  it('409 mostra o motivo em português e a linha fica como estava', async () => {
    definirEstado.mockRejectedValue(
      erroApi(409, 'so o ADMIN desfaz uma transcricao'),
    );
    const s = servico();
    await s.iniciar();
    await s.mudarEstado('DCTFWEB', 'TRANSMITIDO');
    expect(s.aviso()).toEqual({
      titulo: 'Só o administrador desfaz uma transmissão.',
      desconhecido: false,
    });
    expect(s.linhas()[0]?.estado).toBe('A_FAZER');
  });

  it('resultado desconhecido não repete e destrava só com a releitura', async () => {
    definirEstado.mockRejectedValue(erroApi(0, 'Sem conexão'));
    const s = servico();
    await s.iniciar();
    obter.mockResolvedValueOnce(
      painel([linha('DCTFWEB', { estado: 'CONFERIDO' })]),
    );
    await s.mudarEstado('DCTFWEB', 'CONFERIDO');
    expect(definirEstado).toHaveBeenCalledTimes(1);
    expect(s.linhas()[0]).toMatchObject({
      estado: 'CONFERIDO',
      ocupada: false,
    });
    expect(s.aviso()).toBeNull();
  });

  it('releitura que falha mantém a linha bloqueada com o aviso de conferir', async () => {
    definirEstado.mockRejectedValue(erroApi(500));
    const s = servico();
    await s.iniciar();
    obter.mockRejectedValueOnce(erroApi(500));
    await s.mudarEstado('DCTFWEB', 'CONFERIDO');
    expect(definirEstado).toHaveBeenCalledTimes(1);
    expect(s.linhas()[0]?.ocupada).toBe(true);
    expect(s.aviso()).toEqual({
      titulo:
        'Não sabemos se a mudança foi salva. Confira antes de tentar de novo.',
      desconhecido: true,
    });
  });

  it('releitura após resultado desconhecido não deixa a carga em andamento travada', async () => {
    definirEstado.mockRejectedValue(erroApi(0));
    const s = servico();
    await s.iniciar();
    const lenta = adiada<PainelCalendario>();
    obter.mockImplementationOnce(() => lenta.promessa);
    s.recarregar();
    await esperar();
    expect(s.carregando()).toBe(true);
    obter.mockResolvedValueOnce(
      painel([linha('DCTFWEB', { estado: 'CONFERIDO' })]),
    );
    await s.mudarEstado('DCTFWEB', 'CONFERIDO');
    lenta.resolver(painel([linha('DCTFWEB')]));
    await esperar();
    expect(s.carregando()).toBe(false);
  });

  it('gravação que volta depois da troca de empresa é descartada', async () => {
    const gravacao = adiada<LinhaCalendario>();
    definirEstado.mockReturnValue(gravacao.promessa);
    obter.mockImplementation(async () => painel([linha('DCTFWEB')]));
    const s = servico();
    await s.iniciar();
    const pendente = s.mudarEstado('DCTFWEB', 'CONFERIDO');
    s.escolherEmpresa('e2');
    await esperar();
    gravacao.resolver(linha('DCTFWEB', { estado: 'CONFERIDO' }));
    await pendente;
    expect(s.empresaId()).toBe('e2');
    expect(s.linhas()[0]?.estado).toBe('A_FAZER');
  });

  it('seletor de responsável grava e guarda o valor salvo', async () => {
    definirResponsavel.mockResolvedValue(
      linha('DCTFWEB', { responsavelId: 'u1' }),
    );
    const s = servico();
    await s.iniciar();
    await s.mudarResponsavel('DCTFWEB', 'u1');
    expect(definirResponsavel).toHaveBeenCalledWith(
      'e1',
      s.competencia(),
      'DCTFWEB',
      'u1',
    );
    expect(s.responsavelDe('DCTFWEB')).toBe('u1');
  });

  it('falha ao salvar o responsável mantém o valor guardado', async () => {
    definirResponsavel.mockRejectedValue(erroApi(400, 'usuario invalido'));
    const s = servico();
    await s.iniciar();
    await s.mudarResponsavel('DCTFWEB', 'u9');
    expect(s.responsavelDe('DCTFWEB')).toBeNull();
    expect(s.aviso()).toEqual({
      titulo: 'Não deu para salvar. Tente de novo.',
      desconhecido: false,
    });
  });
});
