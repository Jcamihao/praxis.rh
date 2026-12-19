import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ServicoDownload } from '../../../../compartilhado/servico-download';
import { SessaoStore } from '../../../auth/aplicacao/sessao.store';
import { signal } from '@angular/core';
import {
  BaixarDossieDesligamentoUseCase,
  DefinirEstadoDesligamentoUseCase,
  DefinirMotivoDesligamentoUseCase,
  DefinirPagamentoDesligamentoUseCase,
  ObterDesligamentoUseCase,
} from '../../aplicacao/desligamentos.use-cases';
import type {
  DetalheDesligamento,
  ProcessoDesligamento,
} from '../../dominio/desligamento';
import { TelaDpDesligamentoService } from './tela-dp-desligamento.service';

const detalhe = (
  extra: Partial<DetalheDesligamento> = {},
): DetalheDesligamento => ({
  vinculoId: 'v1',
  cargo: 'Auxiliar',
  dataFato: '2027-01-05',
  estado: 'ABERTO',
  motivo: null,
  pagoEm: null,
  prazoPagamento: '2027-01-15',
  vencido: false,
  semMotivo: true,
  orientacoes: { fgts: [], seguroDesemprego: [], aviso: [] },
  ...extra,
});

const processoDe = (d: DetalheDesligamento): ProcessoDesligamento => ({
  vinculoId: d.vinculoId,
  cargo: d.cargo,
  dataFato: d.dataFato,
  estado: d.estado,
  motivo: d.motivo,
  pagoEm: d.pagoEm,
  prazoPagamento: d.prazoPagamento,
  vencido: d.vencido,
  semMotivo: d.semMotivo,
});

const erroApi = (status: number, mensagem = 'falha') => ({ status, mensagem });

describe('TelaDpDesligamentoService', () => {
  const obter = vi.fn();
  const motivo = vi.fn();
  const pagamento = vi.fn();
  const estado = vi.fn();
  const dossie = vi.fn();
  const salvar = vi.fn();
  const admin = signal(true);

  function servico(): TelaDpDesligamentoService {
    TestBed.configureTestingModule({
      providers: [
        TelaDpDesligamentoService,
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { paramMap: convertToParamMap({ vinculoId: 'v1' }) },
          },
        },
        { provide: ObterDesligamentoUseCase, useValue: { executar: obter } },
        {
          provide: DefinirMotivoDesligamentoUseCase,
          useValue: { executar: motivo },
        },
        {
          provide: DefinirPagamentoDesligamentoUseCase,
          useValue: { executar: pagamento },
        },
        {
          provide: DefinirEstadoDesligamentoUseCase,
          useValue: { executar: estado },
        },
        {
          provide: BaixarDossieDesligamentoUseCase,
          useValue: { executar: dossie },
        },
        { provide: ServicoDownload, useValue: { salvar } },
        { provide: SessaoStore, useValue: { ehAdmin: admin } },
      ],
    });
    return TestBed.inject(TelaDpDesligamentoService);
  }

  beforeEach(() => {
    [obter, motivo, pagamento, estado, dossie, salvar].forEach((m) =>
      m.mockReset(),
    );
    admin.set(true);
    obter.mockResolvedValue(detalhe());
  });

  it('carrega o detalhe com as orientações do motivo', async () => {
    obter.mockResolvedValue(
      detalhe({
        motivo: 'JUSTA_CAUSA',
        orientacoes: { fgts: ['sem saque'], seguroDesemprego: [], aviso: [] },
      }),
    );
    const s = servico();
    await s.iniciar();

    expect(obter).toHaveBeenCalledWith('v1');
    expect(s.detalhe()?.orientacoes.fgts).toEqual(['sem saque']);
  });

  it('motivo igual ao guardado não grava', async () => {
    const s = servico();
    await s.iniciar();
    await s.escolherMotivo('');

    expect(motivo).not.toHaveBeenCalled();
  });

  it('grava o motivo e relê as orientações em silêncio', async () => {
    motivo.mockResolvedValue(processoDe(detalhe({ motivo: 'APOSENTADORIA' })));
    obter.mockResolvedValueOnce(detalhe());
    obter.mockResolvedValue(detalhe({ motivo: 'APOSENTADORIA' }));
    const s = servico();
    await s.iniciar();
    await s.escolherMotivo('APOSENTADORIA');

    expect(motivo).toHaveBeenCalledWith('v1', 'APOSENTADORIA');
    expect(s.motivoGuardado()).toBe('APOSENTADORIA');
    expect(s.sucesso()).toBe('Mudança salva.');
    expect(obter).toHaveBeenCalledTimes(2);
  });

  it('falha de validação mostra o aviso e não relê', async () => {
    motivo.mockRejectedValue(erroApi(400, 'motivo invalido'));
    const s = servico();
    await s.iniciar();
    await s.escolherMotivo('JUSTA_CAUSA');

    expect(s.aviso()).toEqual({
      titulo: 'Não deu para salvar. Tente de novo.',
      desconhecido: false,
    });
    expect(s.gravando()).toBe(false);
    expect(obter).toHaveBeenCalledTimes(1);
  });

  it('resultado desconhecido não repete e destrava quando a releitura mostra que salvou', async () => {
    motivo.mockRejectedValue(erroApi(0, 'sem conexão'));
    const s = servico();
    await s.iniciar();
    obter.mockResolvedValue(detalhe({ motivo: 'JUSTA_CAUSA' }));
    await s.escolherMotivo('JUSTA_CAUSA');

    expect(motivo).toHaveBeenCalledTimes(1);
    expect(s.aviso()).toBeNull();
    expect(s.sucesso()).toBe('Mudança salva.');
    expect(s.gravando()).toBe(false);
  });

  it('releitura que mostra que não salvou destrava com aviso de não salvo', async () => {
    motivo.mockRejectedValue(erroApi(500));
    const s = servico();
    await s.iniciar();
    await s.escolherMotivo('JUSTA_CAUSA');

    expect(s.aviso()).toEqual({
      titulo: 'A mudança não foi salva. Tente de novo.',
      desconhecido: false,
    });
    expect(s.gravando()).toBe(false);
  });

  it('se a releitura falha, segue travada e "Reler" relê sem repetir a gravação', async () => {
    motivo.mockRejectedValue(erroApi(0));
    const s = servico();
    await s.iniciar();
    obter.mockRejectedValueOnce(erroApi(0));
    await s.escolherMotivo('JUSTA_CAUSA');

    expect(s.gravando()).toBe(true);
    expect(s.aviso()?.desconhecido).toBe(true);

    obter.mockResolvedValue(detalhe({ motivo: 'JUSTA_CAUSA' }));
    s.relerAposFalha();
    await esperar();

    expect(motivo).toHaveBeenCalledTimes(1);
    expect(s.sucesso()).toBe('Mudança salva.');
  });

  it('duplo clique não envia duas gravações', async () => {
    motivo.mockReturnValue(new Promise(() => undefined));
    const s = servico();
    await s.iniciar();
    void s.escolherMotivo('JUSTA_CAUSA');
    void s.escolherMotivo('PEDIDO_DEMISSAO');

    expect(motivo).toHaveBeenCalledTimes(1);
  });

  it('concluir sem pagamento registrado não chama o servidor', async () => {
    const s = servico();
    await s.iniciar();
    await s.concluir();

    expect(s.podeConcluir()).toBe(false);
    expect(estado).not.toHaveBeenCalled();
  });

  it('concluir com pagamento registrado grava o estado', async () => {
    obter.mockResolvedValue(detalhe({ pagoEm: '2027-01-10' }));
    estado.mockResolvedValue(
      processoDe(detalhe({ estado: 'CONCLUIDO', pagoEm: '2027-01-10' })),
    );
    obter.mockResolvedValueOnce(detalhe({ pagoEm: '2027-01-10' }));
    obter.mockResolvedValue(
      detalhe({ estado: 'CONCLUIDO', pagoEm: '2027-01-10' }),
    );
    const s = servico();
    await s.iniciar();
    await s.concluir();

    expect(estado).toHaveBeenCalledWith('v1', 'CONCLUIDO');
    expect(s.detalhe()?.estado).toBe('CONCLUIDO');
  });

  it('analista não vê reabrir e a ação não chega ao servidor', async () => {
    obter.mockResolvedValue(
      detalhe({ estado: 'CONCLUIDO', pagoEm: '2027-01-10' }),
    );
    admin.set(false);
    const s = servico();
    await s.iniciar();
    await s.reabrir();

    expect(s.acoes().reabrir).toBe(false);
    expect(estado).not.toHaveBeenCalled();
  });

  it('403 ao reabrir mostra o texto de só administrador', async () => {
    obter.mockResolvedValue(
      detalhe({ estado: 'CONCLUIDO', pagoEm: '2027-01-10' }),
    );
    estado.mockRejectedValue(erroApi(403, 'apenas ADMIN reabre'));
    const s = servico();
    await s.iniciar();
    await s.reabrir();

    expect(s.aviso()?.titulo).toBe(
      'Só o administrador reabre um desligamento.',
    );
  });

  it('pagamento igual ao guardado não grava; limpar manda null', async () => {
    obter.mockResolvedValue(detalhe({ pagoEm: '2027-01-10' }));
    pagamento.mockResolvedValue(processoDe(detalhe()));
    const s = servico();
    await s.iniciar();
    await s.registrarPagamento('2027-01-10');
    expect(pagamento).not.toHaveBeenCalled();

    await s.registrarPagamento('');
    expect(pagamento).toHaveBeenCalledWith('v1', null);
  });

  it('dossiê baixa o arquivo pelo padrão do app', async () => {
    const conteudo = new Blob(['x']);
    dossie.mockResolvedValue({ conteudo, nomeArquivo: 'dossie-v1.csv' });
    const s = servico();
    await s.iniciar();
    await s.baixarDossieCsv();

    expect(salvar).toHaveBeenCalledWith(conteudo, 'dossie-v1.csv');
  });

  it('dossiê com 429 mostra "Muitos downloads"', async () => {
    dossie.mockRejectedValue(erroApi(429));
    const s = servico();
    await s.iniciar();
    await s.baixarDossieCsv();

    expect(s.aviso()?.titulo).toBe('Muitos downloads. Tente mais tarde.');
    expect(salvar).not.toHaveBeenCalled();
  });

  it('leitura atrasada do detalhe anterior não sobrescreve o atual', async () => {
    const primeira = adiada<DetalheDesligamento>();
    obter
      .mockReturnValueOnce(primeira.promessa)
      .mockResolvedValueOnce(detalhe({ cargo: 'Gerente' }));
    const s = servico();
    const iniciando = s.iniciar();
    s.recarregar();
    await esperar();
    primeira.resolver(detalhe({ cargo: 'Antigo' }));
    await iniciando;
    await esperar();

    expect(s.detalhe()?.cargo).toBe('Gerente');
  });
});

function adiada<T>() {
  let resolver!: (valor: T) => void;
  const promessa = new Promise<T>((res) => {
    resolver = res;
  });
  return { promessa, resolver };
}

const esperar = () => new Promise((resolve) => setTimeout(resolve, 0));
