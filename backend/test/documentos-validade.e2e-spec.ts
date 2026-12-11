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
type DocSpec = { tipo: string; validade: string | null; status?: string };
async function vinculoComDocumentos(
  escritorioId: string,
  empresaClienteId: string,
  criadoPorId: string,
  pessoaId: string,
  documentos: DocSpec[],
  dataDesligamento: string | null = null,
  statusAdmissao = 'COMPLETA',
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
        status: statusAdmissao,
        criadoPorId,
      },
    });
    for (const doc of documentos) {
      const id = randomUUID();
      const arquivoId = randomUUID();
      documentoIds[doc.tipo] = id;
      await tx.arquivo.create({
        data: { id: arquivoId, escritorioId, local: 'MINIO' },
      });
      await tx.documentoEnviado.create({
        data: {
          id,
          escritorioId,
          admissaoId,
          tipo: doc.tipo,
          obrigatorio: true,
          status: doc.status ?? 'APROVADO',
          mime: 'application/pdf',
          tamanho: 200,
          arquivoId,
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

describe('reenvio apos ILEGIVEL: validade zerada, fora da lista e da contagem', () => {
  it('marca ILEGIVEL com validade: sai da lista; reenvio zera a validade; perfil conta so o aprovado', async () => {
    const adm = await admissaoEmConferencia();
    const detalhe = corpo(await ler(sAna, `/admissoes/${adm.id}`).expect(200));
    const pessoaId = (detalhe.pessoa as Corpo).id as string;
    const rg = await docDe(sAna, adm.id, 'RG_CNH');
    const cpf = await docDe(sAna, adm.id, 'CPF');
    await aprovar(sAna, adm.id, rg.id, { validade: dia(10) }).expect(200);
    await aprovar(sAna, adm.id, cpf.id, { validade: dia(5) }).expect(200);
    await escrever(sAna, `/admissoes/${adm.id}/documentos/${cpf.id}/ilegivel`)
      .send({ validade: dia(5) })
      .expect(200);
    await tenant.run(A, (tx) =>
      tx.vinculo.create({
        data: {
          id: randomUUID(),
          escritorioId: A,
          pessoaId,
          empresaClienteId: empresaA,
          cargo: 'Auxiliar',
          dataAdmissao: new Date('2026-01-05T00:00:00Z'),
          admissaoId: adm.id,
          criadoPorId: anaA.id,
        },
      }),
    );
    const antes = corpo(
      await ler(sAna, '/pessoas/vencendo?dias=30').expect(200),
    ).itens as Corpo[];
    const idsAntes = antes.map((i) => i.documentoId);
    expect(idsAntes).toContain(rg.id);
    expect(idsAntes).not.toContain(cpf.id);

    await enviar(adm.token, 'CPF').expect(200);
    const gravado = await comoOwner(
      (tx) => tx.documentoEnviado.findUnique({ where: { id: cpf.id } }),
      A,
    );
    expect(gravado?.validade).toBeNull();
    expect(gravado?.status).toBe('ENVIADO');

    const depois = corpo(
      await ler(sAna, '/pessoas/vencendo?dias=30').expect(200),
    ).itens as Corpo[];
    expect(depois.map((i) => i.documentoId)).not.toContain(cpf.id);
    const perfil = await ler(sAna, `/pessoas/${pessoaId}`).expect(200);
    expect(corpo(perfil).documentosVencimento).toEqual({
      vencidos: 0,
      aVencer30: 1,
    });
  });
});

describe('perfil: contagem por pessoa (nao soma as outras)', () => {
  it('cada pessoa conta so os proprios documentos', async () => {
    const p6 = await pessoaNova(sAna, `Seis ${sufixo}`);
    const p7 = await pessoaNova(sAna, `Sete ${sufixo}`);
    await vinculoComDocumentos(A, empresaA, anaA.id, p6, [
      { tipo: 'CPF', validade: dia(-2) },
      { tipo: 'RG_CNH', validade: dia(3) },
    ]);
    await vinculoComDocumentos(A, empresaA, anaA.id, p7, [
      { tipo: 'CPF', validade: dia(-9) },
      { tipo: 'CTPS', validade: dia(20) },
      { tipo: 'CERTIDAO', validade: dia(25) },
    ]);
    expect(
      corpo(await ler(sAna, `/pessoas/${p6}`).expect(200)).documentosVencimento,
    ).toEqual({ vencidos: 1, aVencer30: 1 });
    expect(
      corpo(await ler(sAna, `/pessoas/${p7}`).expect(200)).documentosVencimento,
    ).toEqual({ vencidos: 1, aVencer30: 2 });
  });
});

describe('vinculo desligado hoje continua ativo (regra do repo)', () => {
  it('desligamento hoje entra; desligamento ontem fica fora', async () => {
    const hoje = await pessoaNova(sAna, `Hoje ${sufixo}`);
    const ontem = await pessoaNova(sAna, `Ontem ${sufixo}`);
    const comHoje = await vinculoComDocumentos(
      A,
      empresaA,
      anaA.id,
      hoje,
      [{ tipo: 'CPF', validade: dia(2) }],
      dia(0),
    );
    const comOntem = await vinculoComDocumentos(
      A,
      empresaA,
      anaA.id,
      ontem,
      [{ tipo: 'CPF', validade: dia(2) }],
      dia(-1),
    );
    const ids = (
      corpo(await ler(sAna, '/pessoas/vencendo?dias=30').expect(200))
        .itens as Corpo[]
    ).map((i) => i.documentoId);
    expect(ids).toContain(comHoje.documentoIds.CPF);
    expect(ids).not.toContain(comOntem.documentoIds.CPF);
  });
});

describe('dias: formatos da query (HTTP)', () => {
  it('1e2 e espaco = 400; 007 = 200; dias repetido = 400', async () => {
    await ler(sAna, '/pessoas/vencendo?dias=1e2').expect(400);
    await ler(sAna, '/pessoas/vencendo?dias=%2030').expect(400);
    await ler(sAna, '/pessoas/vencendo?dias=007').expect(200);
    await ler(sAna, '/pessoas/vencendo?dias=1&dias=2').expect(400);
  });
});

describe('teto de 200 com 201 documentos validos (escritorio proprio)', () => {
  let C: string;
  let sC: Sessao;
  let anaC: UsuarioTeste;
  let pessoaC: string;
  const emailC = `dv-ana-c-${sufixo}@escritorio.com`;

  beforeAll(async () => {
    C = await criarEscritorio(`DVC-${sufixo}`);
    anaC = await criarUsuario(C, { nome: 'Ana C', email: emailC });
    await tenant.run(C, (tx) =>
      modulos.ligar(tx, { escritorioId: C, usuarioId: null }, 'PESSOAS'),
    );
    sC = await sessaoDe(emailC);
    const empresaC = randomUUID();
    await tenant.run(C, (tx) =>
      tx.empresaCliente.create({
        data: { id: empresaC, escritorioId: C, nome: 'EC', cnpj: CNPJ() },
      }),
    );
    pessoaC = await pessoaNova(sC, `Teto ${sufixo}`);
    const docs = Array.from({ length: 201 }, (_, i) => ({
      tipo: `DOC_${String(i).padStart(3, '0')}`,
      validade: dia(1 + (i % 25)),
    }));
    await vinculoComDocumentos(C, empresaC, anaC.id, pessoaC, docs);
  });

  afterAll(async () => {
    await apagarEscritorios([C]);
  });

  it('itens = 200, total = 201 e truncado = true', async () => {
    const r = await ler(sC, '/pessoas/vencendo?dias=30').expect(200);
    expect(corpo(r)).toMatchObject({ total: 201, truncado: true });
    expect((corpo(r).itens as Corpo[]).length).toBe(200);
  });
});

describe('PATCH /admissoes/:id/documentos/:docId/validade (rota propria)', () => {
  const rota = (admissaoId: string, docId: string) =>
    `/admissoes/${admissaoId}/documentos/${docId}/validade`;
  const alteracoes = (admissaoId: string) =>
    comoOwner(
      (tx) =>
        tx.auditoria.count({
          where: { alvo: `Admissao:${admissaoId}`, acao: 'ALTEROU' },
        }),
      A,
    );
  const validadeNoBanco = (docId: string) =>
    comoOwner(
      (tx) => tx.documentoEnviado.findUnique({ where: { id: docId } }),
      A,
    ).then((d) => diaDoBanco(d?.validade ?? null));

  it('aceita em COMPLETA, EXPORTADA e EM_CONFERENCIA e devolve recibo', async () => {
    const completa = await vinculoComDocumentos(
      A,
      empresaA,
      anaA.id,
      await pessoaNova(sAna, `R1 ${sufixo}`),
      [{ tipo: 'CPF', validade: dia(5) }],
    );
    const exportada = await vinculoComDocumentos(
      A,
      empresaA,
      anaA.id,
      await pessoaNova(sAna, `R2 ${sufixo}`),
      [{ tipo: 'CPF', validade: dia(5) }],
      null,
      'EXPORTADA',
    );
    const emConf = await admissaoEmConferencia();
    await aprovar(
      sAna,
      emConf.id,
      (await docDe(sAna, emConf.id, 'CPF')).id,
    ).expect(200);
    const docConf = await docDe(sAna, emConf.id, 'CPF');
    for (const [admissaoId, docId] of [
      [completa.admissaoId, completa.documentoIds.CPF],
      [exportada.admissaoId, exportada.documentoIds.CPF],
      [emConf.id, docConf.id],
    ]) {
      const r = await alterar(sAna, rota(admissaoId, docId))
        .send({ validade: dia(20) })
        .expect(200);
      expect(corpo(r)).toMatchObject({
        documentoId: docId,
        tipo: 'CPF',
        validade: dia(20),
        situacao: 'A_VENCER',
      });
      expect(corpo(r).diasRestantes).toBe(20);
    }
  });

  it('admissao CANCELADA = 409 "admissao cancelada"', async () => {
    const cancelada = await vinculoComDocumentos(
      A,
      empresaA,
      anaA.id,
      await pessoaNova(sAna, `C ${sufixo}`),
      [{ tipo: 'CPF', validade: dia(5) }],
      null,
      'CANCELADA',
    );
    const r = await alterar(
      sAna,
      rota(cancelada.admissaoId, cancelada.documentoIds.CPF),
    )
      .send({ validade: dia(9) })
      .expect(409);
    expect(corpo(r).message).toBe('admissao cancelada');
    expect(await validadeNoBanco(cancelada.documentoIds.CPF)).toBe(dia(5));
  });

  it('documento que nao esta APROVADO = 422 (ENVIADO, ILEGIVEL, PENDENTE)', async () => {
    const adm = await vinculoComDocumentos(
      A,
      empresaA,
      anaA.id,
      await pessoaNova(sAna, `N ${sufixo}`),
      [
        { tipo: 'DOC_ENV', validade: null, status: 'ENVIADO' },
        { tipo: 'DOC_ILE', validade: null, status: 'ILEGIVEL' },
        { tipo: 'DOC_PEN', validade: null, status: 'PENDENTE' },
      ],
    );
    for (const tipo of ['DOC_ENV', 'DOC_ILE', 'DOC_PEN']) {
      const r = await alterar(
        sAna,
        rota(adm.admissaoId, adm.documentoIds[tipo]),
      )
        .send({ validade: dia(9) })
        .expect(422);
      expect(corpo(r).message).toBe('documento nao aprovado');
    }
  });

  it('null limpa a validade e o documento sai da lista', async () => {
    const pessoa = await pessoaNova(sAna, `L ${sufixo}`);
    const adm = await vinculoComDocumentos(A, empresaA, anaA.id, pessoa, [
      { tipo: 'CPF', validade: dia(5) },
    ]);
    const docId = adm.documentoIds.CPF;
    const antes = corpo(
      await ler(sAna, '/pessoas/vencendo?dias=30').expect(200),
    ).itens as Corpo[];
    expect(antes.map((i) => i.documentoId)).toContain(docId);
    const r = await alterar(sAna, rota(adm.admissaoId, docId))
      .send({ validade: null })
      .expect(200);
    expect(corpo(r)).toMatchObject({
      documentoId: docId,
      validade: null,
      situacao: null,
    });
    expect(await validadeNoBanco(docId)).toBeNull();
    const depois = corpo(
      await ler(sAna, '/pessoas/vencendo?dias=30').expect(200),
    ).itens as Corpo[];
    expect(depois.map((i) => i.documentoId)).not.toContain(docId);
  });

  it('backfill: aprovado sem validade, admissao COMPLETA, vinculo ativo; depois do PATCH aparece na lista', async () => {
    const pessoa = await pessoaNova(sAna, `B ${sufixo}`);
    const adm = await vinculoComDocumentos(A, empresaA, anaA.id, pessoa, [
      { tipo: 'CPF', validade: null },
    ]);
    const docId = adm.documentoIds.CPF;
    const antes = corpo(
      await ler(sAna, '/pessoas/vencendo?dias=30').expect(200),
    ).itens as Corpo[];
    expect(antes.map((i) => i.documentoId)).not.toContain(docId);
    await alterar(sAna, rota(adm.admissaoId, docId))
      .send({ validade: dia(4) })
      .expect(200);
    const depois = corpo(
      await ler(sAna, '/pessoas/vencendo?dias=30').expect(200),
    ).itens as Corpo[];
    expect(depois.map((i) => i.documentoId)).toContain(docId);
  });

  it('ANALISTA e ADMIN podem; o recibo traz a validade relida do banco', async () => {
    const adm = await vinculoComDocumentos(
      A,
      empresaA,
      anaA.id,
      await pessoaNova(sAna, `P ${sufixo}`),
      [{ tipo: 'CPF', validade: null }],
    );
    await alterar(sAna, rota(adm.admissaoId, adm.documentoIds.CPF))
      .send({ validade: dia(12) })
      .expect(200);
    const r = await alterar(sAdm, rota(adm.admissaoId, adm.documentoIds.CPF))
      .send({ validade: dia(13) })
      .expect(200);
    expect(corpo(r).validade).toBe(dia(13));
  });

  it('estado da admissao e conferidoPor/conferidoEm ficam intactos', async () => {
    const adm = await admissaoEmConferencia();
    for (const tipo of OBRIGATORIOS) {
      await aprovar(sAna, adm.id, (await docDe(sAna, adm.id, tipo)).id).expect(
        200,
      );
    }
    const cpf = await docDe(sAna, adm.id, 'CPF');
    const antes = await comoOwner(
      (tx) => tx.documentoEnviado.findUnique({ where: { id: cpf.id } }),
      A,
    );
    await alterar(sAna, rota(adm.id, cpf.id))
      .send({ validade: dia(30) })
      .expect(200);
    const depois = await comoOwner(
      (tx) => tx.documentoEnviado.findUnique({ where: { id: cpf.id } }),
      A,
    );
    const admissao = await comoOwner(
      (tx) => tx.admissao.findUnique({ where: { id: adm.id } }),
      A,
    );
    expect(depois?.status).toBe('APROVADO');
    expect(depois?.conferidoPor).toBe(antes?.conferidoPor);
    expect(depois?.conferidoEm?.toISOString()).toBe(
      antes?.conferidoEm?.toISOString(),
    );
    expect(admissao?.status).toBe('COMPLETA');
  });

  it('mesmo valor: sem UPDATE e sem auditoria', async () => {
    const adm = await vinculoComDocumentos(
      A,
      empresaA,
      anaA.id,
      await pessoaNova(sAna, `M ${sufixo}`),
      [{ tipo: 'CPF', validade: null }],
    );
    const docId = adm.documentoIds.CPF;
    await alterar(sAna, rota(adm.admissaoId, docId))
      .send({ validade: dia(6) })
      .expect(200);
    const n1 = await alteracoes(adm.admissaoId);
    await alterar(sAna, rota(adm.admissaoId, docId))
      .send({ validade: dia(6) })
      .expect(200);
    expect(await alteracoes(adm.admissaoId)).toBe(n1);
    await alterar(sAna, rota(adm.admissaoId, docId))
      .send({ validade: null })
      .expect(200);
    await alterar(sAna, rota(adm.admissaoId, docId))
      .send({ validade: null })
      .expect(200);
    expect(await alteracoes(adm.admissaoId)).toBe(n1 + 1);
  });

  it('corpo sem validade = 400; campo extra = 400; formato ruim = 400; anterior ao envio = 400', async () => {
    const adm = await vinculoComDocumentos(
      A,
      empresaA,
      anaA.id,
      await pessoaNova(sAna, `V ${sufixo}`),
      [{ tipo: 'CPF', validade: null }],
    );
    const url = rota(adm.admissaoId, adm.documentoIds.CPF);
    await alterar(sAna, url).send({}).expect(400);
    await alterar(sAna, url)
      .send({ validade: dia(3), outra: 1 })
      .expect(400);
    await alterar(sAna, url).send({ validade: '30/06/2027' }).expect(400);
    await alterar(sAna, url)
      .send({ validade: dia(-1) })
      .expect(400);
  });

  it('escritorio B = 404; RLS direta nao altera documento de A', async () => {
    const adm = await vinculoComDocumentos(
      A,
      empresaA,
      anaA.id,
      await pessoaNova(sAna, `X ${sufixo}`),
      [{ tipo: 'CPF', validade: dia(5) }],
    );
    const docId = adm.documentoIds.CPF;
    await alterar(sAdmB, rota(adm.admissaoId, docId))
      .send({ validade: dia(9) })
      .expect(404);
    const linhas = await tenant.run(B, (tx) =>
      tx.documentoEnviado.updateMany({
        where: { id: docId },
        data: { validade: new Date('2030-01-01T00:00:00Z') },
      }),
    );
    expect(linhas.count).toBe(0);
    expect(await validadeNoBanco(docId)).toBe(dia(5));
  });

  it('documento de outra admissao (mesmo id de outro caso) = 404', async () => {
    const um = await vinculoComDocumentos(
      A,
      empresaA,
      anaA.id,
      await pessoaNova(sAna, `O1 ${sufixo}`),
      [{ tipo: 'CPF', validade: dia(5) }],
    );
    const outro = await vinculoComDocumentos(
      A,
      empresaA,
      anaA.id,
      await pessoaNova(sAna, `O2 ${sufixo}`),
      [{ tipo: 'CPF', validade: dia(5) }],
    );
    await alterar(sAna, rota(um.admissaoId, outro.documentoIds.CPF))
      .send({ validade: dia(9) })
      .expect(404);
  });

  it('falha injetada na auditoria nao grava a validade (atomicidade)', async () => {
    const adm = await vinculoComDocumentos(
      A,
      empresaA,
      anaA.id,
      await pessoaNova(sAna, `F ${sufixo}`),
      [{ tipo: 'CPF', validade: dia(5) }],
    );
    const docId = adm.documentoIds.CPF;
    await comoOwner(async (tx) => {
      await tx.$executeRawUnsafe(
        `CREATE OR REPLACE FUNCTION falha_injetada_definir() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.alvo = 'Admissao:${adm.admissaoId}' AND NEW.acao = 'ALTEROU' THEN RAISE EXCEPTION 'falha injetada'; END IF; RETURN NEW; END $$`,
      );
      await tx.$executeRawUnsafe(
        'CREATE TRIGGER falha_injetada_definir BEFORE INSERT ON "Auditoria" FOR EACH ROW EXECUTE FUNCTION falha_injetada_definir()',
      );
    });
    try {
      const r = await alterar(sAna, rota(adm.admissaoId, docId)).send({
        validade: dia(11),
      });
      expect(r.status).toBeGreaterThanOrEqual(500);
      expect(await validadeNoBanco(docId)).toBe(dia(5));
    } finally {
      await comoOwner(async (tx) => {
        await tx.$executeRawUnsafe(
          'DROP TRIGGER IF EXISTS falha_injetada_definir ON "Auditoria"',
        );
        await tx.$executeRawUnsafe(
          'DROP FUNCTION IF EXISTS falha_injetada_definir()',
        );
      });
    }
  });

  it('dois PATCH concorrentes com valores diferentes: os dois 200, valor final e um deles', async () => {
    const adm = await vinculoComDocumentos(
      A,
      empresaA,
      anaA.id,
      await pessoaNova(sAna, `K ${sufixo}`),
      [{ tipo: 'CPF', validade: null }],
    );
    const docId = adm.documentoIds.CPF;
    const [r1, r2] = await Promise.all([
      alterar(sAna, rota(adm.admissaoId, docId)).send({ validade: dia(15) }),
      alterar(sAdm, rota(adm.admissaoId, docId)).send({ validade: dia(16) }),
    ]);
    expect([r1.status, r2.status]).toEqual([200, 200]);
    expect([dia(15), dia(16)]).toContain(await validadeNoBanco(docId));
  });
});

describe('rodada 3: lock provado, status, ordem das guardas, xmin e auditoria', () => {
  const rotaV = (admissaoId: string, docId: string) =>
    `/admissoes/${admissaoId}/documentos/${docId}/validade`;
  const pausa = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
  const contarAlteracoes = (admissaoId: string) =>
    comoOwner(
      (tx) =>
        tx.auditoria.count({
          where: { alvo: `Admissao:${admissaoId}`, acao: 'ALTEROU' },
        }),
      A,
    );
  const xminDo = (docId: string) =>
    comoOwner(
      (tx) =>
        tx.$queryRaw<
          { x: string }[]
        >`SELECT xmin::text AS x FROM "DocumentoEnviado" WHERE id = ${docId}`,
      A,
    ).then((r) => r[0].x);
  const validadeDo = (docId: string) =>
    comoOwner(
      (tx) => tx.documentoEnviado.findUnique({ where: { id: docId } }),
      A,
    ).then((d) => diaDoBanco(d?.validade ?? null));

  it('lock provado: PATCH espera a admissao travada por outra transacao e responde 200 so depois de liberar', async () => {
    const adm = await vinculoComDocumentos(
      A,
      empresaA,
      anaA.id,
      await pessoaNova(sAna, `Lk ${sufixo}`),
      [{ tipo: 'CPF', validade: null }],
    );
    const docId = adm.documentoIds.CPF;
    let travar!: () => void;
    const travado = new Promise<void>((r) => (travar = r));
    let liberar!: () => void;
    const segurar = new Promise<void>((r) => (liberar = r));
    const bloqueio = tenant.run(
      A,
      async (tx) => {
        await tx.$queryRaw`SELECT "status" FROM "Admissao" WHERE "id" = ${adm.admissaoId} FOR NO KEY UPDATE`;
        travar();
        await segurar;
      },
      { timeoutMs: 20000 },
    );
    await travado;
    const chamada = alterar(sAna, rotaV(adm.admissaoId, docId))
      .send({ validade: dia(7) })
      .then((r) => r);
    try {
      let esperando = false;
      for (let i = 0; i < 100 && !esperando; i++) {
        await pausa(100);
        // pg_stat_activity esconde wait_event de outro papel; pg_locks (granted = false) mostra a espera do PATCH.
        const linhas = await comoOwner(
          (tx) =>
            tx.$queryRaw<
              { n: number }[]
            >`SELECT count(*)::int AS n FROM pg_locks WHERE NOT granted`,
          A,
        );
        esperando = linhas[0].n > 0;
      }
      expect(esperando).toBe(true);
      const respondeu = await Promise.race([
        chamada.then(() => true),
        pausa(400).then(() => false),
      ]);
      expect(respondeu).toBe(false);
    } finally {
      liberar();
      await bloqueio;
    }
    const r = await chamada;
    expect(r.status).toBe(200);
    expect(await validadeDo(docId)).toBe(dia(7));
  });

  it('dois PATCH com o mesmo valor partindo de null: ALTEROU conta exatamente 1', async () => {
    const adm = await vinculoComDocumentos(
      A,
      empresaA,
      anaA.id,
      await pessoaNova(sAna, `Dup ${sufixo}`),
      [{ tipo: 'CPF', validade: null }],
    );
    const docId = adm.documentoIds.CPF;
    const antes = await contarAlteracoes(adm.admissaoId);
    const [r1, r2] = await Promise.all([
      alterar(sAna, rotaV(adm.admissaoId, docId)).send({ validade: dia(8) }),
      alterar(sAdm, rotaV(adm.admissaoId, docId)).send({ validade: dia(8) }),
    ]);
    expect([r1.status, r2.status]).toEqual([200, 200]);
    expect(await contarAlteracoes(adm.admissaoId)).toBe(antes + 1);
    expect(await validadeDo(docId)).toBe(dia(8));
  });

  it('status: EM_CONFERENCIA com obrigatorios todos APROVADOS continua EM_CONFERENCIA apos o PATCH (so recalcularEstado promoveria)', async () => {
    const adm = await admissaoEmConferencia();
    for (const tipo of OBRIGATORIOS) {
      await aprovar(sAna, adm.id, (await docDe(sAna, adm.id, tipo)).id).expect(
        200,
      );
    }
    await comoOwner(
      (tx) =>
        tx.admissao.update({
          where: { id: adm.id },
          data: { status: 'EM_CONFERENCIA' },
        }),
      A,
    );
    const cpf = await docDe(sAna, adm.id, 'CPF');
    await alterar(sAna, rotaV(adm.id, cpf.id))
      .send({ validade: dia(30) })
      .expect(200);
    const admissao = await comoOwner(
      (tx) => tx.admissao.findUnique({ where: { id: adm.id } }),
      A,
    );
    expect(admissao?.status).toBe('EM_CONFERENCIA');
  });

  it('ordem: admissao CANCELADA com docId de outra admissao = 409 (cancelada antes do documento)', async () => {
    const cancelada = await vinculoComDocumentos(
      A,
      empresaA,
      anaA.id,
      await pessoaNova(sAna, `CA ${sufixo}`),
      [{ tipo: 'CPF', validade: null }],
      null,
      'CANCELADA',
    );
    const outra = await vinculoComDocumentos(
      A,
      empresaA,
      anaA.id,
      await pessoaNova(sAna, `CB ${sufixo}`),
      [{ tipo: 'CPF', validade: null }],
    );
    const r = await alterar(
      sAna,
      rotaV(cancelada.admissaoId, outra.documentoIds.CPF),
    )
      .send({ validade: dia(9) })
      .expect(409);
    expect(corpo(r).message).toBe('admissao cancelada');
  });

  it('mesmo valor: xmin do documento nao muda (nenhum UPDATE); null sobre null tambem', async () => {
    const adm = await vinculoComDocumentos(
      A,
      empresaA,
      anaA.id,
      await pessoaNova(sAna, `X2 ${sufixo}`),
      [{ tipo: 'CPF', validade: null }],
    );
    const docId = adm.documentoIds.CPF;
    await alterar(sAna, rotaV(adm.admissaoId, docId))
      .send({ validade: dia(6) })
      .expect(200);
    const x1 = await xminDo(docId);
    await alterar(sAna, rotaV(adm.admissaoId, docId))
      .send({ validade: dia(6) })
      .expect(200);
    expect(await xminDo(docId)).toBe(x1);
    await alterar(sAna, rotaV(adm.admissaoId, docId))
      .send({ validade: null })
      .expect(200);
    const x2 = await xminDo(docId);
    expect(x2).not.toBe(x1);
    await alterar(sAna, rotaV(adm.admissaoId, docId))
      .send({ validade: null })
      .expect(200);
    expect(await xminDo(docId)).toBe(x2);
  });

  it('atomicidade: falha na auditoria nao grava validade e nenhuma linha de auditoria do alvo entra', async () => {
    const adm = await vinculoComDocumentos(
      A,
      empresaA,
      anaA.id,
      await pessoaNova(sAna, `AT ${sufixo}`),
      [{ tipo: 'CPF', validade: dia(5) }],
    );
    const docId = adm.documentoIds.CPF;
    const linhasDoAlvo = () =>
      comoOwner(
        (tx) =>
          tx.auditoria.count({ where: { alvo: `Admissao:${adm.admissaoId}` } }),
        A,
      );
    const antes = await linhasDoAlvo();
    await comoOwner(async (tx) => {
      await tx.$executeRawUnsafe(
        `CREATE OR REPLACE FUNCTION falha_injetada_rodada3() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.alvo = 'Admissao:${adm.admissaoId}' AND NEW.acao = 'ALTEROU' THEN RAISE EXCEPTION 'falha injetada'; END IF; RETURN NEW; END $$`,
      );
      await tx.$executeRawUnsafe(
        'CREATE TRIGGER falha_injetada_rodada3 BEFORE INSERT ON "Auditoria" FOR EACH ROW EXECUTE FUNCTION falha_injetada_rodada3()',
      );
    });
    try {
      const r = await alterar(sAna, rotaV(adm.admissaoId, docId)).send({
        validade: dia(11),
      });
      expect(r.status).toBeGreaterThanOrEqual(500);
      expect(await validadeDo(docId)).toBe(dia(5));
      expect(await linhasDoAlvo()).toBe(antes);
    } finally {
      await comoOwner(async (tx) => {
        await tx.$executeRawUnsafe(
          'DROP TRIGGER IF EXISTS falha_injetada_rodada3 ON "Auditoria"',
        );
        await tx.$executeRawUnsafe(
          'DROP FUNCTION IF EXISTS falha_injetada_rodada3()',
        );
      });
    }
  });
});
