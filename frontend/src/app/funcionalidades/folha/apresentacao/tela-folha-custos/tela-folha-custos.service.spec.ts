/* eslint-disable @typescript-eslint/require-await -- dublês assíncronos dos casos de uso */
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { ListarTodasEmpresasUseCase } from '../../../empresas/aplicacao/listar-todas-empresas.use-case';
import { ObterCustosUseCase } from '../../aplicacao/custos.use-case';
import type { CustosEmpresa } from '../../dominio/custos';
import { TelaFolhaCustosService } from './tela-folha-custos.service';

const custos = (extra: Partial<CustosEmpresa> = {}): CustosEmpresa => ({
  empresaClienteId: 'e1',
  ano: 2026,
  competenciasFechadas: 10,
  totais: {
    proventos: 48610000,
    deducoes: 11290435,
    liquido: 37319565,
    baseInss: 40000000,
    baseIrrf: 38000000,
    baseFgts: 40000000,
  },
  encargos: {
    simples: false,
    fgts8: 3200000,
    cpp20: 8000000,
    rat: 1200000,
    total: 12400000,
  },
  ...extra,
});

describe('TelaFolhaCustosService', () => {
  let servico: TelaFolhaCustosService;
  let resposta: CustosEmpresa;

  beforeEach(() => {
    resposta = custos();
    TestBed.configureTestingModule({
      providers: [
        TelaFolhaCustosService,
        {
          provide: ObterCustosUseCase,
          useValue: { executar: async () => resposta },
        },
        {
          provide: ListarTodasEmpresasUseCase,
          useValue: {
            executar: async () => [{ id: 'e1', nome: 'Padaria' }],
          },
        },
      ],
    });
    servico = TestBed.inject(TelaFolhaCustosService);
    servico.preparar('e1', 2026);
  });

  it('mostra os totais com o líquido como cartão escuro', async () => {
    await servico.iniciar();

    expect(servico.totais().map((c) => [c.rotulo, c.valor, c.escuro])).toEqual([
      ['Proventos', 'R$ 486.100,00', false],
      ['Deduções', 'R$ 112.904,35', false],
      ['Líquido', 'R$ 373.195,65', true],
    ]);
    expect(servico.subtitulo()).toBe('Padaria · 2026');
    expect(servico.semFechadas()).toBe(false);
  });

  it('empresa do Simples: CPP e RAT zerados com a nota do DAS', async () => {
    resposta = custos({
      encargos: {
        simples: true,
        fgts8: 1054741,
        cpp20: 0,
        rat: 0,
        total: 1054741,
      },
    });
    await servico.iniciar();

    expect(servico.simples()).toBe(true);
    expect(servico.encargos()[1]).toMatchObject({
      valor: 'R$ 0,00',
      ajuda: 'Dentro do DAS.',
    });
    expect(servico.encargos()[2]).toMatchObject({
      valor: 'R$ 0,00',
      ajuda: 'Dentro do DAS.',
    });
  });

  it('sem competência fechada, marca o estado vazio', async () => {
    resposta = custos({ competenciasFechadas: 0 });
    await servico.iniciar();

    expect(servico.semFechadas()).toBe(true);
  });
});
