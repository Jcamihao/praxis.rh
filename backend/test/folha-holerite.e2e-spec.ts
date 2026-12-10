import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { ModulosService } from '../src/modulos/modulos.service';
import { PessoasService } from '../src/pessoas/pessoas.service';
import { apagarEscritorios, comoOwner } from './acesso-owner';
import {
  ORIGEM_TESTE,
  cookiesSessao,
  criarApp,
  criarEscritorio,
  criarUsuario,
  csrfDe,
  login,
  prisma,
  tenant,
} from './auth-fixtures';

type Sessao = { cookie: string; csrf: string };
type Verba = {
  codigo: string;
  descricao: string;
  evento: string;
  valor: number;
};
type Holerite = {
  competencia: string;
  empresa: { nome: string; cnpj: string };
  empregado: { nome: string; cpfMascarado: string; cargo: string };
  verbas: Verba[];
  resumo: { proventos: number; deducoes: number; liquido: number };
  bases: { inss: number; irrf: number; fgts: number };
  mensagem: string;
};
type LinhaLista = {
  id: string;
  vinculoId: string;
  liquido: number;
  baseInss: number;
  baseIrrf: number;
  baseFgts: number;
  verbas: { codigo: string; evento: string; valor: number }[];
};
type Lista = { competenciaId: string; estado: string; linhas: LinhaLista[] };

const NOME1 = 'Trabalhador Holerite';
const CPF = '52998224725';
const CPF_FORMATADO = '529.982.247-25';
const MASCARA = '***.982.247-**';
const MENSAGEM_PREVIA =
  'PRÉVIA: competência ainda não fechada; valores podem mudar.';
const MENSAGEM_FECHADA = 'Holerite da competência fechada.';
const CANDIDATO = {
  cpf: CPF_FORMATADO,
  rg: '12.345.678-9',
  nascimento: '1990-05-17',
  endereco: 'Rua Exemplo, 100, Centro',
  telefone: '(11) 99999-0000',
};
const CANDIDATO_2 = { ...CANDIDATO, cpf: '11144477735' };

const modulos = new ModulosService(new AuditoriaService());
const caminho = '/folha';
let app: NestExpressApplication;
let escritorioId: string;
let outroId: string;
let adminId: string;
let admin: Sessao;
let analista: Sessao;
let adminOutro: Sessao;
let empresaId: string;
let vinculo1: string;
let vinculo2: string;
let comp3: string;
let comp4: string;
let comp5: string;
let linhaMarco: string;
let linhaAbrilNegativa: string;

async function entrar(email: string): Promise<Sessao> {
  const res = await login(app, email).expect(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

function enviar(
  metodo: 'post' | 'patch',
  url: string,
  sessao: Sessao,
  corpo = {},
) {
  return request(app.getHttpServer())
    [metodo](url)
    .set('Origin', ORIGEM_TESTE)
    .set('Cookie', sessao.cookie)
    .set('x-csrf-token', sessao.csrf)
    .send(corpo);
}

function ler(url: string, sessao: Sessao) {
  return request(app.getHttpServer())
    .get(url)
    .set('Origin', ORIGEM_TESTE)
    .set('Cookie', sessao.cookie);
}

// PDF e binario: junta o corpo em Buffer (supertest nao faz isso sozinho).
function baixar(url: string, sessao: Sessao) {
  return ler(url, sessao)
    .buffer(true)
    .parse((res, callback) => {
      const partes: Buffer[] = [];
      res.on('data', (parte: Buffer) => partes.push(parte));
      res.on('end', () => callback(null, Buffer.concat(partes)));
    });
}

function holerite(linhaId: string, sessao: Sessao, formato?: string) {
  const query = formato === undefined ? '' : `?formato=${formato}`;
  return ler(`${caminho}/linhas/${linhaId}/holerite${query}`, sessao);
}

async function contarLeu(linhaId: string, esc = escritorioId): Promise<number> {
  return comoOwner(
    (tx) =>
      tx.auditoria.count({
        where: {
          escritorioId: esc,
          acao: 'LEU',
          alvo: `FolhaLinha:${linhaId}`,
        },
      }),
    esc,
  );
}

async function linhasDa(competenciaId: string, sessao: Sessao): Promise<Lista> {
  const res = await ler(
    `${caminho}/competencias/${competenciaId}/linhas`,
    sessao,
  ).expect(200);
  return res.body as Lista;
}

beforeAll(async () => {
  app = await criarApp();
  escritorioId = await criarEscritorio('Holerite A');
  outroId = await criarEscritorio('Holerite B');
  const emailAdmin = `holerite-${randomUUID()}@teste.com`;
  const emailAnalista = `holerite-an-${randomUUID()}@teste.com`;
  const emailOutro = `holerite-b-${randomUUID()}@teste.com`;
  adminId = (
    await criarUsuario(escritorioId, {
      nome: 'Admin Holerite',
      email: emailAdmin,
      papel: 'ADMIN',
    })
  ).id;
  await criarUsuario(escritorioId, {
    nome: 'Analista Holerite',
    email: emailAnalista,
    papel: 'ANALISTA',
  });
  const usuarioB = await criarUsuario(outroId, {
    nome: 'Admin B',
    email: emailOutro,
    papel: 'ADMIN',
  });
  const ator = { escritorioId, usuarioId: adminId };
  const atorB = { escritorioId: outroId, usuarioId: usuarioB.id };
  for (const alvo of [ator, atorB]) {
    await tenant.run(
      alvo.escritorioId,
      async (tx) => {
        await modulos.ligar(tx, alvo, 'PESSOAS');
        await modulos.ligar(tx, alvo, 'PONTO');
        await modulos.ligar(tx, alvo, 'FOLHA');
      },
      { usuarioId: alvo.usuarioId },
    );
  }

  const pessoas = app.get(PessoasService, { strict: false });
  const pessoa1 = (await pessoas.criar(escritorioId, adminId, NOME1)).id;
  const pessoa2 = (
    await pessoas.criar(escritorioId, adminId, 'Segundo Holerite')
  ).id;
  await tenant.run(
    escritorioId,
    async (tx) => {
      await pessoas.salvarDados(tx, escritorioId, pessoa1, CANDIDATO);
      await pessoas.salvarDados(tx, escritorioId, pessoa2, CANDIDATO_2);
      const empresa = await tx.empresaCliente.create({
        data: {
          escritorioId,
          nome: 'Empresa Holerite',
          cnpj: '11222333000183',
        },
      });
      empresaId = empresa.id;
      const criarVinculo = (pessoaId: string, admissao: string) =>
        tx.vinculo.create({
          data: {
            escritorioId,
            empresaClienteId: empresa.id,
            pessoaId,
            cargo: 'Auxiliar',
            dataAdmissao: new Date(`${admissao}T00:00:00Z`),
            criadoPorId: adminId,
          },
        });
      vinculo1 = (await criarVinculo(pessoa1, '2025-01-02')).id;
      vinculo2 = (await criarVinculo(pessoa2, '2026-04-01')).id;
      for (const vinculoId of [vinculo1, vinculo2]) {
        await tx.jornadaVinculo.create({
          data: {
            escritorioId,
            vinculoId,
            entradaPrevistaMin: 540,
            jornadaDiariaMin: 480,
            diasUteis: 62,
          },
        });
      }
    },
    { usuarioId: adminId },
  );

  admin = await entrar(emailAdmin);
  analista = await entrar(emailAnalista);
  adminOutro = await entrar(emailOutro);

  await request(app.getHttpServer())
    .put(`${caminho}/mestres/${vinculo1}`)
    .set('Origin', ORIGEM_TESTE)
    .set('Cookie', admin.cookie)
    .set('x-csrf-token', admin.csrf)
    .send({
      cbo: '415105',
      salario: { valorCentavos: 500_000, desde: '2025-01-02' },
    })
    .expect(200);
  await request(app.getHttpServer())
    .put(`${caminho}/mestres/${vinculo2}`)
    .set('Origin', ORIGEM_TESTE)
    .set('Cookie', admin.cookie)
    .set('x-csrf-token', admin.csrf)
    .send({
      cbo: '415105',
      salario: { valorCentavos: 500_000, desde: '2026-04-01' },
      pencao: { tipo: 'FIXO', valorCentavos: 600_000 },
    })
    .expect(200);

  const criar = async (mes: number) =>
    (
      (
        await enviar('post', `${caminho}/competencias`, admin, {
          empresaClienteId: empresaId,
          ano: 2026,
          mes,
        }).expect(201)
      ).body as { id: string }
    ).id;
  comp3 = await criar(3);
  comp4 = await criar(4);
  comp5 = await criar(5);
});

afterAll(async () => {
  await app?.close();
  await apagarEscritorios([escritorioId, outroId]);
  await prisma.$disconnect();
});

describe('holerite de marco (competencia calculada e depois fechada)', () => {
  it('consolida e calcula marco: uma linha, so o vinculo admitido antes', async () => {
    await enviar(
      'post',
      `${caminho}/competencias/${comp3}/consolidar`,
      admin,
    ).expect(201);
    await enviar(
      'post',
      `${caminho}/competencias/${comp3}/calcular`,
      admin,
    ).expect(201);
    const lista = await linhasDa(comp3, admin);
    expect(lista.estado).toBe('CALCULADA');
    expect(lista.linhas.map((l) => l.vinculoId)).toEqual([vinculo1]);
    linhaMarco = lista.linhas[0].id;
  });

  it('JSON bate com GET linhas: verbas, resumo e liquido; previa com mensagem fixa', async () => {
    const res = await holerite(linhaMarco, admin).expect(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.headers['pragma']).toBe('no-cache');
    const h = res.body as Holerite;
    const linha = (await linhasDa(comp3, admin)).linhas[0];
    expect(h.competencia).toBe('2026-03');
    expect(h.empresa).toEqual({
      nome: 'Empresa Holerite',
      cnpj: '11.222.333/0001-83',
    });
    expect(h.empregado).toEqual({
      nome: NOME1,
      cpfMascarado: MASCARA,
      cargo: 'Auxiliar',
    });
    expect(h.verbas.map((v) => v.valor).sort((a, b) => a - b)).toEqual(
      linha.verbas.map((v) => v.valor).sort((a, b) => a - b),
    );
    const soma = (evento: string) =>
      h.verbas
        .filter((v) => v.evento === evento)
        .reduce((t, v) => t + v.valor, 0);
    expect(h.resumo).toEqual({
      proventos: soma('PROVENTO'),
      deducoes: soma('DEDUCAO'),
      liquido: linha.liquido,
    });
    expect(h.resumo.proventos - h.resumo.deducoes).toBe(linha.liquido);
    expect(h.bases).toEqual({
      inss: linha.baseInss,
      irrf: linha.baseIrrf,
      fgts: linha.baseFgts,
    });
    expect(h.mensagem).toBe(MENSAGEM_PREVIA);
  });

  it('JSON nao traz o CPF completo, com ou sem mascara', async () => {
    const res = await holerite(linhaMarco, admin).expect(200);
    expect(res.text).not.toContain(CPF);
    expect(res.text).not.toContain(CPF_FORMATADO);
  });

  it('cargo na data: mudar o cargo depois da competencia nao muda o holerite antigo', async () => {
    await enviar('patch', `/vinculos/${vinculo1}`, admin, {
      cargo: 'Gerente',
      vigenteDesde: '2026-04-01',
    }).expect(200);
    const h = (await holerite(linhaMarco, admin).expect(200)).body as Holerite;
    expect(h.empregado.cargo).toBe('Auxiliar');
  });

  it('cada abertura (JSON e PDF) grava uma LEU; a LEU leva so o id da linha', async () => {
    const antes = await contarLeu(linhaMarco);
    await holerite(linhaMarco, admin).expect(200);
    expect(await contarLeu(linhaMarco)).toBe(antes + 1);
    await holerite(linhaMarco, admin, 'pdf').expect(200);
    expect(await contarLeu(linhaMarco)).toBe(antes + 2);
    const linhas = await comoOwner(
      (tx) =>
        tx.auditoria.findMany({
          where: {
            escritorioId,
            acao: 'LEU',
            alvo: `FolhaLinha:${linhaMarco}`,
          },
        }),
      escritorioId,
    );
    expect(linhas.every((l) => l.usuarioId === adminId)).toBe(true);
  });

  it('fechar marco: holerite passa a mensagem de competencia fechada', async () => {
    await enviar(
      'post',
      `${caminho}/competencias/${comp3}/fechar`,
      admin,
    ).expect(201);
    const h = (await holerite(linhaMarco, admin).expect(200)).body as Holerite;
    expect(h.mensagem).toBe(MENSAGEM_FECHADA);
  });

  it('PDF: 200, application/pdf, %PDF-1.4, no-store, nome de arquivo sem dado pessoal', async () => {
    const res = await baixar(
      `${caminho}/linhas/${linhaMarco}/holerite?formato=pdf`,
      admin,
    );
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/^application\/pdf/);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.headers['pragma']).toBe('no-cache');
    expect(res.headers['content-disposition']).toMatch(
      /^attachment; filename="holerite-2026-03-[0-9a-f]{8}\.pdf"$/,
    );
    const corpo = res.body as Buffer;
    expect(corpo.subarray(0, 8).toString('latin1')).toBe('%PDF-1.4');
  });

  it('PDF: texto tem nome e CPF mascarado; nao tem o CPF completo (bytes sem compressao)', async () => {
    const corpo = (
      await baixar(
        `${caminho}/linhas/${linhaMarco}/holerite?formato=pdf`,
        admin,
      )
    ).body as Buffer;
    const texto = corpo.toString('latin1');
    expect(texto).toContain(NOME1);
    expect(texto).toContain(MASCARA);
    expect(texto).not.toContain(CPF);
    expect(texto).not.toContain(CPF_FORMATADO);
  });

  it('PDF: mesmos bytes em duas chamadas seguidas', async () => {
    const a = (
      await baixar(
        `${caminho}/linhas/${linhaMarco}/holerite?formato=pdf`,
        admin,
      )
    ).body as Buffer;
    const b = (
      await baixar(
        `${caminho}/linhas/${linhaMarco}/holerite?formato=pdf`,
        admin,
      )
    ).body as Buffer;
    expect(a.equals(b)).toBe(true);
  });
});

describe('holerite de abril (previa com liquido negativo)', () => {
  it('consolida e calcula abril: dois vinculos, um com liquido negativo', async () => {
    await enviar(
      'post',
      `${caminho}/competencias/${comp4}/consolidar`,
      admin,
    ).expect(201);
    await enviar(
      'post',
      `${caminho}/competencias/${comp4}/calcular`,
      admin,
    ).expect(201);
    const lista = await linhasDa(comp4, admin);
    expect(lista.linhas).toHaveLength(2);
    linhaAbrilNegativa = lista.linhas.find((l) => l.vinculoId === vinculo2)!.id;
    expect(
      lista.linhas.find((l) => l.vinculoId === vinculo2)!.liquido,
    ).toBeLessThan(0);
  });

  it('JSON com liquido negativo e PDF gerado', async () => {
    const h = (await holerite(linhaAbrilNegativa, admin).expect(200))
      .body as Holerite;
    expect(h.resumo.liquido).toBeLessThan(0);
    expect(h.mensagem).toBe(MENSAGEM_PREVIA);
    const pdf = await baixar(
      `${caminho}/linhas/${linhaAbrilNegativa}/holerite?formato=pdf`,
      admin,
    );
    expect(pdf.status).toBe(200);
    expect((pdf.body as Buffer).subarray(0, 8).toString('latin1')).toBe(
      '%PDF-1.4',
    );
  });
  it('cargo na data em abril: mudanca no dia 15 vale no holerite de abril, nao no de 1 de abril', async () => {
    await enviar('patch', `/vinculos/${vinculo1}`, admin, {
      cargo: 'Diretor',
      vigenteDesde: '2026-04-15',
    }).expect(200);
    const lista = await linhasDa(comp4, admin);
    const linhaV1 = lista.linhas.find((l) => l.vinculoId === vinculo1)!.id;
    const h = (await holerite(linhaV1, admin).expect(200)).body as Holerite;
    expect(h.empregado.cargo).toBe('Diretor');
  });
});

describe('permissoes, isolamento e erros', () => {
  it('ANALISTA abre o holerite (JSON e PDF)', async () => {
    await holerite(linhaMarco, analista).expect(200);
    await holerite(linhaMarco, analista, 'pdf').expect(200);
  });

  it('escritorio B: 404 e nenhuma LEU gravada para o escritorio A', async () => {
    const antesA = await contarLeu(linhaMarco);
    const antesB = await contarLeu(linhaMarco, outroId);
    const res = await holerite(linhaMarco, adminOutro).expect(404);
    expect(JSON.stringify(res.body)).not.toContain(NOME1);
    expect(await contarLeu(linhaMarco)).toBe(antesA);
    expect(await contarLeu(linhaMarco, outroId)).toBe(antesB);
  });

  it('formato invalido: 400 e nenhuma LEU', async () => {
    const antes = await contarLeu(linhaMarco);
    await holerite(linhaMarco, admin, 'xml').expect(400);
    await holerite(linhaMarco, admin, 'PDF').expect(400);
    expect(await contarLeu(linhaMarco)).toBe(antes);
  });

  it('linha inexistente: 404', async () => {
    const res = await holerite(randomUUID(), admin).expect(404);
    expect((res.body as { message: string }).message).toBe(
      'linha nao encontrada',
    );
  });

  it('linha de competencia so consolidada (sem calculo): 409 e nenhuma LEU', async () => {
    await enviar(
      'post',
      `${caminho}/competencias/${comp5}/consolidar`,
      admin,
    ).expect(201);
    const linhaId = await comoOwner(async (tx) => {
      const criada = await tx.folhaLinha.create({
        data: {
          escritorioId,
          empresaClienteId: empresaId,
          competenciaId: comp5,
          vinculoId: vinculo1,
          liquido: 0,
          baseInss: 0,
          baseIrrf: 0,
          baseFgts: 0,
          avisos: [],
          calculadaEm: new Date(),
        },
      });
      return criada.id;
    }, escritorioId);
    const antes = await contarLeu(linhaId);
    const res = await holerite(linhaId, admin).expect(409);
    expect((res.body as { message: string }).message).toBe(
      'competencia sem calculo',
    );
    expect(await contarLeu(linhaId)).toBe(antes);
  });

  it('modulo FOLHA desligado: 403', async () => {
    const ator = { escritorioId, usuarioId: adminId };
    await tenant.run(
      escritorioId,
      (tx) => modulos.desligar(tx, ator, 'FOLHA'),
      { usuarioId: adminId },
    );
    try {
      await holerite(linhaMarco, admin).expect(403);
    } finally {
      await tenant.run(escritorioId, (tx) => modulos.ligar(tx, ator, 'FOLHA'), {
        usuarioId: adminId,
      });
    }
  });

  it('id que nao e UUID: 400', async () => {
    await ler(`${caminho}/linhas/nao-e-uuid/holerite`, admin).expect(400);
  });

  it('formato repetido (?formato=pdf&formato=pdf): 400 e nenhuma LEU', async () => {
    const antes = await contarLeu(linhaMarco);
    await ler(
      `${caminho}/linhas/${linhaMarco}/holerite?formato=pdf&formato=pdf`,
      admin,
    ).expect(400);
    expect(await contarLeu(linhaMarco)).toBe(antes);
  });

  it('verba com codigo fora do catalogo: 422 holerite invalido e nenhuma LEU', async () => {
    const verbaId = await comoOwner(
      async (tx) =>
        (
          await tx.folhaVerba.create({
            data: {
              escritorioId,
              linhaId: linhaMarco,
              codigo: 'CODIGO_FORA',
              evento: 'PROVENTO',
              valor: 1,
              tratamento: {},
            },
          })
        ).id,
      escritorioId,
    );
    try {
      const antes = await contarLeu(linhaMarco);
      const res = await holerite(linhaMarco, admin).expect(422);
      expect((res.body as { message: string }).message).toBe(
        'holerite invalido',
      );
      expect(await contarLeu(linhaMarco)).toBe(antes);
    } finally {
      await comoOwner(async (tx) => {
        await tx.folhaVerba.delete({ where: { id: verbaId } });
      }, escritorioId);
    }
  });

  it('CPF ausente: 422 cpf ausente e nenhuma LEU', async () => {
    const original = await comoOwner(async (tx) => {
      const vinc = await tx.vinculo.findFirstOrThrow({
        where: { id: vinculo2 },
        select: { pessoaId: true },
      });
      const pessoa = await tx.pessoa.findFirstOrThrow({
        where: { id: vinc.pessoaId },
        select: { id: true, cpf: true },
      });
      await tx.pessoa.update({ where: { id: pessoa.id }, data: { cpf: null } });
      return pessoa;
    }, escritorioId);
    try {
      const antes = await contarLeu(linhaAbrilNegativa);
      const res = await holerite(linhaAbrilNegativa, admin).expect(422);
      expect((res.body as { message: string }).message).toBe('cpf ausente');
      expect(await contarLeu(linhaAbrilNegativa)).toBe(antes);
    } finally {
      await comoOwner(async (tx) => {
        await tx.pessoa.update({
          where: { id: original.id },
          data: { cpf: original.cpf },
        });
      }, escritorioId);
    }
  });

  it('falha injetada na trilha (trigger BEFORE INSERT em Auditoria): 5xx sem corpo de holerite', async () => {
    await comoOwner(async (tx) => {
      await tx.$executeRawUnsafe(
        "CREATE OR REPLACE FUNCTION praxis_teste_falha_auditoria() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'falha injetada'; END $$",
      );
      await tx.$executeRawUnsafe(
        'CREATE TRIGGER praxis_teste_falha_auditoria BEFORE INSERT ON "Auditoria" FOR EACH ROW EXECUTE FUNCTION praxis_teste_falha_auditoria()',
      );
    });
    try {
      const antes = await contarLeu(linhaMarco);
      const json = await holerite(linhaMarco, admin);
      expect(json.status).toBeGreaterThanOrEqual(500);
      expect(JSON.stringify(json.body)).not.toContain(NOME1);
      const pdf = await holerite(linhaMarco, admin, 'pdf');
      expect(pdf.status).toBeGreaterThanOrEqual(500);
      expect(pdf.headers['content-type']).not.toMatch(/application\/pdf/);
      expect(await contarLeu(linhaMarco)).toBe(antes);
    } finally {
      await comoOwner(async (tx) => {
        await tx.$executeRawUnsafe(
          'DROP TRIGGER IF EXISTS praxis_teste_falha_auditoria ON "Auditoria"',
        );
        await tx.$executeRawUnsafe(
          'DROP FUNCTION IF EXISTS praxis_teste_falha_auditoria()',
        );
      });
    }
  });
});
