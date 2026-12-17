import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import {
  descreverErro,
  ErroDeUso,
  executar,
} from '../src/ferramentas/criar-escritorio';
import { executar as mudarModulo } from '../src/ferramentas/modulo-escritorio';
import { apagarEscritorios, comoOwner } from './acesso-owner';
import { tenant } from './auth-fixtures';

const STARTER = ['PESSOAS', 'ADMISSAO', 'FERIAS', 'PONTO'];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const sufixo = randomUUID().slice(0, 8);
const ENV = { DATABASE_URL_OWNER: process.env.DATABASE_URL_OWNER! };
const criados: string[] = [];

async function novoEscritorio(extras?: string): Promise<string> {
  const argv = [
    '--nome',
    `Starter ${randomUUID().slice(0, 8)}`,
    '--email',
    `ana-${randomUUID().slice(0, 8)}@starter.test`,
    '--nome-admin',
    'Ana Starter',
  ];
  if (extras !== undefined) argv.push('--extras', extras);
  const criado = await executar(argv, ENV);
  criados.push(criado.escritorioId);
  return criado.escritorioId;
}

async function ativosDe(escritorioId: string): Promise<string[]> {
  const linhas = await comoOwner(
    (tx) =>
      tx.moduloEscritorio.findMany({
        where: { escritorioId, ativo: true },
        select: { modulo: true },
      }),
    escritorioId,
  );
  return linhas.map((l) => l.modulo).sort();
}

// Escritorio e Usuario tem RLS (FORCE): sem contexto, count devolve 0 sempre. A policy
// login_lookup deixa o dono ler Usuario pelo e-mail, sem escritorio: leitura real de orfao.
async function usuariosComEmail(email: string): Promise<number> {
  return comoOwner(async (tx) => {
    await tx.$queryRaw`SELECT set_config('app.login_email', ${email}, true)`;
    return tx.usuario.count({ where: { email } });
  });
}

const mudar = (argv: string[]) => mudarModulo(argv, ENV);

async function recusa(promessa: Promise<unknown>): Promise<string> {
  const erro = await promessa.then(
    () => {
      throw new Error('esperava recusa');
    },
    (e: unknown) => e,
  );
  expect(erro).toBeInstanceOf(ErroDeUso);
  return descreverErro(erro);
}

afterAll(async () => {
  await apagarEscritorios(criados);
});

describe('Starter Pack na criacao (escritorio:criar)', () => {
  it('sem extras liga exatamente os quatro do Starter Pack', async () => {
    const id = await novoEscritorio();
    expect(await ativosDe(id)).toEqual([...STARTER].sort());
  });

  it('com --extras FOLHA,DP liga Starter mais os dois extras', async () => {
    const id = await novoEscritorio('FOLHA,DP');
    expect(await ativosDe(id)).toEqual([...STARTER, 'FOLHA', 'DP'].sort());
  });

  it('extra invalido nao cria escritorio nenhum', async () => {
    const email = `x-${sufixo}@starter.test`;
    const motivo = await recusa(
      executar(
        [
          '--nome',
          `Invalido ${sufixo}`,
          '--email',
          email,
          '--nome-admin',
          'X',
          '--extras',
          'PONTO',
        ],
        ENV,
      ),
    );
    expect(motivo).toBe('extra invalido: use FOLHA ou DP');
    expect(await usuariosComEmail(email)).toBe(0);
  });

  it('o leitor de orfao enxerga um usuario criado de verdade (controle)', async () => {
    const email = `ok-${sufixo}@starter.test`;
    const criado = await executar(
      ['--nome', `Ok ${sufixo}`, '--email', email, '--nome-admin', 'Ok'],
      ENV,
    );
    criados.push(criado.escritorioId);
    expect(await usuariosComEmail(email)).toBe(1);
  });
});

describe('escritorio:modulo (conta existente)', () => {
  it('ligar FOLHA em conta com Starter completo: liga e audita sem usuario', async () => {
    const id = await novoEscritorio();
    const ativos = await mudar(['--escritorio', id, '--ligar', 'FOLHA']);
    expect(ativos).toContain('FOLHA');
    const auditoria = await comoOwner(
      (tx) =>
        tx.auditoria.findFirst({
          where: { escritorioId: id, alvo: 'ModuloEscritorio:FOLHA' },
          select: { usuarioId: true, acao: true },
        }),
      id,
    );
    expect(auditoria).toEqual({ usuarioId: null, acao: 'CRIOU' });
  });

  it('ligar FOLHA com PONTO desligado: recusado', async () => {
    const id = await novoEscritorio();
    await mudar(['--escritorio', id, '--desligar', 'PONTO']);
    const motivo = await recusa(
      mudar(['--escritorio', id, '--ligar', 'FOLHA']),
    );
    expect(motivo).toBe('extra exige o Starter Pack ligado');
    expect(await ativosDe(id)).not.toContain('FOLHA');
  });

  it('desligar PONTO com DP ligado: recusado', async () => {
    const id = await novoEscritorio('DP');
    const motivo = await recusa(
      mudar(['--escritorio', id, '--desligar', 'PONTO']),
    );
    expect(motivo).toBe('desligue os extras antes');
    expect(await ativosDe(id)).toContain('PONTO');
  });

  it('escritorio inexistente: erro sem listar nada', async () => {
    const motivo = await recusa(
      mudar(['--escritorio', randomUUID(), '--ligar', 'FOLHA']),
    );
    expect(motivo).toBe('escritorio nao encontrado');
  });

  it('corrida: mudanca de outra transacao antes da trava vale (checagem sob a trava)', async () => {
    const id = await novoEscritorio();
    const owner = new PrismaClient({
      datasources: { db: { url: ENV.DATABASE_URL_OWNER } },
    });
    try {
      let liberar!: () => void;
      const solta = new Promise<void>((r) => (liberar = r));
      const segura = owner.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT set_config('app.current_escritorio_id', ${id}, true)`;
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${id}, 0))`;
        await tx.moduloEscritorio.update({
          where: { escritorioId_modulo: { escritorioId: id, modulo: 'PONTO' } },
          data: { ativo: false },
        });
        await solta;
      });
      await sleep(500);
      const ligando = mudar(['--escritorio', id, '--ligar', 'FOLHA']);
      const resultado = recusa(ligando);
      await sleep(800);
      liberar();
      await segura;
      expect(await resultado).toBe('extra exige o Starter Pack ligado');
      expect(await ativosDe(id)).not.toContain('FOLHA');
    } finally {
      await owner.$disconnect();
    }
  });

  it('ligar modulo ja ligado e idempotente', async () => {
    const id = await novoEscritorio();
    await expect(
      mudar(['--escritorio', id, '--ligar', 'PESSOAS']),
    ).resolves.toEqual(expect.arrayContaining(['PESSOAS']));
  });
});

describe('isolamento de modulos entre escritorios', () => {
  it('outra conta nao ve os modulos deste escritorio', async () => {
    const a = await novoEscritorio();
    const b = await novoEscritorio('FOLHA');
    const visto = await tenant.run(a, (tx) =>
      tx.moduloEscritorio.findMany({ where: { escritorioId: b } }),
    );
    expect(visto).toEqual([]);
    expect(await ativosDe(b)).toContain('FOLHA');
  });
});
