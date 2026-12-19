import { PrismaClient, type Prisma } from '@prisma/client';
import { CriptografiaService } from '../criptografia/criptografia.service';
import { cifrarEmailPessoa, ehEmailEmClaro } from '../pessoas/email-pessoa';
import { descreverErro, ErroDeUso } from './criar-escritorio';

export const LOTE = 200;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const COMO_LISTAR =
  'o papel dono nao lista escritorios (RLS). Pegue os ids como superusuario: docker exec <postgres> psql -U postgres -d praxis_rh -Atc "select id from \\"Escritorio\\""';
const USO = `uso: npm run pessoas:cifrar-email -- --escritorio "<uuid>" [--escritorio "<uuid>" ...] [--dry-run]
${COMO_LISTAR}`;

export type Resumo = {
  lidas: number;
  cifradas: number;
  jaCifradas: number;
  falhas: number;
};

export type PessoaComEmail = { id: string; email: string };

// Porta do job: so o que ele precisa do banco. O adaptador Prisma fica abaixo.
export type RepositorioEmails = {
  lerLote(cursor: string | null): Promise<PessoaComEmail[]>;
  // Compara e troca: so grava se o valor ainda for o lido. Devolve linhas afetadas (0 ou 1).
  trocarEmail(id: string, antigo: string, novo: string): Promise<number>;
};

export type Opcoes = { escritorioIds: string[]; dryRun: boolean };

export const resumoZerado = (): Resumo => ({
  lidas: 0,
  cifradas: 0,
  jaCifradas: 0,
  falhas: 0,
});

export const somarResumos = (a: Resumo, b: Resumo): Resumo => ({
  lidas: a.lidas + b.lidas,
  cifradas: a.cifradas + b.cifradas,
  jaCifradas: a.jaCifradas + b.jaCifradas,
  falhas: a.falhas + b.falhas,
});

// Cifra os e-mails em claro de um escritorio, em lotes por id. Saida so com contagens.
export async function cifrarEmailsDoEscritorio(
  repositorio: RepositorioEmails,
  cripto: CriptografiaService,
  escritorioId: string,
  dryRun: boolean,
): Promise<Resumo> {
  const resumo = resumoZerado();
  let cursor: string | null = null;
  for (;;) {
    const lote = await repositorio.lerLote(cursor);
    if (lote.length === 0) return resumo;
    for (const pessoa of lote) {
      resumo.lidas += 1;
      if (dryRun) continue;
      try {
        const novo = cifrarEmailPessoa(
          cripto,
          escritorioId,
          pessoa.id,
          pessoa.email,
        );
        const trocadas = await repositorio.trocarEmail(
          pessoa.id,
          pessoa.email,
          novo,
        );
        if (trocadas === 1) resumo.cifradas += 1;
        else resumo.jaCifradas += 1;
      } catch {
        resumo.falhas += 1;
      }
    }
    cursor = lote[lote.length - 1].id;
  }
}

export function repositorioPrisma(
  prisma: PrismaClient,
  escritorioId: string,
): RepositorioEmails {
  const sob = <T>(fn: (tx: Prisma.TransactionClient) => Promise<T>) =>
    prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.current_escritorio_id', ${escritorioId}, true)`;
      return fn(tx);
    });
  return {
    lerLote: (cursor) =>
      sob(async (tx) => {
        const linhas = await tx.pessoa.findMany({
          where: {
            escritorioId,
            email: { contains: '@' },
            ...(cursor ? { id: { gt: cursor } } : {}),
          },
          orderBy: { id: 'asc' },
          take: LOTE,
          select: { id: true, email: true },
        });
        return linhas.flatMap((l) =>
          l.email !== null && ehEmailEmClaro(l.email)
            ? [{ id: l.id, email: l.email }]
            : [],
        );
      }),
    trocarEmail: (id, antigo, novo) =>
      sob(async (tx) => {
        const { count } = await tx.pessoa.updateMany({
          where: { id, escritorioId, email: antigo },
          data: { email: novo },
        });
        return count;
      }),
  };
}

// Um ou mais --escritorio <uuid>, e --dry-run opcional. Nunca ecoa o valor digitado.
export function lerArgumentos(argv: string[]): Opcoes {
  const dryRun = argv.includes('--dry-run');
  const resto = argv.filter((a) => a !== '--dry-run');
  const escritorioIds: string[] = [];
  for (let i = 0; i < resto.length; i += 2) {
    const valor = resto[i + 1];
    if (resto[i] !== '--escritorio' || valor === undefined) {
      throw new ErroDeUso(USO);
    }
    if (!UUID.test(valor)) {
      throw new ErroDeUso('escritorio invalido: use o uuid do escritorio');
    }
    escritorioIds.push(valor);
  }
  if (escritorioIds.length === 0) throw new ErroDeUso(USO);
  return { escritorioIds, dryRun };
}

// Exige DATABASE_URL_OWNER (papel dono, como testes-vencidos). Chave mestra vem do ambiente.
export async function executar(
  env: NodeJS.ProcessEnv,
  opcoes: Opcoes,
): Promise<Resumo> {
  const url = env.DATABASE_URL_OWNER;
  if (!url) {
    throw new ErroDeUso('DATABASE_URL_OWNER ausente (papel praxis_rh_owner)');
  }
  const cripto = new CriptografiaService();
  const prisma = new PrismaClient({ datasources: { db: { url } } });
  try {
    let total = resumoZerado();
    for (const escritorioId of opcoes.escritorioIds) {
      const parcial = await cifrarEmailsDoEscritorio(
        repositorioPrisma(prisma, escritorioId),
        cripto,
        escritorioId,
        opcoes.dryRun,
      );
      total = somarResumos(total, parcial);
    }
    return total;
  } finally {
    await prisma.$disconnect();
  }
}

// Codigo de saida 1 quando alguma pessoa falhou.
export const houveFalha = (resumo: Resumo): boolean => resumo.falhas > 0;

export const formatarSaida = (resumo: Resumo, dryRun: boolean): string =>
  `${dryRun ? 'dry-run ' : ''}lidas=${resumo.lidas} cifradas=${resumo.cifradas} ja_cifradas=${resumo.jaCifradas} falhas=${resumo.falhas}`;

if (require.main === module) {
  (async () => {
    const opcoes = lerArgumentos(process.argv.slice(2));
    const resumo = await executar(process.env, opcoes);
    console.log(formatarSaida(resumo, opcoes.dryRun));
    if (houveFalha(resumo)) process.exitCode = 1;
  })().catch((erro: unknown) => {
    console.error(descreverErro(erro));
    process.exitCode = erro instanceof ErroDeUso ? 2 : 1;
  });
}
