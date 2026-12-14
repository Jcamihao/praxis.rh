import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { ModulosService } from '../src/modulos/modulos.service';
import { hojeEmSaoPaulo, numeroDoDia, somarDias } from '../src/comum/datas';
import { addMeses } from '../src/dp/regras/validade';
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

// Saude ocupacional (design fase 2). Task 2: TabelaPeriodicidade e dado de sistema global —
// seed imutavel para o app (SELECT only). Task 3: ASO com campos de saude cifrados e correcao
// por append (a linha corrigida nunca se apaga; a original ganha corrigida:true na leitura).

type Sessao = { cookie: string; csrf: string };

const modulos = new ModulosService(new AuditoriaService());
let app: NestExpressApplication;
let escritorioA: string;
let escritorios: string[];
let adminA: Sessao;
let adminB: Sessao;
let vinculoA1: string;
let vinculoA2: string;
let vinculoB1: string;
let escritorioIdA: string;
let usuarioIdA: string;
const ASO_ORIGINAL_CORRIGIDA = { current: '' };

function enviar(
  metodo: 'get' | 'post' | 'patch',
  url: string,
  sessao: Sessao,
  corpo?: object,
) {
  const chamada = request(app.getHttpServer())
    [metodo](url)
    .set('Origin', ORIGEM_TESTE)
    .set('Cookie', sessao.cookie);
  if (metodo !== 'get') {
    return chamada.set('x-csrf-token', sessao.csrf).send(corpo ?? {});
  }
  return chamada;
}

function mensagem(res: request.Response): string {
  const message = (res.body as { message?: string | string[] }).message ?? '';
  return Array.isArray(message) ? message.join('; ') : message;
}

function corpo<T>(res: request.Response): T {
  return res.body as T;
}

async function acoes(alvo: string): Promise<string[]> {
  return tenant.run(escritorioA, (tx) =>
    tx.auditoria
      .findMany({ where: { alvo: `Aso:${alvo}` }, orderBy: { em: 'asc' } })
      .then((linhas) => linhas.map((l) => l.acao)),
  );
}

async function leiturasDeAso(): Promise<number> {
  return tenant.run(escritorioA, (tx) =>
    tx.auditoria.count({ where: { alvo: 'Aso', acao: 'LEU' } }),
  );
}

async function criarVinculo(
  escritorioId: string,
  usuarioId: string,
  nome: string,
): Promise<string> {
  return tenant.run(
    escritorioId,
    async (tx) => {
      const empresa = await tx.empresaCliente.upsert({
        where: {
          escritorioId_cnpj: {
            escritorioId,
            cnpj: '11222333000247',
          },
        },
        create: {
          escritorioId,
          nome: `Empresa ${nome}`,
          cnpj: '11222333000247',
        },
        update: {},
      });
      const pessoa = await tx.pessoa.create({
        data: { escritorioId, nome: `Trabalhador ${nome}` },
      });
      const vinculo = await tx.vinculo.create({
        data: {
          escritorioId,
          empresaClienteId: empresa.id,
          pessoaId: pessoa.id,
          cargo: 'Auxiliar',
          dataAdmissao: new Date('2025-01-02T00:00:00Z'),
          criadoPorId: usuarioId,
        },
      });
      return vinculo.id;
    },
    { usuarioId },
  );
}

describe('TabelaPeriodicidade (seed NR-7, SELECT only)', () => {
  it('tem exatamente as duas linhas do seed', async () => {
    const linhas = await prisma.$queryRawUnsafe<
      Array<{ codigo: string; descricao: string; mesesValidade: number }>
    >(
      'SELECT codigo, descricao, "mesesValidade" FROM "TabelaPeriodicidade" ORDER BY codigo',
    );
    expect(linhas).toEqual([
      {
        codigo: 'PERIODICO_EXPOSTO',
        descricao: 'Periodico NR-7: 1 ano com exposicao classificada',
        mesesValidade: 12,
      },
      {
        codigo: 'PERIODICO_PADRAO',
        descricao: 'Periodico NR-7: 2 anos',
        mesesValidade: 24,
      },
    ]);
  });

  it('app nao insere na tabela de sistema', async () => {
    await expect(
      prisma.$queryRawUnsafe(
        `INSERT INTO "TabelaPeriodicidade" ("codigo", "descricao", "mesesValidade") VALUES ('PERIODICO_PADRAO', 'x', 1)`,
      ),
    ).rejects.toThrow(/permission denied/i);
  });

  it('app nao atualiza a tabela de sistema', async () => {
    await expect(
      prisma.$queryRawUnsafe(
        `UPDATE "TabelaPeriodicidade" SET "mesesValidade" = 1 WHERE "codigo" = 'PERIODICO_PADRAO'`,
      ),
    ).rejects.toThrow(/permission denied/i);
  });

  it('app nao apaga da tabela de sistema', async () => {
    await expect(
      prisma.$queryRawUnsafe(
        `DELETE FROM "TabelaPeriodicidade" WHERE "codigo" = 'PERIODICO_EXPOSTO'`,
      ),
    ).rejects.toThrow(/permission denied/i);
  });
});

describe('ASO (task 3: cifracao e correcao por append)', () => {
  beforeAll(async () => {
    const emailA = `dp-sa-a-${randomUUID()}@teste.com`;
    const emailB = `dp-sa-b-${randomUUID()}@teste.com`;
    const a = await criarEscritorio('DP-SA A');
    const b = await criarEscritorio('DP-SA B');
    escritorios = [a, b];
    escritorioA = a;
    escritorioIdA = a;
    const atorA = {
      escritorioId: a,
      usuarioId: (
        await criarUsuario(a, { nome: 'Adm A', email: emailA, papel: 'ADMIN' })
      ).id,
    };
    usuarioIdA = atorA.usuarioId;
    const usuarioB = (
      await criarUsuario(b, { nome: 'Adm B', email: emailB, papel: 'ADMIN' })
    ).id;
    await tenant.run(
      a,
      async (tx) => {
        await modulos.ligar(tx, atorA, 'PESSOAS');
        await modulos.ligar(tx, atorA, 'DP');
      },
      { usuarioId: atorA.usuarioId },
    );
    await tenant.run(
      b,
      async (tx) => {
        await modulos.ligar(
          tx,
          { escritorioId: b, usuarioId: usuarioB },
          'PESSOAS',
        );
        await modulos.ligar(tx, { escritorioId: b, usuarioId: usuarioB }, 'DP');
      },
      { usuarioId: usuarioB },
    );
    vinculoA1 = await criarVinculo(a, atorA.usuarioId, 'A1');
    vinculoA2 = await criarVinculo(a, atorA.usuarioId, 'A2');
    vinculoB1 = await criarVinculo(b, usuarioB, 'B1');
    app = await criarApp();
    const resA = await login(app, emailA);
    adminA = { cookie: cookiesSessao(resA), csrf: csrfDe(resA) };
    const resB = await login(app, emailB);
    adminB = { cookie: cookiesSessao(resB), csrf: csrfDe(resB) };
  });

  afterAll(async () => {
    await app?.close();
    await apagarEscritorios(escritorios);
    await prisma.$disconnect();
  });

  it('cria ASO admissional e devolve 201 com dto sem cifracao', async () => {
    const res = await enviar('post', '/dp/asos', adminA, {
      vinculoId: vinculoA1,
      tipo: 'ADMISSIONAL',
      realizadaEm: '2026-02-01',
      resultado: 'APTO',
      emissor: 'Dra. Marta Fontes',
      observacao: 'Apto para atividades administrativas.',
    }).expect(201);
    const dto = corpo<Record<string, unknown>>(res);
    expect(dto).toMatchObject({
      vinculoId: vinculoA1,
      tipo: 'ADMISSIONAL',
      realizadaEm: '2026-02-01',
      resultado: 'APTO',
      emissor: 'Dra. Marta Fontes',
      observacao: 'Apto para atividades administrativas.',
      arquivoId: null,
      corrigida: false,
      corrigindoId: null,
    });
    expect(typeof dto.id).toBe('string');
  });

  it('GET devolve cifrados decifrados e audita LEU no recurso', async () => {
    const criado = corpo<{ id: string }>(
      await enviar('post', '/dp/asos', adminA, {
        vinculoId: vinculoA2,
        tipo: 'PERIODICO',
        realizadaEm: '2026-03-01',
        resultado: 'INAPTO',
        emissor: 'Dr. Paulo Ribeiro',
      }).expect(201),
    );
    const leuAntes = await leiturasDeAso();
    const res = await enviar('get', `/dp/asos/${criado.id}`, adminA).expect(
      200,
    );
    expect(corpo<Record<string, unknown>>(res)).toMatchObject({
      id: criado.id,
      resultado: 'INAPTO',
      emissor: 'Dr. Paulo Ribeiro',
      observacao: null,
    });
    expect(await leiturasDeAso()).toBe(leuAntes + 1);
    expect(await acoes(criado.id)).toEqual(['CRIOU']);
  });

  it('bruto no banco nao contem os plaintext de resultado e emissor', async () => {
    const id = corpo<{ id: string }>(
      await enviar('post', '/dp/asos', adminA, {
        vinculoId: vinculoA2,
        tipo: 'MUDANCA_RISCO',
        realizadaEm: '2026-04-01',
        resultado: 'APTO',
        emissor: 'SEGredo-Unico-Emissor',
        observacao: 'SEGredo-Unico-Observacao.',
      }).expect(201),
    ).id;
    const bruto = await tenant.run(escritorioA, (tx) =>
      tx.$queryRawUnsafe<Array<Record<string, string>>>(
        `SELECT "resultadoCifrada", "emissorCifrada", COALESCE("observacaoCifrada", '') AS obs FROM "Aso" WHERE id = $1`,
        id,
      ),
    );
    expect(bruto).toHaveLength(1);
    const concatenado = Object.values(bruto[0]).join('|');
    expect(concatenado).not.toContain('SEGredo-Unico-Emissor');
    expect(concatenado).not.toContain('SEGredo-Unico-Observacao');
    expect(concatenado).not.toContain('APTO');
  });

  it('observacao com conteudo clinico e rejeitada', async () => {
    const res = await enviar('post', '/dp/asos', adminA, {
      vinculoId: vinculoA1,
      tipo: 'PERIODICO',
      realizadaEm: '2026-05-01',
      resultado: 'INAPTO',
      emissor: 'Dra. Marta Fontes',
      observacao: 'CID J45',
    }).expect(400);
    expect(mensagem(res)).toContain('observacao com conteudo clinico');
  });

  it('corrigindoId de outro vinculo nao encontrado', async () => {
    const original = corpo<{ id: string }>(
      await enviar('post', '/dp/asos', adminA, {
        vinculoId: vinculoA1,
        tipo: 'ADMISSIONAL',
        realizadaEm: '2026-06-01',
        resultado: 'APTO',
        emissor: 'Dra. Marta Fontes',
      }).expect(201),
    ).id;
    const res = await enviar('post', '/dp/asos', adminA, {
      vinculoId: vinculoA2,
      tipo: 'ADMISSIONAL',
      realizadaEm: '2026-06-02',
      resultado: 'APTO',
      emissor: 'Dra. Marta Fontes',
      corrigindoId: original,
    }).expect(404);
    expect(mensagem(res)).toContain('nao encontrado');
  });

  it('corrigenda por append audita ALTEROU na original e GET traz corrigida', async () => {
    const original = corpo<{ id: string }>(
      await enviar('post', '/dp/asos', adminA, {
        vinculoId: vinculoA2,
        tipo: 'PERIODICO',
        realizadaEm: '2026-07-01',
        resultado: 'APTO',
        emissor: 'Dr. Paulo Ribeiro',
      }).expect(201),
    ).id;
    ASO_ORIGINAL_CORRIGIDA.current = original;
    const corrigente = corpo<{ id: string }>(
      await enviar('post', '/dp/asos', adminA, {
        vinculoId: vinculoA2,
        tipo: 'PERIODICO',
        realizadaEm: '2026-07-01',
        resultado: 'INAPTO',
        emissor: 'Dr. Paulo Ribeiro',
        corrigindoId: original,
      }).expect(201),
    ).id;
    expect(
      corpo<{ corrigida: boolean; corrigindoId: string | null }>(
        await enviar('get', `/dp/asos/${corrigente}`, adminA).expect(200),
      ),
    ).toMatchObject({ corrigida: false, corrigindoId: original });
    expect(
      corpo<{ corrigida: boolean }>(
        await enviar('get', `/dp/asos/${original}`, adminA).expect(200),
      ).corrigida,
    ).toBe(true);
    expect(await acoes(original)).toContain('ALTEROU');
  });

  it('outro escritorio nao ve ASO alheio', async () => {
    const id = corpo<{ id: string }>(
      await enviar('post', '/dp/asos', adminA, {
        vinculoId: vinculoA1,
        tipo: 'DEMISSIONAL',
        realizadaEm: '2026-08-01',
        resultado: 'INAPTO',
        emissor: 'Dra. Marta Fontes',
      }).expect(201),
    ).id;
    await enviar('get', `/dp/asos/${id}`, adminB).expect(404);
    const idB = corpo<{ id: string }>(
      await enviar('post', '/dp/asos', adminB, {
        vinculoId: vinculoB1,
        tipo: 'ADMISSIONAL',
        realizadaEm: '2026-08-02',
        resultado: 'APTO',
        emissor: 'Dr. B',
      }).expect(201),
    ).id;
    await enviar('get', `/dp/asos/${idB}`, adminA).expect(404);
  });

  type ListaItem = {
    id: string;
    corrigindoId: string | null;
    derive: {
      venceEm: string | null;
      adiadoPara: string | null;
      causaAdiamento: string | null;
    };
  };

  it('listagem com janela usa datas relativas a hoje (prova de fuso)', async () => {
    const hoje = hojeEmSaoPaulo(new Date());
    const realizadaEm = somarDias(hoje, -705);
    const venceEsperado = addMeses(realizadaEm, 24);
    const restante = numeroDoDia(venceEsperado) - numeroDoDia(hoje);
    expect(restante).toBeGreaterThan(7);
    expect(restante).toBeLessThanOrEqual(30);
    const vinculo = await criarVinculo(escritorioIdA, usuarioIdA, 'A5');
    await enviar('post', '/dp/asos', adminA, {
      vinculoId: vinculo,
      tipo: 'ADMISSIONAL',
      realizadaEm,
      resultado: 'APTO',
      emissor: 'Dra. Marta Fontes',
    }).expect(201);
    const em30 = corpo<{ itens: ListaItem[] }>(
      await enviar(
        'get',
        `/dp/asos?vinculoId=${vinculo}&janela=30`,
        adminA,
      ).expect(200),
    );
    expect(em30.itens).toHaveLength(1);
    expect(em30.itens[0].derive.venceEm).toBe(venceEsperado);
    const em7 = corpo<{ itens: ListaItem[] }>(
      await enviar(
        'get',
        `/dp/asos?vinculoId=${vinculo}&janela=7`,
        adminA,
      ).expect(200),
    );
    expect(em7.itens).toHaveLength(0);
    const semJanela = corpo<{ itens: ListaItem[] }>(
      await enviar('get', `/dp/asos?vinculoId=${vinculo}`, adminA).expect(200),
    );
    expect(semJanela.itens).toHaveLength(1);
  });

  it('listagem audita LEU uma vez por request', async () => {
    const leuAntes = await leiturasDeAso();
    await enviar('get', '/dp/asos', adminA).expect(200);
    expect(await leiturasDeAso()).toBe(leuAntes + 1);
  });

  it('corrigida some da listagem e a semeadora vira a corretora', async () => {
    const lista = corpo<{ itens: ListaItem[] }>(
      await enviar('get', `/dp/asos?vinculoId=${vinculoA2}`, adminA).expect(
        200,
      ),
    ).itens;
    const original = lista.find((x) => x.id === ASO_ORIGINAL_CORRIGIDA.current);
    expect(original).toBeUndefined();
    const corretora = lista.find(
      (x) => x.corrigindoId === ASO_ORIGINAL_CORRIGIDA.current,
    );
    expect(corretora).toBeDefined();
    expect(corretora?.derive.venceEm).toBe('2028-07-01');
  });

  it('ativos-sem-aso lista SEM_ASO e RETORNO_PENDENTE, nunca ASO valido', async () => {
    const hoje = hojeEmSaoPaulo(new Date());
    const semAso = await criarVinculo(escritorioIdA, usuarioIdA, 'A6');
    const semRetorno = await criarVinculo(escritorioIdA, usuarioIdA, 'A7');
    await enviar('post', '/dp/asos', adminA, {
      vinculoId: semRetorno,
      tipo: 'ADMISSIONAL',
      realizadaEm: somarDias(hoje, -100),
      resultado: 'APTO',
      emissor: 'Dr. Paulo Ribeiro',
    }).expect(201);
    await enviar('post', '/dp/afastamentos', adminA, {
      vinculoId: semRetorno,
      especie: 'AUXILIO_DOENCA',
      inicio: somarDias(hoje, -100),
      fim: somarDias(hoje, -60),
    }).expect(201);
    const relatorio = corpo<{
      itens: { vinculoId: string; motivo: string }[];
      total: number;
    }>(await enviar('get', '/dp/saude/ativos-sem-aso', adminA).expect(200));
    const motivos = new Map(
      relatorio.itens.map((x) => [x.vinculoId, x.motivo]),
    );
    expect(motivos.get(semAso)).toBe('SEM_ASO');
    expect(motivos.get(semRetorno)).toBe('RETORNO_PENDENTE');
    expect(motivos.has(vinculoA2)).toBe(false);
    expect(relatorio.total).toBe(relatorio.itens.length);
  });

  const PNG_MAGIC = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  ]);

  function png(corpoTexto: string): Buffer {
    return Buffer.concat([PNG_MAGIC, Buffer.from(corpoTexto, 'utf8')]);
  }

  async function baixar(
    url: string,
    sessao: Sessao,
  ): Promise<{ status: number; body: Buffer; contentType: string }> {
    const res = await request(app.getHttpServer())
      .get(url)
      .set('Origin', ORIGEM_TESTE)
      .set('Cookie', sessao.cookie)
      .buffer(true)
      .parse((resp, cb) => {
        const pedacos: Buffer[] = [];
        resp.on('data', (c: Buffer) => pedacos.push(c));
        resp.on('end', () => cb(null, Buffer.concat(pedacos)));
      });
    return {
      status: res.status,
      body: res.body as unknown as Buffer,
      contentType: String(res.headers['content-type'] ?? ''),
    };
  }

  it('anexo png grava, substitui e devolve byte a byte', async () => {
    const vinculo = await criarVinculo(escritorioIdA, usuarioIdA, 'A8');
    const asoId = corpo<{ id: string }>(
      await enviar('post', '/dp/asos', adminA, {
        vinculoId: vinculo,
        tipo: 'PERIODICO',
        realizadaEm: '2026-09-01',
        resultado: 'APTO',
        emissor: 'Dra. Marta Fontes',
      }).expect(201),
    ).id;
    const primeiro = png('atestado original');
    const gravado = corpo<{ arquivoId: string }>(
      await enviar('post', `/dp/asos/${asoId}/anexo`, adminA, {
        conteudoBase64: primeiro.toString('base64'),
      }).expect(200),
    );
    expect(typeof gravado.arquivoId).toBe('string');
    const baixado = await baixar(`/dp/asos/${asoId}/anexo`, adminA);
    expect(baixado.status).toBe(200);
    expect(baixado.body.equals(primeiro)).toBe(true);
    expect(baixado.contentType).toContain('image/png');
    const segundo = png('corrigido');
    const substituido = corpo<{ arquivoId: string }>(
      await enviar('post', `/dp/asos/${asoId}/anexo`, adminA, {
        conteudoBase64: segundo.toString('base64'),
      }).expect(200),
    );
    expect(substituido.arquivoId).not.toBe(gravado.arquivoId);
    expect(
      (await baixar(`/dp/asos/${asoId}/anexo`, adminA)).body.equals(segundo),
    ).toBe(true);
    expect(await acoes(asoId)).toEqual(
      expect.arrayContaining(['CRIOU', 'ALTEROU', 'ALTEROU']),
    );
  });

  it('anexo rejeita conteudo que conferirConteudo nao aceita: 422', async () => {
    const id = corpo<{ id: string }>(
      await enviar('post', '/dp/asos', adminA, {
        vinculoId: vinculoA1,
        tipo: 'PERIODICO',
        realizadaEm: '2026-10-01',
        resultado: 'APTO',
        emissor: 'Dra. Marta Fontes',
      }).expect(201),
    ).id;
    const res = await enviar('post', `/dp/asos/${id}/anexo`, adminA, {
      conteudoBase64: Buffer.from('nada de imagem aqui').toString('base64'),
    }).expect(422);
    expect(mensagem(res)).toContain('tipo de arquivo nao aceito');
  });

  it('anexo inexistente e escritorio alheio dao 404', async () => {
    const semAnexo = corpo<{ id: string }>(
      await enviar('post', '/dp/asos', adminA, {
        vinculoId: vinculoA1,
        tipo: 'PERIODICO',
        realizadaEm: '2026-11-01',
        resultado: 'APTO',
        emissor: 'Dr. Paulo Ribeiro',
      }).expect(201),
    ).id;
    const naoExiste = await enviar('get', `/dp/asos/${semAnexo}/anexo`, adminA);
    expect(naoExiste.status).toBe(404);
    expect(mensagem(naoExiste)).toContain('anexo nao encontrado');
    const alheio = await baixar(`/dp/asos/${semAnexo}/anexo`, adminB);
    expect(alheio.status).toBe(404);
    const idSumido = randomUUID();
    expect(
      (
        await enviar('post', `/dp/asos/${idSumido}/anexo`, adminA, {
          conteudoBase64: png('x').toString('base64'),
        })
      ).status,
    ).toBe(404);
  });

  it('anexo de ~4 MB em base64 passa do limite do JSON global', async () => {
    const id = corpo<{ id: string }>(
      await enviar('post', '/dp/asos', adminA, {
        vinculoId: vinculoA1,
        tipo: 'PERIODICO',
        realizadaEm: '2026-12-01',
        resultado: 'APTO',
        emissor: 'Dra. Marta Fontes',
      }).expect(201),
    ).id;
    const quatroMb = Buffer.concat([
      png('grande'),
      Buffer.alloc(4 * 1024 * 1024),
    ]);
    await enviar('post', `/dp/asos/${id}/anexo`, adminA, {
      conteudoBase64: quatroMb.toString('base64'),
    }).expect(200);
  });

  it('anexo acima de 5 MB: 422 do servico; acima do limite do parser: 413 fixo', async () => {
    const id = corpo<{ id: string }>(
      await enviar('post', '/dp/asos', adminA, {
        vinculoId: vinculoA1,
        tipo: 'PERIODICO',
        realizadaEm: '2026-12-02',
        resultado: 'APTO',
        emissor: 'Dra. Marta Fontes',
      }).expect(201),
    ).id;
    const cincoMaisUm = Buffer.concat([
      png('x'),
      Buffer.alloc(5 * 1024 * 1024),
    ]);
    const recusado = await enviar('post', `/dp/asos/${id}/anexo`, adminA, {
      conteudoBase64: cincoMaisUm.toString('base64'),
    }).expect(422);
    expect(mensagem(recusado)).toBe('arquivo acima de 5 MB');
    const seis = Buffer.concat([png('x'), Buffer.alloc(6 * 1024 * 1024)]);
    const grande = await enviar('post', `/dp/asos/${id}/anexo`, adminA, {
      conteudoBase64: seis.toString('base64'),
    }).expect(413);
    expect(grande.body).toEqual({
      statusCode: 413,
      message: 'Corpo muito grande',
      error: 'Payload Too Large',
    });
  });

  it('anexo sem sessao: 401, nao chega ao servico', async () => {
    await request(app.getHttpServer())
      .post(`/dp/asos/${randomUUID()}/anexo`)
      .set('Origin', ORIGEM_TESTE)
      .send({ conteudoBase64: png('x').toString('base64') })
      .expect(401);
  });

  it('anexo com JSON profundo demais: 400 fixo', async () => {
    const id = randomUUID();
    const aninhado = '['.repeat(33) + ']'.repeat(33);
    const res = await request(app.getHttpServer())
      .post(`/dp/asos/${id}/anexo`)
      .set('Origin', ORIGEM_TESTE)
      .set('Cookie', adminA.cookie)
      .set('x-csrf-token', adminA.csrf)
      .set('Content-Type', 'application/json')
      .send(`{"conteudoBase64":${aninhado}}`)
      .expect(400);
    expect(res.body).toEqual({
      statusCode: 400,
      message: 'JSON invalido',
      error: 'Bad Request',
    });
  });

  async function empresaDeA(): Promise<string> {
    return tenant.run(escritorioIdA, async (tx) => {
      const empresa = await tx.empresaCliente.findFirstOrThrow({
        where: { escritorioId: escritorioIdA, cnpj: '11222333000247' },
        select: { id: true },
      });
      return empresa.id;
    });
  }

  it('override EXPOSTO vigente muda o relogio do periodico da empresa', async () => {
    const empresaId = await empresaDeA();
    const hoje = hojeEmSaoPaulo(new Date());
    await enviar('post', '/dp/periodicidade/overrides', adminA, {
      empresaClienteId: empresaId,
      codigo: 'PERIODICO_EXPOSTO',
      vigenteDesde: somarDias(hoje, -1),
    }).expect(201);
    const realizada = addMeses(hoje, -13);
    const vinculo = await criarVinculo(escritorioIdA, usuarioIdA, 'A9');
    await enviar('post', '/dp/asos', adminA, {
      vinculoId: vinculo,
      tipo: 'ADMISSIONAL',
      realizadaEm: realizada,
      resultado: 'APTO',
      emissor: 'Dra. Marta Fontes',
    }).expect(201);
    const lista = corpo<{ itens: ListaItem[] }>(
      await enviar(
        'get',
        `/dp/asos?vinculoId=${vinculo}&janela=30`,
        adminA,
      ).expect(200),
    );
    expect(lista.itens).toHaveLength(1);
    expect(lista.itens[0].derive.venceEm).toBe(addMeses(realizada, 12));
    const aplicavel = corpo<{
      aplicavel: { codigo: string; mesesValidade: number };
      overrides: unknown[];
    }>(
      await enviar(
        'get',
        `/dp/periodicidade?empresaClienteId=${empresaId}`,
        adminA,
      ).expect(200),
    );
    expect(aplicavel.aplicavel).toEqual({
      codigo: 'PERIODICO_EXPOSTO',
      mesesValidade: 12,
    });
    expect(aplicavel.overrides).toHaveLength(1);
  });

  it('override futuro nao vale e duplicado da 409', async () => {
    const empresaId = await empresaDeA();
    const hoje = hojeEmSaoPaulo(new Date());
    await enviar('post', '/dp/periodicidade/overrides', adminA, {
      empresaClienteId: empresaId,
      codigo: 'PERIODICO_PADRAO',
      vigenteDesde: somarDias(hoje, 10),
    }).expect(201);
    const aplicavel = corpo<{
      aplicavel: { codigo: string };
      overrides: unknown[];
    }>(
      await enviar(
        'get',
        `/dp/periodicidade?empresaClienteId=${empresaId}`,
        adminA,
      ).expect(200),
    );
    expect(aplicavel.aplicavel.codigo).toBe('PERIODICO_EXPOSTO');
    expect(aplicavel.overrides).toHaveLength(2);
    const duplicado = await enviar(
      'post',
      '/dp/periodicidade/overrides',
      adminA,
      {
        empresaClienteId: empresaId,
        codigo: 'PERIODICO_EXPOSTO',
        vigenteDesde: somarDias(hoje, -1),
      },
    ).expect(409);
    expect(mensagem(duplicado)).toContain('override ja existente');
  });

  it('ANALISTA nao cria override: 403', async () => {
    const empresaId = await empresaDeA();
    const emailAnalista = `dp-sa-analista-${randomUUID()}@teste.com`;
    await criarUsuario(escritorioIdA, {
      nome: 'Analista',
      email: emailAnalista,
      papel: 'ANALISTA',
    });
    const resLogin = await login(app, emailAnalista);
    const analista: Sessao = {
      cookie: cookiesSessao(resLogin),
      csrf: csrfDe(resLogin),
    };
    await enviar('post', '/dp/periodicidade/overrides', analista, {
      empresaClienteId: empresaId,
      codigo: 'PERIODICO_EXPOSTO',
      vigenteDesde: '2020-01-01',
    }).expect(403);
  });

  it('banco rejeita UPDATE e DELETE de override pelo app', async () => {
    await expect(
      prisma.$executeRawUnsafe(
        `UPDATE "PeriodicidadeOverride" SET "codigo" = 'PERIODICO_PADRAO'`,
      ),
    ).rejects.toThrow(/permission denied/i);
    await expect(
      prisma.$executeRawUnsafe(`DELETE FROM "PeriodicidadeOverride"`),
    ).rejects.toThrow(/permission denied/i);
  });

  type CatDto = {
    id: string;
    vinculoId: string;
    afastamentoId: string | null;
    tipo: string;
    natureza: string;
    prazoEnvio: string;
    enviadoEm: string | null;
  };
  type AfastamentoListaItem = {
    id: string;
    vinculoId: string;
    alertaCat: boolean;
  };

  it('CAT de acidente na sexta vence na segunda; enviar fecha e reenviar da 409', async () => {
    const criada = corpo<CatDto>(
      await enviar('post', '/dp/cats', adminA, {
        vinculoId: vinculoA1,
        ocorridoEm: '2026-12-11T09:00',
        tipo: 'TRABALHO',
        natureza: 'Queda de escada durante a jornada',
      }).expect(201),
    );
    expect(criada.prazoEnvio).toBe('2026-12-14');
    expect(criada.enviadoEm).toBeNull();
    expect(criada.natureza).toBe('Queda de escada durante a jornada');
    const env = await enviar(
      'post',
      `/dp/cats/${criada.id}/enviar`,
      adminA,
    ).expect(200);
    expect(corpo<CatDto>(env).enviadoEm).not.toBeNull();
    const abertas = corpo<{ itens: CatDto[] }>(
      await enviar('get', '/dp/cats?estado=aberta', adminA).expect(200),
    ).itens;
    expect(abertas.some((c) => c.id === criada.id)).toBe(false);
    const enviadas = corpo<{ itens: CatDto[] }>(
      await enviar('get', '/dp/cats?estado=enviada', adminA).expect(200),
    ).itens;
    expect(enviadas.some((c) => c.id === criada.id)).toBe(true);
    const deNovo = await enviar(
      'post',
      `/dp/cats/${criada.id}/enviar`,
      adminA,
    ).expect(409);
    expect(mensagem(deNovo)).toBe('cat ja enviada');
    const bruto = await tenant.run(escritorioA, (tx) =>
      tx.$queryRawUnsafe<{ naturezaCifrada: string }[]>(
        `SELECT "naturezaCifrada" FROM "Cat" WHERE id = $1`,
        criada.id,
      ),
    );
    expect(bruto[0].naturezaCifrada).not.toContain('Queda de escada');
  });

  it('prazo da CAT pula feriado nacional e dia nao util do escritorio', async () => {
    const natal = corpo<CatDto>(
      await enviar('post', '/dp/cats', adminA, {
        vinculoId: vinculoA1,
        ocorridoEm: '2026-12-24T09:00',
        tipo: 'TRABALHO',
        natureza: 'Corte na mao',
      }).expect(201),
    );
    expect(natal.prazoEnvio).toBe('2026-12-28');
    await tenant.run(escritorioA, (tx) =>
      tx.diaNaoUtil.create({
        data: {
          escritorioId: escritorioA,
          dia: new Date('2026-12-29T00:00:00Z'),
          nome: 'Ponte de fim de ano',
        },
      }),
    );
    const ponte = corpo<CatDto>(
      await enviar('post', '/dp/cats', adminA, {
        vinculoId: vinculoA1,
        ocorridoEm: '2026-12-28T09:00',
        tipo: 'TRABALHO',
        natureza: 'Corte na mao',
      }).expect(201),
    );
    expect(ponte.prazoEnvio).toBe('2026-12-30');
  });

  it('natureza com conteudo clinico e rejeitada', async () => {
    const res = await enviar('post', '/dp/cats', adminA, {
      vinculoId: vinculoA1,
      ocorridoEm: '2026-12-11T10:00',
      tipo: 'DOENCA_OCUPACIONAL',
      natureza: 'CID J45',
    }).expect(400);
    expect(mensagem(res)).toContain('natureza com conteudo clinico');
  });

  it('alertaCat: aberto de acidente sem CAT; CAT do vinculo ou linkada zeram', async () => {
    const vinculo = await criarVinculo(escritorioIdA, usuarioIdA, 'A10');
    const afastamento = corpo<{ id: string }>(
      await enviar('post', '/dp/afastamentos', adminA, {
        vinculoId: vinculo,
        especie: 'ACIDENTE_TRABALHO',
        inicio: somarDias(hojeEmSaoPaulo(new Date()), -5),
      }).expect(201),
    );
    const listaComAlerta = corpo<{ itens: AfastamentoListaItem[] }>(
      await enviar('get', '/dp/afastamentos?estado=aberto', adminA).expect(200),
    );
    const linha = listaComAlerta.itens.find((x) => x.id === afastamento.id);
    expect(linha?.alertaCat).toBe(true);
    await enviar('post', '/dp/cats', adminA, {
      vinculoId: vinculo,
      ocorridoEm: `${somarDias(hojeEmSaoPaulo(new Date()), -5)}T08:00`,
      tipo: 'TRABALHO',
      natureza: 'Corte na mao direita',
    }).expect(201);
    const listaSemAlerta = corpo<{ itens: AfastamentoListaItem[] }>(
      await enviar('get', '/dp/afastamentos?estado=aberto', adminA).expect(200),
    );
    expect(
      listaSemAlerta.itens.find((x) => x.id === afastamento.id)?.alertaCat,
    ).toBe(false);
    const catNaoLinkada = listaSemAlerta.itens.find(
      (x) => x.id === afastamento.id,
    );
    await enviar('post', '/dp/cats', adminA, {
      vinculoId: vinculo,
      afastamentoId: afastamento.id,
      ocorridoEm: `${somarDias(hojeEmSaoPaulo(new Date()), -4)}T08:00`,
      tipo: 'TRABALHO',
      natureza: 'Reavaliacao do mesmo evento',
    }).expect(201);
    const listaFinal = corpo<{ itens: AfastamentoListaItem[] }>(
      await enviar('get', '/dp/afastamentos?estado=aberto', adminA).expect(200),
    );
    expect(
      listaFinal.itens.find((x) => x.id === afastamento.id)?.alertaCat,
    ).toBe(false);
    expect(catNaoLinkada).toBeDefined();
  });

  type PgrDto = {
    id: string;
    empresaClienteId: string;
    cargo: string | null;
    risco: string;
    agentes: string;
  };

  it('PGR: ADMIN cria, GET decifra com LEU, ANALISTA nao cria, PATCH troca risco', async () => {
    const empresaId = await empresaDeA();
    const criado = corpo<PgrDto>(
      await enviar('post', '/dp/pgr', adminA, {
        empresaClienteId: empresaId,
        cargo: 'Motorista',
        risco: 'GRAU_3',
        agentes: 'Ruido acima de 85 dB e vibracao do veiculo',
      }).expect(201),
    );
    expect(criado.risco).toBe('GRAU_3');
    expect(criado.agentes).toBe('Ruido acima de 85 dB e vibracao do veiculo');
    const leuAntes = await leiturasDeAso();
    const lista = corpo<{ itens: PgrDto[] }>(
      await enviar(
        'get',
        `/dp/pgr?empresaClienteId=${empresaId}`,
        adminA,
      ).expect(200),
    );
    expect(
      lista.itens.some(
        (x) => x.id === criado.id && x.agentes === criado.agentes,
      ),
    ).toBe(true);
    await enviar('patch', `/dp/pgr/${criado.id}`, adminA, {
      risco: 'GRAU_4',
    }).expect(200);
    const depois = corpo<{ itens: PgrDto[] }>(
      await enviar(
        'get',
        `/dp/pgr?empresaClienteId=${empresaId}`,
        adminA,
      ).expect(200),
    ).itens.find((x) => x.id === criado.id);
    expect(depois?.risco).toBe('GRAU_4');
    expect(await leiturasDeAso()).toBe(leuAntes);
    const emailAnalista = `dp-sa-analista2-${randomUUID()}@teste.com`;
    await criarUsuario(escritorioIdA, {
      nome: 'Analista PGR',
      email: emailAnalista,
      papel: 'ANALISTA',
    });
    const resLogin = await login(app, emailAnalista);
    const analista: Sessao = {
      cookie: cookiesSessao(resLogin),
      csrf: csrfDe(resLogin),
    };
    await enviar('post', '/dp/pgr', analista, {
      empresaClienteId: empresaId,
      cargo: null,
      risco: 'GRAU_1',
      agentes: 'Nenhum',
    }).expect(403);
    const bruto = await tenant.run(escritorioA, (tx) =>
      tx.$queryRawUnsafe<{ agentesCifrada: string }[]>(
        `SELECT "agentesCifrada" FROM "PgrResumo" WHERE id = $1`,
        criado.id,
      ),
    );
    expect(bruto[0].agentesCifrada).not.toContain('Ruido acima');
    await expect(
      prisma.$executeRawUnsafe(
        `DELETE FROM "PgrResumo" WHERE id = '${criado.id}'`,
      ),
    ).rejects.toThrow(/permission denied|no privileges/i);
  });

  it('PGR agentes com conteudo clinico: 400', async () => {
    const empresaId = await empresaDeA();
    const res = await enviar('post', '/dp/pgr', adminA, {
      empresaClienteId: empresaId,
      cargo: 'Eletricista',
      risco: 'GRAU_2',
      agentes: 'laudo aponta exposicao',
    }).expect(400);
    expect(mensagem(res)).toContain('agentes com conteudo clinico');
  });

  describe('assinatura eletronica de ASO e PGR', () => {
    type AssinaturaResp = {
      id: string;
      tipo: string;
      alvoId: string;
      hashConteudo: string;
      assinadoPorId: string;
      assinadoPorNome: string;
      valida: boolean;
      motivo: string | null;
    };
    type SituacaoResp = {
      hashAtual: string;
      assinatura: AssinaturaResp | null;
    };
    type Recurso = 'asos' | 'pgr';

    const HASH_QUALQUER = 'a'.repeat(64);

    async function situacao(
      recurso: Recurso,
      id: string,
      sessao: Sessao = adminA,
    ): Promise<SituacaoResp> {
      return corpo<SituacaoResp>(
        await enviar('get', `/dp/${recurso}/${id}/assinatura`, sessao).expect(
          200,
        ),
      );
    }

    // Faz o que a tela faz: le o hash de agora e assina com ele. Sempre le como adminA; quem
    // assina e a sessao dada. Alvo que nao existe: manda um hash qualquer (o 404 vem antes).
    async function assinar(
      recurso: Recurso,
      id: string,
      sessao: Sessao,
      status: number,
      hash?: string,
    ): Promise<request.Response> {
      const lida = await enviar(
        'get',
        `/dp/${recurso}/${id}/assinatura`,
        adminA,
      );
      const hashConteudo =
        hash ?? corpo<Partial<SituacaoResp>>(lida).hashAtual ?? HASH_QUALQUER;
      return enviar('post', `/dp/${recurso}/${id}/assinar`, sessao, {
        hashConteudo,
      }).expect(status);
    }

    async function criarAso(resultado: string): Promise<string> {
      return corpo<{ id: string }>(
        await enviar('post', '/dp/asos', adminA, {
          vinculoId: vinculoA1,
          tipo: 'PERIODICO',
          realizadaEm: '2026-05-04',
          resultado,
          emissor: 'Dra. Assinatura Teste',
        }).expect(201),
      ).id;
    }

    async function criarPgr(cargo: string, agentes: string): Promise<PgrDto> {
      return corpo<PgrDto>(
        await enviar('post', '/dp/pgr', adminA, {
          empresaClienteId: await empresaDeA(),
          cargo,
          risco: 'GRAU_2',
          agentes,
        }).expect(201),
      );
    }

    async function sessaoAnalista(): Promise<Sessao> {
      const email = `dp-sa-analista-ass-${randomUUID()}@teste.com`;
      await criarUsuario(escritorioIdA, {
        nome: 'Analista Assina',
        email,
        papel: 'ANALISTA',
      });
      const r = await login(app, email);
      return { cookie: cookiesSessao(r), csrf: csrfDe(r) };
    }

    it('ADMIN assina o ASO: recibo com hash, quem e valida; segunda vez 409; GET confere', async () => {
      const id = await criarAso('APTO');
      const antes = await situacao('asos', id);
      expect(antes.assinatura).toBeNull();
      expect(antes.hashAtual).toMatch(/^[0-9a-f]{64}$/);
      const recibo = corpo<AssinaturaResp>(
        await assinar('asos', id, adminA, 201),
      );
      expect(recibo).toMatchObject({
        tipo: 'ASO',
        alvoId: id,
        assinadoPorNome: 'Adm A',
        valida: true,
        motivo: null,
        hashConteudo: antes.hashAtual,
      });
      expect(JSON.stringify(recibo)).not.toMatch(/selo|APTO|Assinatura Teste/);
      const dois = await assinar('asos', id, adminA, 409);
      expect(mensagem(dois)).toBe('conteudo ja assinado');
      expect((await situacao('asos', id)).assinatura).toMatchObject({
        id: recibo.id,
        valida: true,
      });
      const acoes = await tenant.run(escritorioIdA, (tx) =>
        tx.auditoria.count({
          where: { acao: 'ASSINOU', alvo: { contains: id } },
        }),
      );
      expect(acoes).toBe(1);
    });

    it('hash que o usuario viu e diferente do de agora: 409 e nada gravado; hash malformado 400', async () => {
      const id = await criarAso('APTO');
      const res = await assinar('asos', id, adminA, 409, HASH_QUALQUER);
      expect(mensagem(res)).toBe('conteudo mudou desde a leitura');
      expect((await situacao('asos', id)).assinatura).toBeNull();
      await assinar('asos', id, adminA, 400, 'nao-e-hash');
      await enviar('post', `/dp/asos/${id}/assinar`, adminA, {}).expect(400);
    });

    it('ASO ja corrigido nao pode ser assinado (409); a correcao pode', async () => {
      const original = await criarAso('APTO');
      const correcao = corpo<{ id: string }>(
        await enviar('post', '/dp/asos', adminA, {
          vinculoId: vinculoA1,
          tipo: 'PERIODICO',
          realizadaEm: '2026-05-04',
          resultado: 'INAPTO',
          emissor: 'Dra. Assinatura Teste',
          corrigindoId: original,
        }).expect(201),
      );
      const res = await assinar('asos', original, adminA, 409);
      expect(mensagem(res)).toBe('aso corrigido nao pode ser assinado');
      await assinar('asos', correcao.id, adminA, 201);
    });

    it('so grava hash e selo: nada clinico no banco; selo adulterado vira SELO_INVALIDO', async () => {
      const id = await criarAso('INAPTO');
      await assinar('asos', id, adminA, 201);
      const bruto = await tenant.run(escritorioIdA, (tx) =>
        tx.$queryRawUnsafe<Record<string, unknown>[]>(
          `SELECT * FROM "AssinaturaDocumento" WHERE "alvoId" = $1`,
          id,
        ),
      );
      expect(bruto).toHaveLength(1);
      const texto = JSON.stringify(bruto[0]);
      expect(texto).not.toContain('INAPTO');
      expect(texto).not.toContain('Assinatura Teste');
      await comoOwner(
        (tx) =>
          tx.$executeRawUnsafe(
            `UPDATE "AssinaturaDocumento" SET "selo" = 'v1.k1.' || repeat('0', 64) WHERE "alvoId" = $1`,
            id,
          ),
        escritorioIdA,
      );
      expect((await situacao('asos', id)).assinatura).toMatchObject({
        valida: false,
        motivo: 'SELO_INVALIDO',
      });
    });

    it('papel app nao altera nem apaga assinatura (imutavel)', async () => {
      const id = await criarAso('APTO');
      await assinar('asos', id, adminA, 201);
      await expect(
        tenant.run(escritorioIdA, (tx) =>
          tx.$executeRawUnsafe(
            `UPDATE "AssinaturaDocumento" SET "hashConteudo" = repeat('a', 64) WHERE "alvoId" = $1`,
            id,
          ),
        ),
      ).rejects.toThrow();
      await expect(
        tenant.run(escritorioIdA, (tx) =>
          tx.$executeRawUnsafe(
            `DELETE FROM "AssinaturaDocumento" WHERE "alvoId" = $1`,
            id,
          ),
        ),
      ).rejects.toThrow();
    });

    it('ANALISTA nao assina (403); alvo inexistente 404; ASO de outro escritorio 404; B nao ve a assinatura de A', async () => {
      const id = await criarAso('APTO');
      const analista = await sessaoAnalista();
      await assinar('asos', id, analista, 403);
      await assinar('asos', randomUUID(), adminA, 404);
      await assinar('asos', id, adminB, 404);
      await assinar('asos', id, adminA, 201);
      await enviar('get', `/dp/asos/${id}/assinatura`, adminB).expect(404);
      const deB = await tenant.run(escritorios[1], (tx) =>
        tx.assinaturaDocumento.count(),
      );
      expect(deB).toBe(0);
    });

    it('PGR: editar depois de assinar invalida (CONTEUDO_ALTERADO); assinar de novo valida a nova versao', async () => {
      const pgr = await criarPgr('Soldador', 'Fumos metalicos');
      await assinar('pgr', pgr.id, adminA, 201);
      expect((await situacao('pgr', pgr.id)).assinatura).toMatchObject({
        valida: true,
      });
      await enviar('patch', `/dp/pgr/${pgr.id}`, adminA, {
        risco: 'GRAU_4',
      }).expect(200);
      expect((await situacao('pgr', pgr.id)).assinatura).toMatchObject({
        valida: false,
        motivo: 'CONTEUDO_ALTERADO',
      });
      await assinar('pgr', pgr.id, adminA, 201);
      expect((await situacao('pgr', pgr.id)).assinatura).toMatchObject({
        valida: true,
        motivo: null,
      });
      await assinar('pgr', pgr.id, adminA, 409);
    });

    it('PGR: edicao entre a leitura e o clique (hash velho) da 409', async () => {
      const pgr = await criarPgr('Mecanico', 'Graxa');
      const visto = (await situacao('pgr', pgr.id)).hashAtual;
      await enviar('patch', `/dp/pgr/${pgr.id}`, adminA, {
        agentes: 'Graxa e solvente',
      }).expect(200);
      await assinar('pgr', pgr.id, adminA, 409, visto);
      expect((await situacao('pgr', pgr.id)).assinatura).toBeNull();
    });

    it('PGR: A -> B -> A volta a valer (assinatura de A reaparece, assinar A de novo da 409)', async () => {
      const pgr = await criarPgr('Torneiro', 'Ruido');
      const a = corpo<AssinaturaResp>(
        await assinar('pgr', pgr.id, adminA, 201),
      );
      await enviar('patch', `/dp/pgr/${pgr.id}`, adminA, {
        agentes: 'Ruido e poeira',
      }).expect(200);
      expect((await situacao('pgr', pgr.id)).assinatura).toMatchObject({
        valida: false,
        motivo: 'CONTEUDO_ALTERADO',
      });
      const b = corpo<AssinaturaResp>(
        await assinar('pgr', pgr.id, adminA, 201),
      );
      expect(b.hashConteudo).not.toBe(a.hashConteudo);
      await enviar('patch', `/dp/pgr/${pgr.id}`, adminA, {
        agentes: 'Ruido',
      }).expect(200);
      expect((await situacao('pgr', pgr.id)).assinatura).toMatchObject({
        id: a.id,
        valida: true,
        motivo: null,
      });
      await assinar('pgr', pgr.id, adminA, 409);
    });

    it('CHECK do banco recusa selo e hash malformados', async () => {
      const id = await criarAso('APTO');
      const insere = (hash: string, selo: string) =>
        comoOwner(
          (tx) =>
            tx.$executeRawUnsafe(
              `INSERT INTO "AssinaturaDocumento" ("id","escritorioId","tipo","alvoId","hashConteudo","selo","assinadoPorId") SELECT gen_random_uuid()::text, $1, 'ASO', $2, $3, $4, "id" FROM "Usuario" WHERE "escritorioId" = $1 LIMIT 1`,
              escritorioIdA,
              id,
              hash,
              selo,
            ),
          escritorioIdA,
        );
      await expect(insere('a'.repeat(64), 'lixo')).rejects.toThrow();
      await expect(
        insere('A'.repeat(64), 'v1.k1.' + 'a'.repeat(64)),
      ).rejects.toThrow();
      await expect(
        insere('a'.repeat(64), 'v1.k1.' + 'a'.repeat(64)),
      ).resolves.toBe(1);
    });

    it('PGR: ANALISTA nao assina (403)', async () => {
      const pgr = await criarPgr('Pintor', 'Solventes');
      await assinar('pgr', pgr.id, await sessaoAnalista(), 403);
    });
  });
});
