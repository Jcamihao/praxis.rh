/* eslint-disable @typescript-eslint/require-await -- dublês assíncronos dos casos de uso */
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { ListarTodasEmpresasUseCase } from '../../../empresas/aplicacao/listar-todas-empresas.use-case';
import { CarregarPainelPessoasUseCase } from '../../../pessoas/aplicacao/carregar-painel-pessoas.use-case';
import {
  GravarRescisaoUseCase,
  SimularRescisaoUseCase,
} from '../../aplicacao/rescisao.use-cases';
import {
  FORMULARIO_RESCISAO_VAZIO,
  type CorpoRescisao,
  type ReciboRescisao,
  type ResultadoRescisao,
} from '../../dominio/rescisao';
import { TelaFolhaRescisaoService } from './tela-folha-rescisao.service';

const resultado: ResultadoRescisao = {
  verbas: [
    { codigo: 'SALDO_SALARIO', evento: 'PROVENTO', valor: 107500 },
    { codigo: 'INSS', evento: 'DEDUCAO', valor: 9000 },
  ],
  proventos: 107500,
  deducoes: 9000,
  liquido: 98500,
  baseFgts: 107500,
  multaFgts40: 0,
  avisos: [],
};

const formularioPreenchido = {
  ...FORMULARIO_RESCISAO_VAZIO,
  vinculoId: 'v1',
  dataDesligamento: '28/11/2026',
  saldoSalariosDias: '28',
  saldoFgts: 'R$ 8.032,00',
};

describe('TelaFolhaRescisaoService', () => {
  let servico: TelaFolhaRescisaoService;
  let simulados: CorpoRescisao[];
  let gravados: CorpoRescisao[];
  let falhaNaGravacao: Error | null;

  beforeEach(() => {
    simulados = [];
    gravados = [];
    falhaNaGravacao = null;
    TestBed.configureTestingModule({
      providers: [
        TelaFolhaRescisaoService,
        {
          provide: CarregarPainelPessoasUseCase,
          useValue: {
            executar: async () => ({
              areas: [
                {
                  area: null,
                  total: 1,
                  naEmpresa: 1,
                  itens: [
                    {
                      vinculoId: 'v1',
                      nome: 'Lucas Ferreira',
                      cargo: 'Auxiliar',
                    },
                  ],
                },
              ],
            }),
          },
        },
        {
          provide: ListarTodasEmpresasUseCase,
          useValue: {
            executar: async () => [{ id: 'e1', nome: 'Padaria' }],
          },
        },
        {
          provide: SimularRescisaoUseCase,
          useValue: {
            executar: async (corpo: CorpoRescisao) => {
              simulados.push(corpo);
              return resultado;
            },
          },
        },
        {
          provide: GravarRescisaoUseCase,
          useValue: {
            executar: async (corpo: CorpoRescisao): Promise<ReciboRescisao> => {
              if (falhaNaGravacao) throw falhaNaGravacao;
              gravados.push(corpo);
              return {
                id: 'r1',
                tipo: corpo.tipo,
                dataDesligamento: corpo.dataDesligamento,
                resultado,
              };
            },
          },
        },
      ],
    });
    servico = TestBed.inject(TelaFolhaRescisaoService);
    servico.preparar('e1');
    void servico.iniciar();
    servico.formulario.set(formularioPreenchido);
  });

  it('lista as pessoas do painel com cargo', async () => {
    await servico.iniciar();

    expect(servico.pessoas()).toEqual([
      { vinculoId: 'v1', rotulo: 'Lucas Ferreira · Auxiliar' },
    ]);
    expect(servico.empresaNome()).toBe('Padaria');
  });

  it('não chama o cálculo quando falta a pessoa e mostra a frase', async () => {
    servico.definir('vinculoId', '');

    await servico.simularAgora();

    expect(simulados).toHaveLength(0);
    expect(servico.erroFormulario()).toBe('Escolha a pessoa.');
  });

  it('simula com o corpo do contrato, sem gravar', async () => {
    await servico.simularAgora();

    expect(simulados).toEqual([
      expect.objectContaining({
        vinculoId: 'v1',
        dataDesligamento: '2026-11-28',
        saldoSalariosDias: 28,
        saldoFgtsCentavos: 803200,
      }),
    ]);
    expect(servico.resultado()?.liquido).toBe(98500);
    expect(servico.gravado()).toBeNull();
    expect(gravados).toHaveLength(0);
  });

  it('ao gravar, guarda o recibo e mostra o cálculo gravado', async () => {
    await servico.gravarAgora();

    expect(gravados).toHaveLength(1);
    expect(servico.gravado()?.id).toBe('r1');
    expect(servico.liquido()).toBe('R$ 985,00');
  });

  it('mostra a frase do backend quando a regra recusa a gravação', async () => {
    falhaNaGravacao = Object.assign(new Error('422'), {
      status: 422,
      mensagem: 'decimo com meses sem dado de variaveis',
    });

    await servico.gravarAgora();

    expect(servico.erroCalculo()).toBe(
      'decimo com meses sem dado de variaveis',
    );
    expect(servico.gravado()).toBeNull();
    expect(servico.ocupado()).toBeNull();
  });

  it('mudar um campo apaga o resultado anterior', async () => {
    await servico.simularAgora();

    servico.definir('saldoSalariosDias', '15');

    expect(servico.resultado()).toBeNull();
    expect(servico.linhas()).toEqual([]);
  });
});
