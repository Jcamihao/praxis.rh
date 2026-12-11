import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { CarregarPainelPessoasUseCase } from '../../pessoas/aplicacao/carregar-painel-pessoas.use-case';
import { CarregarLinhasUseCase } from './carregar-linhas.use-case';
import { RepositorioFolha } from './repositorio-folha';

const tratamento = {
  tributavelInss: true,
  tributavelIrrf: true,
  baseFgts: true,
  indenizavel: false,
  compensavel: false,
};

describe('CarregarLinhasUseCase', () => {
  it('junta nome e cargo pelo vínculo e marca líquido negativo', async () => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: RepositorioFolha,
          useValue: {
            linhas: () =>
              Promise.resolve({
                competenciaId: 'c1',
                estado: 'CALCULADA',
                linhas: [
                  {
                    id: 'l1',
                    vinculoId: 'v1',
                    empresaClienteId: 'e1',
                    liquido: 100000,
                    baseInss: 1,
                    baseIrrf: 1,
                    baseFgts: 1,
                    avisos: [],
                    calculadaEm: '2026-12-02T13:14:00.000Z',
                    verbas: [
                      {
                        codigo: 'SALARIO_BASE',
                        evento: 'PROVENTO',
                        valor: 100000,
                        base: null,
                        tratamento,
                      },
                    ],
                  },
                  {
                    id: 'l2',
                    vinculoId: 'v2',
                    empresaClienteId: 'e1',
                    liquido: -500,
                    baseInss: 1,
                    baseIrrf: 1,
                    baseFgts: 1,
                    avisos: ['liquido negativo'],
                    calculadaEm: '2026-12-02T13:14:00.000Z',
                    verbas: [],
                  },
                ],
              }),
          },
        },
        {
          provide: CarregarPainelPessoasUseCase,
          useValue: {
            executar: () =>
              Promise.resolve({
                areas: [
                  {
                    itens: [
                      { vinculoId: 'v1', nome: 'Ana Souza', cargo: 'Padeira' },
                    ],
                  },
                ],
              }),
          },
        },
      ],
    });
    const resultado = await TestBed.inject(CarregarLinhasUseCase).executar(
      'c1',
    );
    expect(resultado.linhas[0]).toMatchObject({
      nome: 'Ana Souza',
      cargo: 'Padeira',
      negativo: false,
    });
    expect(resultado.linhas[1]).toMatchObject({
      nome: 'Pessoa',
      cargo: '',
      negativo: true,
    });
    expect(resultado.linhas[0]).not.toHaveProperty('empresaClienteId');
  });
});
