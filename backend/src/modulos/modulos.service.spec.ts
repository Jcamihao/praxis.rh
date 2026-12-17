import { randomUUID } from 'node:crypto';
import { ConflictException } from '@nestjs/common';
import { AuditoriaService } from '../auditoria/auditoria.service';
import {
  EXTRAS,
  MODULOS,
  MODULOS_NA_CRIACAO,
  ModulosService,
} from './modulos.service';

const ator = { escritorioId: randomUUID(), usuarioId: randomUUID() };

// tx falso: `ativos` de cada modulo (ausente = sem linha) e o que o banco devolveria.
function montar(ativos: Partial<Record<string, boolean>> = {}) {
  const findMany = jest.fn(() =>
    Promise.resolve(
      Object.entries(ativos)
        .filter(([, v]) => v === true)
        .map(([modulo]) => ({ modulo })),
    ),
  );
  const findUnique = jest.fn(
    ({ where }: { where: { escritorioId_modulo: { modulo: string } } }) => {
      const v = ativos[where.escritorioId_modulo.modulo];
      return Promise.resolve(v === undefined ? null : { ativo: v });
    },
  );
  const upsert = jest.fn(() => Promise.resolve({}));
  const auditCreate = jest.fn(() => Promise.resolve({}));
  const queryRaw = jest.fn(() => Promise.resolve(0));
  const tx = {
    moduloEscritorio: { findMany, findUnique, upsert },
    auditoria: { create: auditCreate },
    $executeRaw: queryRaw,
    $queryRaw: jest.fn(() => Promise.resolve([])),
  };
  const service = new ModulosService(new AuditoriaService());
  return {
    service,
    tx: tx as never,
    findMany,
    findUnique,
    upsert,
    auditCreate,
    queryRaw,
  };
}

describe('lista de modulos', () => {
  it('MODULOS tem exatamente PESSOAS, ADMISSAO, FERIAS, PONTO, FOLHA e DP', () => {
    expect([...MODULOS]).toEqual([
      'PESSOAS',
      'ADMISSAO',
      'FERIAS',
      'PONTO',
      'FOLHA',
      'DP',
    ]);
  });

  it('criacao do escritorio liga o Starter Pack: PESSOAS, ADMISSAO, FERIAS e PONTO', () => {
    expect([...MODULOS_NA_CRIACAO]).toEqual([
      'PESSOAS',
      'ADMISSAO',
      'FERIAS',
      'PONTO',
    ]);
  });

  it('extras sao FOLHA e DP (assinaturas separadas do Starter Pack)', () => {
    expect([...EXTRAS]).toEqual(['FOLHA', 'DP']);
  });
});

describe('ModulosService.ativos', () => {
  it('filtra por escritorioId E ativo = true', async () => {
    const { service, tx, findMany } = montar();
    await service.ativos(tx, ator.escritorioId);
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { escritorioId: ator.escritorioId, ativo: true },
      }),
    );
  });

  it('devolve so os ativos, na ordem de MODULOS', async () => {
    const { service, tx } = montar({ ADMISSAO: true, PESSOAS: true });
    await expect(service.ativos(tx, ator.escritorioId)).resolves.toEqual([
      'PESSOAS',
      'ADMISSAO',
    ]);
  });
});

describe('ModulosService.estaAtivo', () => {
  it('busca pela chave (escritorioId, modulo) do escritorio informado', async () => {
    const { service, tx, findUnique } = montar({ PESSOAS: true });
    await expect(
      service.estaAtivo(tx, ator.escritorioId, 'PESSOAS'),
    ).resolves.toBe(true);
    expect(findUnique).toHaveBeenCalledWith({
      where: {
        escritorioId_modulo: {
          escritorioId: ator.escritorioId,
          modulo: 'PESSOAS',
        },
      },
      select: { ativo: true },
    });
  });

  it('linha ausente ou inativa = nao ativo', async () => {
    const ausente = montar();
    await expect(
      ausente.service.estaAtivo(ausente.tx, ator.escritorioId, 'PESSOAS'),
    ).resolves.toBe(false);
    const inativo = montar({ PESSOAS: false });
    await expect(
      inativo.service.estaAtivo(inativo.tx, ator.escritorioId, 'PESSOAS'),
    ).resolves.toBe(false);
  });
});

describe('ModulosService.ligar', () => {
  it('liga PESSOAS sem exigir nada, faz upsert com ativo true e audita CRIOU/ModuloEscritorio', async () => {
    const { service, tx, upsert, auditCreate, findUnique } = montar();
    await service.ligar(tx, ator, 'PESSOAS');
    expect(findUnique).not.toHaveBeenCalled();
    expect(upsert).toHaveBeenCalledWith({
      where: {
        escritorioId_modulo: {
          escritorioId: ator.escritorioId,
          modulo: 'PESSOAS',
        },
      },
      create: {
        escritorioId: ator.escritorioId,
        modulo: 'PESSOAS',
        ativo: true,
      },
      update: { ativo: true },
    });
    expect(auditCreate).toHaveBeenCalledWith({
      data: {
        escritorioId: ator.escritorioId,
        usuarioId: ator.usuarioId,
        acao: 'CRIOU',
        alvo: 'ModuloEscritorio:PESSOAS',
      },
    });
  });

  it('ADMISSAO sem PESSOAS ativo: ConflictException, nada gravado nem auditado', async () => {
    const { service, tx, upsert, auditCreate } = montar({ PESSOAS: false });
    await expect(service.ligar(tx, ator, 'ADMISSAO')).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(upsert).not.toHaveBeenCalled();
    expect(auditCreate).not.toHaveBeenCalled();
  });

  it('ADMISSAO com PESSOAS ativo: liga', async () => {
    const { service, tx, upsert } = montar({ PESSOAS: true });
    await service.ligar(tx, ator, 'ADMISSAO');
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          escritorioId_modulo: {
            escritorioId: ator.escritorioId,
            modulo: 'ADMISSAO',
          },
        },
        update: { ativo: true },
      }),
    );
  });

  it('FOLHA sem PESSOAS ativo: ConflictException, nada gravado', async () => {
    const { service, tx, upsert, auditCreate } = montar({ PESSOAS: false });
    await expect(service.ligar(tx, ator, 'FOLHA')).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(upsert).not.toHaveBeenCalled();
    expect(auditCreate).not.toHaveBeenCalled();
  });

  it('FOLHA com PESSOAS ativo: liga (assinatura liga depois da criacao)', async () => {
    const { service, tx, upsert } = montar({ PESSOAS: true });
    await service.ligar(tx, ator, 'FOLHA');
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          escritorioId_modulo: {
            escritorioId: ator.escritorioId,
            modulo: 'FOLHA',
          },
        },
        update: { ativo: true },
      }),
    );
  });

  it('ligar e idempotente: sem erro quando ja esta ativo (upsert, nao insert)', async () => {
    const { service, tx, upsert } = montar({ PESSOAS: true });
    await service.ligar(tx, ator, 'PESSOAS');
    await service.ligar(tx, ator, 'PESSOAS');
    expect(upsert).toHaveBeenCalledTimes(2);
  });

  it('modulo fora de MODULOS: recusado antes de qualquer acesso ao banco', async () => {
    const { service, tx, upsert, queryRaw } = montar();
    await expect(
      service.ligar(tx, ator, 'FINANCEIRO' as never),
    ).rejects.toThrow('modulo invalido');
    expect(upsert).not.toHaveBeenCalled();
    expect(queryRaw).not.toHaveBeenCalled();
  });
});

describe('ModulosService.desligar', () => {
  it('desliga ADMISSAO com upsert ativo false (nunca delete) e audita', async () => {
    const { service, tx, upsert, auditCreate } = montar({ ADMISSAO: true });
    await service.desligar(tx, ator, 'ADMISSAO');
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        update: { ativo: false },
        create: {
          escritorioId: ator.escritorioId,
          modulo: 'ADMISSAO',
          ativo: false,
        },
      }),
    );
    expect(auditCreate).toHaveBeenCalledWith({
      data: {
        escritorioId: ator.escritorioId,
        usuarioId: ator.usuarioId,
        acao: 'CRIOU',
        alvo: 'ModuloEscritorio:ADMISSAO',
      },
    });
  });

  it('PESSOAS com ADMISSAO ativo: ConflictException, nada gravado nem auditado', async () => {
    const { service, tx, upsert, auditCreate } = montar({
      PESSOAS: true,
      ADMISSAO: true,
    });
    await expect(service.desligar(tx, ator, 'PESSOAS')).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(upsert).not.toHaveBeenCalled();
    expect(auditCreate).not.toHaveBeenCalled();
  });

  it('PESSOAS com ADMISSAO desligado: desliga', async () => {
    const { service, tx, upsert } = montar({ PESSOAS: true, ADMISSAO: false });
    await service.desligar(tx, ator, 'PESSOAS');
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({ update: { ativo: false } }),
    );
  });

  it('modulo fora de MODULOS: recusado', async () => {
    const { service, tx, upsert } = montar();
    await expect(service.desligar(tx, ator, 'X' as never)).rejects.toThrow(
      'modulo invalido',
    );
    expect(upsert).not.toHaveBeenCalled();
  });
});

describe('ModulosService: PONTO depende de PESSOAS', () => {
  it('ligar PONTO sem PESSOAS ativo: 409, nada gravado', async () => {
    const { service, tx, upsert } = montar({ PESSOAS: false });
    await expect(service.ligar(tx, ator, 'PONTO')).rejects.toThrow(
      'PONTO exige PESSOAS ligado',
    );
    expect(upsert).not.toHaveBeenCalled();
  });

  it('desligar PESSOAS com PONTO ligado: 409', async () => {
    const { service, tx, upsert } = montar({
      PESSOAS: true,
      FERIAS: false,
      PONTO: true,
    });
    await expect(service.desligar(tx, ator, 'PESSOAS')).rejects.toThrow(
      'PESSOAS nao pode ser desligado com PONTO ligado',
    );
    expect(upsert).not.toHaveBeenCalled();
  });
});

describe('ModulosService: FERIAS depende de PESSOAS', () => {
  it('ligar FERIAS sem PESSOAS ativo: 409, nada gravado', async () => {
    const { service, tx, upsert, auditCreate } = montar({ PESSOAS: false });
    await expect(service.ligar(tx, ator, 'FERIAS')).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(upsert).not.toHaveBeenCalled();
    expect(auditCreate).not.toHaveBeenCalled();
  });

  it('ligar FERIAS com PESSOAS ativo: liga', async () => {
    const { service, tx, upsert } = montar({ PESSOAS: true });
    await service.ligar(tx, ator, 'FERIAS');
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({ update: { ativo: true } }),
    );
  });

  it('desligar PESSOAS com FERIAS ligado: 409 (checa todos os dependentes)', async () => {
    const { service, tx, upsert } = montar({
      PESSOAS: true,
      ADMISSAO: false,
      FERIAS: true,
    });
    await expect(service.desligar(tx, ator, 'PESSOAS')).rejects.toThrow(
      'PESSOAS nao pode ser desligado com FERIAS ligado',
    );
    expect(upsert).not.toHaveBeenCalled();
  });

  it('desligar PESSOAS sem dependentes ligados: desliga', async () => {
    const { service, tx, upsert } = montar({
      PESSOAS: true,
      ADMISSAO: false,
      FERIAS: false,
    });
    await service.desligar(tx, ator, 'PESSOAS');
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({ update: { ativo: false } }),
    );
  });
});
