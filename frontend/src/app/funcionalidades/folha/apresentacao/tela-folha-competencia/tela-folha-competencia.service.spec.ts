/* eslint-disable @typescript-eslint/require-await -- dublês assíncronos dos casos de uso */
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ListarTodasEmpresasUseCase } from '../../../empresas/aplicacao/listar-todas-empresas.use-case';
import { CarregarLinhasUseCase } from '../../aplicacao/carregar-linhas.use-case';
import {
  CalcularCompetenciaUseCase,
  ConsolidarCompetenciaUseCase,
  FecharCompetenciaUseCase,
  AprovarDescontoUseCase,
  CancelarDescontoUseCase,
  LancarAdiantamentoUseCase,
  ListarDescontosUseCase,
  ObterCompetenciaUseCase,
  ProporDescontoUseCase,
  ReabrirCompetenciaUseCase,
} from '../../aplicacao/folha.use-cases';
import { PessoasDaFolha } from '../../aplicacao/pessoas-da-folha';
import { ExportarFolhaUseCase } from '../../aplicacao/exportacao-folha.use-case';
import { BaixadorArquivo } from '../baixador-arquivo';
import type { Competencia } from '../../dominio/folha';
import { TelaFolhaCompetenciaService } from './tela-folha-competencia.service';

const competencia = (estado: Competencia['estado']): Competencia => ({
  id: 'c1',
  empresaClienteId: 'e1',
  ano: 2026,
  mes: 11,
  estado,
  consolidadaEm: '2026-12-01T12:02:00.000Z',
  fechadaEm: null,
  motivoReabertura: null,
});

const linha = (liquido: number) => ({
  id: 'l1',
  vinculoId: 'v1',
  liquido,
  baseInss: 0,
  baseIrrf: 0,
  baseFgts: 0,
  avisos: [],
  calculadaEm: '2026-12-02T13:14:00.000Z',
  verbas: [],
  nome: 'Joana',
  cargo: 'Confeiteira',
  negativo: liquido < 0,
});

describe('TelaFolhaCompetenciaService', () => {
  let servico: TelaFolhaCompetenciaService;
  let estado: Competencia['estado'];
  let liquido: number;
  const calcular = vi.fn(async () => ({}));
  const reabrir = vi.fn(async () => ({}));
  const adiantar = vi.fn(async () => ({}));
  const proporDesconto = vi.fn(async () => ({}));
  const aprovarDesconto = vi.fn(async () => ({}));
  const exportarArquivos = vi.fn(async () => ({ json: '{}', csv: 'x' }));
  const baixar = vi.fn();

  beforeEach(() => {
    estado = 'CALCULADA';
    liquido = 100;
    calcular.mockClear();
    reabrir.mockClear();
    adiantar.mockClear();
    exportarArquivos.mockClear();
    baixar.mockClear();
    TestBed.configureTestingModule({
      providers: [
        TelaFolhaCompetenciaService,
        {
          provide: ExportarFolhaUseCase,
          useValue: { executar: exportarArquivos },
        },
        { provide: BaixadorArquivo, useValue: { baixar } },
        {
          provide: ObterCompetenciaUseCase,
          useValue: { executar: async () => competencia(estado) },
        },
        {
          provide: CarregarLinhasUseCase,
          useValue: {
            executar: async () => ({
              competenciaId: 'c1',
              estado,
              linhas: [linha(liquido)],
            }),
          },
        },
        {
          provide: ConsolidarCompetenciaUseCase,
          useValue: { executar: vi.fn() },
        },
        {
          provide: CalcularCompetenciaUseCase,
          useValue: { executar: calcular },
        },
        { provide: FecharCompetenciaUseCase, useValue: { executar: vi.fn() } },
        { provide: ReabrirCompetenciaUseCase, useValue: { executar: reabrir } },
        {
          provide: LancarAdiantamentoUseCase,
          useValue: { executar: adiantar },
        },
        {
          provide: ListarDescontosUseCase,
          useValue: { executar: async () => [] },
        },
        {
          provide: ProporDescontoUseCase,
          useValue: { executar: proporDesconto },
        },
        {
          provide: AprovarDescontoUseCase,
          useValue: { executar: aprovarDesconto },
        },
        {
          provide: CancelarDescontoUseCase,
          useValue: { executar: vi.fn(async () => ({})) },
        },
        {
          provide: ListarTodasEmpresasUseCase,
          useValue: {
            executar: async () => [
              {
                id: 'e1',
                nome: 'Padaria Trigo Bom Ltda.',
                cnpj: '12345678000190',
                criadoEm: '',
              },
            ],
          },
        },
        {
          provide: PessoasDaFolha,
          useValue: {
            porVinculo: async () =>
              new Map([['v1', { nome: 'Joana', cargo: 'x' }]]),
          },
        },
      ],
    });
    servico = TestBed.inject(TelaFolhaCompetenciaService);
    servico.preparar('e1', 2026, 'c1');
  });

  it('subtítulo traz o CNPJ formatado e o título o mês por extenso', async () => {
    await servico.iniciar();
    expect(servico.titulo()).toBe('Novembro 2026');
    expect(servico.subtitulo()).toBe(
      'Padaria Trigo Bom Ltda. · CNPJ 12.345.678/0001-90',
    );
  });

  it('com líquido negativo a etapa Fechar fica bloqueada', async () => {
    liquido = -50;
    await servico.iniciar();
    expect(servico.temNegativo()).toBe(true);
    expect(servico.passos()[3].situacao).toBe('bloqueado');
  });

  it('calcular com vínculo sem mestre mostra a frase de cadastro', async () => {
    calcular.mockRejectedValueOnce({
      status: 404,
      mensagem: 'mestre nao encontrado',
    });
    await servico.iniciar();
    await servico.calcularAgora();
    expect(servico.avisoErro()).toBe(true);
    expect(servico.aviso()).toBe(
      'Há pessoas sem cadastro de folha (mestre). Complete o cadastro de todas antes de calcular.',
    );
  });

  it('adiantamento só em CONSOLIDADA ou CALCULADA', async () => {
    await servico.iniciar();
    expect(servico.podeAdiantar()).toBe(true);
    estado = 'FECHADA';
    await servico.iniciar();
    expect(servico.podeAdiantar()).toBe(false);
  });

  it('lançar adiantamento manda o valor em centavos e recarrega', async () => {
    await servico.iniciar();
    servico.abrirModal('adiantamento');
    await servico.lancarAdiantamentoAgora({
      vinculoId: 'v1',
      valor: 'R$ 860,00',
      dia: '',
    });
    expect(adiantar).toHaveBeenCalledWith('c1', {
      vinculoId: 'v1',
      valorCentavos: 86000,
    });
    expect(servico.modal()).toBeNull();
    expect(servico.aviso()).toBe('Adiantamento lançado.');
  });

  it('adiantamento com valor inválido não chama o backend', async () => {
    await servico.iniciar();
    await servico.lancarAdiantamentoAgora({
      vinculoId: 'v1',
      valor: '0',
      dia: '',
    });
    expect(adiantar).not.toHaveBeenCalled();
    expect(servico.erroModal()).toBe('Informe um valor maior que zero.');
  });

  it('desconto OUTROS sem descricao nao chama o backend', async () => {
    await servico.iniciar();
    await servico.proporDescontoAgora({
      vinculoId: 'v1',
      tipo: 'OUTROS',
      valor: 'R$ 50,00',
      descricao: '  ',
      data: '01/12/2026',
      referencia: 'pasta',
    });
    expect(proporDesconto).not.toHaveBeenCalled();
    expect(servico.erroModal()).toBe('Descreva o desconto de outros.');
  });

  it('desconto manda centavos e data ISO, sem descricao quando nao e OUTROS', async () => {
    await servico.iniciar();
    servico.abrirModal('desconto');
    await servico.proporDescontoAgora({
      vinculoId: 'v1',
      tipo: 'UNIFORME',
      valor: 'R$ 20,00',
      descricao: '',
      data: '01/12/2026',
      referencia: 'pasta do colaborador',
    });
    expect(proporDesconto).toHaveBeenCalledWith({
      competenciaId: 'c1',
      vinculoId: 'v1',
      tipo: 'UNIFORME',
      valorCentavos: 2000,
      autorizacaoEm: '2026-12-01',
      autorizacaoRef: 'pasta do colaborador',
    });
    expect(servico.modal()).toBeNull();
    expect(servico.aviso()).toBe('Desconto proposto.');
  });

  it('aprovar desconto: segundo clique durante a chamada e ignorado', async () => {
    await servico.iniciar();
    let liberar: () => void = () => undefined;
    aprovarDesconto.mockImplementationOnce(
      () => new Promise((resolve) => (liberar = () => resolve({}))),
    );
    const primeira = servico.aprovarDescontoAgora('d1');
    await servico.aprovarDescontoAgora('d1');
    liberar();
    await primeira;
    expect(aprovarDesconto).toHaveBeenCalledTimes(1);
  });

  it('aprovar desconto com 409 mostra a mensagem do contrato', async () => {
    aprovarDesconto.mockRejectedValueOnce({
      status: 409,
      mensagem: 'desconto nao esta proposto',
    });
    await servico.iniciar();
    await servico.aprovarDescontoAgora('d1');
    expect(servico.aviso()).toBe('desconto nao esta proposto');
    expect(servico.avisoErro()).toBe(true);
  });

  it('aprovar desconto com falha de rede mostra texto proprio, sem detalhe', async () => {
    aprovarDesconto.mockRejectedValueOnce(new Error('Failed to fetch 12345'));
    await servico.iniciar();
    await servico.aprovarDescontoAgora('d1');
    expect(servico.aviso()).toBe('Não foi possível aprovar o desconto.');
  });

  it('propor desconto gravado mas lista nao recarrega: continua sucesso', async () => {
    await servico.iniciar();
    const listar = TestBed.inject(ListarDescontosUseCase);
    vi.spyOn(listar, 'executar').mockRejectedValueOnce(new Error('rede'));
    await servico.proporDescontoAgora({
      vinculoId: 'v1',
      tipo: 'UNIFORME',
      valor: 'R$ 20,00',
      descricao: '',
      data: '01/12/2026',
      referencia: 'pasta',
    });
    expect(servico.aviso()).toBe('Desconto proposto.');
    expect(servico.erroModal()).toBeNull();
  });

  it('reabrir manda o motivo e fecha o modal', async () => {
    estado = 'FECHADA';
    await servico.iniciar();
    servico.abrirModal('reabrir');
    await servico.reabrirAgora('Erro no cálculo do mês');
    expect(reabrir).toHaveBeenCalledWith('c1', 'Erro no cálculo do mês');
    expect(servico.modal()).toBeNull();
    expect(servico.aviso()).toBe('Competência reaberta.');
  });

  it('falha ao reabrir deixa o modal aberto com o erro', async () => {
    reabrir.mockRejectedValueOnce({
      status: 409,
      mensagem: 'transicao invalida',
    });
    estado = 'FECHADA';
    await servico.iniciar();
    servico.abrirModal('reabrir');
    await servico.reabrirAgora('Erro no cálculo do mês');
    expect(servico.modal()).toBe('reabrir');
    expect(servico.erroModal()).toBe('transicao invalida');
  });
  it('exporta a competência no formato AAAA-MM e entrega o arquivo pedido', async () => {
    estado = 'FECHADA';
    await servico.iniciar();

    await servico.exportarAgora('csv');

    expect(exportarArquivos).toHaveBeenCalledWith({
      empresaClienteId: 'e1',
      competencia: '2026-11',
    });
    expect(baixar).toHaveBeenCalledWith(
      'x',
      'folha-2026-11.csv',
      'text/csv;charset=utf-8',
    );
  });

  it('mostra a espera do limite (429) no modal e não baixa nada', async () => {
    estado = 'FECHADA';
    await servico.iniciar();
    exportarArquivos.mockRejectedValueOnce({
      status: 429,
      retryAfterSegundos: 720,
    });

    await servico.exportarAgora('json');

    expect(servico.erroModal()).toBe(
      'Muitas tentativas. Tente de novo em 720 segundos.',
    );
    expect(baixar).not.toHaveBeenCalled();
  });
});
