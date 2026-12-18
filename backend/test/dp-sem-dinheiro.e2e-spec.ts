import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { prisma } from './auth-fixtures';

// Guarda da regra "a folha calcula, o contador paga" aplicada ao DP (plano fase 1,
// task 8). O DP nao calcula nada que envolva dinheiro: nao existe verba, salario,
// valor, pagamento ou meio de pagamento em nenhum caminho do modulo — rotas, fontes
// e tabelas. Quem precisa do dinheiro (INSS do INSS, FGTS do afastamento, salario
// durante a ausencia) resolve em outro sistema, a partir dos espelhos que a folha
// ja produz (Ausencias/Cindimentos).

const PROIBIDAS = [
  'pagamento',
  'pagar',
  'pago',
  'pix',
  'boleto',
  'transfer',
  'dinheiro',
  'extrato',
  'verba',
  'salario',
  'valor',
  'importancia',
  'desconto',
  'receita',
  'fgts',
  'inss',
];

const TABELAS_DP = [
  'Afastamento',
  'AfastamentoProrrogacao',
  'Aso',
  'Cat',
  'Checklist',
  'ChecklistParametro',
  'ChecklistPasso',
  'PeriodicidadeOverride',
  'PgrResumo',
  'TabelaPeriodicidade',
  'TabelaPrazoAfastamento',
];

// Excecao do bloco H (desligamento assistido, spec 2026-12-17; aguarda a confirmacao do dono): o DP registra so a DATA em que o
// pagamento das verbas foi feito (pagoEm), nunca valor, verba ou meio de pagamento. Vale so para
// as palavras abaixo, so nestes arquivos e nesta rota; as demais palavras seguem proibidas.
const PALAVRAS_DE_DATA_DO_PAGAMENTO = ['pagamento', 'pago'];
const ARQUIVOS_DE_DATA_DO_PAGAMENTO = new Set([
  'desligamentos.controller.ts',
  'desligamentos.service.ts',
  'dto-desligamento.ts',
]);
const ROTA_DE_DATA_DO_PAGAMENTO = '/dp/desligamentos/:vinculoId/pagamento';

type RotaDp = { metodo: string; caminho: string };

const NOMES_METODO = new Map<number, string>(
  Object.entries(RequestMethod).flatMap(([chave, valor]) =>
    typeof valor === 'number' ? [[valor, chave] as [number, string]] : [],
  ),
);

function rotasDeModuloDp(): RotaDp[] {
  const pasta = join(__dirname, '..', 'src', 'dp');
  const arquivos = readdirSync(pasta).filter(
    (f) => f.endsWith('.controller.ts') && !f.includes('.spec.'),
  );
  expect(arquivos.length).toBeGreaterThanOrEqual(1);
  const rotas: RotaDp[] = [];
  for (const arquivo of arquivos) {
    const modulo = jest.requireActual<Record<string, unknown>>(
      join(pasta, arquivo.replace(/\.ts$/, '')),
    );
    for (const exportado of Object.values(modulo)) {
      const prefixo =
        typeof exportado === 'function'
          ? (Reflect.getMetadata(PATH_METADATA, exportado) as
              string | undefined)
          : undefined;
      if (!prefixo) continue;
      const proto = (exportado as { prototype: object }).prototype;
      for (const nome of Object.getOwnPropertyNames(proto)) {
        if (nome === 'constructor') continue;
        const caminho = Reflect.getMetadata(
          PATH_METADATA,
          proto[nome as keyof typeof proto],
        ) as string | string[] | undefined;
        const metodo = Reflect.getMetadata(
          METHOD_METADATA,
          proto[nome as keyof typeof proto],
        ) as number | undefined;
        if (caminho === undefined || metodo === undefined) continue;
        const partes = Array.isArray(caminho) ? caminho : [caminho];
        for (const parte of partes) {
          rotas.push({
            metodo: NOMES_METODO.get(metodo) ?? `#${metodo}`,
            caminho: `/${prefixo}/${parte}`.replace(/\/+/g, '/'),
          });
        }
      }
    }
  }
  return rotas;
}

afterAll(async () => {
  await prisma.$disconnect();
});

describe('nenhum caminho do dp leva a dinheiro', () => {
  it('nenhum fonte de src/dp cita pagamento, verba ou medio de pagamento', () => {
    const pasta = join(__dirname, '..', 'src', 'dp');
    const arquivos = readdirSync(pasta).filter((f) => f.endsWith('.ts'));
    expect(arquivos.length).toBeGreaterThanOrEqual(6);
    const MEIOS = /\bpix\b|codigo de barras|código de barras|digicode|qr code/i;
    for (const arquivo of arquivos) {
      const fonte = readFileSync(join(pasta, arquivo), 'utf8');
      const liberadas = ARQUIVOS_DE_DATA_DO_PAGAMENTO.has(arquivo)
        ? PALAVRAS_DE_DATA_DO_PAGAMENTO
        : [];
      const sujas = PROIBIDAS.filter(
        (palavra) =>
          !liberadas.includes(palavra) &&
          new RegExp(`\\b${palavra}`, 'i').test(fonte),
      );
      expect({ arquivo, sujas, meio: MEIOS.test(fonte) }).toEqual({
        arquivo,
        sujas: [],
        meio: false,
      });
    }
  });

  it('as rotas do dp nao citam dinheiro e nao ha DELETE nem ligar/desligar', () => {
    const rotas = rotasDeModuloDp();
    expect(rotas.length).toBeGreaterThanOrEqual(4);
    for (const rota of rotas) {
      const segmentos = rota.caminho
        .split(/[^a-zA-Z0-9]+/)
        .map((s) => s.toLowerCase());
      const liberadas =
        rota.caminho === ROTA_DE_DATA_DO_PAGAMENTO
          ? PALAVRAS_DE_DATA_DO_PAGAMENTO
          : [];
      const suja = segmentos.filter((s) =>
        PROIBIDAS.some(
          (palavra) => !liberadas.includes(palavra) && s.includes(palavra),
        ),
      );
      expect({ rota: rota.caminho, suja }).toEqual({
        rota: rota.caminho,
        suja: [],
      });
      expect({
        rota: rota.caminho,
        delete: rota.metodo === 'DELETE',
      }).toEqual({ rota: rota.caminho, delete: false });
      expect({
        rota: rota.caminho,
        ligar: /(ligar|desligar)/.test(rota.caminho),
      }).toEqual({ rota: rota.caminho, ligar: false });
    }
  });

  it('nenhum DTO do dp tem campo que se chame como conteudo clinico', () => {
    // a barreira de campos esta nos DTOs: o sistema nao tem onde guardar cid/diagnostico/laudo.
    // a regra clinica vive na guarda de texto livre (regras/conteudo-clinico).
    const pasta = join(__dirname, '..', 'src', 'dp');
    const arquivos = readdirSync(pasta).filter(
      (f) => f.startsWith('dto-') && !f.includes('.spec.'),
    );
    expect(arquivos.length).toBeGreaterThanOrEqual(2);
    for (const arquivo of arquivos) {
      const fonte = readFileSync(join(pasta, arquivo), 'utf8');
      const chavesProibidas = [
        /\bcid\w*\b/i,
        /\bdiagnostico\w*\b/i,
        /\blaudo\w*\b/i,
      ].filter((re) => re.test(fonte));
      expect({ arquivo, chavesProibidas: chavesProibidas.length }).toEqual({
        arquivo,
        chavesProibidas: 0,
      });
    }
  });

  it('nenhum controller do dp fala em ligar rotacao nem usa ModulosService', () => {
    const pasta = join(__dirname, '..', 'src', 'dp');
    const arquivos = readdirSync(pasta).filter(
      (f) => f.endsWith('.controller.ts') && !f.includes('.spec.'),
    );
    for (const arquivo of arquivos) {
      const fonte = readFileSync(join(pasta, arquivo), 'utf8');
      expect({
        arquivo,
        rotaDeLigar:
          /@(Get|Post|Put|Patch|Delete|All)\(\s*['"`][^'"`]*(ligar|desligar)/.test(
            fonte,
          ) || /\bModulosService\b/.test(fonte),
      }).toEqual({ arquivo, rotaDeLigar: false });
    }
  });
});

describe('o banco do dp nao tem espaco para dinheiro', () => {
  it('as tabelas do dp sao exatamente as 11 conhecidas (tabela nova = auditar aqui)', async () => {
    const tabela = await prisma.$queryRaw<{ nome: string }[]>`
      SELECT relname AS nome FROM pg_class
      WHERE relkind = 'r' AND relnamespace = 'public'::regnamespace
        AND (
          relname ~* '(afastamento)'
          OR relname ~* '^Checklist'
          OR relname IN ('Aso', 'Cat', 'PeriodicidadeOverride', 'PgrResumo', 'TabelaPeriodicidade')
        )`;
    expect(tabela.map((t) => t.nome).sort()).toEqual(TABELAS_DP);
  });

  it('nenhuma coluna das tabelas do dp se chama como campo de dinheiro', async () => {
    for (const tabela of TABELAS_DP) {
      const colunas = await prisma.$queryRaw<{ coluna: string }[]>`
        SELECT column_name AS coluna FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = ${tabela}`;
      // tabela encontrada de verdade: ate a tabela-semente global tem 3 colunas
      expect(colunas.length).toBeGreaterThan(2);
      const sujas = colunas
        .map((c) => c.coluna)
        .filter((c) =>
          PROIBIDAS.some((palavra) => c.toLowerCase().includes(palavra)),
        );
      expect({ tabela, sujas }).toEqual({ tabela, sujas: [] });
    }
  });

  it('nada no dp guarda numero que nao seja dia: as unicas colunas numericas sao contagem de dias de prazo', async () => {
    const PERMITIDAS = ['dias', 'diasprazo', 'mesesvalidade', 'version'];
    for (const tabela of TABELAS_DP) {
      const numericas = await prisma.$queryRaw<
        { coluna: string; tipo: string }[]
      >`
        SELECT column_name AS coluna, data_type AS tipo
        FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = ${tabela}
          AND data_type IN ('numeric','integer','bigint','double precision','real','money')`;
      const sujas = numericas.filter(
        (n) => !PERMITIDAS.includes(n.coluna.toLowerCase()),
      );
      expect({ tabela, sujas }).toEqual({ tabela, sujas: [] });
    }
  });
});
