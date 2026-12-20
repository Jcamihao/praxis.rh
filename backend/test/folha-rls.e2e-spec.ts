import { randomUUID } from 'node:crypto';
import { apagarEscritorios } from './acesso-owner';
import { criarEscritorio, criarUsuario, prisma, tenant } from './auth-fixtures';

// RLS, grants e constraints das tabelas da Folha (task 15 do plano da fase A), como
// praxis_rh_app (DATABASE_URL): sem contexto nao ve nada; nao escreve em outro escritorio;
// as tabelas de historico (linha, verba, adiantamento, 13o, rescisao) sao imutiveis para o
// papel — sem UPDATE ou sem UPDATE+DELETE; os CHECKs e o enum de estado barram dinheiro
// inventado (nao existe estado PAGA nem parcela 3).
const sufixo = randomUUID().slice(0, 8);
const PAPEL = 'praxis_rh_app';
const TABELAS = [
  'MestreFolha',
  'SalarioVigencia',
  'DependenteFolha',
  'ConvencaoFolha',
  'CompetenciaFolha',
  'ConsolidacaoVinculo',
  'FolhaLinha',
  'FolhaVerba',
  'AdiantamentoFolha',
  'DescontoFolha',
  'EventoDecimoTerceiro',
  'RescisaoCalculo',
];

let A: string;
let B: string;
let usuarioA: string;
let empresaA: string;
let vinculoA: string;
let empresaB: string;
let vinculoB: string;
let competenciaA: string;
let verbaId: string;
let adiantamentoId: string;
let descontoId: string;
let decimoId: string;

const dia = (s: string) => new Date(`${s}T00:00:00Z`);

async function seed(escritorioId: string, usuarioId: string, cnpj: string) {
  const ids = { empresaId: '', vinculoId: '' };
  await tenant.run(
    escritorioId,
    async (tx) => {
      const empresa = await tx.empresaCliente.create({
        data: { escritorioId, nome: `Empresa RLS ${cnpj}`, cnpj },
      });
      ids.empresaId = empresa.id;
      const pessoa = await tx.pessoa.create({
        data: { escritorioId, nome: `Trabalhador ${cnpj}` },
      });
      const vinculo = await tx.vinculo.create({
        data: {
          escritorioId,
          empresaClienteId: empresa.id,
          pessoaId: pessoa.id,
          cargo: 'Auxiliar',
          dataAdmissao: dia('2025-01-02'),
          criadoPorId: usuarioId,
        },
      });
      ids.vinculoId = vinculo.id;
      const mestre = await tx.mestreFolha.create({
        data: {
          escritorioId,
          vinculoId: vinculo.id,
          cbo: '415105',
          criadoPorId: usuarioId,
        },
      });
      await tx.salarioVigencia.create({
        data: {
          escritorioId,
          mestreId: mestre.id,
          desde: dia('2025-01-02'),
          valorCifrado: 'xfake-salario',
        },
      });
      await tx.dependenteFolha.create({
        data: {
          escritorioId,
          mestreId: mestre.id,
          nomeCifrado: 'xfake-nome',
          cpfCifrado: 'xfake-cpf',
          desde: dia('2025-01-02'),
        },
      });
      await tx.convencaoFolha.create({
        data: {
          escritorioId,
          empresaClienteId: empresa.id,
          nome: 'Convencao RLS',
          de: dia('2026-01-01'),
          parametros: {},
        },
      });
      await tx.competenciaFolha.create({
        data: { escritorioId, empresaClienteId: empresa.id, ano: 2026, mes: 5 },
      });
    },
    { usuarioId },
  );
  return ids;
}

beforeAll(async () => {
  A = await criarEscritorio(`RLS-FA-${sufixo}`);
  B = await criarEscritorio(`RLS-FB-${sufixo}`);
  usuarioA = (
    await criarUsuario(A, {
      nome: 'Adm A',
      email: `rls-fa-${sufixo}@escritorio.com`,
      papel: 'ADMIN',
    })
  ).id;
  const usuarioB = (
    await criarUsuario(B, {
      nome: 'Adm B',
      email: `rls-fb-${sufixo}@escritorio.com`,
      papel: 'ADMIN',
    })
  ).id;

  const sA = await seed(A, usuarioA, '11222333000204');
  empresaA = sA.empresaId;
  vinculoA = sA.vinculoId;
  const sB = await seed(B, usuarioB, '11222333000212');
  empresaB = sB.empresaId;
  vinculoB = sB.vinculoId;

  // linha + verba + adiantamento + 13o + rescisao no A, para os testes de grant e CHECK
  await tenant.run(
    A,
    async (tx) => {
      const competencia = await tx.competenciaFolha.findFirstOrThrow({
        where: {
          escritorioId: A,
          empresaClienteId: empresaA,
          ano: 2026,
          mes: 5,
        },
      });
      competenciaA = competencia.id;
      const linha = await tx.folhaLinha.create({
        data: {
          escritorioId: A,
          empresaClienteId: empresaA,
          competenciaId: competencia.id,
          vinculoId: vinculoA,
          liquido: 450_000,
          baseInss: 500_000,
          baseIrrf: 0,
          baseFgts: 500_000,
          avisos: [],
          calculadaEm: new Date('2026-06-05T12:00:00Z'),
        },
      });
      verbaId = (
        await tx.folhaVerba.create({
          data: {
            escritorioId: A,
            linhaId: linha.id,
            codigo: 'SALARIO',
            evento: 'PROVENTO',
            valor: 500_000,
            base: 500_000,
            tratamento: { aquisitivo: 'FOLHA' },
          },
        })
      ).id;
      adiantamentoId = (
        await tx.adiantamentoFolha.create({
          data: {
            escritorioId: A,
            empresaClienteId: empresaA,
            competenciaId: competencia.id,
            vinculoId: vinculoA,
            valor: 50_000,
            criadoPorId: usuarioA,
          },
        })
      ).id;
      descontoId = (
        await tx.descontoFolha.create({
          data: {
            escritorioId: A,
            empresaClienteId: empresaA,
            competenciaId: competencia.id,
            vinculoId: vinculoA,
            tipo: 'UNIFORME',
            valorCentavos: 2_000,
            autorizacaoEm: dia('2026-03-01'),
            autorizacaoRef: 'cifrado',
            propostoPorId: usuarioA,
          },
        })
      ).id;
      decimoId = (
        await tx.eventoDecimoTerceiro.create({
          data: {
            escritorioId: A,
            empresaClienteId: empresaA,
            vinculoId: vinculoA,
            ano: 2026,
            parcela: 1,
            avos: 5,
            valorBruto: 208_333,
            valorParcela: 104_167,
            inss: 0,
            irrf: 0,
            liquido: 104_167,
            criadoPorId: usuarioA,
          },
        })
      ).id;
      await tx.rescisaoCalculo.create({
        data: {
          escritorioId: A,
          empresaClienteId: empresaA,
          vinculoId: vinculoA,
          tipo: 'SEM_JUSTA_CAUSA',
          dataDesligamento: dia('2026-07-10'),
          resultado: { verbas: [] },
          criadoPorId: usuarioA,
        },
      });
    },
    { usuarioId: usuarioA },
  );
});

afterAll(async () => {
  await apagarEscritorios([A, B]);
  await prisma.$disconnect();
});

describe('catalogo de RLS das tabelas da Folha', () => {
  it('ENABLE e FORCE ativos e a policy tenant_isolation existe em cada tabela', async () => {
    for (const t of TABELAS) {
      const [linha] = await prisma.$queryRaw<
        { relrowsecurity: boolean; relforcerowsecurity: boolean }[]
      >`SELECT relrowsecurity, relforcerowsecurity FROM pg_class WHERE relname = ${t} AND relkind = 'r'`;
      expect(linha).toEqual({
        relrowsecurity: true,
        relforcerowsecurity: true,
      });
      const politicas = await prisma.$queryRaw<{ policyname: string }[]>`
        SELECT policyname FROM pg_policies WHERE tablename = ${t}`;
      expect(politicas.map((p) => p.policyname)).toEqual(['tenant_isolation']);
    }
  });
});

describe('isolamento por escritorio', () => {
  it('sem contexto de tenant, nenhuma tabela da folha mostra linha alguma', async () => {
    expect(await prisma.mestreFolha.findMany()).toEqual([]);
    expect(await prisma.salarioVigencia.findMany()).toEqual([]);
    expect(await prisma.dependenteFolha.findMany()).toEqual([]);
    expect(await prisma.convencaoFolha.findMany()).toEqual([]);
    expect(await prisma.competenciaFolha.findMany()).toEqual([]);
    expect(await prisma.consolidacaoVinculo.findMany()).toEqual([]);
    expect(await prisma.folhaLinha.findMany()).toEqual([]);
    expect(await prisma.folhaVerba.findMany()).toEqual([]);
    expect(await prisma.adiantamentoFolha.findMany()).toEqual([]);
    expect(await prisma.descontoFolha.findMany()).toEqual([]);
    expect(await prisma.eventoDecimoTerceiro.findMany()).toEqual([]);
    expect(await prisma.rescisaoCalculo.findMany()).toEqual([]);
  });

  it('com contexto do A, nao ve a competencia nem o 13o do B', async () => {
    const competencias = await tenant.run(A, (tx) =>
      tx.competenciaFolha.findMany({ select: { id: true } }),
    );
    expect(competencias.map((c) => c.id)).toEqual([competenciaA]);
    const decimos = await tenant.run(A, (tx) =>
      tx.eventoDecimoTerceiro.findMany({ select: { id: true } }),
    );
    expect(decimos.map((d) => d.id)).toEqual([decimoId]);
  });

  it('INSERT com escritorioId do B sob contexto A e barrado (WITH CHECK)', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.competenciaFolha.create({
          data: {
            escritorioId: B,
            empresaClienteId: empresaB,
            ano: 2027,
            mes: 1,
          },
        }),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it('UPDATE de competencia do B sob contexto A afeta zero linhas', async () => {
    const r = await tenant.run(A, (tx) =>
      tx.competenciaFolha.updateMany({
        where: { escritorioId: B },
        data: { estado: 'CALCULADA' },
      }),
    );
    expect(r.count).toBe(0);
  });

  it('desconto: B nao ve o do A; vinculo do B sob A e barrado pela FK composta; valor nao muda no papel app', async () => {
    const doB = await tenant.run(B, (tx) =>
      tx.descontoFolha.findMany({ select: { id: true } }),
    );
    expect(doB).toEqual([]);
    await expect(
      tenant.run(A, (tx) =>
        tx.descontoFolha.create({
          data: {
            escritorioId: A,
            empresaClienteId: empresaA,
            competenciaId: competenciaA,
            vinculoId: vinculoB,
            tipo: 'UNIFORME',
            valorCentavos: 1_000,
            autorizacaoEm: dia('2026-03-01'),
            autorizacaoRef: 'cifrado',
            propostoPorId: usuarioA,
          },
        }),
      ),
    ).rejects.toThrow(/foreign key/i);
    await expect(
      tenant.run(A, (tx) =>
        tx.descontoFolha.updateMany({
          where: { id: descontoId },
          data: { valorCentavos: 1 },
        }),
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(
      tenant.run(A, (tx) =>
        tx.descontoFolha.deleteMany({ where: { id: descontoId } }),
      ),
    ).rejects.toThrow(/permission denied/);
  });

  it('adiantamento com vinculo de outro escritorio e barrado pela FK composta', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.adiantamentoFolha.create({
          data: {
            escritorioId: A,
            empresaClienteId: empresaA,
            competenciaId: competenciaA,
            vinculoId: vinculoB,
            valor: 10_000,
            criadoPorId: usuarioA,
          },
        }),
      ),
    ).rejects.toThrow(/foreign key|Foreign key|violates/i);
  });
});

describe('grants do papel praxis_rh_app', () => {
  async function privilegio(
    tabela: string,
    p: 'SELECT' | 'INSERT' | 'UPDATE' | 'DELETE',
  ) {
    const [linha] = await prisma.$queryRaw<{ ok: boolean }[]>`
      SELECT has_table_privilege(${PAPEL}, ${`"${tabela}"`}, ${p}) AS ok`;
    return linha.ok;
  }

  it('DELETE so onde recalcular substitui linha (consolidacao, linha, verba)', async () => {
    expect(await privilegio('ConsolidacaoVinculo', 'DELETE')).toBe(true);
    expect(await privilegio('FolhaLinha', 'DELETE')).toBe(true);
    expect(await privilegio('FolhaVerba', 'DELETE')).toBe(true);
    for (const t of TABELAS.filter(
      (x) => !['ConsolidacaoVinculo', 'FolhaLinha', 'FolhaVerba'].includes(x),
    )) {
      expect({ tabela: t, delete: await privilegio(t, 'DELETE') }).toEqual({
        tabela: t,
        delete: false,
      });
    }
  });

  it('sem UPDATE nas tabelas imutiveis (nem por tabela, nem por coluna)', async () => {
    for (const t of [
      'FolhaLinha',
      'FolhaVerba',
      'AdiantamentoFolha',
      'EventoDecimoTerceiro',
      'RescisaoCalculo',
    ]) {
      expect({ tabela: t, update: await privilegio(t, 'UPDATE') }).toEqual({
        tabela: t,
        update: false,
      });
      const colunas = await prisma.$queryRaw<{ ok: boolean }[]>`
        SELECT has_column_privilege(${PAPEL}, ${`"${t}"`}, column_name, 'UPDATE') AS ok
        FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = ${t}`;
      expect({
        tabela: t,
        comUpdate: colunas.filter((c) => c.ok).length,
      }).toEqual({
        tabela: t,
        comUpdate: 0,
      });
    }
  });

  it('UPDATE so nas colunas do contrato, em TODAS as colunas de cada tabela', async () => {
    const esperado: Record<string, string[]> = {
      MestreFolha: [
        'adicionalHe100Bps',
        'adicionalHe50Bps',
        'adicionalNoturnoBps',
        'atualizadoEm',
        'beneficioValorCentavos',
        'cbo',
        'convencaoFolhaId',
        'dadosBancarios',
        'horaNoturnaMinutos',
        'insalubridadeBps',
        'limiteHeMensalMinutos',
        'minutosMensais',
        'noturnoAte',
        'noturnoDas',
        'pencao',
        'periculosidadeBps',
        'sindicato',
        'tetoHeMensalMinutos',
        'usaBancoDeHoras',
        'vtValorCentavos',
      ],
      SalarioVigencia: ['ate', 'valorCifrado'],
      DependenteFolha: [
        'ate',
        'cpfCifrado',
        'desde',
        'nomeCifrado',
        'paraIrrf',
        'paraSalarioFamilia',
      ],
      ConvencaoFolha: [
        'arquivoId',
        'ate',
        'atualizadoEm',
        'de',
        'nome',
        'parametros',
      ],
      CompetenciaFolha: [
        'consolidadaEm',
        'estado',
        'fechadaEm',
        'motivoReabertura',
      ],
      ConsolidacaoVinculo: ['corrigidoEm', 'dados'],
      FolhaLinha: [],
      FolhaVerba: [],
      AdiantamentoFolha: [],
      DescontoFolha: ['aprovadoEm', 'aprovadoPorId', 'situacao'],
      EventoDecimoTerceiro: [],
      RescisaoCalculo: [],
    };
    for (const tabela of TABELAS) {
      const linhas = await prisma.$queryRaw<{ coluna: string; ok: boolean }[]>`
        SELECT column_name AS coluna,
               has_column_privilege(${PAPEL}, ${`"${tabela}"`}, column_name, 'UPDATE') AS ok
        FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = ${tabela}`;
      expect(linhas.length).toBeGreaterThan(3);
      const comUpdate = linhas
        .filter((l) => l.ok)
        .map((l) => l.coluna)
        .sort();
      expect({ tabela, comUpdate }).toEqual({
        tabela,
        comUpdate: esperado[tabela],
      });
    }
  });

  it('sem TRUNCATE, REFERENCES nem TRIGGER em nenhuma tabela da folha', async () => {
    for (const tabela of TABELAS) {
      for (const p of ['TRUNCATE', 'REFERENCES', 'TRIGGER']) {
        const [l] = await prisma.$queryRaw<{ ok: boolean }[]>`
          SELECT has_table_privilege(${PAPEL}, ${`"${tabela}"`}, ${p}) AS ok`;
        expect({ tabela, p, ok: l.ok }).toEqual({ tabela, p, ok: false });
      }
    }
  });

  it('no papel, os UPDATE/DELETE proibidos morrem em permission denied (nao so RLS)', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.folhaVerba.updateMany({
          where: { id: verbaId },
          data: { valor: 1 },
        }),
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(
      tenant.run(A, (tx) =>
        tx.adiantamentoFolha.deleteMany({ where: { id: adiantamentoId } }),
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(
      tenant.run(A, (tx) =>
        tx.eventoDecimoTerceiro.updateMany({
          where: { id: decimoId },
          data: { valorBruto: 1 },
        }),
      ),
    ).rejects.toThrow(/permission denied/);
  });

  it('em prova ao contrario: DELETE de consolidacao propria e permitido', async () => {
    const id = randomUUID();
    await tenant.run(
      A,
      async (tx) => {
        await tx.consolidacaoVinculo.create({
          data: {
            id,
            escritorioId: A,
            empresaClienteId: empresaA,
            competenciaId: competenciaA,
            vinculoId: vinculoA,
            dados: { vinculoId: vinculoA, diasUteisMes: 62 },
          },
        });
        const r = await tx.consolidacaoVinculo.deleteMany({ where: { id } });
        expect(r.count).toBe(1);
      },
      { usuarioId: usuarioA },
    );
  });
});

describe('CHECKs e enum: o banco nao aceita dinheiro inventado', () => {
  it('estado PAGA nao existe no enum EstadoCompetencia (erro de valor invalido)', async () => {
    await expect(
      tenant.run(
        A,
        (tx) =>
          tx.$executeRaw`INSERT INTO "CompetenciaFolha" ("id", "escritorioId", "empresaClienteId", "ano", "mes", "estado")
            VALUES (${randomUUID()}, ${A}, ${empresaA}, 2030, 1, 'PAGA')`,
      ),
    ).rejects.toThrow(/invalid input value/i);
  });

  it('adiantamento zero ou negativo e barrado pelo CHECK de valor', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.adiantamentoFolha.create({
          data: {
            escritorioId: A,
            empresaClienteId: empresaA,
            competenciaId: competenciaA,
            vinculoId: vinculoA,
            valor: 0,
            criadoPorId: usuarioA,
          },
        }),
      ),
    ).rejects.toThrow(/AdiantamentoFolha_valor_check/);
  });

  it('mes 13 e barrado pelo CHECK de competencia', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.competenciaFolha.create({
          data: {
            escritorioId: A,
            empresaClienteId: empresaA,
            ano: 2031,
            mes: 13,
          },
        }),
      ),
    ).rejects.toThrow(/CompetenciaFolha_ano_mes_check/);
  });

  it('decimo: parcela 3 e avos 13 sao barrados pelos CHECKs', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.eventoDecimoTerceiro.create({
          data: {
            escritorioId: A,
            empresaClienteId: empresaA,
            vinculoId: vinculoA,
            ano: 2026,
            parcela: 3,
            avos: 5,
            valorBruto: 1,
            valorParcela: 1,
            inss: 0,
            irrf: 0,
            liquido: 1,
            criadoPorId: usuarioA,
          },
        }),
      ),
    ).rejects.toThrow(/EventoDecimoTerceiro_parcela_check/);
    await expect(
      tenant.run(A, (tx) =>
        tx.eventoDecimoTerceiro.create({
          data: {
            escritorioId: A,
            empresaClienteId: empresaA,
            vinculoId: vinculoA,
            ano: 2027,
            parcela: 1,
            avos: 13,
            valorBruto: 1,
            valorParcela: 1,
            inss: 0,
            irrf: 0,
            liquido: 1,
            criadoPorId: usuarioA,
          },
        }),
      ),
    ).rejects.toThrow(/EventoDecimoTerceiro_avos_check/);
  });

  it('decimo duplicado (mesmo vinculo, ano e parcela) e barrado pela unique', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.eventoDecimoTerceiro.create({
          data: {
            escritorioId: A,
            empresaClienteId: empresaA,
            vinculoId: vinculoA,
            ano: 2026,
            parcela: 1,
            avos: 5,
            valorBruto: 208_333,
            valorParcela: 104_167,
            inss: 0,
            irrf: 0,
            liquido: 104_167,
            criadoPorId: usuarioA,
          },
        }),
      ),
    ).rejects.toThrow(/violates unique constraint|Unique constraint/i);
  });

  it('rescisao com tipo fora da lista fechada e barrada pelo CHECK', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.rescisaoCalculo.create({
          data: {
            escritorioId: A,
            empresaClienteId: empresaA,
            vinculoId: vinculoA,
            tipo: 'APOSENTADORIA',
            dataDesligamento: dia('2026-08-01'),
            resultado: {},
            criadoPorId: usuarioA,
          },
        }),
      ),
    ).rejects.toThrow(/RescisaoCalculo_tipo_check/);
  });
});
