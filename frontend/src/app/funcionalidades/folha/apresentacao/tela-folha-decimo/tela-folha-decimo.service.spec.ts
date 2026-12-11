/* eslint-disable @typescript-eslint/require-await -- dublês assíncronos dos casos de uso */
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { ListarTodasEmpresasUseCase } from '../../../empresas/aplicacao/listar-todas-empresas.use-case';
import {
  LancarParcelaDecimoUseCase,
  ParcelasDecimoUseCase,
  ProgressaoDecimoUseCase,
} from '../../aplicacao/decimo.use-cases';
import { PessoasDaFolha } from '../../aplicacao/pessoas-da-folha';
import type {
  ItemDecimo,
  ReciboParcelaDecimo,
} from '../../dominio/decimo-terceiro';
import { TelaFolhaDecimoService } from './tela-folha-decimo.service';

const item = (
  vinculoId: string,
  extra: Partial<ItemDecimo> = {},
): ItemDecimo => ({
  vinculoId,
  avos: 12,
  valor: 215000,
  pendencias: [],
  erro: null,
  ...extra,
});

const recibo = (vinculoId: string, parcela: 1 | 2): ReciboParcelaDecimo => ({
  id: `r-${vinculoId}-${parcela}`,
  vinculoId,
  ano: 2026,
  parcela,
  avos: 12,
  valorBruto: 215000,
  valorParcela: 107500,
  inss: 0,
  irrf: 0,
  liquido: 107500,
});

describe('TelaFolhaDecimoService', () => {
  let servico: TelaFolhaDecimoService;
  let lancamentos: { vinculoId: string; parcela: number }[];
  let falhaNoLancamento: Error | null;
  let jaLancadas: ReciboParcelaDecimo[];

  beforeEach(() => {
    lancamentos = [];
    falhaNoLancamento = null;
    jaLancadas = [];
    TestBed.configureTestingModule({
      providers: [
        TelaFolhaDecimoService,
        {
          provide: ProgressaoDecimoUseCase,
          useValue: {
            executar: async () => ({
              empresaClienteId: 'e1',
              ano: 2026,
              itens: [
                item('v1'),
                item('v2', { pendencias: [3, 4] }),
                item('v3', { erro: 'vinculo sem salario' }),
              ],
            }),
          },
        },
        {
          provide: ParcelasDecimoUseCase,
          useValue: {
            executar: async () => ({
              empresaClienteId: 'e1',
              ano: 2026,
              itens: jaLancadas,
            }),
          },
        },
        {
          provide: LancarParcelaDecimoUseCase,
          useValue: {
            executar: async (
              vinculoId: string,
              _ano: number,
              parcela: 1 | 2,
            ) => {
              if (falhaNoLancamento) throw falhaNoLancamento;
              lancamentos.push({ vinculoId, parcela });
              return recibo(vinculoId, parcela);
            },
          },
        },
        {
          provide: ListarTodasEmpresasUseCase,
          useValue: {
            executar: async () => [{ id: 'e1', nome: 'Padaria Trigo' }],
          },
        },
        {
          provide: PessoasDaFolha,
          useValue: {
            porVinculo: async () =>
              new Map([['v1', { nome: 'Lucas Ferreira', cargo: 'Auxiliar' }]]),
          },
        },
      ],
    });
    servico = TestBed.inject(TelaFolhaDecimoService);
    servico.preparar('e1', 2026);
  });

  it('monta uma linha por vínculo com nome quando conhecido e situação', async () => {
    await servico.iniciar();

    const [lucas, pendente, erro] = servico.linhas();
    expect(lucas).toMatchObject({ nome: 'Lucas Ferreira', podeLancar: true });
    expect(lucas.valor).toBe('R$ 2.150,00');
    expect(pendente).toMatchObject({ nome: 'Pessoa', podeLancar: false });
    expect(pendente.mensagem).toBe('Sem dado de variáveis nos meses 3, 4.');
    expect(erro).toMatchObject({
      podeLancar: false,
      mensagem: 'vinculo sem salario',
    });
    expect(servico.empresaNome()).toBe('Padaria Trigo');
  });

  it('ao iniciar, mostra as parcelas já lançadas no ano', async () => {
    jaLancadas = [recibo('v1', 1)];

    await servico.iniciar();

    expect(servico.recibo('v1', 1)?.liquido).toBe(107500);
    expect(servico.recibo('v1', 2)).toBeUndefined();
  });

  it('guarda o recibo da parcela lançada na linha', async () => {
    await servico.iniciar();

    await servico.lancarParcela(servico.linhas()[0], 1);

    expect(lancamentos).toEqual([{ vinculoId: 'v1', parcela: 1 }]);
    expect(servico.recibo('v1', 1)?.liquido).toBe(107500);
    expect(servico.recibo('v1', 2)).toBeUndefined();
    expect(servico.ocupado()).toBeNull();
  });

  it('mostra a mensagem do backend quando a parcela já foi lançada', async () => {
    await servico.iniciar();
    falhaNoLancamento = Object.assign(new Error('409'), {
      status: 409,
      mensagem: 'decimo ja lancado',
    });

    await servico.lancarParcela(servico.linhas()[0], 1);

    expect(servico.erroLancamento()).toBe('decimo ja lancado');
    expect(servico.recibo('v1', 1)).toBeUndefined();
  });

  it('conta como pendência as linhas que não podem lançar', async () => {
    await servico.iniciar();

    const [pessoas, pendencias] = servico.estatisticas();
    expect(pessoas.valor).toBe('3');
    expect(pendencias).toMatchObject({ valor: '2', destaque: true });
  });
});
