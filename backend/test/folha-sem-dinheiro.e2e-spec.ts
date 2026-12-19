import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { MODULOS } from '../src/modulos/modulos.service';
import { prisma } from './auth-fixtures';

// Guarda da regra "a folha calcula, o contador paga" (task 15 do plano). Percorre os
// caminhos de codigo da folha — rotas dos controllers, estados da competencia, colunas
// das tabelas e o catalogo de modulos — e prova que nenhum deles admite dinheiro:
// nenhuma rota de pagamento, nenhum estado PAGA, nenhuma coluna de pagamento, nenhum
// modulo DINHEIRO, e nenhum controller expoe ligar/desligar rotacao (abrir modulo so
// pelo ModulosService, chamado pelo admin — e por nada via HTTP).
const PROIBIDAS = [
  'pagamento',
  'pagar',
  'pago',
  'pix',
  'boleto',
  'transfer',
  'dinheiro',
  'extrato',
];

// Unica "excecao" da regra sem dinheiro: o identificador da chave de destino (campo chavePix, tipo
// ChavePixDto). A regex \bpix\b nao casa com ele (camelCase, sem fronteira de palavra), entao nao ha
// afrouxamento: a palavra pix solta, em rota, coluna, estado ou modulo, continua barrada.
const MEIOS = /\bpix\b|codigo de barras|código de barras|digicode|qr code/i;

function citaMeioDePagamento(fonte: string): boolean {
  return MEIOS.test(fonte);
}

const TABELAS_FOLHA = [
  'AdiantamentoFolha',
  'CompetenciaFolha',
  'ConsolidacaoVinculo',
  'ConvencaoFolha',
  'DependenteFolha',
  'DescontoFolha',
  'EventoDecimoTerceiro',
  'FolhaCandidato',
  'FolhaLinha',
  'FolhaVerba',
  'MestreFolha',
  'RescisaoCalculo',
  'SalarioVigencia',
];

type RotaFolha = { metodo: string; caminho: string };

const NOMES_METODO = new Map<number, string>(
  Object.entries(RequestMethod).flatMap(([chave, valor]) =>
    typeof valor === 'number' ? [[valor, chave] as [number, string]] : [],
  ),
);

function rotasDeModuloFolha(): RotaFolha[] {
  const pasta = join(__dirname, '..', 'src', 'folha');
  const arquivos = readdirSync(pasta).filter(
    (f) => f.endsWith('.controller.ts') && !f.includes('.spec.'),
  );
  expect(arquivos.length).toBeGreaterThanOrEqual(8);
  const rotas: RotaFolha[] = [];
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

describe('nenhum caminho da folha leva a dinheiro', () => {
  it('nenhum fonte de src/folha cita meio de pagamento', () => {
    const pasta = join(__dirname, '..', 'src', 'folha');
    const arquivos = readdirSync(pasta).filter(
      (f) => f.endsWith('.ts') && !f.includes('.spec.'),
    );
    expect(arquivos.length).toBeGreaterThanOrEqual(25);
    for (const arquivo of arquivos) {
      const fonte = readFileSync(join(pasta, arquivo), 'utf8');
      expect({ arquivo, meio: citaMeioDePagamento(fonte) }).toEqual({
        arquivo,
        meio: false,
      });
    }
  });

  it('a excecao da chave de destino e estreita: so o identificador chavePix passa', () => {
    expect(citaMeioDePagamento('chavePix: ChavePixDto')).toBe(false);
    expect(citaMeioDePagamento("@Get('pix')")).toBe(true);
    expect(citaMeioDePagamento('const pix = 1;')).toBe(true);
    expect(citaMeioDePagamento('chavePix; // pix')).toBe(true);
    expect(citaMeioDePagamento('Pix')).toBe(true);
    expect(citaMeioDePagamento('/folha/pix')).toBe(true);
  });

  it('as rotas dos controllers da folha nao citam pagamento e nao ha DELETE', () => {
    const rotas = rotasDeModuloFolha();
    expect(rotas.length).toBeGreaterThanOrEqual(19);
    for (const rota of rotas) {
      const segmentos = rota.caminho
        .split(/[^a-zA-Z0-9]+/)
        .map((s) => s.toLowerCase());
      const suja = segmentos.filter((s) =>
        PROIBIDAS.some((palavra) => s.includes(palavra)),
      );
      expect({ rota: rota.caminho, suja }).toEqual({
        rota: rota.caminho,
        suja: [],
      });
      expect({
        rota: rota.caminho,
        delete: rota.metodo === 'DELETE',
      }).toEqual({ rota: rota.caminho, delete: false });
    }
  });

  it('nenhum controller da folha fala em ligar ou desligar rotacao', () => {
    const pasta = join(__dirname, '..', 'src', 'folha');
    const arquivos = readdirSync(pasta).filter(
      (f) => f.endsWith('.controller.ts') && !f.includes('.spec.'),
    );
    expect(arquivos.length).toBeGreaterThanOrEqual(8);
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

  it('DINHEIRO nao esta no catalogo fechado de modulos', () => {
    expect(MODULOS).toEqual([
      'PESSOAS',
      'ADMISSAO',
      'FERIAS',
      'PONTO',
      'FOLHA',
      'DP',
    ]);
  });
});

describe('o banco da folha nao tem espaco para dinheiro', () => {
  it('EstadoCompetencia e fechado: sem PAGA, sem ENVIADA, sem transferencia', async () => {
    const valores = await prisma.$queryRaw<{ valor: string }[]>`
      SELECT e.enumlabel AS valor
      FROM pg_type t JOIN pg_enum e ON e.enumtypid = t.oid
      WHERE t.typname = 'EstadoCompetencia'`;
    expect(valores.map((v) => v.valor).sort()).toEqual([
      'ABERTA',
      'CALCULADA',
      'CONSOLIDADA',
      'FECHADA',
    ]);
  });

  it('as tabelas da folha sao exatamente as 12 conhecidas (tabela nova = auditar aqui)', async () => {
    const tabela = await prisma.$queryRaw<{ nome: string }[]>`
      SELECT relname AS nome FROM pg_class
      WHERE relkind = 'r' AND relnamespace = 'public'::regnamespace
        AND relname ~* '(folha|decimo|rescisao|salario|convencao|adiantamento|consolidacao)'`;
    expect(tabela.map((t) => t.nome).sort()).toEqual(TABELAS_FOLHA);
  });

  it('nenhuma coluna das tabelas da folha se chama como campo de pagamento', async () => {
    for (const tabela of TABELAS_FOLHA) {
      const colunas = await prisma.$queryRaw<{ coluna: string }[]>`
        SELECT column_name AS coluna FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = ${tabela}`;
      expect(colunas.length).toBeGreaterThan(3);
      const sujas = colunas
        .map((c) => c.coluna)
        .filter((c) =>
          PROIBIDAS.some((palavra) => c.toLowerCase().includes(palavra)),
        );
      expect({ tabela, sujas }).toEqual({ tabela, sujas: [] });
    }
  });
});
