import { Prisma, PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';
import { CUSTO_BCRYPT } from '../auth/auth.service';
import {
  criarEscritorio,
  lerOpcoesCriar,
  criarEscritorioComConvite,
  descreverErro,
  ErroDeUso,
  executar,
  formatarSaida,
  lerArgumentos,
  lerExtras,
  modulosDaCriacao,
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

type DadosUsuario = { data: Record<string, unknown> };

function prismaFalso(falhaNoUsuario?: Error) {
  const usuarioCreate = jest.fn<Promise<unknown>, [DadosUsuario]>(() =>
    falhaNoUsuario ? Promise.reject(falhaNoUsuario) : Promise.resolve({}),
  );
  const tx = {
    $queryRaw: jest.fn<Promise<unknown[]>, unknown[]>().mockResolvedValue([]),
    escritorio: { create: jest.fn().mockResolvedValue({}) },
    usuario: {
      create: usuarioCreate,
      findFirst: jest.fn().mockResolvedValue({ id: 'u' }),
    },
    moduloEscritorio: { createMany: jest.fn().mockResolvedValue({}) },
    conviteUsuario: {
      updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      create: jest.fn().mockResolvedValue({ id: 'c1' }),
    },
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
      extras: [],
    });
  });

  it('le --extras opcional, em maiusculas, sem duplicata', () => {
    expect(
      lerArgumentos([...ARGS, '--extras', 'folha,DP,FOLHA']).extras,
    ).toEqual(['FOLHA', 'DP']);
  });

  it('--teste-dias le o numero de dias', () => {
    expect(lerArgumentos([...ARGS, '--teste-dias', '14']).testeDias).toBe(14);
  });

  it('sem --teste-dias nao ha testeDias', () => {
    expect(lerArgumentos(ARGS)).not.toHaveProperty('testeDias');
  });

  it('--teste-dias com --extras: erro de uso (teste so no Essencial)', () => {
    expect(() =>
      lerArgumentos([...ARGS, '--extras', 'FOLHA', '--teste-dias', '14']),
    ).toThrow('teste so vale para o Essencial: remova --extras');
  });

  it('--teste-dias invalido: erro de uso', () => {
    expect(() => lerArgumentos([...ARGS, '--teste-dias', '0'])).toThrow(
      'dias do teste invalido: use 1 a 365',
    );
  });

  it('--extras vazio = nenhum extra', () => {
    expect(lerArgumentos([...ARGS, '--extras', '']).extras).toEqual([]);
  });

  it('extra invalido, inclusive modulo do Starter: erro sem ecoar o valor', () => {
    const erro = (() => {
      try {
        lerArgumentos([...ARGS, '--extras', 'PONTO,segredo-x']);
      } catch (e) {
        return e;
      }
      return undefined;
    })();
    expect(erro).toBeInstanceOf(ErroDeUso);
    expect(descreverErro(erro)).toBe('extra invalido: use FOLHA ou DP');
    expect(descreverErro(erro)).not.toContain('segredo-x');
    expect(() => lerExtras('PONTO')).toThrow(ErroDeUso);
  });

  it('modulos da criacao: Starter Pack mais os extras pedidos', () => {
    expect(modulosDaCriacao([])).toEqual([
      'PESSOAS',
      'ADMISSAO',
      'FERIAS',
      'PONTO',
    ]);
    expect(modulosDaCriacao(['FOLHA', 'DP'])).toEqual([
      'PESSOAS',
      'ADMISSAO',
      'FERIAS',
      'PONTO',
      'FOLHA',
      'DP',
    ]);
  });

  it('recusa campo faltando e flag desconhecida, inclusive --senha', () => {
    expect(() => lerArgumentos(ARGS.slice(0, 4))).toThrow(ErroDeUso);
    expect(() => lerArgumentos([...ARGS, '--senha', SENHA])).toThrow(ErroDeUso);
  });
});

describe('executar', () => {
  it('sem DATABASE_URL_OWNER falha, mesmo com DATABASE_URL do app presente', async () => {
    await expect(
      executar(ARGS, { DATABASE_URL: DATABASE_URL_OWNER }),
    ).rejects.toThrow('DATABASE_URL_OWNER ausente');
  });

  it('erro de uso nao traz o valor digitado', async () => {
    const erro = await executar(
      ARGS.map((a) => (a === 'Ana@Escritorio.com ' ? 'sem-arroba-secreto' : a)),
      { DATABASE_URL_OWNER },
    ).catch((e: unknown) => e);
    expect(descreverErro(erro)).toBe('e-mail invalido');
  });
});

describe('criarEscritorio (teste e seed, com senha)', () => {
  const entrada = {
    nome: 'Escritorio Teste',
    nomeAdmin: 'Ana Teste',
    email: 'Ana@Escritorio.com ',
    senha: SENHA,
  };

  it('grava escritorio, admin ADMIN ativo com hash, dois modulos ligados e uma CRIOU sem usuario', async () => {
    const { prisma, tx } = prismaFalso();
    const criado = await criarEscritorio(entrada, prisma);
    expect(tx.escritorio.create).toHaveBeenCalledWith({
      data: {
        id: criado.escritorioId,
        nome: 'Escritorio Teste',
        testeAte: null,
      },
    });
    const usuario = tx.usuario.create.mock.calls[0][0].data;
    expect(usuario).toMatchObject({
      id: criado.usuarioId,
      escritorioId: criado.escritorioId,
      email: 'ana@escritorio.com',
      papel: 'ADMIN',
      ativo: true,
    });
    expect(usuario.senhaHash).not.toBe(SENHA);
    expect(await bcrypt.compare(SENHA, usuario.senhaHash as string)).toBe(true);
    expect(tx.moduloEscritorio.createMany).toHaveBeenCalledWith({
      data: ['PESSOAS', 'ADMISSAO', 'FERIAS', 'PONTO'].map((modulo) => ({
        escritorioId: criado.escritorioId,
        modulo,
        ativo: true,
      })),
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

  it('usa o custo de hash do login', () => {
    expect(CUSTO_BCRYPT).toBe(12);
  });
});

describe('criarEscritorioComConvite (terminal sem senha)', () => {
  const entrada = {
    nome: 'Escritorio Teste',
    nomeAdmin: 'Ana Teste',
    email: 'Ana@Escritorio.com ',
  };

  it('funciona sem senha: admin pendente (ativo=false), modulos, CRIOU e EMITIU_CONVITE', async () => {
    const { prisma, tx } = prismaFalso();
    const criado = await criarEscritorioComConvite(entrada, prisma);
    const usuario = tx.usuario.create.mock.calls[0][0].data;
    expect(usuario).toMatchObject({
      id: criado.usuarioId,
      escritorioId: criado.escritorioId,
      email: 'ana@escritorio.com',
      papel: 'ADMIN',
      ativo: false,
    });
    expect(await bcrypt.compare(SENHA, usuario.senhaHash as string)).toBe(
      false,
    );
    expect(tx.moduloEscritorio.createMany).toHaveBeenCalledTimes(1);
    const acoes = (tx.auditoria.create.mock.calls as unknown[][]).map(
      (c) => (c[0] as { data: { acao: string } }).data.acao,
    );
    expect(acoes).toEqual(['CRIOU', 'EMITIU_CONVITE']);
  });

  it('grava so o hash do convite, nunca o token cru, e devolve o token uma vez', async () => {
    const { prisma, tx } = prismaFalso();
    const criado = await criarEscritorioComConvite(entrada, prisma);
    const dados = (tx.conviteUsuario.create.mock.calls[0] as unknown[])[0] as {
      data: Record<string, unknown>;
    };
    expect(dados.data.hashToken).toMatch(/^[0-9a-f]{64}$/);
    expect(dados.data.hashToken).not.toBe(criado.token);
    expect(JSON.stringify(tx.auditoria.create.mock.calls)).not.toContain(
      criado.token,
    );
    expect(criado.expiraEm.getTime()).toBeGreaterThan(Date.now());
  });

  it('saida traz ids, link do convite e validade, sem senha', () => {
    const criado = {
      escritorioId: 'e1',
      usuarioId: 'u1',
      modulos: ['PESSOAS', 'ADMISSAO', 'FERIAS', 'PONTO'] as const,
      testeAte: null,
      token: 'tok-de-teste-com-vinte-chars',
      conviteId: 'c1',
      expiraEm: new Date('2026-12-19T12:00:00.000Z'),
    };
    const saida = formatarSaida(criado, 'https://app.exemplo.test/');
    expect(saida).toBe(
      'escritorioId=e1 usuarioId=u1\n' +
        'modulos=PESSOAS,ADMISSAO,FERIAS,PONTO\n' +
        'convite=https://app.exemplo.test/convite/tok-de-teste-com-vinte-chars\n' +
        'expira em 2026-12-19T12:00:00.000Z',
    );
    expect(saida).not.toContain(SENHA);
  });

  it('sem PRAXIS_RH_URL_APP a saida traz so o caminho do convite', () => {
    const criado = {
      escritorioId: 'e1',
      usuarioId: 'u1',
      modulos: [] as const,
      testeAte: null,
      token: 'tok',
      conviteId: 'c1',
      expiraEm: new Date('2026-12-19T12:00:00.000Z'),
    };
    expect(formatarSaida(criado)).toContain('convite=/convite/tok\n');
  });

  it('com testeDias: grava testeAte = agora + dias na mesma transacao da criacao', async () => {
    const { prisma, tx } = prismaFalso();
    const antes = Date.now();
    const criado = await criarEscritorioComConvite(
      { ...entrada, testeDias: 14 },
      prisma,
    );
    const esperado = 14 * 24 * 60 * 60 * 1000;
    expect(criado.testeAte).not.toBeNull();
    expect(criado.testeAte!.getTime()).toBeGreaterThanOrEqual(antes + esperado);
    expect(tx.escritorio.create).toHaveBeenCalledWith({
      data: {
        id: criado.escritorioId,
        nome: 'Escritorio Teste',
        testeAte: criado.testeAte,
      },
    });
  });

  it('com extras: liga Starter e extras na mesma transacao', async () => {
    const { prisma, tx } = prismaFalso();
    const criado = await criarEscritorioComConvite(
      { ...entrada, extras: ['FOLHA', 'DP'] },
      prisma,
    );
    expect(criado.modulos).toEqual([
      'PESSOAS',
      'ADMISSAO',
      'FERIAS',
      'PONTO',
      'FOLHA',
      'DP',
    ]);
    expect(tx.moduloEscritorio.createMany).toHaveBeenCalledTimes(1);
    const chamada = (
      tx.moduloEscritorio.createMany.mock.calls as unknown[][]
    )[0][0] as {
      data: { modulo: string }[];
    };
    expect(chamada.data.map((d) => d.modulo)).toEqual(criado.modulos);
  });

  it('e-mail invalido: erro de uso sem o valor digitado e sem abrir transacao', async () => {
    const { prisma, transacao } = prismaFalso();
    const erro = await criarEscritorioComConvite(
      { ...entrada, email: 'sem-arroba-secreto' },
      prisma,
    ).catch((e: unknown) => e);
    expect(descreverErro(erro)).toBe('e-mail invalido');
    expect(transacao).not.toHaveBeenCalled();
  });
});

describe('--enviar no escritorio:criar', () => {
  it('lerOpcoesCriar tira --enviar antes dos pares campo/valor', () => {
    const { entrada, enviar } = lerOpcoesCriar([...ARGS, '--enviar']);
    expect(enviar).toBe(true);
    expect(entrada.nome).toBe('Escritorio Teste');
    expect(lerOpcoesCriar(ARGS).enviar).toBe(false);
  });

  it('--enviar sem PRAXIS_RH_URL_APP: recusa antes de gravar, sem eco', async () => {
    const erro: unknown = await executar([...ARGS, '--enviar'], {
      DATABASE_URL_OWNER,
    }).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ErroDeUso);
    expect((erro as Error).message).toBe(
      'PRAXIS_RH_URL_APP ausente (necessaria para --enviar)',
    );
  });
});
