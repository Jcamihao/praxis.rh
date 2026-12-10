/* eslint-disable @typescript-eslint/require-await -- dublês assíncronos dos casos de uso */
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ServicoDownload } from '../../../../compartilhado/servico-download';
import { ListarEmpresasUseCase } from '../../../empresas/aplicacao/listar-empresas.use-case';
import {
  CarregarLinhasUseCase,
  type LinhaComPessoa,
} from '../../aplicacao/carregar-linhas.use-case';
import {
  BaixarHoleritePdfUseCase,
  ObterCompetenciaUseCase,
} from '../../aplicacao/folha.use-cases';
import type { Competencia } from '../../dominio/folha';
import { TelaFolhaLinhasService } from './tela-folha-linhas.service';

const competencia: Competencia = {
  id: 'c1',
  empresaClienteId: 'e1',
  ano: 2026,
  mes: 11,
  estado: 'CALCULADA',
  consolidadaEm: null,
  fechadaEm: null,
  motivoReabertura: null,
};

const linha = (
  id: string,
  liquido: number,
  avisos: string[] = [],
): LinhaComPessoa => ({
  id,
  vinculoId: `v-${id}`,
  liquido,
  baseInss: 0,
  baseIrrf: 0,
  baseFgts: 0,
  avisos,
  calculadaEm: '2026-12-02T13:14:00.000Z',
  verbas: [
    {
      codigo: 'SALARIO_BASE',
      evento: 'PROVENTO',
      valor: 10000,
      base: null,
      tratamento: {
        tributavelInss: true,
        tributavelIrrf: true,
        baseFgts: true,
        indenizavel: false,
        compensavel: false,
      },
    },
    {
      codigo: 'INSS',
      evento: 'DEDUCAO',
      valor: 900,
      base: null,
      tratamento: {
        tributavelInss: false,
        tributavelIrrf: false,
        baseFgts: false,
        indenizavel: false,
        compensavel: false,
      },
    },
  ],
  nome: 'Pessoa',
  cargo: 'Cargo',
  negativo: liquido < 0,
});

describe('TelaFolhaLinhasService', () => {
  let servico: TelaFolhaLinhasService;
  const salvar = vi.fn();
  const pdf = vi.fn(async () => new Blob(['x']));

  beforeEach(() => {
    salvar.mockClear();
    pdf.mockClear();
    TestBed.configureTestingModule({
      providers: [
        TelaFolhaLinhasService,
        {
          provide: ObterCompetenciaUseCase,
          useValue: { executar: async () => competencia },
        },
        {
          provide: CarregarLinhasUseCase,
          useValue: {
            executar: async () => ({
              competenciaId: 'c1',
              estado: 'CALCULADA',
              linhas: [linha('l1', 9100, ['a']), linha('l2', -50, ['b', 'c'])],
            }),
          },
        },
        { provide: BaixarHoleritePdfUseCase, useValue: { executar: pdf } },
        { provide: ServicoDownload, useValue: { salvar } },
        {
          provide: ListarEmpresasUseCase,
          useValue: {
            executar: async () => ({
              itens: [{ id: 'e1', nome: 'Padaria', cnpj: '', criadoEm: '' }],
              total: 1,
            }),
          },
        },
      ],
    });
    servico = TestBed.inject(TelaFolhaLinhasService);
    servico.preparar('e1', 2026, 'c1');
  });

  it('carrega as linhas e calcula negativo, avisos e totais', async () => {
    await servico.iniciar();
    expect(servico.linhas()).toHaveLength(2);
    expect(servico.temNegativo()).toBe(true);
    expect(servico.totais()).toEqual({
      proventos: 20000,
      deducoes: 1800,
      liquido: 9050,
    });
    expect(servico.estatisticas().map((e) => e.valor)).toEqual([
      '2',
      'R$ 90,50',
      '3',
    ]);
  });

  it('abrir uma linha fecha a anterior e abrir a mesma de novo recolhe', async () => {
    await servico.iniciar();
    servico.alternar('l1');
    servico.alternar('l2');
    expect(servico.abertaId()).toBe('l2');
    servico.alternar('l2');
    expect(servico.abertaId()).toBeNull();
  });

  it('holerite baixa o PDF da linha com nome do arquivo', async () => {
    await servico.iniciar();
    await servico.holerite(servico.linhas()[0]);
    expect(pdf).toHaveBeenCalledWith('l1');
    expect(salvar).toHaveBeenCalledWith(
      expect.any(Blob),
      'holerite-2026-11-l1.pdf',
    );
  });

  it('falha no holerite avisa com erro e não salva', async () => {
    pdf.mockRejectedValueOnce(new Error('x'));
    await servico.iniciar();
    await servico.holerite(servico.linhas()[0]);
    expect(servico.avisoErro()).toBe(true);
    expect(salvar).not.toHaveBeenCalled();
  });
});
