/* eslint-disable @typescript-eslint/require-await -- dublês assíncronos dos casos de uso */
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ListarTodasEmpresasUseCase } from '../../../empresas/aplicacao/listar-todas-empresas.use-case';
import {
  ListarIndicadoresUseCase,
  ObterConferenciaUseCase,
  RegistrarConferenciaUseCase,
} from '../../aplicacao/conferencia.use-cases';
import type {
  Checagem,
  Conferencia,
  IndicadorMes,
  SerieIndicadores,
} from '../../dominio/conferencia';
import { TelaDpConferenciaService } from './tela-dp-conferencia.service';

const COMPETENCIA = '2027-01';

const checagem = (
  codigo: string,
  severidade: Checagem['severidade'],
): Checagem => ({
  codigo,
  severidade,
  objetoId: 'o1',
  descricao: 'x',
});

const conferencia = (checagens: Checagem[] = []): Conferencia => ({
  empresaClienteId: 'x',
  competencia: COMPETENCIA,
  resumo: {
    total: checagens.length,
    bloqueios: checagens.filter((c) => c.severidade === 'BLOQUEIO').length,
    avisos: checagens.filter((c) => c.severidade === 'AVISO').length,
  },
  checagens,
});

const indicador = (extra: Partial<IndicadorMes> = {}): IndicadorMes => ({
  competencia: COMPETENCIA,
  fechadaNoPrazo: true,
  reprocessadas: 0,
  eventosForaPrazo: 0,
  pendenciasAbertas: 0,
  bloqueios: 0,
  avisos: 0,
  itens: [],
  registradoPorId: 'u1',
  registradoEm: '2027-01-20T12:00:00.000Z',
  ...extra,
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

describe('TelaDpConferenciaService', () => {
  const empresas = vi.fn();
  const obter = vi.fn();
  const registrar = vi.fn();
  const listar = vi.fn();

  function servico(): TelaDpConferenciaService {
    TestBed.configureTestingModule({
      providers: [
        TelaDpConferenciaService,
        {
          provide: ListarTodasEmpresasUseCase,
          useValue: { executar: empresas },
        },
        { provide: ObterConferenciaUseCase, useValue: { executar: obter } },
        {
          provide: RegistrarConferenciaUseCase,
          useValue: { executar: registrar },
        },
        { provide: ListarIndicadoresUseCase, useValue: { executar: listar } },
      ],
    });
    return TestBed.inject(TelaDpConferenciaService);
  }

  /** Mês fixo do teste: a tela começa no mês de hoje. */
  async function servicoNoMes(): Promise<TelaDpConferenciaService> {
    const s = servico();
    await s.iniciar();
    s.escolherCompetencia(COMPETENCIA);
    await esperar();
    return s;
  }

  beforeEach(() => {
    for (const m of [empresas, obter, registrar, listar]) m.mockReset();
    empresas.mockResolvedValue([
      { id: 'e1', nome: 'Acme' },
      { id: 'e2', nome: 'Padaria' },
    ]);
    obter.mockImplementation(async (empresaId: string) =>
      empresaId === 'e1'
        ? conferencia([checagem('SEM_MESTRE_FOLHA', 'BLOQUEIO')])
        : conferencia([checagem('SEM_CONVENCAO', 'AVISO')]),
    );
    listar.mockResolvedValue({ empresaClienteId: 'e1', itens: [] });
  });

  it('carrega empresas, o scorecard e o histórico da primeira empresa', async () => {
    const s = await servicoNoMes();
    expect(s.empresaId()).toBe('e1');
    expect(obter).toHaveBeenCalledWith('e1', s.competencia());
    expect(listar).toHaveBeenCalledWith('e1', 36);
    expect(
      s.linhas().find((l) => l.codigo === 'SEM_MESTRE_FOLHA')?.situacao,
    ).toBe('BLOQUEIO');
    expect(s.bloqueios().map((b) => b.codigo)).toEqual(['SEM_MESTRE_FOLHA']);
  });

  it('sem empresas mostra o vazio e não lê a conferência', async () => {
    empresas.mockResolvedValue([]);
    const s = await servicoNoMes();
    expect(s.semEmpresas()).toBe(true);
    expect(obter).not.toHaveBeenCalled();
  });

  it('falha ao carregar mostra o erro da tela', async () => {
    obter.mockRejectedValue(erroApi(500));
    const s = await servicoNoMes();
    expect(s.erro()).toBe('Não foi possível carregar a conferência.');
    expect(s.linhas()).toEqual(expect.arrayContaining([]));
  });

  it('leitura atrasada da empresa anterior não escreve na tela', async () => {
    const lenta = adiada<Conferencia>();
    obter.mockImplementation((empresaId: string) =>
      empresaId === 'e1' ? lenta.promessa : Promise.resolve(conferencia()),
    );
    const s = servico();
    void s.iniciar();
    await esperar();
    s.escolherEmpresa('e2');
    await esperar();
    lenta.resolver(conferencia([checagem('SEM_MESTRE_FOLHA', 'BLOQUEIO')]));
    await esperar();
    expect(s.empresaId()).toBe('e2');
    expect(s.bloqueios()).toEqual([]);
  });

  it('registro bem-sucedido troca o mês no histórico e destrava', async () => {
    registrar.mockResolvedValue(indicador({ bloqueios: 1 }));
    const s = await servicoNoMes();
    await s.registrar();
    expect(registrar).toHaveBeenCalledWith('e1', COMPETENCIA);
    expect(s.sucesso()).toBe('Conferência registrada.');
    expect(s.historico()).toHaveLength(1);
    expect(s.registrando()).toBe(false);
  });

  it('registro que volta depois da troca de empresa não escreve na tela da nova', async () => {
    const gravacao = adiada<IndicadorMes>();
    registrar.mockReturnValue(gravacao.promessa);
    const s = await servicoNoMes();
    const pendente = s.registrar();
    s.escolherEmpresa('e2');
    await esperar();
    gravacao.resolver(indicador());
    await pendente;
    expect(s.empresaId()).toBe('e2');
    expect(s.historico()).toEqual([]);
    expect(s.sucesso()).toBeNull();
  });

  it('clique duplo não envia duas vezes', async () => {
    const pendente = adiada<IndicadorMes>();
    registrar.mockReturnValue(pendente.promessa);
    const s = await servicoNoMes();
    const primeiro = s.registrar();
    await s.registrar();
    pendente.resolver(indicador());
    await primeiro;
    expect(registrar).toHaveBeenCalledTimes(1);
  });

  it('erro de validação mostra texto do design, não a mensagem crua', async () => {
    registrar.mockRejectedValue(erroApi(400, 'competencia invalida'));
    const s = await servicoNoMes();
    await s.registrar();
    expect(s.aviso()).toEqual({
      titulo: 'Não deu para registrar a conferência. Tente de novo.',
      desconhecido: false,
    });
    expect(s.registroPendente()).toBe(false);
  });

  it('resultado desconhecido não repete: a releitura confirma que salvou', async () => {
    registrar.mockRejectedValue(erroApi(0));
    const s = await servicoNoMes();
    listar.mockResolvedValueOnce({
      empresaClienteId: 'e1',
      itens: [indicador()],
    });
    await s.registrar();
    expect(registrar).toHaveBeenCalledTimes(1);
    expect(s.registroPendente()).toBe(false);
    expect(s.aviso()).toBeNull();
    expect(s.sucesso()).toBe('Conferência registrada.');
  });

  it('releitura que mostra que não salvou destrava com aviso', async () => {
    registrar.mockRejectedValue(erroApi(503));
    const s = await servicoNoMes();
    await s.registrar();
    expect(s.registroPendente()).toBe(false);
    expect(s.podeRegistrar()).toBe(true);
    expect(s.aviso()).toEqual({
      titulo: 'A conferência não foi registrada. Tente de novo.',
      desconhecido: false,
    });
  });

  it('releitura após resultado desconhecido não deixa a carga em andamento travada', async () => {
    registrar.mockRejectedValue(erroApi(0));
    const s = await servicoNoMes();
    const lenta = adiada<SerieIndicadores>();
    listar.mockImplementationOnce(() => lenta.promessa);
    s.recarregar();
    await esperar();
    expect(s.carregando()).toBe(true);
    listar.mockResolvedValueOnce({ empresaClienteId: 'e1', itens: [] });
    await s.registrar();
    lenta.resolver({ empresaClienteId: 'e1', itens: [] });
    await esperar();
    expect(s.carregando()).toBe(false);
  });

  it('releitura que falha mantém a tela travada até o botão reler confirmar', async () => {
    registrar.mockRejectedValue(erroApi(0));
    const s = await servicoNoMes();
    listar.mockRejectedValueOnce(erroApi(0));
    await s.registrar();
    expect(s.registroPendente()).toBe(true);
    expect(s.podeRegistrar()).toBe(false);
    expect(s.aviso()?.desconhecido).toBe(true);

    listar.mockResolvedValueOnce({
      empresaClienteId: 'e1',
      itens: [indicador()],
    });
    await s.relerRegistro();
    expect(registrar).toHaveBeenCalledTimes(1);
    expect(s.registroPendente()).toBe(false);
    expect(s.sucesso()).toBe('Conferência registrada.');
  });
});
