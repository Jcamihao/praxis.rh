import { NotFoundException } from '@nestjs/common';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { janelaDaLicenca } from './estabilidade-maternidade';
import type { EstabilidadeRepositorio } from './estabilidade.repositorio';
import { EstabilidadeLeituraService } from './estabilidade-leitura.service';

const ESC = '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b';
const VIN = '33333333-4444-4555-8666-777777777777';
const USR = '0b1c2d3e-4f50-4a6b-8c7d-9e0f1a2b3c4d';
const JANELA = janelaDaLicenca({ inicio: '2026-03-01', fim: '2026-04-30' });
const EXCECAO = { id: 'x', motivo: 'texto da justa causa', ilegivel: false };

function montar({
  vinculoExiste = true,
  excecoes = [EXCECAO] as unknown[],
} = {}) {
  const tx = {
    vinculo: {
      findFirst: jest.fn(() =>
        Promise.resolve(vinculoExiste ? { id: VIN } : null),
      ),
    },
  };
  const run = jest.fn((_e: string, fn: (t: unknown) => unknown) => fn(tx));
  const tenant = { run } as unknown as TenantPrismaService;
  const repo = {
    janelas: jest.fn(() => Promise.resolve([JANELA])),
    listarExcecoes: jest.fn(() => Promise.resolve(excecoes)),
  };
  const auditoria = { registrar: jest.fn(() => Promise.resolve(undefined)) };
  const servico = new EstabilidadeLeituraService(
    tenant,
    repo as unknown as EstabilidadeRepositorio,
    auditoria,
  );
  return { servico, tx, repo, run, auditoria };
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
    const r = await servico.estabilidadeDoVinculo(
      ESC,
      VIN,
      new Date('2026-10-01T02:00:00Z'),
    );
    expect(r.emEstabilidade).toBe(true);
  });

  it('vinculo de outro escritorio ou inexistente = 404 generico', async () => {
    const { servico } = montar({ vinculoExiste: false });
    await expect(
      servico.estabilidadeDoVinculo(ESC, VIN, new Date()),
    ).rejects.toThrow(NotFoundException);
  });

  it('nao audita LEU (chamada de tela; so datas)', async () => {
    const { servico, auditoria } = montar();
    await servico.estabilidadeDoVinculo(
      ESC,
      VIN,
      new Date('2026-06-01T15:00:00Z'),
    );
    expect(auditoria.registrar).not.toHaveBeenCalled();
  });
});

describe('EstabilidadeLeituraService.excecoesDoVinculo', () => {
  it('lista as excecoes do vinculo dentro do contexto do usuario', async () => {
    const { servico, repo, run } = montar();
    expect(await servico.excecoesDoVinculo(ESC, VIN, USR)).toEqual([EXCECAO]);
    expect(repo.listarExcecoes).toHaveBeenCalledWith(
      expect.anything(),
      ESC,
      VIN,
    );
    expect(run).toHaveBeenCalledWith(ESC, expect.any(Function), {
      usuarioId: USR,
    });
  });

  it('audita LEU no Vinculo quando devolve excecao, sem valor de campo', async () => {
    const { servico, auditoria } = montar();
    await servico.excecoesDoVinculo(ESC, VIN, USR);
    expect(auditoria.registrar).toHaveBeenCalledWith(
      expect.anything(),
      { escritorioId: ESC, usuarioId: USR },
      'LEU',
      'Vinculo',
      VIN,
    );
  });

  it('lista vazia nao audita LEU', async () => {
    const { servico, auditoria } = montar({ excecoes: [] });
    expect(await servico.excecoesDoVinculo(ESC, VIN, USR)).toEqual([]);
    expect(auditoria.registrar).not.toHaveBeenCalled();
  });

  it('falha ao gravar a leitura (fail-closed): nada e devolvido', async () => {
    const { servico, auditoria } = montar();
    auditoria.registrar.mockRejectedValueOnce(new Error('falha na trilha'));
    await expect(servico.excecoesDoVinculo(ESC, VIN, USR)).rejects.toThrow(
      'falha na trilha',
    );
  });

  it('vinculo inexistente = 404 e nao lista nem audita', async () => {
    const { servico, repo, auditoria } = montar({ vinculoExiste: false });
    await expect(servico.excecoesDoVinculo(ESC, VIN, USR)).rejects.toThrow(
      NotFoundException,
    );
    expect(repo.listarExcecoes).not.toHaveBeenCalled();
    expect(auditoria.registrar).not.toHaveBeenCalled();
  });
});
