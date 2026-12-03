import { PrismaClient } from '@prisma/client';
import { lerConfigArmazenamento } from '../armazenamento/config-armazenamento';
import { criarObjetosMinio } from '../armazenamento/objetos-minio';
import type {
  ObjetoListado,
  RepositorioObjetos,
} from '../armazenamento/repositorio-objetos';
import type { PrismaService } from '../prisma/prisma.service';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { descreverErro, ErroDeUso } from './criar-escritorio';

// Objeto mais novo que isso fica: o envio pode ainda estar entre o objeto e a linha.
export const IDADE_MINIMA_MS = 60 * 60 * 1000;

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const CHAVE_RE = new RegExp(`^(${UUID})/(${UUID})$`, 'i');

export interface DepsLimpeza {
  objetos: RepositorioObjetos;
  existeLinha: (escritorioId: string, arquivoId: string) => Promise<boolean>;
  agora: () => Date;
  idadeMinimaMs: number;
}

export interface ResultadoLimpeza {
  apagados: number;
  mantidos: number;
}

// Apaga objeto sem linha em Arquivo e mais velho que a idade minima. Chave fora do formato fica.
export async function limparOrfaos(
  deps: DepsLimpeza,
): Promise<ResultadoLimpeza> {
  const limite = deps.agora().getTime() - deps.idadeMinimaMs;
  const resultado: ResultadoLimpeza = { apagados: 0, mantidos: 0 };
  for (const objeto of await coletar(deps.objetos.listar())) {
    if (await ehOrfaoAntigo(objeto, limite, deps.existeLinha)) {
      await deps.objetos.remover(objeto.chave);
      resultado.apagados += 1;
    } else {
      resultado.mantidos += 1;
    }
  }
  return resultado;
}

async function coletar(
  itens: AsyncIterable<ObjetoListado>,
): Promise<ObjetoListado[]> {
  const lista: ObjetoListado[] = [];
  for await (const item of itens) lista.push(item);
  return lista;
}

async function ehOrfaoAntigo(
  objeto: ObjetoListado,
  limite: number,
  existeLinha: DepsLimpeza['existeLinha'],
): Promise<boolean> {
  const partes = CHAVE_RE.exec(objeto.chave);
  if (!partes) return false;
  if (objeto.modificadoEm.getTime() > limite) return false;
  return !(await existeLinha(partes[1], partes[2]));
}

// Checagem de linha como papel owner, sob o contexto do escritorio (FORCE RLS). So le.
function existeLinhaComo(
  tenant: TenantPrismaService,
): DepsLimpeza['existeLinha'] {
  return (escritorioId, arquivoId) =>
    tenant.run(escritorioId, async (tx) => {
      const linha = await tx.arquivo.findFirst({
        where: { id: arquivoId, escritorioId },
        select: { id: true },
      });
      return linha !== null;
    });
}

export async function executar(
  env: NodeJS.ProcessEnv,
): Promise<ResultadoLimpeza> {
  const config = lerConfigSeguro(env);
  if (config.modo !== 'minio') {
    throw new ErroDeUso(
      'PRAXIS_RH_ARMAZENAMENTO precisa ser minio para limpar',
    );
  }
  const url = env.DATABASE_URL_OWNER;
  if (!url) {
    throw new ErroDeUso('DATABASE_URL_OWNER ausente (papel praxis_rh_owner)');
  }
  const prisma = new PrismaClient({ datasources: { db: { url } } });
  try {
    return await limparOrfaos({
      objetos: criarObjetosMinio(config),
      existeLinha: existeLinhaComo(
        new TenantPrismaService(prisma as unknown as PrismaService),
      ),
      agora: () => new Date(),
      idadeMinimaMs: IDADE_MINIMA_MS,
    });
  } finally {
    await prisma.$disconnect();
  }
}

function lerConfigSeguro(env: NodeJS.ProcessEnv) {
  try {
    return lerConfigArmazenamento(env);
  } catch (erro) {
    throw new ErroDeUso((erro as Error).message);
  }
}

if (require.main === module) {
  executar(process.env)
    .then((r) => console.log(`apagados=${r.apagados} mantidos=${r.mantidos}`))
    .catch((erro: unknown) => {
      console.error(descreverErro(erro));
      process.exitCode = 1;
    });
}
