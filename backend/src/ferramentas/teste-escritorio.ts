import { PrismaClient, Prisma } from '@prisma/client';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { calcularTesteAte } from '../teste/teste-encerrado';
import { lerDiasDoTeste } from './dias-do-teste';
import { descreverErro, ErroDeUso } from './criar-escritorio';

// dias = null quer dizer --limpar (conta assinou: sem teste).
export type Pedido = { escritorioId: string; dias: number | null };

const USO =
  'uso: npm run escritorio:teste -- --escritorio "<uuid>" (--dias N | --limpar)';
const FLAGS = { '--escritorio': 'escritorio', '--dias': 'dias' } as const;
const FLAG_LIMPAR = '--limpar';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const auditoria = new AuditoriaService();

// Exatamente um de --dias N ou --limpar, com --escritorio. Nunca ecoa o valor digitado.
export function lerArgumentos(argv: string[]): Pedido {
  const limpar = argv.includes(FLAG_LIMPAR);
  const resto = argv.filter((a) => a !== FLAG_LIMPAR);
  const valores = new Map<string, string>();
  for (let i = 0; i < resto.length; i += 2) {
    const campo = FLAGS[resto[i] as keyof typeof FLAGS];
    const valor = resto[i + 1];
    if (!campo || valor === undefined || valor.startsWith('--')) {
      throw new ErroDeUso(USO);
    }
    valores.set(campo, valor);
  }
  const escritorioId = valores.get('escritorio');
  const diasTexto = valores.get('dias');
  const temDias = diasTexto !== undefined;
  if (!escritorioId || temDias === limpar) throw new ErroDeUso(USO);
  if (!UUID.test(escritorioId)) {
    throw new ErroDeUso('escritorio invalido: use o uuid do escritorio');
  }
  return {
    escritorioId,
    dias: temDias ? lerDiasDoTeste(diasTexto) : null,
  };
}

// Escritorio existente, sob o proprio contexto de RLS. Ausente = erro sem listar nada.
async function definirTeste(
  tx: Prisma.TransactionClient,
  pedido: Pedido,
  agora: Date,
): Promise<Date | null> {
  const { escritorioId, dias } = pedido;
  await tx.$queryRaw`SELECT set_config('app.current_escritorio_id', ${escritorioId}, true)`;
  const existe = await tx.escritorio.findUnique({
    where: { id: escritorioId },
    select: { id: true },
  });
  if (!existe) throw new ErroDeUso('escritorio nao encontrado');
  const testeAte = dias === null ? null : calcularTesteAte(agora, dias);
  // Mudou o teste: zera o dedupe do aviso para a nova data valer.
  await tx.escritorio.update({
    where: { id: escritorioId },
    data: { testeAte, testeAvisadoEm: null },
  });
  await auditoria.registrar(
    tx,
    { escritorioId, usuarioId: null },
    'ALTEROU',
    'Escritorio',
    escritorioId,
  );
  return testeAte;
}

// Le os argumentos e DATABASE_URL_OWNER, grava o teste numa transacao e devolve o novo testeAte (ou null).
export async function executar(
  argv: string[],
  env: NodeJS.ProcessEnv,
): Promise<Date | null> {
  const pedido = lerArgumentos(argv);
  const url = env.DATABASE_URL_OWNER;
  if (!url) {
    throw new ErroDeUso('DATABASE_URL_OWNER ausente (papel praxis_rh_owner)');
  }
  const prisma = new PrismaClient({ datasources: { db: { url } } });
  try {
    return await prisma.$transaction((tx) =>
      definirTeste(tx, pedido, new Date()),
    );
  } finally {
    await prisma.$disconnect();
  }
}

export const formatarSaida = (testeAte: Date | null): string =>
  testeAte ? `teste ate ${testeAte.toISOString()}` : 'sem teste';

if (require.main === module) {
  executar(process.argv.slice(2), process.env)
    .then((testeAte) => console.log(formatarSaida(testeAte)))
    .catch((erro: unknown) => {
      console.error(descreverErro(erro));
      process.exitCode = 1;
    });
}
