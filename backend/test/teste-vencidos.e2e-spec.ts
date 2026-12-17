import { randomUUID } from 'node:crypto';
import { apagarEscritorios, comoOwner } from './acesso-owner';
import { prisma, tenant, criarEscritorio, criarUsuario } from './auth-fixtures';
import { executar } from '../src/ferramentas/testes-vencidos';
import { executar as definirPeloTerminal } from '../src/ferramentas/teste-escritorio';
import {
  ErroEnvioFatal,
  ErroTransporteDesligado,
  type EnvioRequest,
  type TransporteEmail,
} from '../src/mensageria/transporte';

// Job diario de testes vencidos (Postgres real). Aviso so ao ADMIN, uma vez por conta, com dedupe.
const DIA_MS = 24 * 60 * 60 * 1000;
const sufixo = randomUUID().slice(0, 8);
const dominio = `@job-${sufixo}.test`;
const env = { DATABASE_URL_OWNER: process.env.DATABASE_URL_OWNER! };

class TransporteFalso implements TransporteEmail {
  envios: EnvioRequest[] = [];
  modo: 'ok' | 'falha' | 'desligado' = 'ok';

  enviar(p: EnvioRequest): Promise<void> {
    if (this.modo === 'desligado')
      return Promise.reject(new ErroTransporteDesligado());
    if (this.modo === 'falha')
      return Promise.reject(new ErroEnvioFatal('falha simulada'));
    this.envios.push(p);
    return Promise.resolve();
  }
}

const transporte = new TransporteFalso();
const enviadosPara = (email: string) =>
  transporte.envios.filter((e) => e.para === email).length;

let vencida1: string;
let vencida2: string;
let vencidaSemAdmin: string;
let noPrazo: string;
let semTeste: string;
const emails = {
  adm1: `adm1${dominio}`,
  analista1: `an1${dominio}`,
  adm2: `adm2${dominio}`,
  admNoPrazo: `adm-f${dominio}`,
  admSemTeste: `adm-n${dominio}`,
  analistaSo: `so-analista${dominio}`,
};
const criados: string[] = [];

async function definirTeste(escritorioId: string, testeAte: Date | null) {
  await comoOwner(
    (tx) =>
      tx.escritorio.update({
        where: { id: escritorioId },
        data: { testeAvisadoEm: null, testeAte },
      }),
    escritorioId,
  );
}

async function avisadoEm(escritorioId: string): Promise<Date | null> {
  const linha = await comoOwner(
    (tx) =>
      tx.escritorio.findUnique({
        where: { id: escritorioId },
        select: { testeAvisadoEm: true },
      }),
    escritorioId,
  );
  return linha?.testeAvisadoEm ?? null;
}

describe('job escritorio:testes-vencidos (fatia 5)', () => {
  beforeAll(async () => {
    const agora = Date.now();
    vencida1 = await criarEscritorio(`job-v1-${sufixo}`);
    vencida2 = await criarEscritorio(`job-v2-${sufixo}`);
    vencidaSemAdmin = await criarEscritorio(`job-v3-${sufixo}`);
    noPrazo = await criarEscritorio(`job-f-${sufixo}`);
    semTeste = await criarEscritorio(`job-n-${sufixo}`);
    criados.push(vencida1, vencida2, vencidaSemAdmin, noPrazo, semTeste);
    await criarUsuario(vencida1, {
      nome: 'Adm Um',
      email: emails.adm1,
      papel: 'ADMIN',
    });
    await criarUsuario(vencida1, {
      nome: 'Analista Um',
      email: emails.analista1,
      papel: 'ANALISTA',
    });
    await criarUsuario(vencida2, {
      nome: 'Adm Dois',
      email: emails.adm2,
      papel: 'ADMIN',
    });
    await criarUsuario(vencidaSemAdmin, {
      nome: 'So Analista',
      email: emails.analistaSo,
      papel: 'ANALISTA',
    });
    await criarUsuario(noPrazo, {
      nome: 'Adm F',
      email: emails.admNoPrazo,
      papel: 'ADMIN',
    });
    await criarUsuario(semTeste, {
      nome: 'Adm N',
      email: emails.admSemTeste,
      papel: 'ADMIN',
    });
    await definirTeste(vencida1, new Date(agora - 2 * DIA_MS));
    await definirTeste(vencida2, new Date(agora - DIA_MS));
    await definirTeste(vencidaSemAdmin, new Date(agora - DIA_MS));
    await definirTeste(noPrazo, new Date(agora + 5 * DIA_MS));
  });

  afterAll(async () => {
    await apagarEscritorios(criados);
  });

  it('transporte com falha: nenhum aviso gravado (tenta de novo no dia seguinte)', async () => {
    transporte.modo = 'falha';
    const resumo = await executar(env, transporte);
    expect(resumo.falhas).toBeGreaterThanOrEqual(2);
    expect(await avisadoEm(vencida1)).toBeNull();
    expect(await avisadoEm(vencida2)).toBeNull();
    expect(transporte.envios).toHaveLength(0);
  });

  it('transporte desligado: nenhum aviso gravado', async () => {
    transporte.modo = 'desligado';
    await executar(env, transporte);
    expect(await avisadoEm(vencida1)).toBeNull();
    expect(transporte.envios).toHaveLength(0);
  });

  it('o papel do app nao le conta vencida sem o GUC do job, nem a de outro escritorio', async () => {
    const semGuc = await prisma.$transaction(
      (tx) =>
        tx.$queryRaw<
          { id: string }[]
        >`SELECT id FROM "Escritorio" WHERE id = ${vencida1}`,
    );
    expect(semGuc).toHaveLength(0);
    const outroEscritorio = await tenant.run(noPrazo, (tx) =>
      tx.escritorio.findMany({ where: { id: vencida1 }, select: { id: true } }),
    );
    expect(outroEscritorio).toHaveLength(0);
  });

  it('com o GUC do job, o papel do app enxerga so as vencidas nao avisadas', async () => {
    const visiveis = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.job_testes_vencidos', 'on', true)`;
      return tx.$queryRaw<
        { id: string }[]
      >`SELECT id FROM "Escritorio" WHERE id IN (${vencida1}, ${vencida2}, ${noPrazo}, ${semTeste})`;
    });
    expect(visiveis.map((v) => v.id).sort()).toEqual(
      [vencida1, vencida2].sort(),
    );
  });

  it('transporte ok: avisa so os ADMIN das vencidas, uma vez, e grava o dedupe', async () => {
    transporte.modo = 'ok';
    const resumo = await executar(env, transporte);
    expect(resumo.avisadas).toBeGreaterThanOrEqual(2);
    expect(enviadosPara(emails.adm1)).toBe(1);
    expect(enviadosPara(emails.adm2)).toBe(1);
    expect(enviadosPara(emails.analista1)).toBe(0);
    expect(enviadosPara(emails.analistaSo)).toBe(0);
    expect(enviadosPara(emails.admNoPrazo)).toBe(0);
    expect(enviadosPara(emails.admSemTeste)).toBe(0);
    expect(await avisadoEm(vencida1)).not.toBeNull();
    expect(await avisadoEm(vencida2)).not.toBeNull();
    expect(await avisadoEm(noPrazo)).toBeNull();
    expect(await avisadoEm(semTeste)).toBeNull();
  });

  it('segunda execucao no mesmo dia nao avisa de novo', async () => {
    const antes = transporte.envios.length;
    await executar(env, transporte);
    expect(transporte.envios.length).toBe(antes);
  });

  it('conta sem ADMIN ativo: sem destinatario, nada gravado', async () => {
    expect(await avisadoEm(vencidaSemAdmin)).toBeNull();
  });

  it('conta ja avisada some da policy do job (mesmo com o GUC)', async () => {
    const visiveis = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.job_testes_vencidos', 'on', true)`;
      return tx.$queryRaw<
        { id: string }[]
      >`SELECT id FROM "Escritorio" WHERE id IN (${vencida1}, ${vencida2})`;
    });
    expect(visiveis).toHaveLength(0);
  });

  it('escritorio:teste --dias e --limpar zeram o dedupe do aviso', async () => {
    const donoEnv = { DATABASE_URL_OWNER: env.DATABASE_URL_OWNER };
    expect(await avisadoEm(vencida1)).not.toBeNull();
    const novo = await definirPeloTerminal(
      ['--escritorio', vencida1, '--dias', '3'],
      donoEnv,
    );
    expect(novo).not.toBeNull();
    expect(await avisadoEm(vencida1)).toBeNull();

    expect(await avisadoEm(vencida2)).not.toBeNull();
    const limpo = await definirPeloTerminal(
      ['--escritorio', vencida2, '--limpar'],
      donoEnv,
    );
    expect(limpo).toBeNull();
    expect(await avisadoEm(vencida2)).toBeNull();
  });
});
