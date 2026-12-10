import { NotFoundException } from '@nestjs/common';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { janelaDaLicenca } from './estabilidade-maternidade';
import type { EstabilidadeRepositorio } from './estabilidade.repositorio';
import { EstabilidadeLeituraService } from './estabilidade-leitura.service';

const ESC = '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b';
const VIN = '33333333-4444-4555-8666-777777777777';
const JANELA = janelaDaLicenca({ inicio: '2026-03-01', fim: '2026-04-30' });

function montar(vinculoExiste = true, janelas = [JANELA]) {
  const tx = {
    vinculo: { findFirst: jest.fn(() => (vinculoExiste ? { id: VIN } : null)) },
  };
  const tenant = {
    run: jest.fn((_e: string, fn: (t: unknown) => unknown) => fn(tx)),
  } as unknown as TenantPrismaService;
  const repo = {
    janelas: jest.fn(() => Promise.resolve(janelas)),
    listarExcecoes: jest.fn(() => Promise.resolve([{ id: 'x' }])),
  };
  const servico = new EstabilidadeLeituraService(
    tenant,
    repo as unknown as EstabilidadeRepositorio,
  );
  return { servico, tx, repo };
}

describe('EstabilidadeLeituraService.estabilidadeDoVinculo', () => {
  it('dentro da janela (hoje em Sao Paulo) = emEstabilidade true, com as janelas', async () => {
    const { servico } = montar();
    const r = await servico.estabilidadeDoVinculo(
      ESC,
      VIN,
      new Date('2026-06-01T15:00:00Z'),
    );
    expect(r).toEqual({
      emEstabilidade: true,
      janelas: [
        {
          inicio: '2026-03-01',
          fim: '2026-04-30',
          estabilidadeAte: '2026-09-30',
        },
      ],
    });
  });

  it('um dia depois do fim da estabilidade = emEstabilidade false', async () => {
    const { servico } = montar();
    const r = await servico.estabilidadeDoVinculo(
      ESC,
      VIN,
      new Date('2026-10-01T15:00:00Z'),
    );
    expect(r.emEstabilidade).toBe(false);
  });

  it('virada do dia em Sao Paulo (02:00 UTC = dia anterior) conta o dia de Sao Paulo', async () => {
    const { servico } = montar();
    // 2026-10-01 02:00 UTC = 2026-09-30 23:00 em Sao Paulo: ainda dentro da janela.
    const r = await servico.estabilidadeDoVinculo(
      ESC,
      VIN,
      new Date('2026-10-01T02:00:00Z'),
    );
    expect(r.emEstabilidade).toBe(true);
  });

  it('vinculo de outro escritorio ou inexistente = 404 generico', async () => {
    const { servico } = montar(false);
    await expect(
      servico.estabilidadeDoVinculo(ESC, VIN, new Date()),
    ).rejects.toThrow(NotFoundException);
  });
});

describe('EstabilidadeLeituraService.excecoesDoVinculo', () => {
  it('lista as excecoes do vinculo', async () => {
    const { servico, repo } = montar();
    expect(await servico.excecoesDoVinculo(ESC, VIN)).toEqual([{ id: 'x' }]);
    expect(repo.listarExcecoes).toHaveBeenCalledWith(
      expect.anything(),
      ESC,
      VIN,
    );
  });

  it('vinculo inexistente = 404 e nao lista', async () => {
    const { servico, repo } = montar(false);
    await expect(servico.excecoesDoVinculo(ESC, VIN)).rejects.toThrow(
      NotFoundException,
    );
    expect(repo.listarExcecoes).not.toHaveBeenCalled();
  });
});
