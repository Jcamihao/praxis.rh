import { readFileSync } from 'node:fs';
import { Prisma, PrismaClient } from '@prisma/client';
import { diaCivil } from '../comum/datas';
import {
  type DecisaoCarga,
  ErroCargaTabela,
  paraRegistro,
  planejarCarga,
  type RegistroTabela,
  type TabelaCarga,
  validarTabelaCarga,
} from '../folha/regras/tabelas-carga';
import { descreverErro, ErroDeUso } from './criar-escritorio';

// Carga de UMA tabela legal (um tipo, uma vigencia). Papel dono; nunca UPDATE nem DELETE.
export const USO =
  'uso: npm run tabelas:carregar -- --arquivo <caminho.json> [--dry-run]';

export type OpcoesCarga = { arquivo: string; dryRun: boolean };

export type PortaTabelasLegais = {
  listarDoTipo(tipo: string): Promise<RegistroTabela[]>;
  inserir(registro: RegistroTabela): Promise<void>;
};

export type ResultadoCarga = {
  registro: RegistroTabela;
  decisao: DecisaoCarga;
  gravada: boolean;
};

export function lerOpcoesCarga(argv: string[]): OpcoesCarga {
  const dryRun = argv.includes('--dry-run');
  const resto = argv.filter((item) => item !== '--dry-run');
  const [flag, valor] = resto;
  if (
    resto.length !== 2 ||
    flag !== '--arquivo' ||
    !valor ||
    valor.startsWith('--')
  ) {
    throw new ErroDeUso(USO);
  }
  return { arquivo: valor, dryRun };
}

// Valida pelo planejamento e grava so se for GRAVAR e nao for dry-run. Uma transacao no chamador.
export async function carregarTabela(
  porta: PortaTabelasLegais,
  tabela: TabelaCarga,
  dryRun: boolean,
): Promise<ResultadoCarga> {
  const registro = paraRegistro(tabela);
  const existentes = await porta.listarDoTipo(registro.tipo);
  const decisao = planejarCarga(registro, existentes);
  const gravada = decisao === 'GRAVAR' && !dryRun;
  if (gravada) await porta.inserir(registro);
  return { registro, decisao, gravada };
}

// So contagens e nomes: nunca fonte, parametros nem valores de faixa.
export function formatarResultado(
  resultado: ResultadoCarga,
  dryRun: boolean,
): string {
  const { registro, decisao } = resultado;
  const situacao =
    decisao === 'JA_CARREGADA'
      ? 'ja carregada'
      : dryRun
        ? 'gravaria (dry-run, nada gravado)'
        : 'gravada';
  return `tipo=${registro.tipo} de=${registro.de} ate=${registro.ate ?? 'aberta'} faixas=${registro.faixas.length} resultado=${situacao}`;
}

export async function executarCarga(
  opcoes: OpcoesCarga,
  env: NodeJS.ProcessEnv,
  lerArquivo: (caminho: string) => string = (caminho) =>
    readFileSync(caminho, 'utf8'),
): Promise<ResultadoCarga> {
  const url = env.DATABASE_URL_OWNER;
  if (!url) {
    throw new ErroDeUso('DATABASE_URL_OWNER ausente (papel praxis_rh_owner)');
  }
  const tabela = validarTabelaCarga(
    lerJson(lerArquivoOuErro(lerArquivo, opcoes.arquivo)),
  );
  const prisma = new PrismaClient({ datasources: { db: { url } } });
  try {
    return await prisma.$transaction((tx) =>
      carregarTabela(portaPrisma(tx), tabela, opcoes.dryRun),
    );
  } finally {
    await prisma.$disconnect();
  }
}

function lerArquivoOuErro(
  lerArquivo: (caminho: string) => string,
  caminho: string,
): string {
  try {
    return lerArquivo(caminho);
  } catch {
    throw new ErroDeUso('arquivo nao encontrado ou ilegivel');
  }
}

function lerJson(texto: string): unknown {
  try {
    return JSON.parse(texto);
  } catch {
    throw new ErroCargaTabela('JSON invalido');
  }
}

function portaPrisma(tx: Prisma.TransactionClient): PortaTabelasLegais {
  return {
    async listarDoTipo(tipo) {
      const linhas = await tx.tabelaLegal.findMany({
        where: { escritorioId: null, tipo },
        include: { faixas: { orderBy: { ordem: 'asc' } } },
      });
      return linhas.map((linha) => ({
        id: linha.id,
        tipo: linha.tipo,
        de: diaCivil(linha.de),
        ate: linha.ate === null ? null : diaCivil(linha.ate),
        parametros: (linha.parametros ?? {}) as Record<string, unknown>,
        faixas: linha.faixas.map((f) => ({
          ordem: f.ordem,
          ateCentavos: f.ateCentavos,
          aliquotaBps: f.aliquotaBps,
          deducaoCentavos: f.deducaoCentavos,
        })),
      }));
    },
    async inserir(registro) {
      await tx.tabelaLegal.create({
        data: {
          id: registro.id,
          tipo: registro.tipo,
          de: dataDoBanco(registro.de),
          ate: registro.ate === null ? null : dataDoBanco(registro.ate),
          parametros: registro.parametros as Prisma.InputJsonObject,
          faixas: {
            create: registro.faixas.map((f) => ({
              id: `${registro.id}-${f.ordem}`,
              ...f,
            })),
          },
        },
      });
    },
  };
}

const dataDoBanco = (dia: string): Date => new Date(`${dia}T00:00:00.000Z`);

function descreverFalha(erro: unknown): string {
  return erro instanceof ErroCargaTabela ? erro.message : descreverErro(erro);
}

if (require.main === module) {
  const opcoes = (() => {
    try {
      return lerOpcoesCarga(process.argv.slice(2));
    } catch (erro) {
      console.error(descreverFalha(erro));
      process.exitCode = 2;
      return null;
    }
  })();
  if (opcoes) {
    executarCarga(opcoes, process.env)
      .then((resultado) =>
        console.log(formatarResultado(resultado, opcoes.dryRun)),
      )
      .catch((erro: unknown) => {
        console.error(descreverFalha(erro));
        process.exitCode = erro instanceof ErroDeUso ? 2 : 1;
      });
  }
}
