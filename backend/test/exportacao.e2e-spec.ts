import { randomUUID } from 'node:crypto';
import request from 'supertest';
import {
  type Adm,
  type Corpo,
  type Cenario,
  BOM,
  CABECALHO_CSV,
  completar,
  criarAdmissao,
  csvDe,
  DADOS_BASE,
  detalheDe,
  encerrarCenario,
  escrever,
  exportacoesAuditadas,
  exportar,
  formatado,
  ler,
  mensagemDe,
  ownerAdmissao,
  prepararCenario,
  publico,
  corpo,
} from './exportacao-fixtures';
import { ORIGEM_TESTE } from './auth-fixtures';

// Exportacao CSV por HTTP, com banco real. Roda em paralelo: NAO mexe em grants (esses ficam nos seriais).
const sufixo = randomUUID().slice(0, 8);
let c: Cenario;
let principal: Adm;
let primeira: request.Response;
let baixarDeNovo: request.Response;
let porAdmin: request.Response;
let exportadoEmAntes: Date | null;
let auditoriasAntes: { usuarioId: string }[];
let auditoriasDepois: { usuarioId: string }[];
const vistas: string[] = [];

function registrar(r: { body: unknown }): void {
  vistas.push(typeof r.body === 'string' ? r.body : JSON.stringify(r.body));
}

beforeAll(async () => {
  c = await prepararCenario(sufixo);
  principal = await criarAdmissao(c, 'Candidato Principal', 1);
  // Novo link revoga o anterior: o candidato passa a usar o token devolvido aqui.
  const novoLink = await escrever(
    c,
    'anaA',
    `/admissoes/${principal.id}/link`,
  ).expect(201);
  principal.token = corpo(novoLink).token as string;
  await completar(c, principal);
  auditoriasAntes = await exportacoesAuditadas(c, principal.id);
  primeira = await exportar(c, 'anaA', principal.id).expect(200);
  exportadoEmAntes =
    (await ownerAdmissao(c, principal.id))?.exportadoEm ?? null;
  baixarDeNovo = await exportar(c, 'anaA', principal.id).expect(200);
  porAdmin = await exportar(c, 'adminA', principal.id).expect(200);
  auditoriasDepois = await exportacoesAuditadas(c, principal.id);
});

afterAll(async () => {
  await encerrarCenario(c);
});

const contarPor = (lista: { usuarioId: string }[], usuarioId: string) =>
  lista.filter((a) => a.usuarioId === usuarioId).length;

describe('primeira exportacao de admissao COMPLETA', () => {
  it('devolve CSV com BOM, cabecalho fixo e a linha do candidato', () => {
    const csv = csvDe(primeira);
    expect(csv.startsWith(BOM + CABECALHO_CSV + '\r\n')).toBe(true);
    expect(csv).toContain(
      `Empresa Fluxo,Candidato Principal,${principal.cpf},12.345.678-9,1990-05-17,"Rua Exemplo, 100, Centro",11999990000,Auxiliar administrativo,2026-12-15`,
    );
  });

  it('cabecalhos reais: text/csv, anexo com nome, no-store e nosniff', () => {
    expect(primeira.headers['content-type']).toBe('text/csv; charset=utf-8');
    expect(primeira.headers['content-disposition']).toBe(
      `attachment; filename="admissao-${principal.id}.csv"`,
    );
    expect(primeira.headers['cache-control']).toBe('no-store');
    expect(primeira.headers['x-content-type-options']).toBe('nosniff');
  });

  it('muda o estado para EXPORTADA com data e usuario do token', async () => {
    const linha = await ownerAdmissao(c, principal.id);
    expect(linha?.status).toBe('EXPORTADA');
    expect(linha?.exportadoEm).toBeInstanceOf(Date);
    expect(linha?.exportadoPorId).toBe(c.usuarios.anaA.id);
  });

  it('audita um EXPOROU por download bem-sucedido, com o usuario do token (delta)', () => {
    const novos = auditoriasDepois.length - auditoriasAntes.length;
    expect(novos).toBe(3);
    expect(
      contarPor(auditoriasDepois, c.usuarios.anaA.id) -
        contarPor(auditoriasAntes, c.usuarios.anaA.id),
    ).toBe(2);
  });
});

describe('baixar de novo e ADMIN', () => {
  it('segundo download: 200, mesmo CSV, mesmo estado e exportadoEm intacto', async () => {
    expect(csvDe(baixarDeNovo)).toBe(csvDe(primeira));
    const linha = await ownerAdmissao(c, principal.id);
    expect(linha?.status).toBe('EXPORTADA');
    expect(linha?.exportadoEm?.getTime()).toBe(exportadoEmAntes?.getTime());
    expect(linha?.exportadoPorId).toBe(c.usuarios.anaA.id);
  });

  it('ADMIN tambem exporta (200) e o EXPOROU sai com o proprio id (delta)', () => {
    expect(csvDe(porAdmin)).toBe(csvDe(primeira));
    expect(
      contarPor(auditoriasDepois, c.usuarios.adminA.id) -
        contarPor(auditoriasAntes, c.usuarios.adminA.id),
    ).toBe(1);
  });
});

describe('estado EXPORTADA depois da exportacao', () => {
  it('detalhe mostra EXPORTADA, exportadoEm do banco e linksGerados 2', async () => {
    const detalhe = await detalheDe(c, 'adminA', principal.id);
    const linha = await ownerAdmissao(c, principal.id);
    expect(detalhe.status).toBe('EXPORTADA');
    expect(detalhe.exportadoEm).toBe(linha?.exportadoEm?.toISOString());
    expect(detalhe.linksGerados).toBe(2);
    expect(detalhe).not.toHaveProperty('exportadoPorId');
  });

  it('listagem com status=EXPORTADA traz a admissao e so admissoes exportadas', async () => {
    const res = await ler(c, 'adminA', '/admissoes?status=EXPORTADA').expect(
      200,
    );
    registrar(res);
    const itens = corpo(res).itens as Corpo[];
    expect(itens.map((i) => i.id)).toContain(principal.id);
    expect(itens.every((i) => i.status === 'EXPORTADA')).toBe(true);
  });

  it('aprovar, marcar ilegivel e cancelar devolvem 409 admissao fechada', async () => {
    const rg = (await detalheDe(c, 'anaA', principal.id)).documentos as {
      id: string;
      tipo: string;
    }[];
    const docId = rg.find((d) => d.tipo === 'RG_CNH')?.id as string;
    const aprovar = await escrever(
      c,
      'anaA',
      `/admissoes/${principal.id}/documentos/${docId}/aprovar`,
    ).expect(409);
    const ilegivel = await escrever(
      c,
      'anaA',
      `/admissoes/${principal.id}/documentos/${docId}/ilegivel`,
    ).expect(409);
    const cancelar = await escrever(
      c,
      'anaA',
      `/admissoes/${principal.id}/cancelar`,
    ).expect(409);
    for (const r of [aprovar, ilegivel, cancelar]) {
      expect(mensagemDe(r)).toBe('admissao fechada');
    }
    expect((await ownerAdmissao(c, principal.id))?.status).toBe('EXPORTADA');
  });

  it('gerar novo link em EXPORTADA: 409 admissao fechada', async () => {
    const res = await escrever(
      c,
      'anaA',
      `/admissoes/${principal.id}/link`,
    ).expect(409);
    expect(mensagemDe(res)).toBe('admissao fechada');
  });

  it('link do candidato: aberta=false e escrita de dados devolve 409', async () => {
    const leitura = await publico(
      c,
      'get',
      '/publico/admissao',
      principal.token,
    ).expect(200);
    registrar(leitura);
    expect(corpo(leitura).aberta).toBe(false);
    const escrita = await publico(
      c,
      'put',
      '/publico/admissao/dados',
      principal.token,
    )
      .send({
        ...DADOS_BASE,
        cpf: formatado(principal.cpf),
        endereco: principal.endereco,
      })
      .expect(409);
    expect(mensagemDe(escrita)).toBe('admissao fechada');
  });
});

describe('concorrencia: duas exportacoes simultaneas da mesma COMPLETA', () => {
  let concorrente: Adm;
  let respostas: request.Response[];

  beforeAll(async () => {
    concorrente = await criarAdmissao(c, 'Candidato Concorrente', 2);
    await completar(c, concorrente);
    respostas = await Promise.all([
      exportar(c, 'anaA', concorrente.id),
      exportar(c, 'adminA', concorrente.id),
    ]);
  });

  it('as duas respondem 200 com o mesmo CSV', () => {
    expect(respostas.map((r) => r.status)).toEqual([200, 200]);
    expect(csvDe(respostas[0])).toBe(csvDe(respostas[1]));
  });

  it('estado EXPORTADA e dois registros EXPOROU (a trava e provada no serial exportacao-trava)', async () => {
    expect((await ownerAdmissao(c, concorrente.id))?.status).toBe('EXPORTADA');
    expect(await exportacoesAuditadas(c, concorrente.id)).toHaveLength(2);
  });
});

describe('celulas com aspas, virgula e prefixo de formula', () => {
  let aspas: Adm;
  let prefixo: Adm;

  beforeAll(async () => {
    aspas = await criarAdmissao(c, 'Candidato Aspas', 7, 'Rua "Sul", 10');
    await completar(c, aspas);
    prefixo = await criarAdmissao(c, '+Candidato Prefixo', 8, '@Sede, "Norte"');
    await completar(c, prefixo);
  });

  it('endereco com aspas e virgula sai entre aspas, com aspas duplicadas', async () => {
    const res = await exportar(c, 'anaA', aspas.id).expect(200);
    expect(csvDe(res)).toContain(
      `Empresa Fluxo,Candidato Aspas,${aspas.cpf},12.345.678-9,1990-05-17,"Rua ""Sul"", 10",11999990000,Auxiliar administrativo,2026-12-15`,
    );
  });

  it('nome com + e endereco com @ e aspas: apostrofo na frente, escape RFC 4180 depois', async () => {
    const res = await exportar(c, 'anaA', prefixo.id).expect(200);
    expect(csvDe(res)).toContain(
      `Empresa Fluxo,'+Candidato Prefixo,${prefixo.cpf},12.345.678-9,1990-05-17,"'@Sede, ""Norte""",11999990000,Auxiliar administrativo,2026-12-15`,
    );
  });

  it('celula com = sai com apostrofo', async () => {
    const formula = await criarAdmissao(
      c,
      'Candidato Formula',
      6,
      '=1+1, Centro',
    );
    await completar(c, formula);
    const res = await exportar(c, 'anaA', formula.id).expect(200);
    expect(csvDe(res)).toContain(`"'=1+1, Centro"`);
  });
});

describe('limite de 30 exportacoes por hora, por usuario', () => {
  it('31a exportacao do mesmo usuario: 429 com Retry-After e mensagem fixa', async () => {
    for (let i = 0; i < 30; i++) {
      await exportar(c, 'anaLimite', principal.id).expect(200);
    }
    const res = await exportar(c, 'anaLimite', principal.id).expect(429);
    expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
    expect(mensagemDe(res)).toBe('Muitas tentativas. Tente mais tarde.');
  });

  it('outro usuario do mesmo escritorio continua exportando depois do estouro', async () => {
    const res = await exportar(c, 'adminA', principal.id).expect(200);
    expect(csvDe(res)).toBe(csvDe(primeira));
  });
});

describe('erros de entrada e de acesso', () => {
  let pendente: Adm;
  let cancelada: Adm;

  beforeAll(async () => {
    pendente = await criarAdmissao(c, 'Candidato Pendente', 4);
    cancelada = await criarAdmissao(c, 'Candidato Cancelado', 5);
    await escrever(c, 'anaA', `/admissoes/${cancelada.id}/cancelar`).expect(
      200,
    );
  });

  it('id que nao e UUID: 400', async () => {
    const res = await escrever(
      c,
      'anaA',
      '/admissoes/nao-e-uuid/exportar',
    ).expect(400);
    expect(mensagemDe(res)).toBe('Validation failed (uuid is expected)');
  });

  it('sem sessao: 401', async () => {
    await request(c.app.getHttpServer())
      .post(`/admissoes/${principal.id}/exportar`)
      .set('Origin', ORIGEM_TESTE)
      .expect(401);
  });

  it('escritorio sem modulo: 403 "Modulo nao contratado"', async () => {
    const res = await escrever(
      c,
      'semModulos',
      `/admissoes/${principal.id}/exportar`,
    ).expect(403);
    expect(mensagemDe(res)).toBe('Modulo nao contratado');
  });

  it('admissao de outro escritorio: 404 nao encontrado', async () => {
    const res = await exportar(c, 'adminB', principal.id).expect(404);
    expect(mensagemDe(res)).toBe('nao encontrado');
  });

  it('admissao em aberto: 409 admissao nao esta completa', async () => {
    const res = await exportar(c, 'anaA', pendente.id).expect(409);
    expect(mensagemDe(res)).toBe('admissao nao esta completa');
    expect((await ownerAdmissao(c, pendente.id))?.status).toBe(
      'AGUARDANDO_CANDIDATO',
    );
  });

  it('admissao CANCELADA: 409 admissao nao esta completa', async () => {
    const res = await exportar(c, 'anaA', cancelada.id).expect(409);
    expect(mensagemDe(res)).toBe('admissao nao esta completa');
  });
});

describe('vazamento nas respostas', () => {
  it('nenhuma resposta traz hashToken, valor v1. nem o token cru', () => {
    vistas.push(csvDe(primeira), csvDe(baixarDeNovo));
    const juntas = vistas.join('\n');
    expect(juntas).not.toMatch(/hashToken|v1\./);
    expect(juntas).not.toContain(principal.token);
  });
});
