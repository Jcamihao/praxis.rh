/* eslint-disable @typescript-eslint/require-await -- dublês assíncronos dos casos de uso */
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ListarAsosUseCase,
  RegistrarAsoUseCase,
} from '../../aplicacao/asos.use-cases';
import { PessoasDoDp } from '../../aplicacao/pessoas-do-dp';
import type { AsoListaItem } from '../../dominio/aso';
import type { FormularioAso } from '../../dominio/formularios/formulario-aso';
import { TelaDpAsosService } from './tela-dp-asos.service';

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

const aso = (
  id: string,
  vinculoId: string,
  tipo: AsoListaItem['tipo'],
  realizadaEm: string,
  derive: Partial<AsoListaItem['derive']> = {},
): AsoListaItem => ({
  id,
  vinculoId,
  tipo,
  realizadaEm,
  resultado: 'APTO',
  emissor: 'Dra. Paula',
  observacao: null,
  arquivoId: null,
  corrigida: false,
  corrigindoId: null,
  derive: { venceEm: null, adiadoPara: null, causaAdiamento: null, ...derive },
});

const formulario: FormularioAso = {
  vinculoId: 'v1',
  tipo: 'PERIODICO',
  realizadaEm: '16/12/2025',
  resultado: 'APTO',
  emissor: '  Dra. Paula  ',
  observacao: '  Sem restrição.  ',
};

describe('TelaDpAsosService', () => {
  let listar: ReturnType<typeof vi.fn>;
  let registrar: ReturnType<typeof vi.fn>;
  let novo: string | null;

  function servico(): TelaDpAsosService {
    TestBed.configureTestingModule({
      providers: [
        TelaDpAsosService,
        { provide: ListarAsosUseCase, useValue: { executar: listar } },
        { provide: RegistrarAsoUseCase, useValue: { executar: registrar } },
        { provide: PessoasDoDp, useValue: { carregar: async () => pessoas } },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: convertToParamMap(novo ? { novo } : {}),
            },
          },
        },
      ],
    });
    return TestBed.inject(TelaDpAsosService);
  }

  beforeEach(() => {
    novo = null;
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 14, 12));
    listar = vi.fn(async () => ({
      itens: [
        aso('a1', 'v1', 'PERIODICO', '2025-12-16', { venceEm: '2026-12-16' }),
        aso('a2', 'v2', 'ADMISSIONAL', '2026-01-10', {
          venceEm: '2027-01-10',
          adiadoPara: '2027-02-01',
          causaAdiamento: 'FERIAS',
        }),
        aso('a3', 'v2', 'RETORNO', '2026-06-01'),
      ],
      ilegiveis: 1,
    }));
    registrar = vi.fn(async () => ({
      ...aso('a4', 'v1', 'PERIODICO', '2025-12-16'),
      derive: undefined,
    }));
  });

  afterEach(() => vi.useRealTimers());

  it('carrega as linhas: pessoa, tipo, datas, urgência e resultado, da mais recente à mais antiga', async () => {
    const s = servico();
    await s.iniciar();
    expect(s.carregando()).toBe(false);
    expect(s.ilegiveis()).toBe(1);
    expect(s.linhas().map((l) => l.id)).toEqual(['a3', 'a2', 'a1']);
    const ana = s.linhas().find((l) => l.id === 'a1');
    expect(ana).toMatchObject({
      nome: 'Ana Souza',
      cargo: 'Analista',
      tipo: 'Periódico',
      realizadaEm: '16/12/2025',
      validade: '16/12/2026',
      rotuloResultado: 'Apto',
    });
    expect(ana?.urgencia?.texto).toBe('Vence em 2 dias');
    const adiado = s.linhas().find((l) => l.id === 'a2');
    expect(adiado?.adiamento).toBe('Adiado para 01/02/2027 por férias.');
    expect(s.linhas().find((l) => l.id === 'a3')).toMatchObject({
      validade: '—',
      urgencia: null,
    });
  });

  it('filtra por tipo e por janela de vencimento', async () => {
    const s = servico();
    await s.iniciar();
    s.escolherTipo('ADMISSIONAL');
    expect(s.linhas().map((l) => l.id)).toEqual(['a2']);
    s.escolherTipo('todos');
    s.escolherJanela('7');
    expect(s.linhas().map((l) => l.id)).toEqual(['a1']);
    s.escolherJanela('30');
    expect(s.linhas().map((l) => l.id)).toEqual(['a2', 'a1']);
    s.escolherJanela('todas');
    expect(s.linhas()).toHaveLength(3);
  });

  it('lista vazia não é erro e falha ao listar vira estado de erro', async () => {
    listar.mockResolvedValueOnce({ itens: [], ilegiveis: 0 });
    const s = servico();
    await s.iniciar();
    expect(s.erro()).toBeNull();
    expect(s.total()).toBe(0);
    listar.mockRejectedValue({ status: 500, mensagem: 'x' });
    await s.iniciar();
    expect(s.erro()).toBe('Não foi possível carregar os ASO.');
  });

  it('?novo= com vínculo conhecido abre o modal com a pessoa escolhida', async () => {
    novo = 'v2';
    const s = servico();
    await s.iniciar();
    expect(s.modalAberto()).toBe(true);
    expect(s.formularioInicial()).toEqual({ vinculoId: 'v2' });
  });

  it('?novo= desconhecido não abre nada', async () => {
    novo = 'zzz';
    const s = servico();
    await s.iniciar();
    expect(s.modalAberto()).toBe(false);
  });

  it('registra: AAAA-MM-DD, emissor e observação aparados, e o recibo entra na lista sem recarregar', async () => {
    const s = servico();
    await s.iniciar();
    s.abrirModal();
    await s.registrarAso(formulario);
    expect(registrar).toHaveBeenCalledWith({
      vinculoId: 'v1',
      tipo: 'PERIODICO',
      realizadaEm: '2025-12-16',
      resultado: 'APTO',
      emissor: 'Dra. Paula',
      observacao: 'Sem restrição.',
    });
    expect(s.modalAberto()).toBe(false);
    expect(s.aviso()).toBe('ASO registrado.');
    expect(s.total()).toBe(4);
    expect(s.linhas().find((l) => l.id === 'a4')?.validade).toBe('—');
    expect(listar).toHaveBeenCalledTimes(1);
  });

  it('sem observação não manda o campo', async () => {
    const s = servico();
    await s.iniciar();
    await s.registrarAso({ ...formulario, observacao: '   ' });
    expect(registrar.mock.calls[0]?.[0]).not.toHaveProperty('observacao');
  });

  it('erro do servidor fica no modal, traduzido', async () => {
    registrar.mockRejectedValue({
      status: 400,
      mensagem: 'observacao com conteudo clinico',
    });
    const s = servico();
    await s.iniciar();
    s.abrirModal();
    await s.registrarAso(formulario);
    expect(s.modalAberto()).toBe(true);
    expect(s.avisoModal()?.titulo).toBe('Observação com conteúdo clínico.');
    expect(s.total()).toBe(3);
  });

  it('resultado desconhecido não fecha nem repete', async () => {
    registrar.mockRejectedValue({ status: 0, mensagem: 'rede' });
    const s = servico();
    await s.iniciar();
    s.abrirModal();
    await s.registrarAso(formulario);
    expect(s.avisoModal()?.desconhecido).toBe(true);
    expect(s.modalAberto()).toBe(true);
    expect(registrar).toHaveBeenCalledTimes(1);
  });

  it('fechar depois de resultado desconhecido relê a lista, sem repetir o registro', async () => {
    registrar.mockRejectedValue({ status: 0, mensagem: 'rede' });
    const s = servico();
    await s.iniciar();
    s.abrirModal();
    await s.registrarAso(formulario);
    const leiturasAntes = listar.mock.calls.length;
    s.fecharModal();
    expect(listar).toHaveBeenCalledTimes(leiturasAntes + 1);
    expect(registrar).toHaveBeenCalledTimes(1);
  });
});
