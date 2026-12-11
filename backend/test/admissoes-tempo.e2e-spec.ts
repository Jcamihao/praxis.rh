import { randomUUID } from 'node:crypto';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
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
} from './auth-fixtures';

// HTTP real: completaEm gravado uma vez, GET /admissoes/inicio com tempoMedianoDias e semAbrirLink
// (docs/CONTRATO-INDICADORES-TEMPO.md). Datas ajustadas pelo papel dono, como os outros e2e.
const DIA = 24 * 60 * 60 * 1000;
const HORA = 60 * 60 * 1000;
const T0 = Date.now();
const sufixo = randomUUID().slice(0, 8);
const modulos = new ModulosService(new AuditoriaService());
const CNPJ = '11.222.333/0001-81';
const PDF = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(200, 0x20)]);
const DADOS = {
  cpf: '529.982.247-25',
  rg: '12.345.678-9',
  nascimento: '1990-05-17',
  endereco: 'Rua Exemplo, 100, Centro',
  telefone: '(11) 99999-0000',
};

type Sessao = { cookie: string; csrf: string };
type Corpo = Record<string, unknown>;
type Escritorio = { id: string; admin: Sessao; ana: Sessao; empresaId: string };
type Adm = { id: string; token: string };
type Linha = { status: string; criadoEm: Date; completaEm: Date | null };

let app: NestExpressApplication;
let completa: Escritorio;
let tempo: Escritorio;
let outro: Escritorio;
const ids: Record<string, string> = {};

// n dias antes do instante de preparo do teste.
const diasAtras = (n: number) => new Date(T0 - n * DIA);
const subtrairDias = (data: Date, dias: number) =>
  new Date(data.getTime() - dias * DIA);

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

const publico = (metodo: 'put', caminho: string, token: string) =>
  request(app.getHttpServer())[metodo](caminho).set('x-link-token', token);

const enviarRg = (token: string) =>
  publico('put', '/publico/admissao/documentos/RG_CNH', token).attach(
    'arquivo',
    PDF,
    { filename: 'documento', contentType: 'application/octet-stream' },
  );

async function preparar(nome: string): Promise<Escritorio> {
  const id = await criarEscritorio(`TE-${nome}-${sufixo}`);
  const admin = await criarUsuario(id, {
    nome: 'Adm',
    email: `tempo-adm-${nome}-${sufixo}@escritorio.com`,
    papel: 'ADMIN',
  });
  await criarUsuario(id, {
    nome: 'Ana',
    email: `tempo-ana-${nome}-${sufixo}@escritorio.com`,
  });
  for (const modulo of ['PESSOAS', 'ADMISSAO'] as const) {
    await tenant.run(
      id,
      (tx) =>
        modulos.ligar(tx, { escritorioId: id, usuarioId: admin.id }, modulo),
      { usuarioId: admin.id },
    );
  }
  const sAdmin = await sessaoDe(`tempo-adm-${nome}-${sufixo}@escritorio.com`);
  const sAna = await sessaoDe(`tempo-ana-${nome}-${sufixo}@escritorio.com`);
  const empresa = await escrever(sAdmin, '/empresas', {
    nome: 'Acme Ltda',
    cnpj: CNPJ,
  }).expect(201);
  const empresaId = (empresa.body as Corpo).id as string;
  await request(app.getHttpServer())
    .put(`/empresas/${empresaId}/modelo`)
    .set('Cookie', sAdmin.cookie)
    .set('Origin', ORIGEM_TESTE)
    .set('x-csrf-token', sAdmin.csrf)
    .send({ itens: [{ tipo: 'RG_CNH', obrigatorio: true }] })
    .expect(200);
  return { id, admin: sAdmin, ana: sAna, empresaId };
}

async function criarAdmissao(e: Escritorio, nome: string): Promise<Adm> {
  const pessoa = await escrever(e.ana, '/pessoas', { nome }).expect(201);
  const criada = await escrever(e.ana, '/admissoes', {
    empresaClienteId: e.empresaId,
    pessoaId: (pessoa.body as Corpo).id,
    cargo: 'Auxiliar',
    dataInicio: '2027-02-01',
  }).expect(201);
  const corpo = criada.body as Corpo;
  return { id: corpo.id as string, token: corpo.token as string };
}

async function lerLinha(escritorioId: string, id: string): Promise<Linha> {
  return comoOwner(
    (tx) =>
      tx.admissao.findUniqueOrThrow({
        where: { id },
        select: { status: true, criadoEm: true, completaEm: true },
      }),
    escritorioId,
  );
}

async function ajustar(
  escritorioId: string,
  id: string,
  dados: { status?: string; criadoEm?: Date; completaEm?: Date | null },
): Promise<void> {
  await comoOwner(
    (tx) => tx.admissao.update({ where: { id }, data: dados }),
    escritorioId,
  );
}

async function ajustarLink(
  escritorioId: string,
  admissaoId: string,
  dados: { criadoEm: Date; usadoEm?: Date | null },
): Promise<void> {
  await comoOwner(
    (tx) => tx.linkCandidato.updateMany({ where: { admissaoId }, data: dados }),
    escritorioId,
  );
}

// Admissao de teste com datas conhecidas. Os links nascem agora; o cenario ajusta quando precisar.
async function admissaoComDatas(
  nome: string,
  dados: { status?: string; criadoEm: Date; completaEm?: Date | null },
): Promise<Adm> {
  const adm = await criarAdmissao(tempo, nome);
  await ajustar(tempo.id, adm.id, dados);
  return adm;
}

const inicio = (s: Sessao) => ler(s, '/admissoes/inicio').expect(200);
const indicadoresDe = (r: { body: unknown }) =>
  (r.body as { indicadores: Record<string, unknown> }).indicadores;

beforeAll(async () => {
  app = await criarApp();
  completa = await preparar('completa');
  tempo = await preparar('tempo');
  outro = await preparar('outro');
});

afterAll(async () => {
  await app.close();
  await apagarEscritorios([completa.id, tempo.id, outro.id]);
  await prisma.$disconnect();
});

describe('completaEm na conclusao', () => {
  it('completar pela conferencia grava completaEm uma vez, sem regravar', async () => {
    const adm = await criarAdmissao(completa, 'Completa Real');
    expect((await lerLinha(completa.id, adm.id)).completaEm).toBeNull();
    const antes = Date.now();
    await publico('put', '/publico/admissao/dados', adm.token)
      .send(DADOS)
      .expect(200);
    await enviarRg(adm.token).expect(200);
    const detalhe = await ler(completa.ana, `/admissoes/${adm.id}`).expect(200);
    const doc = (
      detalhe.body as { documentos: { id: string; tipo: string }[] }
    ).documentos.find((d) => d.tipo === 'RG_CNH') as { id: string };
    await escrever(
      completa.ana,
      `/admissoes/${adm.id}/documentos/${doc.id}/aprovar`,
      {},
    ).expect(200);

    const primeira = await lerLinha(completa.id, adm.id);
    expect(primeira.status).toBe('COMPLETA');
    expect(primeira.completaEm).not.toBeNull();
    const gravado = (primeira.completaEm as Date).getTime();
    expect(gravado).toBeGreaterThanOrEqual(antes);
    expect(gravado).toBeLessThanOrEqual(Date.now());

    await ler(completa.ana, `/admissoes/${adm.id}`).expect(200);
    const depois = await lerLinha(completa.id, adm.id);
    expect(depois.completaEm?.getTime()).toBe(gravado);
  });
});

describe('tempoMedianoDias', () => {
  it('mediana das admissoes completas na janela; fora da janela e sem completaEm ficam de fora', async () => {
    const fim = diasAtras(1);
    await admissaoComDatas('Mediana 1', {
      status: 'COMPLETA',
      criadoEm: subtrairDias(fim, 1),
      completaEm: fim,
    });
    await admissaoComDatas('Mediana 2', {
      status: 'COMPLETA',
      criadoEm: subtrairDias(fim, 2),
      completaEm: fim,
    });
    await admissaoComDatas('Mediana 9', {
      status: 'COMPLETA',
      criadoEm: subtrairDias(fim, 9),
      completaEm: fim,
    });
    const foraDaJanela = diasAtras(31);
    await admissaoComDatas('Fora da janela', {
      status: 'COMPLETA',
      criadoEm: subtrairDias(foraDaJanela, 1),
      completaEm: foraDaJanela,
    });
    await admissaoComDatas('Sem completaEm', {
      status: 'COMPLETA',
      criadoEm: diasAtras(5),
      completaEm: null,
    });

    const vinteNove = diasAtras(29);
    await admissaoComDatas('Dentro da janela de 29 dias', {
      status: 'COMPLETA',
      criadoEm: subtrairDias(vinteNove, 4),
      completaEm: vinteNove,
    });
    const futuro = new Date(T0 + DIA);
    await admissaoComDatas('Completa no futuro', {
      status: 'COMPLETA',
      criadoEm: subtrairDias(futuro, 1),
      completaEm: futuro,
    });

    // Duracoes na janela: 1, 2, 4 e 9 dias. A mediana e 3, a media seria 4 e nao 2.
    const corpo = indicadoresDe(await inicio(tempo.admin));
    expect(corpo.tempoMedianoDias).toBe(3);
  });

  it('escritorio sem admissao completa na janela: null', async () => {
    expect(
      indicadoresDe(await inicio(outro.admin)).tempoMedianoDias,
    ).toBeNull();
  });
});

describe('semAbrirLink', () => {
  const antigo = () => diasAtras(10);

  it('so conta AGUARDANDO_CANDIDATO, sem link aberto, sem link novo ha mais de 3 dias', async () => {
    const aberto = await admissaoComDatas('Link aberto', {
      criadoEm: antigo(),
    });
    await ajustarLink(tempo.id, aberto.id, {
      criadoEm: antigo(),
      usadoEm: diasAtras(9),
    });

    const novoOntem = await admissaoComDatas('Link de ontem', {
      criadoEm: antigo(),
    });
    await ajustarLink(tempo.id, novoOntem.id, { criadoEm: diasAtras(1) });

    const velho = await admissaoComDatas('Link velho', { criadoEm: antigo() });
    await ajustarLink(tempo.id, velho.id, { criadoEm: antigo() });
    ids.velho = velho.id;

    const outroStatus = await admissaoComDatas('Em conferencia', {
      criadoEm: antigo(),
      status: 'EM_CONFERENCIA',
    });
    await ajustarLink(tempo.id, outroStatus.id, { criadoEm: antigo() });

    const recente = await admissaoComDatas('Recente', {
      criadoEm: diasAtras(2),
    });
    await ajustarLink(tempo.id, recente.id, { criadoEm: diasAtras(2) });

    const quaseTresDias = await admissaoComDatas('Tres dias menos uma hora', {
      criadoEm: new Date(T0 - 3 * DIA + HORA),
    });
    await ajustarLink(tempo.id, quaseTresDias.id, {
      criadoEm: new Date(T0 - 3 * DIA + HORA),
    });
    const passouTresDias = await admissaoComDatas('Tres dias mais uma hora', {
      criadoEm: new Date(T0 - 3 * DIA - HORA),
    });
    await ajustarLink(tempo.id, passouTresDias.id, {
      criadoEm: new Date(T0 - 3 * DIA - HORA),
    });

    expect(indicadoresDe(await inicio(tempo.admin)).semAbrirLink).toBe(2);
  });

  it('contagem de outro escritorio fica zerada', async () => {
    expect(indicadoresDe(await inicio(outro.admin)).semAbrirLink).toBe(0);
  });
});

describe('isolamento entre escritorios', () => {
  it('outro escritorio nao cancela nem altera admissao de tempo', async () => {
    const alvo = ids.velho;
    await escrever(outro.admin, `/admissoes/${alvo}/cancelar`, {}).expect(404);
    expect((await lerLinha(tempo.id, alvo)).status).toBe(
      'AGUARDANDO_CANDIDATO',
    );

    const count = await tenant.run(outro.id, (tx) =>
      tx.admissao.updateMany({
        where: { id: alvo },
        data: { completaEm: new Date() },
      }),
    );
    expect(count.count).toBe(0);
    expect((await lerLinha(tempo.id, alvo)).completaEm).toBeNull();
  });
});
