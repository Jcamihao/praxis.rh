import { randomUUID } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import {
  dadosPreenchidos,
  type PessoasService,
} from '../pessoas/pessoas.service';
import type { StatusAdmissao } from './estado-admissao';
import { dadosDaMudanca, recalcularEstado } from './recalcular-estado';

jest.mock('../pessoas/pessoas.service', () => ({
  dadosPreenchidos: jest.fn(),
}));
const dadosPreenchidosMock = dadosPreenchidos as jest.Mock;

const escritorioId = randomUUID();
const admissaoId = randomUUID();
const pessoaId = randomUUID();
const AGORA = new Date('2026-12-09T15:00:00.000Z');
const APROVADO = [{ obrigatorio: true, status: 'APROVADO' }];
const ENVIADO = [{ obrigatorio: true, status: 'ENVIADO' }];

function montar(documentos: { obrigatorio: boolean; status: string }[]) {
  const updateMany = jest.fn().mockResolvedValue({ count: 1 });
  const findMany = jest.fn().mockResolvedValue(documentos);
  const tx = {
    admissao: { updateMany },
    documentoEnviado: { findMany },
  } as unknown as Prisma.TransactionClient;
  const pessoas = {
    ler: jest.fn().mockResolvedValue({}),
  } as unknown as Pick<PessoasService, 'ler'>;
  return { tx, pessoas, updateMany };
}

function recalcular(
  atual: StatusAdmissao,
  documentos: { obrigatorio: boolean; status: string }[],
) {
  dadosPreenchidosMock.mockReturnValue(true);
  const { tx, pessoas, updateMany } = montar(documentos);
  const admissao = { escritorioId, admissaoId, pessoaId, status: atual };
  return recalcularEstado(tx, pessoas, admissao, AGORA).then((status) => ({
    status,
    updateMany,
  }));
}

beforeEach(() => {
  dadosPreenchidosMock.mockReset();
});

describe('recalcularEstado: completaEm', () => {
  it('ao completar, grava COMPLETA e completaEm = agora na mesma gravacao', async () => {
    const { status, updateMany } = await recalcular('EM_CONFERENCIA', APROVADO);
    expect(status).toBe('COMPLETA');
    expect(updateMany).toHaveBeenCalledTimes(1);
    expect(updateMany).toHaveBeenCalledWith({
      where: { id: admissaoId, escritorioId, status: { not: 'COMPLETA' } },
      data: { status: 'COMPLETA', completaEm: AGORA },
    });
  });

  it('chamador sem trava: se nada foi gravado, o retorno nao muda', async () => {
    dadosPreenchidosMock.mockReturnValue(true);
    const { tx, pessoas, updateMany } = montar(APROVADO);
    updateMany.mockResolvedValueOnce({ count: 0 });
    const status = await recalcularEstado(
      tx,
      pessoas,
      { escritorioId, admissaoId, pessoaId, status: 'EM_CONFERENCIA' },
      AGORA,
    );
    expect(status).toBe('COMPLETA');
    expect(updateMany).toHaveBeenCalledTimes(1);
    const [argumentos] = updateMany.mock.calls[0] as [{ where: object }];
    expect(argumentos.where).toEqual({
      id: admissaoId,
      escritorioId,
      status: { not: 'COMPLETA' },
    });
  });

  it('mudanca que nao completa nao grava completaEm', async () => {
    const { status, updateMany } = await recalcular(
      'AGUARDANDO_CANDIDATO',
      ENVIADO,
    );
    expect(status).toBe('EM_CONFERENCIA');
    const [argumentos] = updateMany.mock.calls[0] as [{ data: object }];
    expect(argumentos.data).toEqual({ status: 'EM_CONFERENCIA' });
    expect(argumentos.data).not.toHaveProperty('completaEm');
  });

  it('sem mudanca de status nao grava nada', async () => {
    const { status, updateMany } = await recalcular('EM_CONFERENCIA', ENVIADO);
    expect(status).toBe('EM_CONFERENCIA');
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('estado final nao e regravado: completaEm nao muda', async () => {
    const { status, updateMany } = await recalcular('COMPLETA', APROVADO);
    expect(status).toBe('COMPLETA');
    expect(updateMany).not.toHaveBeenCalled();
  });
});

describe('dadosDaMudanca', () => {
  it('COMPLETA leva completaEm = agora', () => {
    expect(dadosDaMudanca('COMPLETA', AGORA)).toEqual({
      status: 'COMPLETA',
      completaEm: AGORA,
    });
  });

  it('outros status nao levam completaEm', () => {
    expect(dadosDaMudanca('EM_CONFERENCIA', AGORA)).toEqual({
      status: 'EM_CONFERENCIA',
    });
  });
});
