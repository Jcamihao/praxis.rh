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
  type UsuarioTeste,
} from './auth-fixtures';

// HTTP real da folha do candidato: perfil por modulo FOLHA, cifra no banco, validacao e RLS.
const modulos = new ModulosService(new AuditoriaService());
const sufixo = randomUUID().slice(0, 8);
const emailAdm = `fc-adm-${sufixo}@escritorio.com`;
const emailAna = `fc-ana-${sufixo}@escritorio.com`;
const CNPJ = '11.222.333/0001-81';
const PIS = '12345678900';
const FOLHA_ENVIADA = {
  pis: '123.45678.90-0',
  banco: { banco: '341', agencia: '1234', conta: '12345-6', tipo: 'CORRENTE' },
  dependentes: [
    {
      nome: 'Ana Souza',
      cpf: '529.982.247-25',
      nascimento: '2015-03-10',
      parentesco: 'FILHO',
    },
  ],
  escolaridade: 'MEDIO_COMPLETO',
};
const DADOS = {
  cpf: '529.982.247-25',
  rg: '12.345.678-9',
  nascimento: '1990-05-17',
  endereco: 'Rua Exemplo, 100, Centro',
  telefone: '(11) 99999-0000',
};
const ERRO_LINK = {
  statusCode: 404,
  message: 'link invalido',
  error: 'Not Found',
};

let A: string;
let B: string;
let app: NestExpressApplication;
let admAdm: UsuarioTeste;
let sAdm: { cookie: string; csrf: string };
let sAna: { cookie: string; csrf: string };
let empresaId: string;

type Corpo = Record<string, unknown>;
const corpo = (r: { body: unknown }): Corpo => r.body as Corpo;

async function sessaoDe(email: string) {
  const res = await login(app, email).expect(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

const escrever = (
  s: { cookie: string; csrf: string },
  metodo: 'post' | 'put',
  caminho: string,
  enviado?: unknown,
) =>
  request(app.getHttpServer())
    [metodo](caminho)
    .set('Cookie', s.cookie)
    .set('Origin', ORIGEM_TESTE)
    .set('x-csrf-token', s.csrf)
    .send(enviado as object);

const publico = (metodo: 'get' | 'put', caminho: string, token?: string) => {
  const req = request(app.getHttpServer())[metodo](caminho);
  return token === undefined ? req : req.set('x-link-token', token);
};

const folhaPublica = (token: string, corpoEnviado: unknown = FOLHA_ENVIADA) =>
  publico('put', '/publico/admissao/dados-folha', token).send(
    corpoEnviado as object,
  );

const alternarModulo = (nome: 'FOLHA', ligado: boolean) =>
  tenant.run(
    A,
    (tx) => {
      const ator = { escritorioId: A, usuarioId: admAdm.id };
      return ligado
        ? modulos.ligar(tx, ator, nome)
        : modulos.desligar(tx, ator, nome);
    },
    { usuarioId: admAdm.id },
  );

// Pessoa e admissao com link vigente, como o analista. Cada teste pede a sua.
async function novaAdmissao(): Promise<{ token: string; pessoaId: string }> {
  const pessoaId = corpo(
    await escrever(sAna, 'post', '/pessoas', {
      nome: `Candidato ${randomUUID().slice(0, 6)}`,
    }).expect(201),
  ).id as string;
  const r = await escrever(sAna, 'post', '/admissoes', {
    empresaClienteId: empresaId,
    pessoaId,
    cargo: 'Auxiliar administrativo',
    dataInicio: '2026-12-15',
  }).expect(201);
  return { token: corpo(r).token as string, pessoaId };
}

// Linha crua no banco (dono do schema): so para checar que o valor esta cifrado.
const linhaDaFolha = (pessoaId: string) =>
  comoOwner((tx) => tx.folhaCandidato.findFirst({ where: { pessoaId } }), A);

beforeAll(async () => {
  A = await criarEscritorio(`FC-${sufixo}`);
  B = await criarEscritorio(`FC-B-${sufixo}`);
  admAdm = await criarUsuario(A, {
    nome: 'Adm',
    email: emailAdm,
    papel: 'ADMIN',
  });
  await criarUsuario(A, { nome: 'Ana', email: emailAna });
  await tenant.run(
    A,
    (tx) =>
      modulos.ligar(tx, { escritorioId: A, usuarioId: admAdm.id }, 'PESSOAS'),
    { usuarioId: admAdm.id },
  );
  await tenant.run(
    A,
    (tx) =>
      modulos.ligar(tx, { escritorioId: A, usuarioId: admAdm.id }, 'ADMISSAO'),
    { usuarioId: admAdm.id },
  );
  app = await criarApp();
  sAdm = await sessaoDe(emailAdm);
  sAna = await sessaoDe(emailAna);
  empresaId = corpo(
    await escrever(sAdm, 'post', '/empresas', {
      nome: 'Empresa Folha',
      cnpj: CNPJ,
    }).expect(201),
  ).id as string;
});

afterAll(async () => {
  await app.close();
  await apagarEscritorios([A, B]);
  await prisma.$disconnect();
});

describe('perfil e folha com o modulo FOLHA', () => {
  it('FOLHA desligada: GET sem chave folha e PUT recusado sem gravar', async () => {
    const adm = await novaAdmissao();
    const r = await publico('get', '/publico/admissao', adm.token).expect(200);
    expect(corpo(r).perfil).toBe('PESSOA');
    expect('folha' in corpo(r)).toBe(false);
    const recusado = await folhaPublica(adm.token).expect(400);
    expect(corpo(recusado).message).toBe('folha indisponivel');
    expect(await linhaDaFolha(adm.pessoaId)).toBeNull();
  });

  it('FOLHA ligada: GET traz perfil PESSOA_FOLHA com folha vazia', async () => {
    await alternarModulo('FOLHA', true);
    const adm = await novaAdmissao();
    const r = await publico('get', '/publico/admissao', adm.token).expect(200);
    expect(corpo(r).perfil).toBe('PESSOA_FOLHA');
    expect(corpo(r).folha).toEqual({
      pis: null,
      banco: null,
      dependentes: null,
      escolaridade: null,
    });
  });

  it('PUT grava, devolve o mesmo DTO e o banco guarda so cifra', async () => {
    const adm = await novaAdmissao();
    const r = await folhaPublica(adm.token).expect(200);
    expect(corpo(r).perfil).toBe('PESSOA_FOLHA');
    expect(corpo(r).folha).toEqual({
      ...FOLHA_ENVIADA,
      pis: PIS,
      dependentes: [{ ...FOLHA_ENVIADA.dependentes[0], cpf: '52998224725' }],
      banco: { ...FOLHA_ENVIADA.banco, agencia: '1234', conta: '123456' },
    });
    const crua = await linhaDaFolha(adm.pessoaId);
    expect(crua?.pisCifrado).toBeTruthy();
    expect(crua?.pisCifrado).not.toContain(PIS);
    expect(crua?.bancoCifrado).not.toContain('CORRENTE');
    expect(crua?.dependentesCifrado).not.toContain('Ana Souza');
    expect(crua?.escolaridade).toBe('MEDIO_COMPLETO');
    const lido = await publico('get', '/publico/admissao', adm.token).expect(
      200,
    );
    expect(corpo(lido).folha).toEqual(corpo(r).folha);
  });

  it('null limpa so o campo enviado', async () => {
    const adm = await novaAdmissao();
    await folhaPublica(adm.token).expect(200);
    const r = await folhaPublica(adm.token, { pis: null }).expect(200);
    expect(corpo(r).folha).toMatchObject({
      pis: null,
      escolaridade: 'MEDIO_COMPLETO',
    });
  });

  it('campo a mais, PIS invalido e escolaridade fora da lista: 400 sem eco', async () => {
    const adm = await novaAdmissao();
    await folhaPublica(adm.token, { foo: 1 }).expect(400);
    const pis = await folhaPublica(adm.token, { pis: '12345678901' }).expect(
      400,
    );
    expect(corpo(pis).message).toBe('pis invalido');
    expect(JSON.stringify(pis.body)).not.toContain('12345678901');
    await folhaPublica(adm.token, { escolaridade: 'DOUTOR' }).expect(400);
    expect(await linhaDaFolha(adm.pessoaId)).toBeNull();
  });

  it('token invalido: mesma resposta de link invalido', async () => {
    const r = await folhaPublica('a'.repeat(43)).expect(404);
    expect(r.body).toEqual(ERRO_LINK);
  });

  it('o PUT de dados do candidato continua funcionando', async () => {
    const adm = await novaAdmissao();
    await publico('put', '/publico/admissao/dados', adm.token)
      .send(DADOS)
      .expect(200);
  });

  it('RLS: outro escritorio nao enxerga a folha', async () => {
    const adm = await novaAdmissao();
    await folhaPublica(adm.token).expect(200);
    const visto = await tenant.run(B, (tx) =>
      tx.folhaCandidato.findMany({ where: { pessoaId: adm.pessoaId } }),
    );
    expect(visto).toEqual([]);
  });
});

// CPF valido com DV calculado; i de 0 a 99 gera CPFs distintos.
function cpfValido(i: number): string {
  const base = [2, 0, 0, 0, 0, 0, 0, Math.floor(i / 10), i % 10];
  const dv1 = dvCpf(base, [10, 9, 8, 7, 6, 5, 4, 3, 2]);
  const dv2 = dvCpf([...base, dv1], [11, 10, 9, 8, 7, 6, 5, 4, 3, 2]);
  return [...base, dv1, dv2].join('');
}

function dvCpf(digitos: number[], pesos: number[]): number {
  const soma = digitos.reduce((t, d, i) => t + d * pesos[i], 0);
  const resto = soma % 11;
  return resto < 2 ? 0 : 11 - resto;
}

describe('folha: robustez, atomicidade e isolamento', () => {
  beforeAll(async () => {
    await alternarModulo('FOLHA', true);
  });

  it('coluna corrompida nao derruba GET nem PUT: pis null, resto ok', async () => {
    const adm = await novaAdmissao();
    await folhaPublica(adm.token).expect(200);
    await comoOwner(
      (tx) =>
        tx.folhaCandidato.updateMany({
          where: { pessoaId: adm.pessoaId },
          data: { pisCifrado: 'lixo-cifrado' },
        }),
      A,
    );
    const r = await publico('get', '/publico/admissao', adm.token).expect(200);
    expect(corpo(r).folha).toMatchObject({
      pis: null,
      escolaridade: 'MEDIO_COMPLETO',
    });
    expect(corpo(r).folha).toMatchObject({
      banco: {
        banco: '341',
        agencia: '1234',
        conta: '123456',
        tipo: 'CORRENTE',
      },
    });
    expect(JSON.stringify(r.body)).not.toContain('lixo-cifrado');
    const put = await folhaPublica(adm.token, {
      escolaridade: 'MESTRADO',
    }).expect(200);
    expect(corpo(put).folha).toMatchObject({
      pis: null,
      escolaridade: 'MESTRADO',
    });
  });

  it('cifra copiada de outra pessoa nao decifra: campo vira null, sem valor em claro', async () => {
    const origem = await novaAdmissao();
    await folhaPublica(origem.token).expect(200);
    const destino = await novaAdmissao();
    await folhaPublica(destino.token, {
      escolaridade: 'SUPERIOR_COMPLETO',
    }).expect(200);
    const linhaOrigem = await linhaDaFolha(origem.pessoaId);
    await comoOwner(
      (tx) =>
        tx.folhaCandidato.updateMany({
          where: { pessoaId: destino.pessoaId },
          data: {
            pisCifrado: linhaOrigem?.pisCifrado,
            bancoCifrado: linhaOrigem?.bancoCifrado,
          },
        }),
      A,
    );
    const r = await publico('get', '/publico/admissao', destino.token).expect(
      200,
    );
    expect(corpo(r).folha).toMatchObject({
      pis: null,
      banco: null,
      escolaridade: 'SUPERIOR_COMPLETO',
    });
    expect(JSON.stringify(r.body)).not.toContain(PIS);
    expect(JSON.stringify(r.body)).not.toContain('CORRENTE');
  });

  it('linha ausente: PUT invalido nao grava nada (atomico)', async () => {
    const adm = await novaAdmissao();
    await folhaPublica(adm.token, {
      pis: '123.45678.90-0',
      escolaridade: 'DOUTOR',
    }).expect(400);
    expect(await linhaDaFolha(adm.pessoaId)).toBeNull();
  });

  it('linha existente: PUT invalido nao altera o que ja estava', async () => {
    const adm = await novaAdmissao();
    await folhaPublica(adm.token).expect(200);
    await folhaPublica(adm.token, {
      escolaridade: 'DOUTOR',
      pis: '12345678901',
    }).expect(400);
    const r = await publico('get', '/publico/admissao', adm.token).expect(200);
    expect(corpo(r).folha).toMatchObject({
      pis: PIS,
      escolaridade: 'MEDIO_COMPLETO',
    });
  });

  it('campo extra em banco ou em dependentes = 400', async () => {
    const adm = await novaAdmissao();
    await folhaPublica(adm.token, {
      banco: { ...FOLHA_ENVIADA.banco, extra: 1 },
    }).expect(400);
    await folhaPublica(adm.token, {
      dependentes: [{ ...FOLHA_ENVIADA.dependentes[0], extra: 1 }],
    }).expect(400);
    expect(await linhaDaFolha(adm.pessoaId)).toBeNull();
  });

  it('11 dependentes via HTTP = 400', async () => {
    const adm = await novaAdmissao();
    const onze = Array.from({ length: 11 }, (_, i) => ({
      nome: `Dep ${i}`,
      cpf: cpfValido(i),
      nascimento: '2015-03-10',
      parentesco: 'FILHO',
    }));
    const r = await folhaPublica(adm.token, { dependentes: onze }).expect(400);
    expect(JSON.stringify(r.body)).toContain('dependentes invalidos');
    expect(await linhaDaFolha(adm.pessoaId)).toBeNull();
  });

  it('RLS cruzado: INSERT com escritorio de outro tenant falha', async () => {
    const pB = await comoOwner(
      (tx) => tx.pessoa.create({ data: { escritorioId: B, nome: 'Outro' } }),
      B,
    );
    await expect(
      tenant.run(A, (tx) =>
        tx.folhaCandidato.create({
          data: { escritorioId: B, pessoaId: pB.id },
        }),
      ),
    ).rejects.toThrow();
  });

  it('RLS cruzado: UPDATE de linha alheia ou para outro escritorio falha', async () => {
    const pB = await comoOwner(
      (tx) => tx.pessoa.create({ data: { escritorioId: B, nome: 'Outro' } }),
      B,
    );
    const folhaB = await comoOwner(
      (tx) =>
        tx.folhaCandidato.create({
          data: {
            escritorioId: B,
            pessoaId: pB.id,
            escolaridade: 'MEDIO_COMPLETO',
          },
        }),
      B,
    );
    await expect(
      tenant.run(A, (tx) =>
        tx.folhaCandidato.update({
          where: { id: folhaB.id },
          data: { escolaridade: 'DOUTORADO' },
        }),
      ),
    ).rejects.toThrow();
    const adm = await novaAdmissao();
    await folhaPublica(adm.token).expect(200);
    const linhaA = await linhaDaFolha(adm.pessoaId);
    await expect(
      tenant.run(A, (tx) =>
        tx.folhaCandidato.update({
          where: { id: linhaA?.id ?? '' },
          data: { escritorioId: B },
        }),
      ),
    ).rejects.toThrow();
    const depois = await comoOwner(
      (tx) => tx.folhaCandidato.findUnique({ where: { id: folhaB.id } }),
      B,
    );
    expect(depois?.escolaridade).toBe('MEDIO_COMPLETO');
  });
});
