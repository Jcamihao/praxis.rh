import { PrismaClient } from '@prisma/client';
import type { TransporteEmail } from '../mensageria/transporte';
import { urlBaseApp } from '../mensageria/constantes-email';
import { urlPesquisaDoEnv } from '../teste/email-teste-encerrado';
import { type ResultadoEnvio } from '../convite/enviar-convite';
import { enviarAvisoTesteEncerrado } from '../teste/enviar-teste-encerrado';
import { descreverErro, ErroDeUso } from './criar-escritorio';
import { criarTransporteDoEnv } from './transporte-do-env';

export const LIMITE_POR_EXECUCAO = 200;
export type Resumo = {
  vencidas: number;
  avisadas: number;
  falhas: number;
  semDestinatario: number;
};
type Admin = { nome: string; email: string };
type Desfecho = 'AVISADA' | 'FALHA' | 'SEM_DESTINATARIO';

// Ids das contas vencidas e ainda nao avisadas. So a policy teste_vencido_lookup abre isso (GUC do job).
async function contasVencidas(
  prisma: PrismaClient,
  agora: Date,
): Promise<string[]> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('app.job_testes_vencidos', 'on', true)`;
    const linhas = await tx.escritorio.findMany({
      where: { testeAte: { lte: agora }, testeAvisadoEm: null },
      select: { id: true },
      orderBy: { testeAte: 'asc' },
      take: LIMITE_POR_EXECUCAO,
    });
    return linhas.map((linha) => linha.id);
  });
}

// ADMIN ativos de uma conta, sob o contexto dela.
async function adminsAtivos(
  prisma: PrismaClient,
  escritorioId: string,
): Promise<Admin[]> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('app.current_escritorio_id', ${escritorioId}, true)`;
    return tx.usuario.findMany({
      where: { escritorioId, papel: 'ADMIN', ativo: true },
      select: { nome: true, email: true },
    });
  });
}

async function marcarAviso(
  prisma: PrismaClient,
  escritorioId: string,
  agora: Date,
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('app.current_escritorio_id', ${escritorioId}, true)`;
    await tx.escritorio.update({
      where: { id: escritorioId },
      data: { testeAvisadoEm: agora },
    });
  });
}

// Grava o dedupe so se algum envio deu certo. Sem destinatario ou tudo falhou: tenta de novo amanha.
async function avisarConta(
  prisma: PrismaClient,
  transporte: TransporteEmail,
  escritorioId: string,
  agora: Date,
  env: NodeJS.ProcessEnv,
): Promise<Desfecho> {
  const admins = await adminsAtivos(prisma, escritorioId);
  if (admins.length === 0) return 'SEM_DESTINATARIO';
  const resultados: ResultadoEnvio[] = [];
  for (const admin of admins) {
    resultados.push(
      await enviarAvisoTesteEncerrado(transporte, {
        destinatario: admin.email,
        nome: admin.nome,
        urlPesquisa: urlPesquisaDoEnv(env),
        urlApp: urlBaseApp(),
      }),
    );
  }
  if (!resultados.includes('ENVIADO')) return 'FALHA';
  await marcarAviso(prisma, escritorioId, agora);
  return 'AVISADA';
}

// Erro numa conta nao derruba as outras: conta como falha e segue.
async function avisarContaSegura(
  prisma: PrismaClient,
  transporte: TransporteEmail,
  escritorioId: string,
  agora: Date,
  env: NodeJS.ProcessEnv,
): Promise<Desfecho> {
  try {
    return await avisarConta(prisma, transporte, escritorioId, agora, env);
  } catch {
    return 'FALHA';
  }
}

// Exige DATABASE_URL_OWNER; avisa cada conta vencida e devolve so as contagens.
export async function executar(
  env: NodeJS.ProcessEnv,
  transporte: TransporteEmail = criarTransporteDoEnv(env),
  agora: Date = new Date(),
): Promise<Resumo> {
  const url = env.DATABASE_URL_OWNER;
  if (!url) {
    throw new ErroDeUso('DATABASE_URL_OWNER ausente (papel praxis_rh_owner)');
  }
  const prisma = new PrismaClient({ datasources: { db: { url } } });
  try {
    const ids = await contasVencidas(prisma, agora);
    const resumo: Resumo = {
      vencidas: ids.length,
      avisadas: 0,
      falhas: 0,
      semDestinatario: 0,
    };
    for (const id of ids) {
      const desfecho = await avisarContaSegura(
        prisma,
        transporte,
        id,
        agora,
        env,
      );
      if (desfecho === 'AVISADA') resumo.avisadas += 1;
      else if (desfecho === 'FALHA') resumo.falhas += 1;
      else resumo.semDestinatario += 1;
    }
    return resumo;
  } finally {
    await prisma.$disconnect();
  }
}

// Codigo de saida 1: nenhum aviso deu certo e houve falha (inclui transporte desligado).
export const todasFalharam = (resumo: Resumo): boolean =>
  resumo.falhas > 0 && resumo.avisadas === 0;

// So contagens: nunca e-mail, nome nem id.
export const formatarSaida = (resumo: Resumo): string =>
  `vencidas=${resumo.vencidas} avisadas=${resumo.avisadas} falhas=${resumo.falhas} sem destinatario=${resumo.semDestinatario}`;

if (require.main === module) {
  executar(process.env)
    .then((resumo) => {
      console.log(formatarSaida(resumo));
      if (todasFalharam(resumo)) process.exitCode = 1;
    })
    .catch((erro: unknown) => {
      console.error(descreverErro(erro));
      process.exitCode = 1;
    });
}
