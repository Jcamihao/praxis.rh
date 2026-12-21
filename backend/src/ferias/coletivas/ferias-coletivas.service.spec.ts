import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { AuditoriaService } from '../../auditoria/auditoria.service';
import { AplicarFeriasColetivasService } from './aplicar-ferias-coletivas.service';
import { FeriasColetivasService } from './ferias-coletivas.service';

const ESC = randomUUID();
const USU = randomUUID();
const EMP = randomUUID();
const ID = randomUUID();
const AGORA = new Date('2026-06-01T15:00:00Z');
const dia = (s: string) => new Date(`${s}T00:00:00Z`);

type Opcoes = {
  empresaExiste?: boolean;
  campanha?: Partial<Record<string, unknown>>;
  existentes?: { inicio: Date; fim: Date }[];
  vinculos?: unknown[];
  ocupadas?: unknown[];
  dpAtivo?: boolean;
  afastamentos?: { inicio: Date; fim: Date | null }[];
};

// tx falso: a campanha (com lock), os vinculos da empresa e as ausencias que ocupam. Grava em memoria.
function montar(opcoes: Opcoes = {}) {
  const campanha = {
    id: ID,
    empresaClienteId: EMP,
    inicio: dia('2026-03-10'),
    fim: dia('2026-03-20'),
    situacao: 'PLANEJADA',
    avisoMinisterioEm: null,
    avisoSindicatoEm: null,
    avisoLocalEm: null,
    criadoEm: AGORA,
    aplicadoEm: null,
    canceladoEm: null,
    ...opcoes.campanha,
  };
  const tx = {
    $queryRaw: jest.fn(() =>
      Promise.resolve(opcoes.empresaExiste === false ? [] : [{ id: ID }]),
    ),
    empresaCliente: { findFirst: jest.fn(() => Promise.resolve({ id: EMP })) },
    feriasColetivas: {
      findFirst: jest.fn(() => Promise.resolve(campanha)),
      findMany: jest.fn(() => Promise.resolve(opcoes.existentes ?? [])),
      create: jest.fn(({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve({ ...campanha, ...data, id: ID, criadoEm: AGORA }),
      ),
      updateMany: jest.fn(() => Promise.resolve({ count: 1 })),
    },
    vinculo: {
      findMany: jest.fn(() => Promise.resolve(opcoes.vinculos ?? [])),
    },
    ausencia: {
      findMany: jest.fn(() => Promise.resolve(opcoes.ocupadas ?? [])),
      createMany: jest.fn<
        Promise<{ count: number }>,
        [{ data: Record<string, unknown>[] }]
      >(() => Promise.resolve({ count: 0 })),
      updateMany: jest.fn(() => Promise.resolve({ count: 2 })),
      count: jest.fn(() => Promise.resolve(1)),
    },
    afastamento: {
      findMany: jest.fn(() => Promise.resolve(opcoes.afastamentos ?? [])),
    },
    auditoria: { create: jest.fn(() => Promise.resolve({})) },
  };
  const modulos = {
    estaAtivo: jest.fn(() => Promise.resolve(opcoes.dpAtivo ?? false)),
  };
  const tenant = {
    run: jest.fn((_e: string, fn: (t: unknown) => unknown) => fn(tx)),
  };
  const auditoria = new AuditoriaService();
  return {
    tx,
    campanhas: new FeriasColetivasService(
      tenant as never,
      auditoria,
      () => AGORA,
      modulos as never,
    ),
    aplicacao: new AplicarFeriasColetivasService(
      tenant as never,
      auditoria,
      () => AGORA,
      modulos as never,
    ),
  };
}

const criarDto = {
  empresaClienteId: EMP,
  inicio: '2026-03-10',
  fim: '2026-03-20',
};

describe('FeriasColetivasService.criar', () => {
  it('cria campanha PLANEJADA e audita CRIOU', async () => {
    const { campanhas, tx } = montar();
    const dto = await campanhas.criar(ESC, USU, criarDto);
    expect(dto.situacao).toBe('PLANEJADA');
    expect(dto.inicio).toBe('2026-03-10');
    expect(tx.feriasColetivas.create).toHaveBeenCalled();
    expect(tx.auditoria.create).toHaveBeenCalled();
  });

  it('empresa de outro escritorio = 404 generico', async () => {
    const { campanhas } = montar({ empresaExiste: false });
    await expect(campanhas.criar(ESC, USU, criarDto)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('terceiro periodo no ano = 400', async () => {
    const { campanhas } = montar({
      existentes: [
        { inicio: dia('2026-01-05'), fim: dia('2026-01-20') },
        { inicio: dia('2026-07-01'), fim: dia('2026-07-15') },
      ],
    });
    await expect(campanhas.criar(ESC, USU, criarDto)).rejects.toThrow(
      'limite de 2 periodos coletivos por ano civil atingido',
    );
  });

  it('data invalida = 400 com texto fixo, sem eco', async () => {
    const { campanhas } = montar();
    await expect(
      campanhas.criar(ESC, USU, { ...criarDto, inicio: '2026-02-30' }),
    ).rejects.toThrow(new BadRequestException('inicio invalido'));
  });
});

describe('FeriasColetivasService.registrarAviso', () => {
  it('data futura = 400', async () => {
    const { campanhas } = montar();
    await expect(
      campanhas.registrarAviso(ESC, USU, ID, {
        destinatario: 'LOCAL',
        em: '2026-06-02',
      }),
    ).rejects.toThrow('data do aviso nao pode ser futura');
  });

  it('campanha aplicada nao aceita aviso = 409', async () => {
    const { campanhas } = montar({ campanha: { situacao: 'APLICADA' } });
    await expect(
      campanhas.registrarAviso(ESC, USU, ID, {
        destinatario: 'LOCAL',
        em: '2026-05-01',
      }),
    ).rejects.toThrow(ConflictException);
  });
});

describe('FeriasColetivasService.cancelar', () => {
  it('campanha aplicada cancela so as PREVISTA e conta as REGISTRADA', async () => {
    const { campanhas, tx } = montar({ campanha: { situacao: 'APLICADA' } });
    const dto = await campanhas.cancelar(ESC, USU, ID);
    expect(tx.ausencia.updateMany).toHaveBeenCalledTimes(1);
    expect(dto.ausenciasCanceladas).toBe(2);
    expect(dto.ausenciasRegistradas).toBe(1);
  });

  it('ja cancelada nao muda nada (idempotente)', async () => {
    const { campanhas, tx } = montar({ campanha: { situacao: 'CANCELADA' } });
    const dto = await campanhas.cancelar(ESC, USU, ID);
    expect(tx.ausencia.updateMany).not.toHaveBeenCalled();
    expect(tx.feriasColetivas.updateMany).not.toHaveBeenCalled();
    expect(dto.ausenciasCanceladas).toBe(0);
  });
});

describe('AplicarFeriasColetivasService.aplicar', () => {
  const vinculos = [
    {
      id: 'integral',
      empresaClienteId: EMP,
      dataAdmissao: dia('2020-01-01'),
      dataDesligamento: null,
    },
    {
      id: 'proporcional',
      empresaClienteId: EMP,
      dataAdmissao: dia('2026-01-01'),
      dataDesligamento: null,
    },
    {
      id: 'saiu-no-meio',
      empresaClienteId: EMP,
      dataAdmissao: dia('2020-01-01'),
      dataDesligamento: dia('2026-03-15'),
    },
    {
      id: 'com-conflito',
      empresaClienteId: EMP,
      dataAdmissao: dia('2020-01-01'),
      dataDesligamento: null,
    },
    {
      id: 'outra-empresa',
      empresaClienteId: randomUUID(),
      dataAdmissao: dia('2020-01-01'),
      dataDesligamento: null,
    },
  ];

  it('cria uma ausencia PREVISTA COLETIVA por vinculo elegivel sem conflito', async () => {
    const { aplicacao, tx } = montar({
      vinculos,
      ocupadas: [
        {
          vinculoId: 'com-conflito',
          inicio: dia('2026-03-12'),
          fim: dia('2026-03-13'),
          feriasColetivasId: null,
        },
      ],
    });
    const recibo = await aplicacao.aplicar(ESC, USU, ID);
    const linhas = tx.ausencia.createMany.mock.calls[0][0].data;
    expect(linhas.map((l) => l.vinculoId)).toEqual([
      'integral',
      'proporcional',
    ]);
    expect(linhas[0]).toMatchObject({
      tipo: 'FERIAS',
      situacao: 'PREVISTA',
      origem: 'COLETIVA',
      feriasColetivasId: ID,
      criadoPorId: USU,
    });
    expect(recibo).toMatchObject({
      situacao: 'APLICADA',
      criadas: 2,
      proporcionais: 1,
      comConflito: 1,
      inelegiveis: 1,
    });
    expect(tx.feriasColetivas.updateMany).toHaveBeenCalledTimes(1);
  });

  it('segunda chamada devolve o recibo sem recriar ausencias', async () => {
    const { aplicacao, tx } = montar({
      campanha: { situacao: 'APLICADA', aplicadoEm: AGORA },
      vinculos,
      ocupadas: [
        {
          vinculoId: 'integral',
          inicio: dia('2026-03-10'),
          fim: dia('2026-03-20'),
          feriasColetivasId: ID,
        },
        {
          vinculoId: 'com-conflito',
          inicio: dia('2026-03-12'),
          fim: dia('2026-03-13'),
          feriasColetivasId: null,
        },
      ],
    });
    const recibo = await aplicacao.aplicar(ESC, USU, ID);
    expect(tx.ausencia.createMany).not.toHaveBeenCalled();
    expect(tx.feriasColetivas.updateMany).not.toHaveBeenCalled();
    expect(recibo).toMatchObject({
      criadas: 1,
      comConflito: 2,
      inelegiveis: 1,
    });
  });

  it('recibo fecha a conta: criadas + comConflito + inelegiveis = candidatos da empresa', async () => {
    const { aplicacao } = montar({
      vinculos: vinculos.filter((v) => v.empresaClienteId === EMP),
      ocupadas: [
        {
          vinculoId: 'com-conflito',
          inicio: dia('2026-03-12'),
          fim: dia('2026-03-13'),
          feriasColetivasId: null,
        },
      ],
    });
    const r = await aplicacao.aplicar(ESC, USU, ID);
    expect(r.criadas + r.comConflito + r.inelegiveis).toBe(4);
  });

  it('DP ligado: vinculo com afastamento no periodo vai para comConflito e nao recebe ferias', async () => {
    const { aplicacao, tx } = montar({
      vinculos,
      dpAtivo: true,
      afastamentos: [{ inicio: dia('2026-03-01'), fim: null }],
    });
    const recibo = await aplicacao.aplicar(ESC, USU, ID);
    expect(tx.ausencia.createMany).not.toHaveBeenCalled();
    expect(recibo).toMatchObject({
      criadas: 0,
      comConflito: 3,
      inelegiveis: 1,
    });
  });

  it('DP desligado: afastamento nao barra (comportamento das ausencias individuais)', async () => {
    const { aplicacao, tx } = montar({
      vinculos,
      dpAtivo: false,
      afastamentos: [{ inicio: dia('2026-03-01'), fim: null }],
    });
    const recibo = await aplicacao.aplicar(ESC, USU, ID);
    expect(tx.ausencia.createMany).toHaveBeenCalled();
    expect(recibo.criadas).toBe(3);
  });

  it('vinculo desligado no meio do periodo nunca entra, mesmo sem conflito', async () => {
    const { aplicacao, tx } = montar({ vinculos });
    await aplicacao.aplicar(ESC, USU, ID);
    const ids = tx.ausencia.createMany.mock.calls[0][0].data.map(
      (l) => l.vinculoId,
    );
    expect(ids).not.toContain('saiu-no-meio');
  });

  it('so busca vinculos da empresa da campanha, no escritorio do token', async () => {
    const { aplicacao, tx } = montar({ vinculos });
    await aplicacao.aplicar(ESC, USU, ID);
    expect(tx.vinculo.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          escritorioId: ESC,
          empresaClienteId: EMP,
        }),
      }),
    );
  });

  it('campanha cancelada = 409', async () => {
    const { aplicacao } = montar({ campanha: { situacao: 'CANCELADA' } });
    await expect(aplicacao.aplicar(ESC, USU, ID)).rejects.toThrow(
      ConflictException,
    );
  });
});
