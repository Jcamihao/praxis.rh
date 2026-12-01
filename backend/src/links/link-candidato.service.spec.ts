import { createHash } from 'node:crypto';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { gerarToken, LinkCandidatoService } from './link-candidato.service';

const ATOR = {
  escritorioId: '11111111-1111-4111-8111-111111111111',
  usuarioId: '22222222-2222-4222-8222-222222222222',
};
const ADMISSAO_ID = '33333333-3333-4333-8333-333333333333';
const LINK_ID = '44444444-4444-4444-8444-444444444444';
const AGORA = new Date('2026-12-01T12:00:00.000Z');
const SETE_DIAS_MS = 7 * 24 * 60 * 60 * 1000;

function montar(revogados = 1) {
  const updateMany = jest.fn<Promise<{ count: number }>, [unknown]>(() =>
    Promise.resolve({ count: revogados }),
  );
  const create = jest.fn<Promise<{ id: string }>, [unknown]>(() =>
    Promise.resolve({ id: LINK_ID }),
  );
  const auditoriaCreate = jest.fn<Promise<object>, [unknown]>(() =>
    Promise.resolve({}),
  );
  const tx = {
    linkCandidato: { updateMany, create },
    auditoria: { create: auditoriaCreate },
  };
  const service = new LinkCandidatoService(new AuditoriaService());
  return { service, tx: tx as never, updateMany, create, auditoriaCreate };
}

describe('gerarToken', () => {
  it('token tem 43 caracteres base64url (256 bits)', () => {
    expect(gerarToken().token).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it('hash e SHA-256 hex de 64 caracteres, sem conter o token', () => {
    const { token, hash } = gerarToken();
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).toBe(createHash('sha256').update(token).digest('hex'));
    expect(hash).not.toContain(token);
  });

  it('dois tokens seguidos sao diferentes', () => {
    expect(gerarToken().token).not.toBe(gerarToken().token);
  });
});

describe('LinkCandidatoService.criar', () => {
  it('revoga os links ativos da admissao antes de gravar o novo', async () => {
    const { service, tx, updateMany } = montar();
    await service.criar(tx, ATOR, ADMISSAO_ID, AGORA);
    expect(updateMany).toHaveBeenCalledWith({
      where: {
        admissaoId: ADMISSAO_ID,
        escritorioId: ATOR.escritorioId,
        revogadoEm: null,
      },
      data: { revogadoEm: AGORA },
    });
    expect(updateMany.mock.invocationCallOrder[0]).toBeLessThan(
      (tx as { linkCandidato: { create: jest.Mock } }).linkCandidato.create.mock
        .invocationCallOrder[0],
    );
  });

  it('grava so o hash do token e expira exatamente em 7 dias', async () => {
    const { service, tx, create } = montar();
    const { token, expiraEm } = await service.criar(
      tx,
      ATOR,
      ADMISSAO_ID,
      AGORA,
    );
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(expiraEm.getTime()).toBe(AGORA.getTime() + SETE_DIAS_MS);
    const dados = create.mock.calls[0][0] as { data: Record<string, unknown> };
    expect(dados.data).toEqual({
      escritorioId: ATOR.escritorioId,
      admissaoId: ADMISSAO_ID,
      hashToken: createHash('sha256').update(token).digest('hex'),
      expiraEm,
    });
    expect(JSON.stringify(dados)).not.toContain(token);
  });

  it('audita GEROU_LINK e, havendo link revogado, REVOGOU_LINK', async () => {
    const { service, tx, auditoriaCreate } = montar(1);
    await service.criar(tx, ATOR, ADMISSAO_ID, AGORA);
    expect(
      auditoriaCreate.mock.calls.map((c) => (c[0] as { data: object }).data),
    ).toEqual([
      {
        escritorioId: ATOR.escritorioId,
        usuarioId: ATOR.usuarioId,
        acao: 'REVOGOU_LINK',
        alvo: 'LinkCandidato',
      },
      {
        escritorioId: ATOR.escritorioId,
        usuarioId: ATOR.usuarioId,
        acao: 'GEROU_LINK',
        alvo: `LinkCandidato:${LINK_ID}`,
      },
    ]);
  });

  it('sem link anterior, nao audita REVOGOU_LINK', async () => {
    const { service, tx, auditoriaCreate } = montar(0);
    await service.criar(tx, ATOR, ADMISSAO_ID, AGORA);
    expect(auditoriaCreate).toHaveBeenCalledTimes(1);
    expect(
      (auditoriaCreate.mock.calls[0][0] as { data: { acao: string } }).data
        .acao,
    ).toBe('GEROU_LINK');
  });
});
