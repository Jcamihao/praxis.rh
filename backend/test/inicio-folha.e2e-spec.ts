import { randomUUID } from 'node:crypto';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { ModulosService } from '../src/modulos/modulos.service';
import { apagarEscritorios } from './acesso-owner';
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

// HTTP real do inicio (GET /inicio) com o bloco de folha. O relogio e fixo (RELOGIO trocado pelo
// teste): dezembro/2026 sem feriados, prazo do mes anterior (novembro) = 07/12 (5º dia util).
const sufixo = randomUUID().slice(0, 8);
const modulos = new ModulosService(new AuditoriaService());
const CNPJ_1 = '11222333000181';
const CNPJ_2 = '45723174000110';
const CNPJ_3 = '11444777000161';
const PRAZO = '2026-12-07';

// Instante usado pelo relogio do app (meio-dia de Sao Paulo quando o dia muda no teste).
let instante = new Date('2026-12-04T15:00:00Z');

let A: string;
let B: string;
let C: string;
let admA: UsuarioTeste;
let admB: UsuarioTeste;
let admC: UsuarioTeste;
let app: NestExpressApplication;

type Sessao = { cookie: string; csrf: string };

async function sessaoDe(email: string): Promise<Sessao> {
  const res = await login(app, email).expect(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

const lerInicio = (s: Sessao) =>
  request(app.getHttpServer())
    .get('/inicio')
    .set('Cookie', s.cookie)
    .set('Origin', ORIGEM_TESTE);

const enviar = (s: Sessao, caminho: string, corpo: unknown) =>
  request(app.getHttpServer())
    .post(caminho)
    .set('Cookie', s.cookie)
    .set('Origin', ORIGEM_TESTE)
    .set('x-csrf-token', s.csrf)
    .send(corpo as object);

async function criarVinculoDe(
  s: Sessao,
  nome: string,
  empresaClienteId: string,
) {
  const pessoa = await enviar(s, '/pessoas', { nome }).expect(201);
  const id = (pessoa.body as { id: string }).id;
  await enviar(s, `/pessoas/${id}/vinculos`, {
    empresaClienteId,
    cargo: 'Analista',
    dataAdmissao: '2024-03-04',
  }).expect(201);
}

const empresa = (escritorioId: string, nome: string, cnpj: string) => {
  const id = randomUUID();
  return tenant
    .run(escritorioId, (tx) =>
      tx.empresaCliente.create({ data: { id, escritorioId, nome, cnpj } }),
    )
    .then(() => id);
};

const ligar = (
  escritorioId: string,
  usuarioId: string,
  modulo: 'PESSOAS' | 'FOLHA',
) =>
  tenant.run(
    escritorioId,
    (tx) => modulos.ligar(tx, { escritorioId, usuarioId }, modulo),
    { usuarioId },
  );

type EmpresaFolha = {
  nome: string;
  estado: string;
  ano: number;
  mes: number;
  prazo: string;
  atrasada: boolean;
};

async function folhaDoEscritorioA(): Promise<EmpresaFolha[]> {
  const s = await sessaoDe(`fol-adm-a-${sufixo}@escritorio.com`);
  const res = await lerInicio(s).expect(200);
  return (res.body as { folha: { empresas: EmpresaFolha[] } }).folha.empresas;
}

beforeAll(async () => {
  A = await criarEscritorio(`FIA-${sufixo}`);
  B = await criarEscritorio(`FIB-${sufixo}`);
  C = await criarEscritorio(`FIC-${sufixo}`);
  admA = await criarUsuario(A, {
    nome: 'Adm A',
    email: `fol-adm-a-${sufixo}@escritorio.com`,
    papel: 'ADMIN',
  });
  admB = await criarUsuario(B, {
    nome: 'Adm B',
    email: `fol-adm-b-${sufixo}@escritorio.com`,
    papel: 'ADMIN',
  });
  admC = await criarUsuario(C, {
    nome: 'Adm C',
    email: `fol-adm-c-${sufixo}@escritorio.com`,
    papel: 'ADMIN',
  });
  await ligar(A, admA.id, 'PESSOAS');
  await ligar(A, admA.id, 'FOLHA');
  await ligar(B, admB.id, 'PESSOAS');
  await ligar(C, admC.id, 'PESSOAS');
  await ligar(C, admC.id, 'FOLHA');
  const fechada = await empresa(A, 'Empresa Fechada', CNPJ_1);
  const aberta = await empresa(A, 'Empresa Aberta', CNPJ_2);
  const semCompetencia = await empresa(A, 'Empresa Sem Competencia', CNPJ_3);
  await empresa(A, 'Sem Vinculo', '11444777000180');
  await empresa(B, 'Empresa B', CNPJ_1);
  app = await criarApp(() => instante);

  const sA = await sessaoDe(`fol-adm-a-${sufixo}@escritorio.com`);
  await criarVinculoDe(sA, 'Ana Souza', fechada);
  await criarVinculoDe(sA, 'Bruno Lima', aberta);
  await criarVinculoDe(sA, 'Carla Dias', semCompetencia);
  await tenant.run(A, (tx) =>
    tx.competenciaFolha.createMany({
      data: [
        {
          escritorioId: A,
          empresaClienteId: fechada,
          ano: 2026,
          mes: 11,
          estado: 'FECHADA',
        },
        {
          escritorioId: A,
          empresaClienteId: aberta,
          ano: 2026,
          mes: 11,
          estado: 'ABERTA',
        },
      ],
    }),
  );
  const sB = await sessaoDe(`fol-adm-b-${sufixo}@escritorio.com`);
  await criarVinculoDe(
    sB,
    'Diego Rocha',
    await empresa(B, 'Empresa B Vinc', CNPJ_2),
  );
});

afterAll(async () => {
  await app.close();
  await apagarEscritorios([A, B, C]);
  await prisma.$disconnect();
});

describe('GET /inicio com FOLHA e relogio fixo', () => {
  it('lista so empresas com vinculo ativo, ordenadas por nome, sem a sem vinculo', async () => {
    instante = new Date('2026-12-04T15:00:00Z');
    const empresas = await folhaDoEscritorioA();
    expect(empresas.map((e) => e.nome)).toEqual([
      'Empresa Aberta',
      'Empresa Fechada',
      'Empresa Sem Competencia',
    ]);
  });

  it('antes do prazo (04/12): ninguem atrasado, prazo 07/12', async () => {
    instante = new Date('2026-12-04T15:00:00Z');
    const empresas = await folhaDoEscritorioA();
    expect(empresas.every((e) => e.prazo === PRAZO)).toBe(true);
    expect(empresas.every((e) => e.atrasada === false)).toBe(true);
    expect(empresas.find((e) => e.nome === 'Empresa Aberta')).toMatchObject({
      estado: 'ABERTA',
      ano: 2026,
      mes: 11,
    });
  });

  it('no dia do prazo (07/12): ainda nao atrasado', async () => {
    instante = new Date('2026-12-07T15:00:00Z');
    const empresas = await folhaDoEscritorioA();
    expect(empresas.every((e) => e.atrasada === false)).toBe(true);
  });

  it('depois do prazo (08/12): ABERTA e SEM_COMPETENCIA atrasadas; FECHADA nunca', async () => {
    instante = new Date('2026-12-08T15:00:00Z');
    const empresas = await folhaDoEscritorioA();
    const porNome = Object.fromEntries(empresas.map((e) => [e.nome, e]));
    expect(porNome['Empresa Aberta']).toMatchObject({
      prazo: PRAZO,
      atrasada: true,
    });
    expect(porNome['Empresa Sem Competencia']).toMatchObject({
      estado: 'SEM_COMPETENCIA',
      atrasada: true,
    });
    expect(porNome['Empresa Fechada']).toMatchObject({
      estado: 'FECHADA',
      atrasada: false,
    });
  });

  it('FOLHA desligada no escritorio B: folha nulo, mesmo com empresa e vinculo', async () => {
    const s = await sessaoDe(`fol-adm-b-${sufixo}@escritorio.com`);
    const res = await lerInicio(s).expect(200);
    expect(res.body).toMatchObject({ folha: null });
  });

  it('escritorio com FOLHA ligada e sem empresas: lista vazia, nao truncada', async () => {
    const s = await sessaoDe(`fol-adm-c-${sufixo}@escritorio.com`);
    const res = await lerInicio(s).expect(200);
    expect((res.body as { folha: unknown }).folha).toEqual({
      empresas: [],
      truncado: false,
    });
  });
});
