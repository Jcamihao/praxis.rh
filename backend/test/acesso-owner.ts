import { Prisma, PrismaClient } from '@prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import { TenantPrismaService } from '../src/prisma/tenant-prisma.service';

// So para teste. O praxis_rh_app nao tem DELETE em Escritorio nem em Usuario; a limpeza
// vai como praxis_rh_owner (dono das tabelas). O dono tambem passa pelo FORCE RLS: a limpeza
// roda com o contexto do escritorio (a policy tenant_isolation cobre DELETE para o dono).
export async function comoOwner<T>(
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
  escritorioId?: string,
): Promise<T> {
  if (!process.env.DATABASE_URL_OWNER) {
    throw new Error(
      'DATABASE_URL_OWNER ausente: este teste usa o papel praxis_rh_owner (ver backend/.env.example)',
    );
  }
  const owner = new PrismaClient({
    datasources: { db: { url: process.env.DATABASE_URL_OWNER } },
  });
  try {
    if (escritorioId === undefined) return await owner.$transaction(fn);
    return await new TenantPrismaService(owner as unknown as PrismaService).run(
      escritorioId,
      fn,
    );
  } finally {
    await owner.$disconnect();
  }
}

// Limpeza das suites: Usuario antes de Escritorio (FK RESTRICT). Cada escritorio sob o proprio
// contexto, para a policy de dono deixar apagar so as linhas dele.
export async function apagarEscritorios(ids: string[]): Promise<void> {
  for (const id of ids) {
    await comoOwner(async (tx) => {
      await tx.usuario.deleteMany({ where: { escritorioId: id } });
      await tx.escritorio.deleteMany({ where: { id } });
    }, id);
  }
}
