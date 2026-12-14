/* eslint-disable @typescript-eslint/require-await -- dublês assíncronos dos casos de uso */
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ListarAfastamentosUseCase } from '../../aplicacao/afastamentos.use-cases';
import { ListarAsosUseCase } from '../../aplicacao/asos.use-cases';
import { ListarAtivosSemAsoUseCase } from '../../aplicacao/ativos-sem-aso.use-cases';
import { ListarCatsUseCase } from '../../aplicacao/cats.use-cases';
import { PessoasDoDp } from '../../aplicacao/pessoas-do-dp';
import { TelaDpPainelService } from './tela-dp-painel.service';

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

const aso = (id: string, vinculoId: string, venceEm: string | null) => ({
  id,
  vinculoId,
  tipo: 'PERIODICO',
  derive: { venceEm, adiadoPara: null, causaAdiamento: null },
});

describe('TelaDpPainelService', () => {
  let semAso: ReturnType<typeof vi.fn>;
  let asos: ReturnType<typeof vi.fn>;
  let afastamentos: ReturnType<typeof vi.fn>;
  let cats: ReturnType<typeof vi.fn>;
  let carregarPessoas: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 14, 12));
    semAso = vi.fn(async () => ({
      itens: [{ vinculoId: 'v2', motivo: 'SEM_ASO' }],
      total: 1,
    }));
    asos = vi.fn(async (filtro: { janela: string }) => ({
      itens:
        filtro.janela === '7'
          ? [aso('a1', 'v1', '2026-12-16')]
          : [aso('a2', 'v2', '2027-01-05'), aso('a1', 'v1', '2026-12-16')],
      ilegiveis: 0,
    }));
    afastamentos = vi.fn(async () => ({
      itens: [
        {
          id: 'f1',
          vinculoId: 'v2',
          prazo: {
            codigo: 'CONCESSAO_MAIOR_15',
            descricao: 'x',
            venceEm: '2026-12-20',
          },
        },
      ],
      ilegiveis: 0,
    }));
    cats = vi.fn(async () => ({
      itens: [{ id: 'c1', vinculoId: 'v1', prazoEnvio: '2026-12-13' }],
      ilegiveis: 0,
    }));
    carregarPessoas = vi.fn(async () => pessoas);
    TestBed.configureTestingModule({
      providers: [
        TelaDpPainelService,
        { provide: PessoasDoDp, useValue: { carregar: carregarPessoas } },
        { provide: ListarAtivosSemAsoUseCase, useValue: { executar: semAso } },
        { provide: ListarAsosUseCase, useValue: { executar: asos } },
        {
          provide: ListarAfastamentosUseCase,
          useValue: { executar: afastamentos },
        },
        { provide: ListarCatsUseCase, useValue: { executar: cats } },
      ],
    });
  });

  afterEach(() => vi.useRealTimers());

  it('compõe os cinco indicadores no cliente', async () => {
    const servico = TestBed.inject(TelaDpPainelService);
    await servico.iniciar();
    expect(servico.carregando()).toBe(false);
    expect(servico.erro()).toBeNull();
    expect(servico.estatisticas().map((e) => [e.rotulo, e.valor])).toEqual([
      ['ASO vencendo em 30 dias', '2'],
      ['ASO vencendo em 7 dias', '1'],
      ['Ativos sem ASO', '1'],
      ['Afastamentos abertos', '1'],
      ['CAT em aberto', '1'],
    ]);
    expect(asos).toHaveBeenCalledWith({ janela: '30' });
    expect(asos).toHaveBeenCalledWith({ janela: '7' });
    expect(afastamentos).toHaveBeenCalledWith({ estado: 'aberto' });
    expect(cats).toHaveBeenCalledWith('aberta');
  });

  it('ordena ASO por vencimento e mostra nome e cargo', async () => {
    const servico = TestBed.inject(TelaDpPainelService);
    await servico.iniciar();
    const linhas = servico.linhasVencendo() ?? [];
    expect(linhas.map((l) => l.id)).toEqual(['a1', 'a2']);
    expect(linhas[0]).toMatchObject({
      nome: 'Ana Souza',
      cargo: 'Analista',
      vencimento: '16/12/2026',
    });
    expect(linhas[0]?.urgencia?.texto).toBe('Faltam 2 dias');
  });

  it('ordena prazos de afastamento e CAT pela data, com vencido primeiro', async () => {
    const servico = TestBed.inject(TelaDpPainelService);
    await servico.iniciar();
    const prazos = servico.linhasPrazos() ?? [];
    expect(prazos.map((p) => [p.prazo, p.urgencia.nivel])).toEqual([
      ['Prazo da CAT', 'vencido'],
      ['Concessão acima de 15 dias', 'perto'],
    ]);
    expect(prazos[0]?.afastamentoId).toBeNull();
    expect(prazos[1]?.afastamentoId).toBe('f1');
  });

  it('falha de uma fonte não derruba as outras: mostra "—" e avisa', async () => {
    cats.mockRejectedValue({ status: 500, mensagem: 'x' });
    const servico = TestBed.inject(TelaDpPainelService);
    await servico.iniciar();
    expect(servico.erro()).toBeNull();
    const valores = servico.estatisticas().map((e) => e.valor);
    expect(valores).toEqual(['2', '1', '1', '1', '—']);
    expect(servico.fontesComFalha()).toEqual(['CAT']);
    expect((servico.linhasPrazos() ?? []).map((p) => p.prazo)).toEqual([
      'Concessão acima de 15 dias',
    ]);
  });

  it('falha ao carregar nomes não derruba o painel: usa "Pessoa" e avisa', async () => {
    carregarPessoas.mockRejectedValue(new Error('rede'));
    const servico = TestBed.inject(TelaDpPainelService);
    await servico.iniciar();
    expect(servico.fontesComFalha()).toEqual(['nomes das pessoas']);
    expect(servico.linhasSemAso()?.[0]?.nome).toBe('Pessoa');
  });

  it('todas as fontes falham: estado de erro com mensagem', async () => {
    const falha = { status: 500, mensagem: 'x' };
    for (const f of [semAso, asos, afastamentos, cats])
      f.mockRejectedValue(falha);
    const servico = TestBed.inject(TelaDpPainelService);
    await servico.iniciar();
    expect(servico.erro()).toBe('Não foi possível carregar o painel de saúde.');
  });

  it('listas vazias viram vazio, não erro', async () => {
    semAso.mockResolvedValue({ itens: [], total: 0 });
    asos.mockResolvedValue({ itens: [], ilegiveis: 0 });
    afastamentos.mockResolvedValue({ itens: [], ilegiveis: 0 });
    cats.mockResolvedValue({ itens: [], ilegiveis: 0 });
    const servico = TestBed.inject(TelaDpPainelService);
    await servico.iniciar();
    expect(servico.linhasSemAso()).toEqual([]);
    expect(servico.linhasVencendo()).toEqual([]);
    expect(servico.linhasPrazos()).toEqual([]);
    expect(servico.estatisticas().map((e) => e.valor)).toEqual([
      '0',
      '0',
      '0',
      '0',
      '0',
    ]);
  });

  it('janela de 15 dias é buscada uma vez, sob demanda', async () => {
    const servico = TestBed.inject(TelaDpPainelService);
    await servico.iniciar();
    await servico.escolherJanela('15');
    await servico.escolherJanela('30');
    await servico.escolherJanela('15');
    expect(
      asos.mock.calls.filter(
        ([f]) => (f as { janela: string }).janela === '15',
      ),
    ).toHaveLength(1);
    expect(servico.janela()).toBe('15');
  });

  it('falha na janela de 15 dias deixa só aquela lista sem dados', async () => {
    const servico = TestBed.inject(TelaDpPainelService);
    await servico.iniciar();
    asos.mockRejectedValueOnce(new Error('rede'));
    await servico.escolherJanela('15');
    expect(servico.linhasVencendo()).toBeNull();
    expect(servico.estatisticas()[0]?.valor).toBe('2');
  });
});
