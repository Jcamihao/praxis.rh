/* eslint-disable @typescript-eslint/require-await -- dublês assíncronos dos casos de uso */
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ServicoDownload } from '../../../../compartilhado/servico-download';
import {
  BaixarHoleritePdfUseCase,
  ObterHoleriteUseCase,
} from '../../aplicacao/folha.use-cases';
import type { Holerite } from '../../dominio/holerite';
import { TelaFolhaHoleriteService } from './tela-folha-holerite.service';

const holerite = (mensagem: string, liquido = 9100): Holerite => ({
  competencia: '2026-11',
  empresa: { nome: 'Padaria', cnpj: '12.345.678/0001-90' },
  empregado: {
    nome: 'Ana',
    cpfMascarado: '***.123.456-**',
    cargo: 'Padeira',
  },
  verbas: [
    {
      codigo: 'SALARIO',
      descricao: 'Salário',
      evento: 'PROVENTO',
      valor: 10000,
    },
    { codigo: 'INSS', descricao: 'INSS', evento: 'DEDUCAO', valor: 900 },
  ],
  resumo: { proventos: 10000, deducoes: 900, liquido },
  bases: { inss: 10000, irrf: 10000, fgts: 10000 },
  mensagem,
});

const FECHADA = 'Holerite da competência fechada.';
const PREVIA = 'PRÉVIA: competência ainda não fechada; valores podem mudar.';

describe('TelaFolhaHoleriteService', () => {
  let servico: TelaFolhaHoleriteService;
  let obter: ReturnType<typeof vi.fn>;
  let pdf: ReturnType<typeof vi.fn>;
  const salvar = vi.fn();

  function configurar(resposta: () => Promise<Holerite>): void {
    obter = vi.fn(resposta);
    pdf = vi.fn(async () => new Blob(['x']));
    salvar.mockClear();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        TelaFolhaHoleriteService,
        { provide: ObterHoleriteUseCase, useValue: { executar: obter } },
        { provide: BaixarHoleritePdfUseCase, useValue: { executar: pdf } },
        { provide: ServicoDownload, useValue: { salvar } },
      ],
    });
    servico = TestBed.inject(TelaFolhaHoleriteService);
    servico.preparar('l1');
  }

  beforeEach(() => {
    configurar(async () => holerite(FECHADA));
  });

  it('carrega o holerite da linha e mostra a competência por extenso', async () => {
    await servico.iniciar();
    expect(obter).toHaveBeenCalledWith('l1');
    expect(servico.holerite()?.empregado.nome).toBe('Ana');
    expect(servico.subtitulo()).toBe('Novembro de 2026 · Padaria');
  });

  it('marca prévia só quando a mensagem do backend é de prévia', async () => {
    await servico.iniciar();
    expect(servico.previa()).toBe(false);

    configurar(async () => holerite(PREVIA));
    await servico.iniciar();
    expect(servico.previa()).toBe(true);
  });

  it('sinaliza líquido negativo', async () => {
    configurar(async () => holerite(FECHADA, -50));
    await servico.iniciar();
    expect(servico.liquidoNegativo()).toBe(true);
  });

  it('usa a mensagem do contrato quando a competência não tem cálculo', async () => {
    configurar(async () => {
      throw Object.assign(new Error('x'), {
        status: 409,
        mensagem: 'competencia sem calculo',
      });
    });
    await servico.iniciar();
    expect(servico.holerite()).toBeNull();
    expect(servico.erro()).toBe('competencia sem calculo');
  });

  it('422 cpf ausente mostra a frase clara de CPF', async () => {
    configurar(async () => {
      throw Object.assign(new Error('x'), {
        status: 422,
        mensagem: 'cpf ausente',
      });
    });
    await servico.iniciar();
    expect(servico.erro()).toBe(
      'Esta pessoa está sem CPF no cadastro. Complete o CPF para gerar o holerite.',
    );
  });

  it('baixa o PDF da linha com o nome do arquivo do contrato', async () => {
    await servico.iniciar();
    await servico.baixarPdfDoHolerite();
    expect(pdf).toHaveBeenCalledWith('l1');
    expect(salvar).toHaveBeenCalledWith(
      expect.any(Blob),
      'holerite-2026-11-l1.pdf',
    );
  });

  it('falha no PDF avisa e não salva', async () => {
    pdf.mockRejectedValueOnce(new Error('x'));
    await servico.iniciar();
    await servico.baixarPdfDoHolerite();
    expect(servico.avisoPdf()).not.toBeNull();
    expect(salvar).not.toHaveBeenCalled();
  });
});
