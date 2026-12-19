import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { CriptografiaService } from '../src/criptografia/criptografia.service';
import {
  cifrarEmailsDoEscritorio,
  executar,
  repositorioPrisma,
} from '../src/ferramentas/cifrar-email-pessoas';
import { aadDaPessoa } from '../src/pessoas/campos';
import { cifrarEmailPessoa, lerEmailPessoa } from '../src/pessoas/email-pessoa';
import { PessoasCadastroService } from '../src/pessoas/pessoas-cadastro.service';
import { PessoasService } from '../src/pessoas/pessoas.service';
import { apagarEscritorios, comoOwner } from './acesso-owner';
import { criarEscritorio, tenant } from './auth-fixtures';

// Banco real: job pessoas:cifrar-email (papel dono, RLS por escritorio) e listar alem de 500 pessoas.
const cripto = new CriptografiaService();
const pessoas = new PessoasService(tenant, new AuditoriaService(), cripto);
const cadastro = new PessoasCadastroService(
  tenant,
  new AuditoriaService(),
  pessoas,
  undefined as never,
);
const sufixo = randomUUID().slice(0, 8);
const escritorios: string[] = [];
let A: string;
let B: string;

function nomeCifrado(escritorioId: string, id: string, nome: string): string {
  return cripto.cifrar(
    escritorioId,
    nome,
    aadDaPessoa('nome', id, escritorioId),
  );
}

async function semearPessoa(
  escritorioId: string,
  nome: string,
  email: string | null,
  criadoEm = new Date(),
): Promise<string> {
  const id = randomUUID();
  await comoOwner(
    (tx) =>
      tx.pessoa.create({
        data: {
          id,
          escritorioId,
          nome: nomeCifrado(escritorioId, id, nome),
          email,
          criadoEm,
        },
      }),
    escritorioId,
  );
  return id;
}

const emailDa = (escritorioId: string, id: string) =>
  comoOwner(
    (tx) =>
      tx.pessoa.findUniqueOrThrow({ where: { id }, select: { email: true } }),
    escritorioId,
  ).then((p) => p.email);

beforeAll(async () => {
  A = await criarEscritorio(`Job A ${sufixo}`);
  B = await criarEscritorio(`Job B ${sufixo}`);
  escritorios.push(A, B);
});

afterAll(async () => {
  await apagarEscritorios(escritorios);
});

describe('job pessoas:cifrar-email (banco real)', () => {
  it('dry-run nao grava; o real cifra so o escritorio pedido e a segunda rodada nao acha nada', async () => {
    const env = { DATABASE_URL_OWNER: process.env.DATABASE_URL_OWNER };
    const legadaA1 = await semearPessoa(A, 'Ana', 'ana@legado.com');
    const legadaA2 = await semearPessoa(A, 'Bia', 'bia@legado.com');
    const jaCifrada = await semearPessoa(A, 'Cida', null);
    const cifradoAntes = cifrarEmailPessoa(
      cripto,
      A,
      jaCifrada,
      'cida@novo.com',
    );
    await comoOwner(
      (tx) =>
        tx.pessoa.update({
          where: { id: jaCifrada },
          data: { email: cifradoAntes },
        }),
      A,
    );
    const legadaB = await semearPessoa(B, 'Duda', 'duda@legado.com');

    const seco = await executar(env, { escritorioIds: [A], dryRun: true });
    expect(seco).toEqual({ lidas: 2, cifradas: 0, jaCifradas: 0, falhas: 0 });
    expect(await emailDa(A, legadaA1)).toBe('ana@legado.com');

    const real = await executar(env, { escritorioIds: [A], dryRun: false });
    expect(real).toEqual({ lidas: 2, cifradas: 2, jaCifradas: 0, falhas: 0 });
    for (const [id, esperado] of [
      [legadaA1, 'ana@legado.com'],
      [legadaA2, 'bia@legado.com'],
      [jaCifrada, 'cida@novo.com'],
    ] as const) {
      const coluna = await emailDa(A, id);
      expect(coluna).not.toContain('@');
      expect(lerEmailPessoa(cripto, A, id, coluna)).toBe(esperado);
    }
    expect(await emailDa(A, jaCifrada)).toBe(cifradoAntes);
    expect(await emailDa(B, legadaB)).toBe('duda@legado.com');

    const denovo = await executar(env, {
      escritorioIds: [A, B],
      dryRun: false,
    });
    expect(denovo).toEqual({ lidas: 1, cifradas: 1, jaCifradas: 0, falhas: 0 });
    expect(await emailDa(B, legadaB)).not.toContain('@');
  });

  it('mais de um lote (450 pessoas): dry-run e real percorrem todas, sem repetir nem parar antes', async () => {
    const D = await criarEscritorio(`Lotes ${sufixo}`);
    escritorios.push(D);
    const env = { DATABASE_URL_OWNER: process.env.DATABASE_URL_OWNER };
    const linhas = Array.from({ length: 450 }, (_, i) => {
      const id = randomUUID();
      return {
        id,
        escritorioId: D,
        nome: nomeCifrado(D, id, `Pessoa ${i}`),
        email: `lote${i}@legado.com`,
      };
    });
    await comoOwner((tx) => tx.pessoa.createMany({ data: linhas }), D);
    const saidas = ['log', 'info', 'warn', 'error'].map((c) =>
      jest.spyOn(console, c as 'log').mockImplementation(() => undefined),
    );
    try {
      expect(await executar(env, { escritorioIds: [D], dryRun: true })).toEqual(
        {
          lidas: 450,
          cifradas: 0,
          jaCifradas: 0,
          falhas: 0,
        },
      );
      expect(
        await executar(env, { escritorioIds: [D], dryRun: false }),
      ).toEqual({
        lidas: 450,
        cifradas: 450,
        jaCifradas: 0,
        falhas: 0,
      });
      expect(JSON.stringify(saidas.flatMap((s) => s.mock.calls))).not.toContain(
        '@',
      );
    } finally {
      saidas.forEach((s) => s.mockRestore());
    }
    const restantes = await comoOwner(
      (tx) =>
        tx.pessoa.count({
          where: { escritorioId: D, email: { contains: '@' } },
        }),
      D,
    );
    expect(restantes).toBe(0);
  });

  it('compara e troca: gravacao concorrente nao e sobrescrita pelo valor antigo', async () => {
    const id = await semearPessoa(A, 'Eva', 'eva@legado.com');
    const prisma = new PrismaClient({
      datasources: { db: { url: process.env.DATABASE_URL_OWNER } },
    });
    try {
      const real = repositorioPrisma(prisma, A);
      const novoConcorrente = cifrarEmailPessoa(cripto, A, id, 'eva@nova.com');
      const concorrente = {
        lerLote: (cursor: string | null) => real.lerLote(cursor),
        trocarEmail: async (pid: string, antigo: string, novo: string) => {
          await comoOwner(
            (tx) =>
              tx.pessoa.update({
                where: { id },
                data: { email: novoConcorrente },
              }),
            A,
          );
          return real.trocarEmail(pid, antigo, novo);
        },
      };
      const resumo = await cifrarEmailsDoEscritorio(
        concorrente,
        cripto,
        A,
        false,
      );
      expect(resumo).toEqual({
        lidas: 1,
        cifradas: 0,
        jaCifradas: 1,
        falhas: 0,
      });
      expect(await emailDa(A, id)).toBe(novoConcorrente);
    } finally {
      await prisma.$disconnect();
    }
  });
});

describe('PessoasCadastroService.listar alem de 500 (banco real)', () => {
  it('acha, pagina sem repetir e conta todos os casos de 1.200 pessoas', async () => {
    const C = await criarEscritorio(`Listar ${sufixo}`);
    escritorios.push(C);
    const base = Date.parse('2026-01-01T00:00:00Z');
    const linhas = Array.from({ length: 1200 }, (_, i) => {
      const id = randomUUID();
      // 120 casos espalhados (um a cada 10), os mais antigos alem da posicao 500.
      const nome =
        i % 10 === 0 ? `Alvo ${String(i).padStart(4, '0')}` : `Pessoa ${i}`;
      return {
        id,
        escritorioId: C,
        nome: nomeCifrado(C, id, nome),
        criadoEm: new Date(base + i * 1000),
      };
    });
    await comoOwner((tx) => tx.pessoa.createMany({ data: linhas }), C);

    const p1 = await cadastro.listar(C, { busca: 'alvo' });
    const p2 = await cadastro.listar(C, { busca: 'alvo', pagina: 2 });
    const p3 = await cadastro.listar(C, { busca: 'alvo', pagina: 3 });
    expect(p1.total).toBe(120);
    expect(p1.itens).toHaveLength(50);
    expect(p2.itens).toHaveLength(50);
    expect(p3.itens).toHaveLength(20);
    const ids = [...p1.itens, ...p2.itens, ...p3.itens].map((p) => p.id);
    expect(new Set(ids).size).toBe(120);
    expect(p1.itens[0].nome).toBe('Alvo 0000');
    expect(p3.itens[19].nome).toBe('Alvo 1190');
    const semBusca = await cadastro.listar(C, {});
    expect(semBusca.total).toBe(1200);
  });

  it('1.200 pessoas com o mesmo criadoEm: cada uma aparece uma vez (desempate por id)', async () => {
    const E = await criarEscritorio(`Empate lista ${sufixo}`);
    escritorios.push(E);
    const mesmoInstante = new Date('2026-02-02T00:00:00Z');
    const linhas = Array.from({ length: 1200 }, (_, i) => {
      const id = randomUUID();
      return {
        id,
        escritorioId: E,
        nome: nomeCifrado(E, id, `Pessoa ${i}`),
        criadoEm: mesmoInstante,
      };
    });
    await comoOwner((tx) => tx.pessoa.createMany({ data: linhas }), E);
    const vistos = new Set<string>();
    for (let pagina = 1; pagina <= 24; pagina++) {
      const lista = await cadastro.listar(E, { pagina });
      expect(lista.total).toBe(1200);
      lista.itens.forEach((p) => vistos.add(p.id));
    }
    expect(vistos).toEqual(new Set(linhas.map((l) => l.id)));
  });
});
