import { randomUUID } from 'node:crypto';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { ateDia } from '../src/documentos/validade';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { ModulosService } from '../src/modulos/modulos.service';
import { apagarEscritorios, comoOwner } from './acesso-owner';
import {
  criarApp,
  criarEscritorio,
  criarUsuario,
  cookiesSessao,
  csrfDe,
  login,
  ORIGEM_TESTE,
  prisma,
  tenant,
  type UsuarioTeste,
} from './auth-fixtures';

// HTTP real + RLS direta: documentos que vencem (validade na conferencia, lista, perfil e isolamento).
const modulos = new ModulosService(new AuditoriaService());
const sufixo = randomUUID().slice(0, 8);
const emailAdm = `dv-adm-${sufixo}@escritorio.com`;
const emailAna = `dv-ana-${sufixo}@escritorio.com`;
const emailAdmB = `dv-adm-b-${sufixo}@escritorio.com`;
const CPF = '529.982.247-25';
const DADOS = {
  cpf: CPF,
  rg: '12.345.678-9',
  nascimento: '1990-05-17',
  endereco: 'Rua Exemplo, 100, Centro',
  telefone: '(11) 99999-0000',
};
const OBRIGATORIOS = [
  'RG_CNH',
  'CPF',
  'COMPROVANTE_RESIDENCIA',
  'CTPS',
  'CERTIDAO',
];
const PDF = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(200, 0x20)]);

type Sessao = { cookie: string; csrf: string };
type Corpo = Record<string, unknown>;
type Documento = {
  id: string;
  tipo: string;
  status: string;
  validade: string | null;
};

let A: string;
let B: string;
let app: NestExpressApplication;
let adminA: UsuarioTeste;
let anaA: UsuarioTeste;
let empresaA: string;
let empresaB: string;
let sAdm: Sessao;
let sAna: Sessao;
let sAdmB: Sessao;
const corpo = (r: { body: unknown }): Corpo => r.body as Corpo;
const CNPJ = () => String(Math.floor(Math.random() * 1e14)).padStart(14, '0');
const CNPJ_A = '11.222.333/0001-81';

async function sessaoDe(email: string): Promise<Sessao> {
  const res = await login(app, email).expect(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

const ler = (s: Sessao, caminho: string) =>
  request(app.getHttpServer()).get(caminho).set('Cookie', s.cookie);

const escrever = (s: Sessao, caminho: string) =>
  request(app.getHttpServer())
    .post(caminho)
    .set('Cookie', s.cookie)
    .set('Origin', ORIGEM_TESTE)
    .set('x-csrf-token', s.csrf);

const alterar = (s: Sessao, caminho: string) =>
  request(app.getHttpServer())
    .patch(caminho)
    .set('Cookie', s.cookie)
    .set('Origin', ORIGEM_TESTE)
    .set('x-csrf-token', s.csrf);

const publico = (metodo: 'get' | 'put', caminho: string, token: string) =>
  request(app.getHttpServer())[metodo](caminho).set('x-link-token', token);

const enviar = (token: string, tipo: string) =>
  publico('put', `/publico/admissao/documentos/${tipo}`, token).attach(
    'arquivo',
    PDF,
    {
      filename: 'documento.pdf',
      contentType: 'application/pdf',
    },
  );

const dia = (n: number) => ateDia(new Date(), n);
const diaDoBanco = (d: Date | null) =>
  d ? d.toISOString().slice(0, 10) : null;

// Vinculo ativo com documentos de validade pre-definida (datas de calendario de Sao Paulo, a partir de hoje).
type DocSpec = { tipo: string; validade: string | null };
async function vinculoComDocumentos(
  escritorioId: string,
  empresaClienteId: string,
  criadoPorId: string,
  pessoaId: string,
  documentos: DocSpec[],
  dataDesligamento: string | null = null,
): Promise<{
  vinculoId: string;
  admissaoId: string;
  documentoIds: Record<string, string>;
}> {
  const admissaoId = randomUUID();
  const vinculoId = randomUUID();
  const documentoIds: Record<string, string> = {};
  await tenant.run(escritorioId, async (tx) => {
    await tx.admissao.create({
      data: {
        id: admissaoId,
        escritorioId,
        empresaClienteId,
        pessoaId,
        cargo: 'Auxiliar',
        dataInicio: new Date('2026-01-05T00:00:00Z'),
        status: 'COMPLETA',
        criadoPorId,
      },
    });
    for (const doc of documentos) {
      const id = randomUUID();
      documentoIds[doc.tipo] = id;
      await tx.documentoEnviado.create({
        data: {
          id,
          escritorioId,
          admissaoId,
          tipo: doc.tipo,
          obrigatorio: true,
          status: 'ENVIADO',
          mime: 'application/pdf',
          tamanho: 200,
          enviadoEm: new Date(),
          validade: doc.validade ? new Date(`${doc.validade}T00:00:00Z`) : null,
        },
      });
    }
    await tx.vinculo.create({
      data: {
        id: vinculoId,
        escritorioId,
        pessoaId,
        empresaClienteId,
        cargo: 'Auxiliar',
        dataAdmissao: new Date('2026-01-05T00:00:00Z'),
        dataDesligamento: dataDesligamento
          ? new Date(`${dataDesligamento}T00:00:00Z`)
          : null,
        admissaoId,
        criadoPorId,
      },
    });
  });
  return { vinculoId, admissaoId, documentoIds };
}

async function pessoaNova(s: Sessao, nome: string): Promise<string> {
  return corpo(await escrever(s, '/pessoas').send({ nome }).expect(201))
    .id as string;
}

async function novaAdmissao(): Promise<{ id: string; token: string }> {
  const pessoaId = await pessoaNova(
    sAna,
    `Candidato ${randomUUID().slice(0, 6)}`,
  );
  const criada = await escrever(sAna, '/admissoes')
    .send({
      empresaClienteId: empresaA,
      pessoaId,
      cargo: 'Auxiliar administrativo',
      dataInicio: '2026-12-15',
    })
    .expect(201);
  return {
    id: corpo(criada).id as string,
    token: corpo(criada).token as string,
  };
}

// Admissao em conferencia: dados e os cinco obrigatorios enviados (os opcionais ficam PENDENTE).
async function admissaoEmConferencia(): Promise<{ id: string; token: string }> {
  const adm = await novaAdmissao();
  await publico('put', '/publico/admissao/dados', adm.token)
    .send(DADOS)
    .expect(200);
  for (const tipo of OBRIGATORIOS) await enviar(adm.token, tipo).expect(200);
  return adm;
}

async function documentosDe(
  s: Sessao,
  admissaoId: string,
): Promise<Documento[]> {
  return corpo(await ler(s, `/admissoes/${admissaoId}`).expect(200))
    .documentos as Documento[];
}

const docDe = async (s: Sessao, admissaoId: string, tipo: string) =>
  (await documentosDe(s, admissaoId)).find((d) => d.tipo === tipo) as Documento;

const aprovar = (
  s: Sessao,
  admissaoId: string,
  docId: string,
  body: Corpo = {},
) =>
  escrever(s, `/admissoes/${admissaoId}/documentos/${docId}/aprovar`).send(
    body,
  );

beforeAll(async () => {
  A = await criarEscritorio(`DVA-${sufixo}`);
  B = await criarEscritorio(`DVB-${sufixo}`);
  adminA = await criarUsuario(A, {
    nome: 'Adm A',
    email: emailAdm,
    papel: 'ADMIN',
  });
  anaA = await criarUsuario(A, { nome: 'Ana A', email: emailAna });
  const admB = await criarUsuario(B, {
    nome: 'Adm B',
    email: emailAdmB,
    papel: 'ADMIN',
  });
  for (const [escritorio, usuario] of [
    [A, adminA],
    [B, admB],
  ] as const) {
    for (const nome of ['PESSOAS', 'ADMISSAO'] as const) {
      await tenant.run(
        escritorio,
        (tx) =>
          modulos.ligar(
            tx,
            { escritorioId: escritorio, usuarioId: usuario.id },
            nome,
          ),
        { usuarioId: usuario.id },
      );
    }
  }
  empresaB = randomUUID();
  await tenant.run(B, (tx) =>
    tx.empresaCliente.create({
      data: { id: empresaB, escritorioId: B, nome: 'EB', cnpj: CNPJ() },
    }),
  );
  app = await criarApp();
  sAdm = await sessaoDe(emailAdm);
  sAna = await sessaoDe(emailAna);
  sAdmB = await sessaoDe(emailAdmB);
  empresaA = corpo(
    await escrever(sAdm, '/empresas')
      .send({ nome: 'Empresa Validade', cnpj: CNPJ_A })
      .expect(201),
  ).id as string;
});

afterAll(async () => {
  await comoOwner(async (tx) => {
    await tx.$executeRawUnsafe(
      'DROP TRIGGER IF EXISTS falha_injetada_validade ON "Auditoria"',
    );
    await tx.$executeRawUnsafe(
      'DROP FUNCTION IF EXISTS falha_injetada_validade()',
    );
  });
  await app?.close();
  await apagarEscritorios([A, B]);
  await prisma.$disconnect();
});

describe('GET /pessoas/vencendo: lista por fronteira', () => {
  let pessoaP1: string;
  let pessoaP2: string;
  let pessoaPerfil: string;

  beforeAll(async () => {
    pessoaP1 = await pessoaNova(sAna, `Maria ${sufixo}`);
    pessoaP2 = await pessoaNova(sAna, `Joao ${sufixo}`);
    pessoaPerfil = pessoaP1;
    await vinculoComDocumentos(A, empresaA, anaA.id, pessoaP1, [
      { tipo: 'CPF', validade: dia(-1) }, // VENCIDO
      { tipo: 'RG_CNH', validade: dia(0) }, // VENCE_HOJE
      { tipo: 'CTPS', validade: dia(30) }, // A_VENCER (no limite)
      { tipo: 'CERTIDAO', validade: dia(31) }, // fora: um dia alem
      { tipo: 'COMPROVANTE_RESIDENCIA', validade: null }, // fora: sem validade
    ]);
    // vinculo desligado ontem: fora mesmo com documento dentro da janela
    await vinculoComDocumentos(
      A,
      empresaA,
      anaA.id,
      pessoaP2,
      [{ tipo: 'CPF', validade: dia(1) }],
      dia(-1),
    );
    // outro escritorio com documento que venceria hoje: nunca aparece em A
    const pessoaB = await pessoaNova(sAdmB, `Outra ${sufixo}`);
    await vinculoComDocumentos(
      B,
      empresaB,
      (await comoOwner(
        (tx) => tx.usuario.findFirst({ where: { escritorioId: B } }),
        B,
      ))!.id,
      pessoaB,
      [{ tipo: 'CPF', validade: dia(0) }],
    );
  });

  it('ANALISTA ve vencido, vence hoje e a vencer no limite, em ordem de validade', async () => {
    const r = await ler(sAna, '/pessoas/vencendo?dias=30').expect(200);
    const itens = corpo(r).itens as Corpo[];
    expect(itens.map((i) => i.tipo)).toEqual(['CPF', 'RG_CNH', 'CTPS']);
    expect(itens.map((i) => i.diasRestantes)).toEqual([-1, 0, 30]);
    expect(itens.map((i) => i.situacao)).toEqual([
      'VENCIDO',
      'VENCE_HOJE',
      'A_VENCER',
    ]);
    expect(corpo(r)).toMatchObject({ total: 3, truncado: false });
  });

  it('ADMIN tambem le; sem dias usa 30', async () => {
    const semParam = await ler(sAdm, '/pessoas/vencendo').expect(200);
    expect((corpo(semParam).itens as Corpo[]).map((i) => i.tipo)).toEqual([
      'CPF',
      'RG_CNH',
      'CTPS',
    ]);
  });

  it('dias=31 inclui o que vence no dia 31; dias=1 deixa so vencido e hoje', async () => {
    const mais = await ler(sAna, '/pessoas/vencendo?dias=31').expect(200);
    expect((corpo(mais).itens as Corpo[]).map((i) => i.tipo)).toContain(
      'CERTIDAO',
    );
    const menos = await ler(sAna, '/pessoas/vencendo?dias=1').expect(200);
    expect((corpo(menos).itens as Corpo[]).map((i) => i.tipo)).toEqual([
      'CPF',
      'RG_CNH',
    ]);
  });

  it('vinculo desligado fica fora; outro escritorio nunca aparece', async () => {
    const r = await ler(sAna, '/pessoas/vencendo?dias=30').expect(200);
    const ids = (corpo(r).itens as Corpo[]).map((i) => i.pessoaId);
    expect(ids.every((id) => id === pessoaP1)).toBe(true);
  });

  it('dias fora de 1 a 365 ou nao inteiro = 400', async () => {
    for (const v of ['0', '366', 'abc', '30.5']) {
      await ler(sAna, `/pessoas/vencendo?dias=${v}`).expect(400);
    }
  });

  it('resposta sem CPF, e-mail nem telefone (so id, nome, tipo e datas)', async () => {
    await alterar(sAna, `/pessoas/${pessoaPerfil}`)
      .send({ cpf: CPF, telefone: '(11) 99999-0000' })
      .expect(200);
    const r = await ler(sAna, '/pessoas/vencendo?dias=30').expect(200);
    const texto = JSON.stringify(r.body);
    expect(texto).not.toContain(CPF);
    expect(texto).not.toContain('99999-0000');
    for (const item of corpo(r).itens as Corpo[]) {
      expect(Object.keys(item).sort()).toEqual(
        [
          'diasRestantes',
          'documentoId',
          'empresaClienteId',
          'empresaNome',
          'pessoaId',
          'pessoaNome',
          'situacao',
          'tipo',
          'validade',
          'vinculoId',
        ].sort(),
      );
    }
  });

  it('perfil da pessoa traz a contagem: 1 vencido e 2 a vencer em 30 dias (hoje incluso)', async () => {
    const r = await ler(sAna, `/pessoas/${pessoaPerfil}`).expect(200);
    expect(corpo(r).documentosVencimento).toEqual({
      vencidos: 1,
      aVencer30: 2,
    });
  });

  it('perfil de pessoa so com vinculo desligado: zeros', async () => {
    const r = await ler(sAna, `/pessoas/${pessoaP2}`).expect(200);
    expect(corpo(r).documentosVencimento).toEqual({
      vencidos: 0,
      aVencer30: 0,
    });
  });
});

describe('conferencia define a validade (recibo, limpar, recusas e atomicidade)', () => {
  it('aprovar com validade grava o dia e o recibo traz a validade relida', async () => {
    const adm = await admissaoEmConferencia();
    const doc = await docDe(sAna, adm.id, 'CPF');
    const r = await aprovar(sAna, adm.id, doc.id, {
      validade: '2027-06-30',
    }).expect(200);
    const recibo = (corpo(r).documentos as Documento[]).find(
      (d) => d.id === doc.id,
    );
    expect(recibo?.validade).toBe('2027-06-30');
    const gravado = await comoOwner(
      (tx) => tx.documentoEnviado.findUnique({ where: { id: doc.id } }),
      A,
    );
    expect(diaDoBanco(gravado!.validade)).toBe('2027-06-30');
  });

  it('ilegivel com validade null limpa a validade gravada', async () => {
    const adm = await admissaoEmConferencia();
    const doc = await docDe(sAna, adm.id, 'CPF');
    await aprovar(sAna, adm.id, doc.id, { validade: '2027-06-30' }).expect(200);
    const r = await escrever(
      sAna,
      `/admissoes/${adm.id}/documentos/${doc.id}/ilegivel`,
    )
      .send({ validade: null })
      .expect(200);
    expect(
      (corpo(r).documentos as Documento[]).find((d) => d.id === doc.id)
        ?.validade,
    ).toBeNull();
  });

  it('sem validade no corpo nao mexe na validade gravada', async () => {
    const adm = await admissaoEmConferencia();
    const doc = await docDe(sAna, adm.id, 'CPF');
    await aprovar(sAna, adm.id, doc.id, { validade: '2027-06-30' }).expect(200);
    await escrever(
      sAna,
      `/admissoes/${adm.id}/documentos/${doc.id}/ilegivel`,
    ).expect(200);
    const gravado = await comoOwner(
      (tx) => tx.documentoEnviado.findUnique({ where: { id: doc.id } }),
      A,
    );
    expect(diaDoBanco(gravado!.validade)).toBe('2027-06-30');
  });

  it('validade anterior ao envio = 400 e nada gravado', async () => {
    const adm = await admissaoEmConferencia();
    const doc = await docDe(sAna, adm.id, 'CPF');
    const r = await aprovar(sAna, adm.id, doc.id, {
      validade: '2000-01-01',
    }).expect(400);
    expect(corpo(r).message).toBe('validade anterior ao envio');
    expect((await docDe(sAna, adm.id, 'CPF')).status).toBe('ENVIADO');
  });

  it('30/02 e formato errado = 400; mais de 20 anos = 400', async () => {
    const adm = await admissaoEmConferencia();
    const doc = await docDe(sAna, adm.id, 'CPF');
    await aprovar(sAna, adm.id, doc.id, { validade: '2027-02-30' }).expect(400);
    await aprovar(sAna, adm.id, doc.id, { validade: '30/06/2027' }).expect(400);
    await aprovar(sAna, adm.id, doc.id, { validade: '2099-01-01' }).expect(400);
  });

  it('documento sem arquivo (PENDENTE opcional) com validade = 422 documento sem arquivo', async () => {
    const adm = await admissaoEmConferencia();
    const pendente = (await documentosDe(sAna, adm.id)).find(
      (d) => d.status === 'PENDENTE',
    ) as Documento;
    expect(pendente).toBeDefined();
    const r = await aprovar(sAna, adm.id, pendente.id, {
      validade: '2027-06-30',
    }).expect(422);
    expect(corpo(r).message).toBe('documento sem arquivo');
  });

  it('falha injetada na trilha: a validade nao fica gravada e o status nao muda', async () => {
    const adm = await admissaoEmConferencia();
    const doc = await docDe(sAna, adm.id, 'CPF');
    await comoOwner(async (tx) => {
      await tx.$executeRawUnsafe(`
        CREATE OR REPLACE FUNCTION falha_injetada_validade() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
          IF NEW.acao = 'ALTEROU' AND NEW.alvo = 'Admissao:${adm.id}' THEN
            RAISE EXCEPTION 'FALHA_INJETADA';
          END IF;
          RETURN NEW;
        END $$;`);
      await tx.$executeRawUnsafe(
        'CREATE TRIGGER falha_injetada_validade BEFORE INSERT ON "Auditoria" FOR EACH ROW EXECUTE FUNCTION falha_injetada_validade()',
      );
    });
    const r = await aprovar(sAna, adm.id, doc.id, { validade: '2027-06-30' });
    expect(r.status).toBeGreaterThanOrEqual(500);
    const depois = await docDe(sAna, adm.id, 'CPF');
    expect(depois.status).toBe('ENVIADO');
    expect(depois.validade).toBeNull();
    const aprovou = await comoOwner(
      (tx) =>
        tx.auditoria.count({
          where: { acao: 'APROVOU', alvo: `Admissao:${adm.id}` },
        }),
      A,
    );
    expect(aprovou).toBe(0);
  });

  it('dois aprovar simultaneos com validades diferentes: um 200 e o outro 409; grava o do 200', async () => {
    const adm = await admissaoEmConferencia();
    const doc = await docDe(sAna, adm.id, 'CPF');
    const [x, y] = await Promise.all([
      aprovar(sAna, adm.id, doc.id, { validade: '2027-01-01' }),
      aprovar(sAdm, adm.id, doc.id, { validade: '2027-02-01' }),
    ]);
    const [vencedor, perdedor] = x.status === 200 ? [x, y] : [y, x];
    expect([x.status, y.status].sort()).toEqual([200, 409]);
    const gravado = await comoOwner(
      (tx) => tx.documentoEnviado.findUnique({ where: { id: doc.id } }),
      A,
    );
    expect(diaDoBanco(gravado!.validade)).toBe(
      (corpo(vencedor).documentos as Documento[]).find((d) => d.id === doc.id)
        ?.validade,
    );
    expect(perdedor.status).toBe(409);
  });

  it('RLS: o papel do app de outro escritorio nao le o documento com validade', async () => {
    const adm = await admissaoEmConferencia();
    const doc = await docDe(sAna, adm.id, 'CPF');
    await aprovar(sAna, adm.id, doc.id, { validade: '2027-06-30' }).expect(200);
    const visto = await tenant.run(B, (tx) =>
      tx.documentoEnviado.findMany({ where: { id: doc.id } }),
    );
    expect(visto).toEqual([]);
    const visto2 = await tenant.run(B, (tx) =>
      tx.documentoEnviado.findFirst({ where: { admissaoId: adm.id } }),
    );
    expect(visto2).toBeNull();
  });
});
