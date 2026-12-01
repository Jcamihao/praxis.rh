import { Prisma, PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';
import { CUSTO_BCRYPT } from '../auth/auth.service';
import {
  criarEscritorio,
  descreverErro,
  ErroDeUso,
  executar,
  formatarSaida,
  lerArgumentos,
} from './criar-escritorio';

const SENHA = 'cavalo-azul-7-mesa';
const ARGS = [
  '--nome',
  'Escritorio Teste',
  '--email',
  'Ana@Escritorio.com ',
  '--nome-admin',
  'Ana Teste',
];
const DATABASE_URL_OWNER = 'postgresql://x:y@127.0.0.1:1/z';

type DadosUsuario = { data: Record<string, string> };

function prismaFalso(falhaNoUsuario?: Error) {
  const usuarioCreate = jest.fn<Promise<unknown>, [DadosUsuario]>(() =>
    falhaNoUsuario ? Promise.reject(falhaNoUsuario) : Promise.resolve({}),
  );
  const tx = {
    $queryRaw: jest.fn<Promise<unknown[]>, unknown[]>().mockResolvedValue([]),
    escritorio: { create: jest.fn().mockResolvedValue({}) },
    usuario: { create: usuarioCreate },
    moduloEscritorio: { createMany: jest.fn().mockResolvedValue({}) },
    auditoria: { create: jest.fn().mockResolvedValue({}) },
  };
  const transacao = jest.fn((fn: (t: typeof tx) => Promise<unknown>) => fn(tx));
  const prisma = { $transaction: transacao };
  return { prisma: prisma as unknown as PrismaClient, tx, transacao };
}

describe('lerArgumentos', () => {
  it('le nome, e-mail e nome do admin', () => {
    expect(lerArgumentos(ARGS)).toEqual({
      nome: 'Escritorio Teste',
      email: 'Ana@Escritorio.com ',
      nomeAdmin: 'Ana Teste',
    });
  });

  it('recusa campo faltando e flag desconhecida, inclusive --senha', () => {
    expect(() => lerArgumentos(ARGS.slice(0, 4))).toThrow(ErroDeUso);
    expect(() => lerArgumentos([...ARGS, '--senha', SENHA])).toThrow(ErroDeUso);
  });
});

describe('executar', () => {
  it('sem PRAXIS_RH_ADMIN_SENHA falha antes de qualquer conexao', async () => {
    await expect(executar(ARGS, { DATABASE_URL_OWNER })).rejects.toThrow(
      'PRAXIS_RH_ADMIN_SENHA ausente',
    );
  });

  it('sem DATABASE_URL_OWNER falha, mesmo com DATABASE_URL do app presente', async () => {
    await expect(
      executar(ARGS, {
        DATABASE_URL: DATABASE_URL_OWNER,
        PRAXIS_RH_ADMIN_SENHA: SENHA,
      }),
    ).rejects.toThrow('DATABASE_URL_OWNER ausente');
  });

  it('senha fraca falha antes do banco e a mensagem nao traz a senha', async () => {
    const erro = await executar(ARGS, {
      DATABASE_URL_OWNER,
      PRAXIS_RH_ADMIN_SENHA: '1234',
    }).catch((e: unknown) => e);
    expect(descreverErro(erro)).toContain('Senha fraca');
    expect(descreverErro(erro)).not.toContain('1234');
  });
});

describe('criarEscritorio', () => {
  const entrada = {
    nome: 'Escritorio Teste',
    nomeAdmin: 'Ana Teste',
    email: 'Ana@Escritorio.com ',
    senha: SENHA,
  };

  it('grava escritorio, admin ADMIN com hash, dois modulos ligados e uma CRIOU sem usuario', async () => {
    const { prisma, tx } = prismaFalso();
    const criado = await criarEscritorio(entrada, prisma);
    expect(tx.escritorio.create).toHaveBeenCalledWith({
      data: { id: criado.escritorioId, nome: 'Escritorio Teste' },
    });
    const usuario = tx.usuario.create.mock.calls[0][0].data;
    expect(usuario).toMatchObject({
      id: criado.usuarioId,
      escritorioId: criado.escritorioId,
      email: 'ana@escritorio.com',
      papel: 'ADMIN',
    });
    expect(usuario.senhaHash).not.toBe(SENHA);
    expect(await bcrypt.compare(SENHA, usuario.senhaHash)).toBe(true);
    expect(tx.moduloEscritorio.createMany).toHaveBeenCalledWith({
      data: [
        { escritorioId: criado.escritorioId, modulo: 'PESSOAS', ativo: true },
        { escritorioId: criado.escritorioId, modulo: 'ADMISSAO', ativo: true },
      ],
    });
    expect(tx.auditoria.create).toHaveBeenCalledTimes(1);
    expect(tx.auditoria.create).toHaveBeenCalledWith({
      data: {
        escritorioId: criado.escritorioId,
        usuarioId: null,
        acao: 'CRIOU',
        alvo: `Escritorio:${criado.escritorioId}`,
      },
    });
  });

  it('ajusta o contexto do banco com o id do novo escritorio, dentro da transacao', async () => {
    const { prisma, tx } = prismaFalso();
    const criado = await criarEscritorio(entrada, prisma);
    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    expect(tx.$queryRaw.mock.calls[0][1]).toBe(criado.escritorioId);
  });

  it('e-mail repetido: erro sem o e-mail na mensagem', async () => {
    const p2002 = new Prisma.PrismaClientKnownRequestError(
      'Unique constraint failed on the fields: (email)',
      { code: 'P2002', clientVersion: 'test' },
    );
    const { prisma } = prismaFalso(p2002);
    const erro = await criarEscritorio(entrada, prisma).catch(
      (e: unknown) => e,
    );
    expect(descreverErro(erro)).toBe('e-mail ja cadastrado: nada foi criado');
    expect(descreverErro(erro)).not.toContain('ana@escritorio.com');
  });

  it('e-mail invalido ou nome vazio: erro de uso sem o valor digitado', async () => {
    const { prisma, transacao } = prismaFalso();
    const email = await criarEscritorio(
      { ...entrada, email: 'sem-arroba-secreto' },
      prisma,
    ).catch((e: unknown) => e);
    expect(descreverErro(email)).toBe('e-mail invalido');
    const nome = await criarEscritorio(
      { ...entrada, nome: '   ' },
      prisma,
    ).catch((e: unknown) => e);
    expect(nome).toBeInstanceOf(ErroDeUso);
    expect(transacao).not.toHaveBeenCalled();
  });

  it('erro desconhecido vira mensagem generica, sem e-mail, senha nem texto bruto', () => {
    const bruto = new Error(`falha em ana@escritorio.com com ${SENHA}`);
    const texto = descreverErro(bruto);
    expect(texto).toBe('erro inesperado: confira com SELECT antes de repetir');
    const validacao = new Prisma.PrismaClientValidationError(
      `email: "ana@escritorio.com" senhaHash: "${SENHA}"`,
      { clientVersion: 'test' },
    );
    expect(descreverErro(validacao)).toBe(texto);
  });

  it('saida traz so os ids, nunca a senha', () => {
    const saida = formatarSaida({ escritorioId: 'e1', usuarioId: 'u1' });
    expect(saida).toBe('escritorioId=e1 usuarioId=u1');
    expect(saida).not.toContain(SENHA);
  });

  it('usa o custo de hash do login', () => {
    expect(CUSTO_BCRYPT).toBe(12);
  });
});
