import { randomUUID } from 'node:crypto';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { hojeEmSaoPaulo } from '../src/comum/datas';
import { ModulosService } from '../src/modulos/modulos.service';
import { apagarEscritorios } from './acesso-owner';
import {
  criarApp,
  criarEscritorio,
  criarUsuario,
  csrfDe,
  cookiesSessao,
  login,
  ORIGEM_TESTE,
  prisma,
  tenant,
} from './auth-fixtures';

// HTTP real: GET /admissoes/indicadores. Definicoes (docs/CONTRATO-INDICADORES.md):
// abertas = fora dos estados finais; comecamEm7Dias = aberta com inicio entre hoje e hoje+7
// (calendario de Sao Paulo); paraConferir = documentos ENVIADO em admissao aberta.
const modulos = new ModulosService(new AuditoriaService());
const sufixo = randomUUID().slice(0, 8);
const CNPJ = '11.222.333/0001-81';
const PDF = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(200, 0x20)]);
const DADOS = {
  cpf: '529.982.247-25',
  rg: '12.345.678-9',
  nascimento: '1990-05-17',
  endereco: 'Rua Exemplo, 100, Centro',
  telefone: '(11) 99999-0000',
};

// Dia civil relativo a hoje em Sao Paulo, calculado uma vez: as datas do cenario e das
// expectativas saem da mesma leitura, entao a janela nao escapa no meio da bateria.
const HOJE = hojeEmSaoPaulo(new Date());
function dia(offset: number): string {
  const [ano, mes, diaDoMes] = HOJE.split('-').map(Number);
  const ms = Date.UTC(ano, mes - 1, diaDoMes) + offset * 24 * 60 * 60 * 1000;
  return new Date(ms).toISOString().slice(0, 10);
}

type Sessao = { cookie: string; csrf: string };
type Corpo = Record<string, unknown>;
type Documento = { id: string; tipo: string; status: string };
type Adm = { id: string; token: string };

let A: string;
let B: string;
let C: string;
let app: NestExpressApplication;
let sAdmA: Sessao;
let sAnaA: Sessao;
let sAdmB: Sessao;
let sAdmC: Sessao;
let admAId: string;
let empresaA: string;
let hoje: Adm;
let oito: Adm;

const corpo = (r: { body: unknown }): Corpo => r.body as Corpo;

async function sessaoDe(email: string): Promise<Sessao> {
  const res = await login(app, email).expect(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

const ler = (s: Sessao, caminho: string) =>
  request(app.getHttpServer()).get(caminho).set('Cookie', s.cookie);

const escrever = (s: Sessao, caminho: string, corpoJson: unknown) =>
  request(app.getHttpServer())
    .post(caminho)
    .set('Cookie', s.cookie)
    .set('Origin', ORIGEM_TESTE)
    .set('x-csrf-token', s.csrf)
    .send(corpoJson as object);

const publico = (metodo: 'get' | 'put', caminho: string, token: string) =>
  request(app.getHttpServer())[metodo](caminho).set('x-link-token', token);

const enviar = (token: string, tipo: string) =>
  publico('put', `/publico/admissao/documentos/${tipo}`, token).attach(
    'arquivo',
    PDF,
    { filename: 'documento', contentType: 'application/octet-stream' },
  );

const indicadores = (s: Sessao) => ler(s, '/admissoes/indicadores');

const dtoDe = (r: { body: unknown }) => corpo(r);

async function ligarModulos(escritorioId: string, adminId: string) {
  for (const nome of ['PESSOAS', 'ADMISSAO'] as const) {
    await tenant.run(
      escritorioId,
      (tx) => modulos.ligar(tx, { escritorioId, usuarioId: adminId }, nome),
      { usuarioId: adminId },
    );
  }
}

async function criarAdmissao(
  s: Sessao,
  empresaClienteId: string,
  nome: string,
  dataInicio: string,
): Promise<Adm> {
  const pessoa = await escrever(s, '/pessoas', { nome }).expect(201);
  const criada = await escrever(s, '/admissoes', {
    empresaClienteId,
    pessoaId: corpo(pessoa).id,
    cargo: 'Auxiliar administrativo',
    dataInicio,
  }).expect(201);
  return {
    id: corpo(criada).id as string,
    token: corpo(criada).token as string,
  };
}

async function documentoDe(id: string, tipo: string): Promise<Documento> {
  const detalhe = corpo(await ler(sAnaA, `/admissoes/${id}`).expect(200));
  const docs = detalhe.documentos as Documento[];
  return docs.find((d) => d.tipo === tipo) as Documento;
}

beforeAll(async () => {
  A = await criarEscritorio(`IA-${sufixo}`);
  B = await criarEscritorio(`IB-${sufixo}`);
  C = await criarEscritorio(`IC-${sufixo}`);
  const admA = await criarUsuario(A, {
    nome: 'Adm A',
    email: `ind-adm-a-${sufixo}@escritorio.com`,
    papel: 'ADMIN',
  });
  await criarUsuario(A, {
    nome: 'Ana A',
    email: `ind-ana-a-${sufixo}@escritorio.com`,
  });
  const admB = await criarUsuario(B, {
    nome: 'Adm B',
    email: `ind-adm-b-${sufixo}@escritorio.com`,
    papel: 'ADMIN',
  });
  const admC = await criarUsuario(C, {
    nome: 'Adm C',
    email: `ind-adm-c-${sufixo}@escritorio.com`,
    papel: 'ADMIN',
  });
  await ligarModulos(A, admA.id);
  await ligarModulos(B, admB.id);
  await ligarModulos(C, admC.id);
  admAId = admA.id;
  app = await criarApp();
  sAdmA = await sessaoDe(`ind-adm-a-${sufixo}@escritorio.com`);
  sAnaA = await sessaoDe(`ind-ana-a-${sufixo}@escritorio.com`);
  sAdmB = await sessaoDe(`ind-adm-b-${sufixo}@escritorio.com`);
  sAdmC = await sessaoDe(`ind-adm-c-${sufixo}@escritorio.com`);

  // Um unico documento obrigatorio deixa a COMPLETA a um envio e uma aprovacao.
  empresaA = corpoDe(
    await escrever(sAdmA, '/empresas', { nome: 'Acme Ltda', cnpj: CNPJ }),
  ).id as string;
  await request(app.getHttpServer())
    .put(`/empresas/${empresaA}/modelo`)
    .set('Cookie', sAdmA.cookie)
    .set('Origin', ORIGEM_TESTE)
    .set('x-csrf-token', sAdmA.csrf)
    .send({ itens: [{ tipo: 'RG_CNH', obrigatorio: true }] })
    .expect(200);
  const empresaB = corpoDe(
    await escrever(sAdmB, '/empresas', { nome: 'Beta Ltda', cnpj: CNPJ }),
  ).id as string;

  hoje = await criarAdmissao(sAnaA, empresaA, 'Hoje Comeca', dia(0));
  await enviar(hoje.token, 'RG_CNH').expect(200);
  await criarAdmissao(sAnaA, empresaA, 'Dia Sete', dia(7));
  oito = await criarAdmissao(sAnaA, empresaA, 'Dia Oito', dia(8));
  await criarAdmissao(sAnaA, empresaA, 'Passado', dia(-2));

  // COMPLETA: dados salvos, documento enviado e aprovado.
  const completa = await criarAdmissao(sAnaA, empresaA, 'Completa', dia(3));
  await publico('put', '/publico/admissao/dados', completa.token)
    .send(DADOS)
    .expect(200);
  await enviar(completa.token, 'RG_CNH').expect(200);
  const docCompleta = await documentoDe(completa.id, 'RG_CNH');
  await escrever(
    sAnaA,
    `/admissoes/${completa.id}/documentos/${docCompleta.id}/aprovar`,
    {},
  ).expect(200);
  expect(
    (await ler(sAnaA, `/admissoes/${completa.id}`).expect(200)).body,
  ).toMatchObject({ status: 'COMPLETA' });

  // CANCELADA com inicio dentro da janela: nao entra em aberta nem em vencendo.
  const cancelada = await criarAdmissao(sAnaA, empresaA, 'Cancelada', dia(1));
  await escrever(sAnaA, `/admissoes/${cancelada.id}/cancelar`, {}).expect(200);

  await criarAdmissao(sAdmB, empresaB, 'Carlos de B', dia(1));
});

const corpoDe = (r: { body: unknown }): Corpo => corpo(r);

afterAll(async () => {
  await app.close();
  await apagarEscritorios([A, B, C]);
  await prisma.$disconnect();
});

describe('GET /admissoes/indicadores', () => {
  it('devolve so as tres chaves, com as contagens do escritorio, e no-store', async () => {
    const r = await indicadores(sAdmA).expect(200);
    expect(Object.keys(dtoDe(r)).sort()).toEqual([
      'abertas',
      'comecamEm7Dias',
      'paraConferir',
    ]);
    expect(dtoDe(r)).toEqual({
      abertas: 4,
      comecamEm7Dias: 2,
      paraConferir: 1,
    });
    expect(r.headers['cache-control']).toBe('no-store');
  });

  it('a rota nao cai no ParseUUIDPipe do detalhe, que continua funcionando', async () => {
    await ler(sAdmA, '/admissoes/nao-e-uuid').expect(400);
    await indicadores(sAdmA).expect(200);
  });

  it('ANALISTA ve os mesmos numeros do ADMIN', async () => {
    const r = await indicadores(sAnaA).expect(200);
    expect(dtoDe(r)).toEqual({
      abertas: 4,
      comecamEm7Dias: 2,
      paraConferir: 1,
    });
  });

  it('escritorio B so conta as proprias admissoes', async () => {
    const r = await indicadores(sAdmB).expect(200);
    expect(dtoDe(r)).toEqual({
      abertas: 1,
      comecamEm7Dias: 1,
      paraConferir: 0,
    });
  });

  it('escritorio sem admissao devolve as tres contagens zeradas', async () => {
    const r = await indicadores(sAdmC).expect(200);
    expect(dtoDe(r)).toEqual({
      abertas: 0,
      comecamEm7Dias: 0,
      paraConferir: 0,
    });
  });

  it('sem cookie de acesso: 401', async () => {
    await request(app.getHttpServer())
      .get('/admissoes/indicadores')
      .expect(401);
  });

  it('acompanha o movimento: envio novo soma, aprovacao tira da fila', async () => {
    await enviar(oito.token, 'RG_CNH').expect(200);
    expect(dtoDe(await indicadores(sAdmA).expect(200)).paraConferir).toBe(2);
    const doc = await documentoDe(oito.id, 'RG_CNH');
    await escrever(
      sAnaA,
      `/admissoes/${oito.id}/documentos/${doc.id}/aprovar`,
      {},
    ).expect(200);
    expect(dtoDe(await indicadores(sAdmA).expect(200)).paraConferir).toBe(1);
  });

  it('com o modulo ADMISSAO desligado: 403 com a mensagem do modulo', async () => {
    await tenant.run(
      A,
      (tx) =>
        modulos.desligar(
          tx,
          { escritorioId: A, usuarioId: admAId },
          'ADMISSAO',
        ),
      { usuarioId: admAId },
    );
    try {
      const r = await indicadores(sAdmA).expect(403);
      expect(r.body).toEqual({
        statusCode: 403,
        message: 'Modulo nao contratado',
      });
    } finally {
      await tenant.run(
        A,
        (tx) =>
          modulos.ligar(tx, { escritorioId: A, usuarioId: admAId }, 'ADMISSAO'),
        { usuarioId: admAId },
      );
    }
  });
});
