import { Prisma, PrismaClient } from '@prisma/client';
import { AuditoriaService } from '../auditoria/auditoria.service';
import {
  EXTRAS,
  type Extra,
  MODULOS,
  MODULOS_NA_CRIACAO,
  type Modulo,
  ModulosService,
  travarEscritorio,
} from '../modulos/modulos.service';
import { descreverErro, ErroDeUso } from './criar-escritorio';

export type Acao = 'ligar' | 'desligar';
export type Pedido = { escritorioId: string; acao: Acao; modulo: Modulo };

const USO =
  'uso: npm run escritorio:modulo -- --escritorio "<uuid>" (--ligar <MODULO> | --desligar <MODULO>)';
const MODULO_INVALIDO = `modulo invalido: use um de ${MODULOS.join(', ')}`;
const FLAGS = {
  '--escritorio': 'escritorio',
  '--ligar': 'ligar',
  '--desligar': 'desligar',
} as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const isModulo = (valor: string): valor is Modulo =>
  (MODULOS as readonly string[]).includes(valor);
const isExtra = (modulo: Modulo): modulo is Extra =>
  (EXTRAS as readonly string[]).includes(modulo);

// Argumentos: --escritorio <uuid> e exatamente um de --ligar / --desligar. Nunca ecoa o valor digitado.
export function lerArgumentos(argv: string[]): Pedido {
  const valores = new Map<string, string>();
  for (let i = 0; i < argv.length; i += 2) {
    const campo = FLAGS[argv[i] as keyof typeof FLAGS];
    const valor = argv[i + 1];
    if (!campo || valor === undefined || valor.startsWith('--')) {
      throw new ErroDeUso(USO);
    }
    if (valores.has(campo)) throw new ErroDeUso(USO);
    valores.set(campo, valor);
  }
  const escritorioId = valores.get('escritorio');
  const ligar = valores.get('ligar');
  const desligar = valores.get('desligar');
  if (!escritorioId || (ligar === undefined) === (desligar === undefined)) {
    throw new ErroDeUso(USO);
  }
  if (!UUID.test(escritorioId)) {
    throw new ErroDeUso('escritorio invalido: use o uuid do escritorio');
  }
  const acao: Acao = ligar === undefined ? 'desligar' : 'ligar';
  const modulo = ligar ?? desligar ?? '';
  if (!isModulo(modulo)) throw new ErroDeUso(MODULO_INVALIDO);
  return { escritorioId, acao, modulo };
}

// Regras do comando, sobre os modulos ligados hoje. Devolve a recusa (mensagem) ou null.
export function recusaDaMudanca(
  ativos: readonly Modulo[],
  pedido: Pick<Pedido, 'acao' | 'modulo'>,
): string | null {
  const starterCompleto = MODULOS_NA_CRIACAO.every((m) => ativos.includes(m));
  if (pedido.acao === 'ligar' && isExtra(pedido.modulo) && !starterCompleto) {
    return 'extra exige o Starter Pack ligado';
  }
  const extraLigado = EXTRAS.some((e) => ativos.includes(e));
  if (
    pedido.acao === 'desligar' &&
    MODULOS_NA_CRIACAO.includes(pedido.modulo) &&
    extraLigado
  ) {
    return 'desligue os extras antes';
  }
  return null;
}

export const formatarSaida = (ativos: readonly Modulo[]): string =>
  `modulos=${ativos.join(',')}`;

const auditoria = new AuditoriaService();
const modulos = new ModulosService(auditoria);

// Escritorio existente, sob o proprio contexto de RLS. Ausente = erro sem listar nada.
async function mudarModulo(
  tx: Prisma.TransactionClient,
  pedido: Pedido,
): Promise<Modulo[]> {
  await tx.$queryRaw`SELECT set_config('app.current_escritorio_id', ${pedido.escritorioId}, true)`;
  // Trava ANTES de ler os ativos: a checagem das regras e a gravacao ficam na mesma secao serial.
  await travarEscritorio(tx, pedido.escritorioId);
  const escritorio = await tx.escritorio.findUnique({
    where: { id: pedido.escritorioId },
    select: { id: true },
  });
  if (!escritorio) throw new ErroDeUso('escritorio nao encontrado');
  const ativos = await modulos.ativos(tx, pedido.escritorioId);
  const recusa = recusaDaMudanca(ativos, pedido);
  if (recusa) throw new ErroDeUso(recusa);
  const ator = { escritorioId: pedido.escritorioId, usuarioId: null };
  if (pedido.acao === 'ligar') {
    await modulos.ligar(tx, ator, pedido.modulo);
  } else {
    await modulos.desligar(tx, ator, pedido.modulo);
  }
  return modulos.ativos(tx, pedido.escritorioId);
}

// Le os argumentos e DATABASE_URL_OWNER, muda o modulo numa transacao e devolve os ativos.
export async function executar(
  argv: string[],
  env: NodeJS.ProcessEnv,
): Promise<Modulo[]> {
  const pedido = lerArgumentos(argv);
  const url = env.DATABASE_URL_OWNER;
  if (!url) {
    throw new ErroDeUso('DATABASE_URL_OWNER ausente (papel praxis_rh_owner)');
  }
  const prisma = new PrismaClient({ datasources: { db: { url } } });
  try {
    return await prisma.$transaction((tx) => mudarModulo(tx, pedido));
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  executar(process.argv.slice(2), process.env)
    .then((ativos) => console.log(formatarSaida(ativos)))
    .catch((erro: unknown) => {
      console.error(descreverErro(erro));
      process.exitCode = 1;
    });
}
