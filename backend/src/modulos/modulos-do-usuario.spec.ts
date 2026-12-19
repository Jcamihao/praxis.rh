import { randomUUID } from 'node:crypto';
import { ConflictException } from '@nestjs/common';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { modulosEfetivos } from './modulos-do-usuario';
import { type Modulo, ModulosService } from './modulos.service';

const CONTRATADOS: Modulo[] = [
  'PESSOAS',
  'ADMISSAO',
  'FERIAS',
  'PONTO',
  'FOLHA',
];

describe('modulosEfetivos (regra pura)', () => {
  it.each([
    ['ADMIN sem restricao', 'ADMIN', [], CONTRATADOS],
    ['ADMIN com linhas: ignora as linhas', 'ADMIN', ['FOLHA'], CONTRATADOS],
    ['ANALISTA sem linhas: todos', 'ANALISTA', [], CONTRATADOS],
    ['ANALISTA so FOLHA', 'ANALISTA', ['FOLHA'], ['FOLHA']],
    [
      'ANALISTA FOLHA e PONTO: na ordem de MODULOS',
      'ANALISTA',
      ['FOLHA', 'PONTO'],
      ['PONTO', 'FOLHA'],
    ],
    ['linha de modulo nao contratado nao concede', 'ANALISTA', ['DP'], []],
    [
      'restricao so vale o que o escritorio contratou',
      'ANALISTA',
      ['DP', 'PONTO'],
      ['PONTO'],
    ],
  ] as const)('%s', (_nome, papel, restritos, esperado) => {
    expect(
      modulosEfetivos({
        papel,
        contratados: CONTRATADOS,
        restritos: [...restritos] as Modulo[],
      }),
    ).toEqual(esperado);
  });

  it('nao muda a lista de contratados de entrada', () => {
    const contratados = [...CONTRATADOS];
    modulosEfetivos({ papel: 'ADMIN', contratados, restritos: [] }).push('DP');
    expect(contratados).toEqual(CONTRATADOS);
  });
});

function montarTx(
  opcoes: { contratados?: Modulo[]; restritos?: Modulo[] } = {},
) {
  const deleteMany = jest.fn(() => Promise.resolve({ count: 0 }));
  const createMany = jest.fn(() => Promise.resolve({ count: 0 }));
  const usuarioModuloFind = jest.fn(() =>
    Promise.resolve(
      (opcoes.restritos ?? []).map((modulo) => ({ usuarioId: ALVO, modulo })),
    ),
  );
  const moduloFind = jest.fn(() =>
    Promise.resolve((opcoes.contratados ?? []).map((modulo) => ({ modulo }))),
  );
  const tx = {
    moduloEscritorio: { findMany: moduloFind },
    usuarioModulo: { findMany: usuarioModuloFind, deleteMany, createMany },
    auditoria: { create: jest.fn(() => Promise.resolve({})) },
  };
  return {
    tx: tx as never,
    deleteMany,
    createMany,
    usuarioModuloFind,
    moduloFind,
  };
}

const ESCRITORIO = randomUUID();
const ALVO = randomUUID();
const ATOR = { escritorioId: ESCRITORIO, usuarioId: randomUUID() };

describe('ModulosService: modulos do usuario', () => {
  it('ativosDoUsuario: ANALISTA sem linhas ve todos os contratados', async () => {
    const { tx } = montarTx({ contratados: ['PONTO', 'FOLHA'] });
    const service = new ModulosService(new AuditoriaService());
    await expect(
      service.ativosDoUsuario(tx, {
        escritorioId: ESCRITORIO,
        usuarioId: ALVO,
        papel: 'ANALISTA',
      }),
    ).resolves.toEqual(['PONTO', 'FOLHA']);
  });

  it('ativosDoUsuario: ANALISTA com FOLHA restrita e FOLHA contratada ve so FOLHA', async () => {
    const { tx } = montarTx({
      contratados: ['PONTO', 'FOLHA'],
      restritos: ['FOLHA'],
    });
    const service = new ModulosService(new AuditoriaService());
    await expect(
      service.ativosDoUsuario(tx, {
        escritorioId: ESCRITORIO,
        usuarioId: ALVO,
        papel: 'ANALISTA',
      }),
    ).resolves.toEqual(['FOLHA']);
  });

  it('ativosDoUsuario: ADMIN nao consulta as linhas de restricao', async () => {
    const { tx, usuarioModuloFind } = montarTx({
      contratados: ['PONTO'],
      restritos: ['FOLHA'],
    });
    const service = new ModulosService(new AuditoriaService());
    await expect(
      service.ativosDoUsuario(tx, {
        escritorioId: ESCRITORIO,
        usuarioId: ALVO,
        papel: 'ADMIN',
      }),
    ).resolves.toEqual(['PONTO']);
    expect(usuarioModuloFind).not.toHaveBeenCalled();
  });

  it('definirDoUsuario: valida antes de apagar; modulo nao ativo = 409 e nada e gravado', async () => {
    const { tx, deleteMany, createMany } = montarTx({ contratados: ['PONTO'] });
    const service = new ModulosService(new AuditoriaService());
    await expect(
      service.definirDoUsuario(tx, ATOR, ALVO, ['PONTO', 'FOLHA']),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(deleteMany).not.toHaveBeenCalled();
    expect(createMany).not.toHaveBeenCalled();
  });

  it('definirDoUsuario: duplicata colapsa e a ordem segue MODULOS', async () => {
    const { tx, createMany } = montarTx({ contratados: ['PONTO', 'FOLHA'] });
    const service = new ModulosService(new AuditoriaService());
    await service.definirDoUsuario(tx, ATOR, ALVO, ['FOLHA', 'PONTO', 'FOLHA']);
    expect(createMany).toHaveBeenCalledWith({
      data: [
        { escritorioId: ESCRITORIO, usuarioId: ALVO, modulo: 'PONTO' },
        { escritorioId: ESCRITORIO, usuarioId: ALVO, modulo: 'FOLHA' },
      ],
    });
  });

  it('definirDoUsuario: lista vazia remove a restricao sem gravar linhas', async () => {
    const { tx, deleteMany, createMany } = montarTx({ contratados: ['PONTO'] });
    const service = new ModulosService(new AuditoriaService());
    await service.definirDoUsuario(tx, ATOR, ALVO, []);
    expect(deleteMany).toHaveBeenCalledWith({
      where: { escritorioId: ESCRITORIO, usuarioId: ALVO },
    });
    expect(createMany).not.toHaveBeenCalled();
  });
});
