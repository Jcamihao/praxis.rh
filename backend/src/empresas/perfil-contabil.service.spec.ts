import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { PerfilContabilDto } from './perfil-contabil.dto';
import { PerfilContabilService } from './perfil-contabil.service';

const escritorioId = randomUUID();
const usuarioId = randomUUID();
const empresaId = randomUUID();
const convencaoId = randomUUID();

type Linha = {
  regimeTributario: string | null;
  grauRisco: number | null;
  fap: string | null;
  convencaoPadraoId: string | null;
};
const VAZIO: Linha = {
  regimeTributario: null,
  grauRisco: null,
  fap: null,
  convencaoPadraoId: null,
};

// tx falso: $queryRaw devolve as leituras na ordem dada (lock e recibo); os demais delegates gravam.
function montar(opcoes: { lidas?: Linha[][]; convencaoExiste?: boolean } = {}) {
  const queryRaw = jest.fn();
  for (const leitura of opcoes.lidas ?? [[VAZIO]]) {
    queryRaw.mockResolvedValueOnce(leitura);
  }
  const update = jest.fn(() => Promise.resolve({}));
  const convencaoFindFirst = jest.fn(() =>
    Promise.resolve(
      opcoes.convencaoExiste === false ? null : { id: convencaoId },
    ),
  );
  const auditoriaCreate = jest.fn(() => Promise.resolve({}));
  const tx = {
    $queryRaw: queryRaw,
    empresaCliente: { update },
    convencaoFolha: { findFirst: convencaoFindFirst },
    auditoria: { create: auditoriaCreate },
  };
  const run = jest.fn(
    (_escritorio: string, fn: (t: typeof tx) => Promise<unknown>) => fn(tx),
  );
  const tenant = { run } as unknown as TenantPrismaService;
  const service = new PerfilContabilService(tenant, new AuditoriaService());
  return {
    service,
    run,
    queryRaw,
    update,
    convencaoFindFirst,
    auditoriaCreate,
  };
}

const atualizar = (service: PerfilContabilService, corpo: PerfilContabilDto) =>
  service.atualizar(escritorioId, usuarioId, empresaId, corpo);

describe('PerfilContabilService.atualizar', () => {
  it('corpo sem nenhum campo: 400 antes de abrir transacao', async () => {
    const { service, run } = montar();
    await expect(atualizar(service, {})).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(run).not.toHaveBeenCalled();
  });

  it('empresa inexistente ou de outro escritorio: 404 e nada gravado', async () => {
    const { service, update, auditoriaCreate } = montar({ lidas: [[]] });
    await expect(atualizar(service, { grauRisco: 2 })).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(update).not.toHaveBeenCalled();
    expect(auditoriaCreate).not.toHaveBeenCalled();
  });

  it('convencao que nao e da mesma empresa (ou escritorio): 422 e nada gravado', async () => {
    const { service, update, convencaoFindFirst } = montar({
      convencaoExiste: false,
    });
    const erro = await atualizar(service, {
      convencaoPadraoId: convencaoId,
    }).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(UnprocessableEntityException);
    expect((erro as Error).message).toBe('convencao invalida');
    expect(convencaoFindFirst).toHaveBeenCalledWith({
      where: { id: convencaoId, escritorioId, empresaClienteId: empresaId },
      select: { id: true },
    });
    expect(update).not.toHaveBeenCalled();
  });

  it('grava, audita e devolve o recibo lido de volta', async () => {
    const recibo: Linha = {
      regimeTributario: 'SIMPLES',
      grauRisco: 2,
      fap: '1.2345',
      convencaoPadraoId: null,
    };
    const { service, update, auditoriaCreate } = montar({
      lidas: [[VAZIO], [recibo]],
    });
    const resultado = await atualizar(service, {
      regimeTributario: 'SIMPLES',
      grauRisco: 2,
      fap: '1.2345',
    });
    expect(resultado).toEqual(recibo);
    expect(update).toHaveBeenCalledWith({
      where: { id_escritorioId: { id: empresaId, escritorioId } },
      data: {
        regimeTributario: 'SIMPLES',
        grauRisco: 2,
        fap: '1.2345',
        convencaoPadraoId: null,
      },
    });
    expect(auditoriaCreate).toHaveBeenCalledWith({
      data: {
        escritorioId,
        usuarioId,
        acao: 'ALTEROU',
        alvo: `EmpresaCliente:${empresaId}`,
      },
    });
  });

  it('recibo vem da leitura do banco, nao do que foi enviado', async () => {
    const lido: Linha = { ...VAZIO, grauRisco: 3 };
    const { service } = montar({ lidas: [[VAZIO], [lido]] });
    const resultado = await atualizar(service, { grauRisco: 2 });
    expect(resultado.grauRisco).toBe(3);
  });

  it('null limpa o campo no banco', async () => {
    const atual: Linha = { ...VAZIO, grauRisco: 2 };
    const { service, update } = montar({ lidas: [[atual], [VAZIO]] });
    await atualizar(service, { grauRisco: null });
    expect(update.mock.calls[0][0]).toMatchObject({
      data: { grauRisco: null },
    });
  });

  it('sem mudanca de valor: nao grava, nao audita e devolve o estado atual', async () => {
    const atual: Linha = { ...VAZIO, regimeTributario: 'OUTRO' };
    const { service, update, auditoriaCreate, queryRaw } = montar({
      lidas: [[atual]],
    });
    const resultado = await atualizar(service, { regimeTributario: 'OUTRO' });
    expect(resultado).toEqual(atual);
    expect(update).not.toHaveBeenCalled();
    expect(auditoriaCreate).not.toHaveBeenCalled();
    expect(queryRaw).toHaveBeenCalledTimes(1);
  });

  it('leitura trava a empresa (FOR NO KEY UPDATE) filtrando por escritorio', async () => {
    const { service, queryRaw } = montar({ lidas: [[]] });
    await atualizar(service, { grauRisco: 1 }).catch(() => undefined);
    const [sql, ...valores] = queryRaw.mock.calls[0] as [
      TemplateStringsArray,
      ...unknown[],
    ];
    expect(sql.join('')).toContain('FOR NO KEY UPDATE');
    expect(valores).toEqual([empresaId, escritorioId]);
  });

  it('fap vai para o banco com 4 casas, sem float', async () => {
    const { service, update } = montar({
      lidas: [[VAZIO], [{ ...VAZIO, fap: '0.5000' }]],
    });
    await atualizar(service, { fap: 0.5 });
    expect(update.mock.calls[0][0]).toMatchObject({ data: { fap: '0.5000' } });
  });

  it('abre a transacao com o escritorio e o usuario do token', async () => {
    const { service, run } = montar({ lidas: [[]] });
    await atualizar(service, { grauRisco: 1 }).catch(() => undefined);
    expect(run).toHaveBeenCalledWith(escritorioId, expect.any(Function), {
      usuarioId,
    });
  });
});
