import { createHash, randomUUID } from 'node:crypto';
import { JwtService } from '@nestjs/jwt';
import { opcoesJwt } from './jwt.config';
import { SessaoService } from './sessao.service';
import { FORMATO_TOKEN } from './cookies';

const SEGREDO = 'segredo-jwt-de-teste-unitario-Xk9Lm2Qp7Rt4Vw8Z';
const env = {
  PRAXIS_RH_JWT_SECRET: SEGREDO,
  PRAXIS_RH_PERMITE_SEGREDO_DE_TESTE: '1',
};
const sha = (t: string) => createHash('sha256').update(t).digest('hex');

// Argumentos dos mocks do Prisma: so o que os testes leem.
type Args = { data: Record<string, unknown>; where?: Record<string, unknown> };
const argsDe = (m: { mock: { calls: unknown[][] } }, i = 0) =>
  m.mock.calls[i][0] as Args;

const ESC = randomUUID();
const USR = randomUUID();
const FAM = randomUUID();
const SESS = randomUUID();

// Monta o SessaoService com tx falso. `linha` e o que o SELECT ... FOR UPDATE devolve.
function montar(linha: Record<string, unknown> | null) {
  const queryRaw = jest.fn().mockResolvedValue(linha ? [linha] : []);
  const tx = {
    $queryRaw: queryRaw,
    sessao: {
      create: jest.fn(({ data }: { data: { id: string } }) =>
        Promise.resolve({ id: data.id }),
      ),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      findFirst: jest.fn().mockResolvedValue(linha),
    },
    usuario: {
      findFirst: jest
        .fn()
        .mockResolvedValue({ ativo: true, papel: 'ANALISTA' }),
    },
    escritorio: {
      findUnique: jest.fn().mockResolvedValue({ testeAte: null }),
    },
  };
  const tenant = {
    runRefresh: jest.fn((_h: string, fn: (t: unknown, a: unknown) => unknown) =>
      fn(tx, jest.fn()),
    ),
    run: jest.fn((_e: string, fn: (t: unknown) => unknown) => fn(tx)),
  };
  const auditoria = { registrar: jest.fn().mockResolvedValue(undefined) };
  const svc = new SessaoService(
    tenant as never,
    new JwtService(opcoesJwt(env)),
    auditoria,
  );
  return { svc, tx, tenant, queryRaw, auditoria };
}

const ativa = (over: Record<string, unknown> = {}) => ({
  id: SESS,
  escritorioId: ESC,
  usuarioId: USR,
  familia: FAM,
  expiraEm: new Date(Date.now() + 3600_000),
  usadoEm: null,
  revogadaEm: null,
  ...over,
});

// Tokens de SQL vem como TemplateStringsArray: junta para ver o texto da consulta.
const sqlDe = (chamada: unknown[]) => (chamada[0] as string[]).join('?');

describe('SessaoService.criar (login)', () => {
  it('devolve acesso, refresh e csrf; so o hash do refresh vai ao banco', async () => {
    const { svc, tx } = montar(null);
    const t = await svc.criar(tx as never, {
      escritorioId: ESC,
      usuarioId: USR,
    });
    expect(FORMATO_TOKEN.test(t.refresh)).toBe(true);
    expect(FORMATO_TOKEN.test(t.csrf)).toBe(true);
    const dados = argsDe(tx.sessao.create).data;
    expect(dados.hashRefresh).toBe(sha(t.refresh));
    expect(JSON.stringify(dados)).not.toContain(t.refresh);
    expect(dados).toMatchObject({ escritorioId: ESC, usuarioId: USR });
    const resta = (dados.expiraEm as Date).getTime() - Date.now();
    // Login vale 7 dias: nem menos de 6 dias e 23 h, nem mais que 7 dias.
    expect(resta).toBeGreaterThan(7 * 24 * 3600_000 - 3600_000);
    expect(resta).toBeLessThanOrEqual(7 * 24 * 3600_000);
  });

  it('o JWT de acesso carrega sub, escritorioId e sessaoId (o id da linha criada)', async () => {
    const { svc, tx } = montar(null);
    const t = await svc.criar(tx as never, {
      escritorioId: ESC,
      usuarioId: USR,
    });
    const payload = new JwtService(opcoesJwt(env)).decode<
      Record<string, unknown>
    >(t.acesso);
    expect(Object.keys(payload).sort()).toEqual([
      'escritorioId',
      'exp',
      'iat',
      'sessaoId',
      'sub',
    ]);
    expect(payload.sessaoId).toBe(argsDe(tx.sessao.create).data.id);
    expect(payload.sub).toBe(USR);
  });
});

describe('SessaoService.renovar', () => {
  it('formato errado do refresh: null sem tocar no banco', async () => {
    const { svc, tenant } = montar(ativa());
    expect(await svc.renovar('curto')).toBeNull();
    expect(tenant.runRefresh).not.toHaveBeenCalled();
  });

  it('a consulta de renovacao usa SELECT ... FOR UPDATE (serializa renovacoes simultaneas)', async () => {
    const { svc, queryRaw } = montar(ativa());
    await svc.renovar('A'.repeat(43));
    const sqls = queryRaw.mock.calls.map((c: unknown[]) => sqlDe(c));
    expect(sqls.some((q) => /FOR UPDATE/.test(q))).toBe(true);
    // O lock vem DEPOIS de assumirDono (so assim a policy de UPDATE enxerga a linha).
    expect(sqls.findIndex((q) => /FOR UPDATE/.test(q))).toBeGreaterThan(0);
  });

  it('rotaciona: marca a geracao antiga como usada e cria outra da mesma familia', async () => {
    const { svc, tx } = montar(ativa());
    const refresh = 'A'.repeat(43);
    const r = await svc.renovar(refresh);
    expect(r).not.toBeNull();
    const marca = argsDe(tx.sessao.updateMany);
    expect(marca).toMatchObject({ where: { id: SESS, usadoEm: null } });
    expect(marca.data.usadoEm).toBeInstanceOf(Date);
    const nova = argsDe(tx.sessao.create).data;
    expect(nova.familia).toBe(FAM);
    // A rotacao herda o prazo da familia: nao estende (sem sessao eterna).
    const atual = ativa();
    expect((nova.expiraEm as Date).getTime()).toBeLessThanOrEqual(
      atual.expiraEm.getTime() + 1000,
    );
    expect((nova.expiraEm as Date).getTime()).toBeGreaterThanOrEqual(
      atual.expiraEm.getTime() - 1000,
    );
    expect(nova.hashRefresh).toBe(sha(r!.refresh));
    expect(r!.refresh).not.toBe(refresh);
  });

  it('reuso (geracao ja usada): revoga a familia inteira, grava REFRESH_REUSADO e devolve null', async () => {
    const { svc, tx, auditoria } = montar(ativa({ usadoEm: new Date() }));
    expect(await svc.renovar('A'.repeat(43))).toBeNull();
    expect(tx.sessao.updateMany).toHaveBeenCalledTimes(1);
    const filtro = argsDe(tx.sessao.updateMany);
    expect(filtro.where).toMatchObject({
      familia: FAM,
      revogadaEm: null,
      escritorioId: ESC,
    });
    expect(filtro.data.revogadaEm).toBeInstanceOf(Date);
    expect(auditoria.registrar).toHaveBeenCalledWith(
      tx,
      { escritorioId: ESC, usuarioId: USR },
      'REFRESH_REUSADO',
      'Sessao',
      SESS,
    );
    expect(tx.sessao.create).not.toHaveBeenCalled();
  });

  it('revogada: null, sem criar nada', async () => {
    const { svc, tx } = montar(ativa({ revogadaEm: new Date() }));
    expect(await svc.renovar('A'.repeat(43))).toBeNull();
    expect(tx.sessao.create).not.toHaveBeenCalled();
    expect(tx.sessao.updateMany).not.toHaveBeenCalled();
  });

  it('expirada (expiraEm no passado): null, sem criar nada', async () => {
    const { svc, tx } = montar(
      ativa({ expiraEm: new Date(Date.now() - 1000) }),
    );
    expect(await svc.renovar('A'.repeat(43))).toBeNull();
    expect(tx.sessao.create).not.toHaveBeenCalled();
  });

  it('usuario desativado: null, sem criar nada', async () => {
    const { svc, tx } = montar(ativa());
    tx.usuario.findFirst.mockResolvedValueOnce({
      ativo: false,
      papel: 'ANALISTA',
    });
    expect(await svc.renovar('A'.repeat(43))).toBeNull();
    expect(tx.sessao.create).not.toHaveBeenCalled();
  });

  it('refresh inexistente: null', async () => {
    const { svc } = montar(null);
    expect(await svc.renovar('A'.repeat(43))).toBeNull();
  });
});

describe('SessaoService.sair e sairDeTodos (filtros)', () => {
  it('sair revoga so a familia da sessao atual, filtrada por escritorio e usuario', async () => {
    const { svc, tx, auditoria } = montar(ativa());
    await svc.sair(
      { usuarioId: USR, escritorioId: ESC, papel: 'ANALISTA', sessaoId: SESS },
      { id: SESS },
    );
    const filtro = argsDe(tx.sessao.updateMany);
    expect(filtro.where).toMatchObject({
      escritorioId: ESC,
      usuarioId: USR,
      familia: FAM,
      revogadaEm: null,
    });
    expect(filtro.data.revogadaEm).toBeInstanceOf(Date);
    // A busca da familia tambem filtra por escritorio e usuario (nao so pelo id da sessao).
    expect(argsDe(tx.sessao.findFirst)).toMatchObject({
      where: { id: SESS, escritorioId: ESC, usuarioId: USR },
    });
    expect(auditoria.registrar).toHaveBeenCalledWith(
      tx,
      { escritorioId: ESC, usuarioId: USR },
      'SAIU',
      'Sessao',
      SESS,
    );
  });

  it('sairDeTodos revoga so as sessoes do usuario no escritorio (usuario e escritorio no filtro)', async () => {
    const { svc, tx, auditoria } = montar(ativa());
    await svc.sairDeTodos(
      { usuarioId: USR, escritorioId: ESC, papel: 'ANALISTA', sessaoId: SESS },
      { id: SESS },
    );
    const filtro = argsDe(tx.sessao.updateMany);
    expect(filtro.where).toMatchObject({
      escritorioId: ESC,
      usuarioId: USR,
      revogadaEm: null,
    });
    expect(auditoria.registrar).toHaveBeenCalledWith(
      tx,
      { escritorioId: ESC, usuarioId: USR },
      'SAIU_DE_TODOS',
      'Sessao',
      SESS,
    );
  });
});
