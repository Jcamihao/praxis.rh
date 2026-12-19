import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { UnprocessableEntityException } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import {
  executarCarga,
  type OpcoesCarga,
  type ResultadoCarga,
} from '../src/ferramentas/carregar-tabela-legal';
import {
  executarConferencia,
  formatarCobertura,
  temAviso,
} from '../src/ferramentas/conferir-tabelas-legais';
import { ErroCargaTabela } from '../src/folha/regras/tabelas-carga';
import {
  MENSAGEM_SEM_TABELA_PARA_A_COMPETENCIA,
  TabelasFolhaService,
} from '../src/folha/tabelas-folha.service';

// Postgres descartavel. Ano de teste 2099 (e 2100 para a sucessora). Valores FICTICIOS:
// EXEMPLO FALSO, NAO USAR. Tudo que este arquivo grava e apagado no fim (papel dono).
if (!process.env.DATABASE_URL_OWNER) {
  throw new Error('DATABASE_URL_OWNER ausente: este teste usa o papel dono');
}
const FONTE = 'EXEMPLO FALSO, NAO USAR';
const INICIO_TESTE = new Date('2099-01-01T00:00:00.000Z');
const TIPOS = ['INSS', 'IRRF_MENSAL', 'MINIMO', 'SALARIO_FAMILIA'] as const;
const env = { DATABASE_URL_OWNER: process.env.DATABASE_URL_OWNER };

const owner = new PrismaClient({
  datasources: { db: { url: process.env.DATABASE_URL_OWNER } },
});
const app = new PrismaClient({
  datasources: { db: { url: process.env.DATABASE_URL } },
});
const pasta = mkdtempSync(join(tmpdir(), 'tabelas-legais-e2e-'));

function tabelaFalsa(
  tipo: (typeof TIPOS)[number],
  de: string,
  ate: string | null,
) {
  const base = { tipo, de, ate, fonte: FONTE };
  if (tipo === 'INSS') {
    return {
      ...base,
      parametros: { teto: 900000 },
      faixas: [
        { ordem: 1, ateCentavos: 100000, aliquotaBps: 100, deducaoCentavos: 0 },
        {
          ordem: 2,
          ateCentavos: null,
          aliquotaBps: 200,
          deducaoCentavos: 1000,
        },
      ],
    };
  }
  if (tipo === 'IRRF_MENSAL') {
    return {
      ...base,
      parametros: {
        deducaoPorDependente: 1000,
        descontoSimplificado: 5000,
        redutor: {
          zeraAteRendimento: 500000,
          limiteCredito: 30000,
          corteRendimento: 700000,
          constante: 90000,
          fatorPorMilhao: 130000,
        },
      },
      faixas: [
        { ordem: 1, ateCentavos: 200000, aliquotaBps: 0, deducaoCentavos: 0 },
        {
          ordem: 2,
          ateCentavos: null,
          aliquotaBps: 1500,
          deducaoCentavos: 9000,
        },
      ],
    };
  }
  if (tipo === 'MINIMO')
    return { ...base, parametros: { valor: 100000 }, faixas: [] };
  return { ...base, parametros: { teto: 200000, valor: 6000 }, faixas: [] };
}

function arquivo(nome: string, conteudo: object): string {
  const caminho = join(pasta, nome);
  writeFileSync(caminho, JSON.stringify(conteudo));
  return caminho;
}

const opcoes = (arquivoJson: string, dryRun: boolean): OpcoesCarga => ({
  arquivo: arquivoJson,
  dryRun,
});

async function contarLinhas(tipo: string): Promise<number> {
  return owner.tabelaLegal.count({
    where: { escritorioId: null, tipo, de: { gte: INICIO_TESTE } },
  });
}

async function cargaDoTipo(
  tipo: (typeof TIPOS)[number],
  de: string,
  ate: string | null,
  dryRun = false,
): Promise<ResultadoCarga> {
  const caminho = arquivo(`${tipo}-${de}.json`, tabelaFalsa(tipo, de, ate));
  return executarCarga(opcoes(caminho, dryRun), env);
}

describe('carga de tabela legal (Postgres real)', () => {
  afterAll(async () => {
    await owner.tabelaLegal.deleteMany({
      where: { escritorioId: null, de: { gte: INICIO_TESTE } },
    });
    rmSync(pasta, { recursive: true, force: true });
    await owner.$disconnect();
    await app.$disconnect();
  });

  it('dry-run valida e nao grava', async () => {
    const resultado = await cargaDoTipo(
      'INSS',
      '2099-01-01',
      '2099-12-31',
      true,
    );
    expect(resultado.decisao).toBe('GRAVAR');
    expect(resultado.gravada).toBe(false);
    expect(await contarLinhas('INSS')).toBe(0);
  });

  it('carga real grava as quatro tabelas do ano de teste', async () => {
    for (const tipo of TIPOS) {
      const resultado = await cargaDoTipo(tipo, '2099-01-01', '2099-12-31');
      expect(resultado.gravada).toBe(true);
      expect(await contarLinhas(tipo)).toBe(1);
    }
  });

  it('repetir a mesma carga: ja carregada, sem linha nova', async () => {
    const resultado = await cargaDoTipo('INSS', '2099-01-01', '2099-12-31');
    expect(resultado.decisao).toBe('JA_CARREGADA');
    expect(resultado.gravada).toBe(false);
    expect(await contarLinhas('INSS')).toBe(1);
  });

  it('o motor da Folha resolve a competencia 2099 com a tabela carregada', async () => {
    const tabelas = await app.$transaction((tx) =>
      new TabelasFolhaService().resolver(tx, { ano: 2099, mes: 6 }),
    );
    expect(tabelas.inss.teto).toBe(900000);
    expect(tabelas.inss.faixas).toHaveLength(2);
    expect(tabelas.irrf.redutor?.constante).toBe(90000);
    expect(tabelas.salarioMinimo).toBe(100000);
    expect(tabelas.salarioFamilia.valor).toBe(6000);
  });

  it('vigencia sobreposta a tabela carregada: recusada e nada gravado', async () => {
    const caminho = arquivo(
      'INSS-sobreposta.json',
      tabelaFalsa('INSS', '2099-06-01', '2099-12-31'),
    );
    await expect(executarCarga(opcoes(caminho, false), env)).rejects.toThrow(
      ErroCargaTabela,
    );
    expect(await contarLinhas('INSS')).toBe(1);
  });

  it('competencia sem tabela: 422 com a mensagem em portugues', async () => {
    const erro = await app
      .$transaction((tx) =>
        new TabelasFolhaService().resolver(tx, { ano: 2098, mes: 1 }),
      )
      .catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(UnprocessableEntityException);
    expect((erro as Error).message).toBe(
      MENSAGEM_SEM_TABELA_PARA_A_COMPETENCIA,
    );
  });

  it('conferir avisa quando a cobertura acaba em breve sem sucessora', async () => {
    const cobertura = await executarConferencia(
      env,
      90,
      new Date('2099-12-20T15:00:00.000Z'),
    );
    expect(temAviso(cobertura)).toBe(true);
    const linhas = formatarCobertura(cobertura);
    expect(linhas.find((l) => l.startsWith('INSS:'))).toContain(
      'AVISO VENCE_EM_BREVE',
    );
  });

  it('conferir passa quando ha sucessora cobrindo o dia seguinte', async () => {
    for (const tipo of TIPOS) {
      await cargaDoTipo(tipo, '2100-01-01', null);
    }
    const cobertura = await executarConferencia(
      env,
      90,
      new Date('2099-12-20T15:00:00.000Z'),
    );
    expect(temAviso(cobertura)).toBe(false);
  });
});
