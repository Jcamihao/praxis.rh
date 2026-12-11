import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { ModulosService } from '../src/modulos/modulos.service';
import { hojeEmSaoPaulo, somarDias } from '../src/comum/datas';
import { proximoDiaUtil } from '../src/dp/regras/dia-util';
import { addMeses } from '../src/dp/regras/validade';
import { apagarEscritorios } from './acesso-owner';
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

// Fontes do DP no motor 18 (plano fase 1, task 4): atestados somando mais de 15 dias em
// janela de 60 viram ATESTADO_SOMA; prazo de afastamento a <=15 dias (ou vencido) vira
// AFASTAMENTO_PRAZO. O escritorio nao liga FERIAS nem FOLHA: as ausencias entram direto no
// banco e os afastamentos pelas rotas do DP — a fase 1 nao depende de mais nada alem de
// PESSOAS+DP (a prova completa "DP sem FOLHA" roda em dp-sem-dinheiro e nas suites folha-*).
type Sessao = { cookie: string; csrf: string };
type Pendencia = {
  id: string;
  origem: string;
  titulo: string;
  venceEm: string;
  estado: string;
  vinculoId: string | null;
};
type Lista = { itens: Pendencia[]; total: number; ilegiveis: number };

const modulos = new ModulosService(new AuditoriaService());
let app: NestExpressApplication;
let escritorioA: string;
let escritorios: string[];
let adminA: Sessao;
let adminB: Sessao;
let usuarioA: string;
let empresaPd: string;
let vinculoSoma1: string;
let vinculoSoma2: string;
let vinculoPrazo: string;
let vinculoQuinze: string;

async function entrar(email: string): Promise<Sessao> {
  const res = await login(app, email).expect(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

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

async function sugeridas(sessao: Sessao): Promise<Pendencia[]> {
  const res = await enviar('get', '/lembretes/sugeridos', sessao).expect(200);
  return (res.body as Lista).itens;
}

function comOrigem(itens: Pendencia[], origem: string): Pendencia[] {
  return itens.filter((i) => i.origem === origem);
}

async function ausencia(
  vinculoId: string,
  inicio: string,
  fim: string,
): Promise<void> {
  await tenant.run(
    escritorioA,
    (tx) =>
      tx.ausencia.create({
        data: {
          escritorioId: escritorioA,
          vinculoId,
          tipo: 'ATESTADO',
          inicio: new Date(`${inicio}T00:00:00Z`),
          fim: new Date(`${fim}T00:00:00Z`),
          situacao: 'REGISTRADA',
          origem: 'DIRETA',
          criadoPorId: usuarioA,
        },
      }),
    { usuarioId: usuarioA },
  );
}

beforeAll(async () => {
  const emailA = `dp-pd-a-${randomUUID()}@teste.com`;
  const emailB = `dp-pd-b-${randomUUID()}@teste.com`;
  const a = await criarEscritorio('DP-PD A');
  const b = await criarEscritorio('DP-PD B');
  escritorios = [a, b];
  escritorioA = a;
  usuarioA = (
    await criarUsuario(a, { nome: 'Adm A', email: emailA, papel: 'ADMIN' })
  ).id;
  const usuarioB = (
    await criarUsuario(b, { nome: 'Adm B', email: emailB, papel: 'ADMIN' })
  ).id;
  await tenant.run(
    a,
    async (tx) => {
      const ator = { escritorioId: a, usuarioId: usuarioA };
      await modulos.ligar(tx, ator, 'PESSOAS');
      await modulos.ligar(tx, ator, 'DP');
      const empresa = await tx.empresaCliente.create({
        data: {
          escritorioId: a,
          nome: 'Empresa DP-PD',
          cnpj: '11222333000251',
        },
      });
      empresaPd = empresa.id;
      for (const chave of ['soma1', 'soma2', 'prazo', 'quinze'] as const) {
        const pessoa = await tx.pessoa.create({
          data: { escritorioId: a, nome: `Trabalhador ${chave}` },
        });
        const vinculo = await tx.vinculo.create({
          data: {
            escritorioId: a,
            empresaClienteId: empresa.id,
            pessoaId: pessoa.id,
            cargo: 'Operador',
            dataAdmissao: new Date('2024-02-01T00:00:00Z'),
            criadoPorId: usuarioA,
          },
        });
        if (chave === 'soma1') vinculoSoma1 = vinculo.id;
        else if (chave === 'soma2') vinculoSoma2 = vinculo.id;
        else if (chave === 'prazo') vinculoPrazo = vinculo.id;
        else vinculoQuinze = vinculo.id;
      }
    },
    { usuarioId: usuarioA },
  );
  await tenant.run(
    b,
    async (tx) => {
      const ator = { escritorioId: b, usuarioId: usuarioB };
      await modulos.ligar(tx, ator, 'PESSOAS');
      await modulos.ligar(tx, ator, 'DP');
    },
    { usuarioId: usuarioB },
  );
  app = await criarApp();
  adminA = await entrar(emailA);
  adminB = await entrar(emailB);
});

afterAll(async () => {
  await app?.close();
  await apagarEscritorios(escritorios);
  await prisma.$disconnect();
});

describe('atestados somados viram pendencia no motor 18', () => {
  it('tres atestados somando 20 dias num vinculo sugerem ATESTADO_SOMA', async () => {
    await ausencia(vinculoSoma1, '2026-02-02', '2026-02-06');
    await ausencia(vinculoSoma1, '2026-02-10', '2026-02-18');
    await ausencia(vinculoSoma1, '2026-02-20', '2026-02-25');
    const itens = await sugeridas(adminA);
    const minhas = comOrigem(itens, 'ATESTADO_SOMA').filter(
      (i) => i.vinculoId === vinculoSoma1,
    );
    expect(minhas).toHaveLength(1);
    expect(minhas[0].estado).toBe('SUGERIDA');
    expect(minhas[0].titulo).toBe(
      'Atestados somam 20 dias: registre o afastamento',
    );
    expect(minhas[0].venceEm).toBe('2026-02-17');
    // o titulo circula cifrado no banco (mesmo desenho das pendencias 18).
    const bruto = await tenant.run(
      escritorioA,
      (tx) =>
        tx.$queryRaw<{ titulo: string; estado: string }[]>`
        SELECT titulo, estado FROM "PendenciaRegra"
        WHERE "escritorioId" = ${escritorioA} AND origem = 'ATESTADO_SOMA'`,
    );
    expect(bruto).toHaveLength(1);
    expect(bruto[0].titulo).not.toContain('Atestados somam');
  });

  it('aceitar vira ACEITA com lembrete e sai de sugeridas', async () => {
    const itens = await sugeridas(adminA);
    const alvo = comOrigem(itens, 'ATESTADO_SOMA').find(
      (i) => i.vinculoId === vinculoSoma1,
    );
    expect(alvo).toBeDefined();
    await enviar(
      'post',
      `/lembretes/sugeridos/${alvo?.id}/aceitar`,
      adminA,
    ).expect(200);
    const depois = await sugeridas(adminA);
    expect(
      comOrigem(depois, 'ATESTADO_SOMA').some(
        (i) => i.vinculoId === vinculoSoma1,
      ),
    ).toBe(false);
    const linha = await tenant.run(escritorioA, (tx) =>
      tx.pendenciaRegra.findFirst({
        where: { escritorioId: escritorioA, origem: 'ATESTADO_SOMA' },
      }),
    );
    expect(linha?.estado).toBe('ACEITA');
    expect(linha?.lembreteId).toBeTruthy();
  });

  it('registrar o afastamento resolve a pendencia SUGERIDA na proxima listagem', async () => {
    await ausencia(vinculoSoma2, '2026-03-02', '2026-03-08');
    await ausencia(vinculoSoma2, '2026-03-12', '2026-03-21');
    await ausencia(vinculoSoma2, '2026-03-25', '2026-03-31');
    const antes = await sugeridas(adminA);
    expect(
      comOrigem(antes, 'ATESTADO_SOMA').some(
        (i) => i.vinculoId === vinculoSoma2,
      ),
    ).toBe(true);
    await enviar('post', '/dp/afastamentos', adminA, {
      vinculoId: vinculoSoma2,
      especie: 'AUXILIO_DOENCA',
      inicio: '2026-03-02',
      fim: '2026-03-31',
    }).expect(201);
    const depois = await sugeridas(adminA);
    expect(
      comOrigem(depois, 'ATESTADO_SOMA').some(
        (i) => i.vinculoId === vinculoSoma2,
      ),
    ).toBe(false);
    const resolvidas = await enviar(
      'get',
      '/lembretes/sugeridos?estado=RESOLVIDA',
      adminA,
    ).expect(200);
    expect(
      (resolvidas.body as Lista).itens.some(
        (i) => i.origem === 'ATESTADO_SOMA' && i.vinculoId === vinculoSoma2,
      ),
    ).toBe(true);
  });

  it('soma exata de 15 dias nao sugere nada', async () => {
    await ausencia(vinculoQuinze, '2026-06-01', '2026-06-05');
    await ausencia(vinculoQuinze, '2026-06-10', '2026-06-19');
    const itens = await sugeridas(adminA);
    expect(
      comOrigem(itens, 'ATESTADO_SOMA').some(
        (i) => i.vinculoId === vinculoQuinze,
      ),
    ).toBe(false);
  });
});

describe('prazo do afastamento vira pendencia', () => {
  it('afastamento com prazo vencendo em <=15 dias sugere AFASTAMENTO_PRAZO', async () => {
    const hoje = hojeEmSaoPaulo(new Date());
    const inicio = somarDias(hoje, -20);
    await enviar('post', '/dp/afastamentos', adminA, {
      vinculoId: vinculoPrazo,
      especie: 'AUXILIO_DOENCA',
      inicio,
    }).expect(201);
    const itens = await sugeridas(adminA);
    const minhas = comOrigem(itens, 'AFASTAMENTO_PRAZO').filter(
      (i) => i.vinculoId === vinculoPrazo,
    );
    expect(minhas).toHaveLength(1);
    expect(minhas[0].titulo).toContain('Prazo do afastamento');
    expect(minhas[0].venceEm).toBe(somarDias(inicio, 15));
  });

  it('outro escritorio com DP ligado nao ve nada dos candidatos alheios', async () => {
    const itens = await sugeridas(adminB);
    expect(comOrigem(itens, 'AFASTAMENTO_PRAZO')).toHaveLength(0);
    expect(comOrigem(itens, 'ATESTADO_SOMA')).toHaveLength(0);
    expect(comOrigem(itens, 'CHECKLIST_PASSO_VENCIDO')).toHaveLength(0);
  });
});

describe('passo de checklist vencido vira pendencia', () => {
  // Admissao completada ha 3 dias: alvo T+0 e T+2 ficaram para tras, T+3 (hoje) e T+5 nao. A
  // instancia do checklist nasce do GET de trabalho (task 6); a fonte so enxerga o que ja
  // foi instanciado — listar lembretes nunca escreve no DP.
  let admissao: string;
  let checklistId: string;

  beforeAll(async () => {
    const hoje = hojeEmSaoPaulo(new Date());
    const completaEm = somarDias(hoje, -3);
    admissao = randomUUID();
    await tenant.run(
      escritorioA,
      async (tx) => {
        const pessoa = await tx.pessoa.create({
          data: { escritorioId: escritorioA, nome: 'Novo admitido DP-PD' },
        });
        await tx.admissao.create({
          data: {
            id: admissao,
            escritorioId: escritorioA,
            empresaClienteId: empresaPd,
            pessoaId: pessoa.id,
            cargo: 'Operador',
            dataInicio: new Date('2026-12-01T00:00:00Z'),
            status: 'COMPLETA',
            completaEm: new Date(`${completaEm}T12:00:00Z`),
            criadoPorId: usuarioA,
          },
        });
      },
      { usuarioId: usuarioA },
    );
  });

  it('instanciado o checklist, os tres passos fora do prazo sugerem cada um sua pendencia', async () => {
    const lista = await enviar(
      'get',
      '/dp/checklists?evento=ADMISSAO',
      adminA,
    ).expect(200);
    const item = (
      lista.body as { itens: { id: string; eventoId: string }[] }
    ).itens.find((i) => i.eventoId === admissao);
    expect(item).toBeDefined();
    checklistId = item!.id;
    const hoje = hojeEmSaoPaulo(new Date());
    const itens = await sugeridas(adminA);
    const minhas = comOrigem(itens, 'CHECKLIST_PASSO_VENCIDO');
    expect(minhas).toHaveLength(3);
    const titulos = minhas.map((i) => i.titulo).sort();
    expect(titulos).toEqual(
      [
        expect.stringContaining('ASO admissional'),
        expect.stringContaining('Comunicacao ao gestor'),
        expect.stringContaining('Contrato assinado'),
      ].sort(),
    );
    const aso = minhas.filter((i) => i.titulo.includes('ASO admissional'));
    expect(aso).toHaveLength(1);
    expect(aso[0].venceEm).toBe(somarDias(hoje, -3));
    // os dois ainda dentro do prazo nao sugerem nada
    expect(minhas.some((i) => i.titulo.includes('Beneficios'))).toBe(false);
    expect(
      minhas.some((i) => i.titulo.includes('Cadastro CBO/sindicato')),
    ).toBe(false);
  });

  it('concluir o passo resolve a pendencia dele na proxima listagem', async () => {
    const antes = await sugeridas(adminA);
    const alvo = antes
      .filter((i) => i.origem === 'CHECKLIST_PASSO_VENCIDO')
      .find((i) => i.titulo.includes('ASO admissional'));
    expect(alvo).toBeDefined();
    await enviar(
      'patch',
      `/dp/checklists/${checklistId}/passos/ASO_ADMISSIONAL`,
      adminA,
      { feito: true },
    ).expect(200);
    const depois = await sugeridas(adminA);
    const restam = depois.filter(
      (i) =>
        i.origem === 'CHECKLIST_PASSO_VENCIDO' &&
        i.titulo.includes('ASO admissional'),
    );
    expect(restam).toHaveLength(0);
    // os outros dois vencidos seguem sugeridos: a chave e o id do passo, uma linha nao resolve a outra
    expect(
      depois.filter((i) => i.origem === 'CHECKLIST_PASSO_VENCIDO'),
    ).toHaveLength(2);
    const resolvidas = await enviar(
      'get',
      '/lembretes/sugeridos?estado=RESOLVIDA',
      adminA,
    ).expect(200);
    expect(
      (resolvidas.body as Lista).itens.some(
        (i) =>
          i.origem === 'CHECKLIST_PASSO_VENCIDO' &&
          i.titulo.includes('ASO admissional'),
      ),
    ).toBe(true);
  });
});

// Pendencias de saude ocupacional (plano fase 2, task 10): ASO_VENCENDO com a postergacao
// no titulo, ASO_RETORNO apos encerramento, CAT_PRAZO no proximo dia util e atestado sobre
// ferias. Datas todas relativas a hoje; as chaves antigas viram RESOLVIDA na reconciliacao.
async function criarVinculoExtra(rotulo: string): Promise<string> {
  return tenant.run(
    escritorioA,
    async (tx) => {
      const pessoa = await tx.pessoa.create({
        data: {
          escritorioId: escritorioA,
          nome: `Trabalhador ${rotulo} ${randomUUID().slice(0, 8)}`,
        },
      });
      const vinculo = await tx.vinculo.create({
        data: {
          escritorioId: escritorioA,
          empresaClienteId: empresaPd,
          pessoaId: pessoa.id,
          cargo: 'Operador',
          dataAdmissao: new Date('2024-02-01T00:00:00Z'),
          criadoPorId: usuarioA,
        },
      });
      return vinculo.id;
    },
    { usuarioId: usuarioA },
  );
}

async function feriasDb(
  vinculoId: string,
  inicio: string,
  fim: string,
): Promise<void> {
  await tenant.run(
    escritorioA,
    (tx) =>
      tx.ausencia.create({
        data: {
          escritorioId: escritorioA,
          vinculoId,
          tipo: 'FERIAS',
          inicio: new Date(`${inicio}T00:00:00Z`),
          fim: new Date(`${fim}T00:00:00Z`),
          situacao: 'REGISTRADA',
          origem: 'DIRETA',
          criadoPorId: usuarioA,
        },
      }),
    { usuarioId: usuarioA },
  );
}

function fmt(dia: string): string {
  const [ano, mes, diaDoMes] = dia.split('-');
  return `${diaDoMes}/${mes}/${ano}`;
}

async function resolvidasDe(
  origem: string,
  vinculoId: string,
): Promise<string[]> {
  const res = await enviar(
    'get',
    '/lembretes/sugeridos?estado=RESOLVIDA',
    adminA,
  ).expect(200);
  return (res.body as Lista).itens
    .filter((i) => i.origem === origem && i.vinculoId === vinculoId)
    .map((i) => i.titulo);
}

describe('pendencias de saude ocupacional no motor 18', () => {
  it('ASO a 20 dias do vencimento e postergada de ferias traz a causa; corrigenda troca a chave', async () => {
    const hoje = hojeEmSaoPaulo(new Date());
    const realizadaEm = addMeses(somarDias(hoje, 20), -24);
    const vence = addMeses(realizadaEm, 24);
    const vinculo = await criarVinculoExtra('aso');
    const aso = (
      await enviar('post', '/dp/asos', adminA, {
        vinculoId: vinculo,
        tipo: 'PERIODICO',
        realizadaEm,
        resultado: 'APTO',
        emissor: 'Dra. Marta Fontes',
      }).expect(201)
    ).body as { id: string };
    const linhas = async () =>
      comOrigem(await sugeridas(adminA), 'ASO_VENCENDO').filter(
        (i) => i.vinculoId === vinculo,
      );
    let itens = await linhas();
    expect(itens).toHaveLength(1);
    expect(itens[0].titulo).toBe(`ASO periodico vence em ${fmt(vence)}`);
    expect(itens[0].venceEm).toBe(vence);
    await feriasDb(vinculo, somarDias(hoje, 10), somarDias(hoje, 25));
    itens = await linhas();
    expect(itens).toHaveLength(1);
    const adiado = somarDias(hoje, 26);
    expect(itens[0].titulo).toBe(
      `ASO periodico vence em ${fmt(adiado)} (adiado de ferias)`,
    );
    expect(itens[0].venceEm).toBe(adiado);
    await enviar('post', '/dp/asos', adminA, {
      vinculoId: vinculo,
      tipo: 'PERIODICO',
      realizadaEm: hoje,
      resultado: 'APTO',
      emissor: 'Dr. Paulo Lima',
      corrigindoId: aso.id,
    }).expect(201);
    expect(await linhas()).toHaveLength(0);
    expect((await resolvidasDe('ASO_VENCENDO', vinculo)).sort()).toEqual(
      [
        `ASO periodico vence em ${fmt(vence)}`,
        `ASO periodico vence em ${fmt(adiado)} (adiado de ferias)`,
      ].sort(),
    );
  });

  it('retorno apos PATCH .../fim de afastamento de 30 dias sugere ASO_RETORNO; a ASO de retorno resolve', async () => {
    const hoje = hojeEmSaoPaulo(new Date());
    const fim = somarDias(hoje, -11);
    const vinculo = await criarVinculoExtra('retorno');
    const afastamento = (
      await enviar('post', '/dp/afastamentos', adminA, {
        vinculoId: vinculo,
        especie: 'AUXILIO_DOENCA',
        inicio: somarDias(hoje, -45),
      }).expect(201)
    ).body as { id: string };
    await enviar('patch', `/dp/afastamentos/${afastamento.id}/fim`, adminA, {
      fim,
    }).expect(200);
    const retornoEm = somarDias(fim, 1);
    const linhas = async () =>
      comOrigem(await sugeridas(adminA), 'ASO_RETORNO').filter(
        (i) => i.vinculoId === vinculo,
      );
    const itens = await linhas();
    expect(itens).toHaveLength(1);
    expect(itens[0].titulo).toBe(
      `Retorno de afastamento: agende ASO de retorno ate ${fmt(retornoEm)}`,
    );
    expect(itens[0].venceEm).toBe(retornoEm);
    await enviar('post', '/dp/asos', adminA, {
      vinculoId: vinculo,
      tipo: 'RETORNO',
      realizadaEm: hoje,
      resultado: 'APTO',
      emissor: 'Dra. Marta Fontes',
    }).expect(201);
    expect(await linhas()).toHaveLength(0);
    expect(await resolvidasDe('ASO_RETORNO', vinculo)).toEqual([
      `Retorno de afastamento: agende ASO de retorno ate ${fmt(retornoEm)}`,
    ]);
  });

  it('CAT criada hoje sugere CAT_PRAZO no proximo dia util e enviar resolve', async () => {
    const hoje = hojeEmSaoPaulo(new Date());
    const prazo = proximoDiaUtil(hoje, []);
    const vinculo = await criarVinculoExtra('cat');
    const cat = (
      await enviar('post', '/dp/cats', adminA, {
        vinculoId: vinculo,
        ocorridoEm: `${hoje}T09:00`,
        tipo: 'TRABALHO',
        natureza: 'Corte com ferramenta durante a jornada',
      }).expect(201)
    ).body as { id: string };
    const linhas = async () =>
      comOrigem(await sugeridas(adminA), 'CAT_PRAZO').filter(
        (i) => i.vinculoId === vinculo,
      );
    const itens = await linhas();
    expect(itens).toHaveLength(1);
    expect(itens[0]).toMatchObject({
      estado: 'SUGERIDA',
      titulo: `CAT a enviar ate ${fmt(prazo)}`,
      venceEm: prazo,
    });
    await enviar('post', `/dp/cats/${cat.id}/enviar`, adminA).expect(200);
    expect(await linhas()).toHaveLength(0);
    expect(await resolvidasDe('CAT_PRAZO', vinculo)).toEqual([
      `CAT a enviar ate ${fmt(prazo)}`,
    ]);
  });

  it('atestado sobre ferias em gozo sugere AUSENCIA_EM_FERIAS com o fim das ferias no prazo', async () => {
    const hoje = hojeEmSaoPaulo(new Date());
    const fimFerias = somarDias(hoje, 15);
    const vinculo = await criarVinculoExtra('ferias');
    await feriasDb(vinculo, somarDias(hoje, -5), fimFerias);
    await ausencia(vinculo, hoje, somarDias(hoje, 2));
    const itens = comOrigem(
      await sugeridas(adminA),
      'AUSENCIA_EM_FERIAS',
    ).filter((i) => i.vinculoId === vinculo);
    expect(itens).toHaveLength(1);
    expect(itens[0].titulo).toBe(
      'Atestado durante ferias: conferir com o contador',
    );
    expect(itens[0].venceEm).toBe(fimFerias);
  });
});
