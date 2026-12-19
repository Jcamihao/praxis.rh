import { PrismaClient } from '@prisma/client';
import { EMAIL_FORMATO, normalizarEmail } from '../comum/validacao';
import { enviarConvite, type ResultadoEnvio } from '../convite/enviar-convite';
import { linkDoConvite } from '../convite/link-convite';
import {
  reemitirConvite,
  type ResultadoReemissao,
} from '../convite/reemitir-convite';
import type { TransporteEmail } from '../mensageria/transporte';
import {
  descreverErro,
  ErroDeUso,
  exigirUrlAppParaEnviar,
} from './criar-escritorio';
import { criarTransporteDoEnv } from './transporte-do-env';

export type Pedido = { escritorioId: string; email: string; enviar: boolean };
export type ResultadoReenvio = {
  link: string;
  expiraEm: Date;
  envio?: ResultadoEnvio;
};

const USO =
  'uso: npm run escritorio:convite -- --escritorio "<uuid>" --email "<e-mail do usuario pendente>" [--enviar]';
const FLAGS = { '--escritorio': 'escritorio', '--email': 'email' } as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FLAG_ENVIAR = '--enviar';

// Argumentos: --escritorio <uuid> e --email <e-mail>; --enviar opcional. Nunca ecoa o valor digitado.
export function lerArgumentos(argv: string[]): Pedido {
  const enviar = argv.includes(FLAG_ENVIAR);
  const resto = argv.filter((a) => a !== FLAG_ENVIAR);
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
  const email = valores.get('email');
  if (!escritorioId || !email) throw new ErroDeUso(USO);
  if (!UUID.test(escritorioId)) {
    throw new ErroDeUso('escritorio invalido: use o uuid do escritorio');
  }
  if (!EMAIL_FORMATO.test(normalizarEmail(email))) {
    throw new ErroDeUso('e-mail invalido');
  }
  return { escritorioId, email, enviar };
}

// Mesmo limite do reenvio pela API: convite novo revoga o anterior e conta no limite por hora.
async function emitirNoBanco(
  prisma: PrismaClient,
  pedido: Pedido,
): Promise<Extract<ResultadoReemissao, { tipo: 'EMITIDO' }>> {
  const email = normalizarEmail(pedido.email);
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('app.current_escritorio_id', ${pedido.escritorioId}, true)`;
    const pendente = await tx.usuario.findFirst({
      where: {
        escritorioId: pedido.escritorioId,
        email,
        ativo: false,
        desativadoEm: null,
      },
      select: { id: true },
    });
    if (!pendente) throw new ErroDeUso('convite nao encontrado');
    const resultado = await reemitirConvite(
      tx,
      {
        escritorioId: pedido.escritorioId,
        usuarioId: pendente.id,
        emitidoPor: null,
      },
      new Date(),
    );
    if (resultado.tipo === 'LIMITE') {
      throw new ErroDeUso('muitos envios; tente mais tarde');
    }
    if (resultado.tipo === 'NAO_ENCONTRADO') {
      throw new ErroDeUso('convite nao encontrado');
    }
    return resultado;
  });
}

// Le os argumentos e DATABASE_URL_OWNER, emite o convite novo e, com --enviar, manda o e-mail.
export async function executar(
  argv: string[],
  env: NodeJS.ProcessEnv,
  transporte: TransporteEmail = criarTransporteDoEnv(env),
): Promise<ResultadoReenvio> {
  const pedido = lerArgumentos(argv);
  const url = env.DATABASE_URL_OWNER;
  if (!url) {
    throw new ErroDeUso('DATABASE_URL_OWNER ausente (papel praxis_rh_owner)');
  }
  const urlApp = pedido.enviar ? exigirUrlAppParaEnviar(env) : '';
  const prisma = new PrismaClient({ datasources: { db: { url } } });
  let emitido: Extract<ResultadoReemissao, { tipo: 'EMITIDO' }>;
  try {
    emitido = await emitirNoBanco(prisma, pedido);
  } finally {
    await prisma.$disconnect();
  }
  const link = linkDoConvite(emitido.token, env.PRAXIS_RH_URL_APP ?? '');
  if (!pedido.enviar) return { link, expiraEm: emitido.expiraEm };
  const envio = await enviarConvite(transporte, {
    destinatario: emitido.usuario.email,
    nome: emitido.usuario.nome,
    token: emitido.token,
    urlApp,
  });
  return { link, expiraEm: emitido.expiraEm, envio };
}

export const formatarSaida = (resultado: ResultadoReenvio): string =>
  [
    `convite=${resultado.link}`,
    `expira em ${resultado.expiraEm.toISOString()}`,
    ...(resultado.envio ? [`email=${resultado.envio}`] : []),
  ].join('\n');

if (require.main === module) {
  executar(process.argv.slice(2), process.env)
    .then((resultado) => console.log(formatarSaida(resultado)))
    .catch((erro: unknown) => {
      console.error(descreverErro(erro));
      process.exitCode = 1;
    });
}
