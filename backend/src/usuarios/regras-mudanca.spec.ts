import { regrasDaMudanca, type AlvoMudanca } from './regras-mudanca';

const ATOR = '11111111-1111-4111-8111-111111111111';
const OUTRO = '22222222-2222-4222-8222-222222222222';
const DATA = new Date('2026-12-17T12:00:00.000Z');

const admin = (
  ativo = true,
  desativadoEm: Date | null = null,
): AlvoMudanca => ({
  id: OUTRO,
  papel: 'ADMIN',
  ativo,
  desativadoEm,
});
const analista = (
  ativo = true,
  desativadoEm: Date | null = null,
): AlvoMudanca => ({
  id: OUTRO,
  papel: 'ANALISTA',
  ativo,
  desativadoEm,
});

describe('regrasDaMudanca', () => {
  it('ninguem altera o proprio papel', () => {
    const alvo = { ...admin(), id: ATOR };
    expect(regrasDaMudanca(ATOR, alvo, { papel: 'ANALISTA' }, 5).tipo).toBe(
      'NEGADA',
    );
  });

  it('ninguem se desativa', () => {
    const alvo = { ...admin(), id: ATOR };
    expect(regrasDaMudanca(ATOR, alvo, { ativo: false }, 5).tipo).toBe(
      'NEGADA',
    );
  });

  it('o proprio usuario mandando o mesmo papel nao e alteracao', () => {
    const alvo = { ...admin(), id: ATOR };
    expect(regrasDaMudanca(ATOR, alvo, { papel: 'ADMIN' }, 5)).toEqual({
      tipo: 'SEM_ALTERACAO',
    });
  });

  it('ultimo ADMIN ativo nao pode ser rebaixado', () => {
    expect(regrasDaMudanca(ATOR, admin(), { papel: 'ANALISTA' }, 0).tipo).toBe(
      'ULTIMO_ADMIN',
    );
  });

  it('ultimo ADMIN ativo nao pode ser desativado', () => {
    expect(regrasDaMudanca(ATOR, admin(), { ativo: false }, 0).tipo).toBe(
      'ULTIMO_ADMIN',
    );
  });

  it('com outro ADMIN ativo, rebaixar e desativar sao permitidos', () => {
    expect(regrasDaMudanca(ATOR, admin(), { papel: 'ANALISTA' }, 1)).toEqual({
      tipo: 'APLICAR',
      trocaPapel: true,
      novoPapel: 'ANALISTA',
      desativa: false,
    });
    expect(regrasDaMudanca(ATOR, admin(), { ativo: false }, 1)).toEqual({
      tipo: 'APLICAR',
      trocaPapel: false,
      novoPapel: 'ADMIN',
      desativa: true,
    });
  });

  it('PENDENTE nao conta: ADMIN pendente pode ser desativado sem outro ADMIN', () => {
    expect(regrasDaMudanca(ATOR, admin(false), { ativo: false }, 0)).toEqual({
      tipo: 'APLICAR',
      trocaPapel: false,
      novoPapel: 'ADMIN',
      desativa: true,
    });
  });

  it('desativar PENDENTE e permitido (cancela o convite)', () => {
    expect(regrasDaMudanca(ATOR, analista(false), { ativo: false }, 0)).toEqual(
      {
        tipo: 'APLICAR',
        trocaPapel: false,
        novoPapel: 'ANALISTA',
        desativa: true,
      },
    );
  });

  it('desativar DESATIVADO e idempotente', () => {
    expect(
      regrasDaMudanca(ATOR, analista(false, DATA), { ativo: false }, 3),
    ).toEqual({
      tipo: 'SEM_ALTERACAO',
    });
  });

  it('papel igual ao atual nao e alteracao', () => {
    expect(regrasDaMudanca(ATOR, analista(), { papel: 'ANALISTA' }, 0)).toEqual(
      {
        tipo: 'SEM_ALTERACAO',
      },
    );
  });

  it('promover ANALISTA ativo para ADMIN e permitido', () => {
    expect(regrasDaMudanca(ATOR, analista(), { papel: 'ADMIN' }, 0)).toEqual({
      tipo: 'APLICAR',
      trocaPapel: true,
      novoPapel: 'ADMIN',
      desativa: false,
    });
  });

  it('trocar papel de ADMIN pendente nao exige outro ADMIN', () => {
    expect(
      regrasDaMudanca(ATOR, admin(false), { papel: 'ANALISTA' }, 0),
    ).toEqual({
      tipo: 'APLICAR',
      trocaPapel: true,
      novoPapel: 'ANALISTA',
      desativa: false,
    });
  });
});
