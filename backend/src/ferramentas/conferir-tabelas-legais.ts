import { PrismaClient } from '@prisma/client';
import { diaCivil, hojeEmSaoPaulo } from '../comum/datas';
import {
  avaliarCobertura,
  type CoberturaTipo,
  type VigenciaCarregada,
} from '../folha/regras/cobertura-tabelas';
import { descreverErro, ErroDeUso } from './criar-escritorio';

// Avisa (saida 1) quando a cobertura de hoje acaba em ate N dias sem sucessora, ou ja acabou.
export const DIAS_PADRAO = 90;
const USO = 'uso: npm run tabelas:conferir -- [--dias N]';

export type PortaConferencia = { listar(): Promise<VigenciaCarregada[]> };

export function lerDias(argv: string[]): number {
  if (argv.length === 0) return DIAS_PADRAO;
  const [flag, valor] = argv;
  if (argv.length !== 2 || flag !== '--dias' || !/^\d+$/.test(valor)) {
    throw new ErroDeUso(USO);
  }
  return Number(valor);
}

export async function conferirTabelas(
  porta: PortaConferencia,
  dias: number,
  hoje: string,
): Promise<CoberturaTipo[]> {
  return avaliarCobertura(await porta.listar(), hoje, dias);
}

export const temAviso = (cobertura: CoberturaTipo[]): boolean =>
  cobertura.some((c) => c.avisos.length > 0);

// So tipo, datas e aviso: nunca fonte nem valores.
export function formatarCobertura(cobertura: CoberturaTipo[]): string[] {
  return cobertura.map((c) => {
    const vigencias =
      c.vigencias.length === 0
        ? 'sem vigencia'
        : c.vigencias.map((v) => `${v.de}..${v.ate ?? 'aberta'}`).join(' ');
    const situacao =
      c.avisos.length === 0 ? 'ok' : `AVISO ${c.avisos.join(',')}`;
    return `${c.tipo}: ${vigencias} ${situacao}`;
  });
}

export async function executarConferencia(
  env: NodeJS.ProcessEnv,
  dias: number,
  agora: Date = new Date(),
): Promise<CoberturaTipo[]> {
  const url = env.DATABASE_URL_OWNER;
  if (!url) {
    throw new ErroDeUso('DATABASE_URL_OWNER ausente (papel praxis_rh_owner)');
  }
  const prisma = new PrismaClient({ datasources: { db: { url } } });
  try {
    const porta: PortaConferencia = {
      listar: async () => {
        const linhas = await prisma.tabelaLegal.findMany({
          where: { escritorioId: null },
          select: { tipo: true, de: true, ate: true },
        });
        return linhas.map((l) => ({
          tipo: l.tipo,
          de: diaCivil(l.de),
          ate: l.ate === null ? null : diaCivil(l.ate),
        }));
      },
    };
    return await conferirTabelas(porta, dias, hojeEmSaoPaulo(agora));
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  (async () => {
    const dias = lerDias(process.argv.slice(2));
    const cobertura = await executarConferencia(process.env, dias);
    formatarCobertura(cobertura).forEach((linha) => console.log(linha));
    if (temAviso(cobertura)) process.exitCode = 1;
  })().catch((erro: unknown) => {
    console.error(descreverErro(erro));
    process.exitCode = erro instanceof ErroDeUso ? 2 : 1;
  });
}
