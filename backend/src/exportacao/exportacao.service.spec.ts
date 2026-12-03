import { randomUUID } from 'node:crypto';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { PessoasService } from '../pessoas/pessoas.service';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { LimiteExcedidoException } from '../comum/limite-excedido';
import { LimiteTentativasService } from '../limite-tentativas/limite-tentativas.guard';
import { ExportacaoService } from './exportacao.service';
import { LimiteExportacao } from './limite-exportacao';

const escritorioId = randomUUID();
const usuarioId = randomUUID();
const admissaoId = randomUUID();
const pessoaId = randomUUID();
const AGORA = new Date('2026-12-03T12:00:00.000Z');
const PESSOA = {
  id: pessoaId,
  nome: 'Maria Teste',
  cpf: '52998224725',
  rg: '12.345.678-9',
  nascimento: '1990-05-17',
  endereco: 'Rua A, 10',
  telefone: '11999990000',
};
const CSV_LINHA =
  'Praxis Ltda,Maria Teste,52998224725,12.345.678-9,1990-05-17,"Rua A, 10",11999990000,Analista,2027-01-04';

type Inicial = {
  status: string | null;
  empresaAusente?: boolean;
  updateCount?: number;
  auditoriaFalha?: boolean;
};

let eventos: string[] = [];

function montar(inicial: Inicial, pessoa: typeof PESSOA = PESSOA) {
  const estado = { status: inicial.status };
  const updateMany = jest.fn((args: { data: { status: string } }) => {
    eventos.push('update');
    if (inicial.updateCount === 0) return Promise.resolve({ count: 0 });
    estado.status = args.data.status;
    return Promise.resolve({ count: 1 });
  });
  const auditoriaCreate = jest.fn(() => {
    eventos.push('auditoria');
    return inicial.auditoriaFalha
      ? Promise.reject(new Error('falha de gravacao'))
      : Promise.resolve({});
  });
  const findFirst = jest.fn(() => {
    eventos.push('leitura');
    return Promise.resolve({
      cargo: 'Analista',
      dataInicio: new Date('2027-01-04T00:00:00.000Z'),
      pessoaId,
      empresa: inicial.empresaAusente ? null : { nome: 'Praxis Ltda' },
    });
  });
  const tx = {
    $queryRaw: jest.fn(() => {
      eventos.push('trava');
      return Promise.resolve(
        estado.status === null ? [] : [{ status: estado.status }],
      );
    }),
    admissao: {
      findFirst,
      updateMany,
    },
    auditoria: { create: auditoriaCreate },
  };
  const tenantRun = jest.fn(
    (_escritorio: string, fn: (t: typeof tx) => Promise<unknown>) => fn(tx),
  );
  const tenant = { run: tenantRun } as unknown as TenantPrismaService;
  const pessoasLer = jest.fn(() => {
    eventos.push('pessoa');
    return Promise.resolve(pessoa);
  });
  const pessoas = { ler: pessoasLer };
  const limite = new LimiteExportacao(new LimiteTentativasService());
  const service = new ExportacaoService(
    tenant,
    new AuditoriaService(),
    pessoas as unknown as PessoasService,
    limite,
  );
  return {
    service,
    estado,
    findFirst,
    updateMany,
    auditoriaCreate,
    pessoasLer,
    tenantRun,
  };
}

// expect.objectContaining devolve any: o helper tipa o valor como unknown para o lint.
function casandoCom(valores: object): unknown {
  return expect.objectContaining(valores);
}

async function erroDe(promessa: Promise<unknown>): Promise<unknown> {
  try {
    await promessa;
  } catch (erro) {
    return erro;
  }
  throw new Error('esperava erro');
}

beforeEach(() => {
  eventos = [];
  jest.useFakeTimers().setSystemTime(AGORA);
});

afterEach(() => {
  jest.useRealTimers();
});

describe('ExportacaoService.exportar: COMPLETA', () => {
  it('marca EXPORTADA com data e usuario, audita e devolve o CSV', async () => {
    const { service, estado, updateMany, auditoriaCreate } = montar({
      status: 'COMPLETA',
    });
    const resultado = await service.exportar(
      escritorioId,
      usuarioId,
      admissaoId,
    );
    expect(updateMany).toHaveBeenCalledWith({
      where: { id: admissaoId, escritorioId, status: 'COMPLETA' },
      data: {
        status: 'EXPORTADA',
        exportadoEm: AGORA,
        exportadoPorId: usuarioId,
      },
    });
    expect(estado.status).toBe('EXPORTADA');
    expect(auditoriaCreate).toHaveBeenCalledWith({
      data: {
        escritorioId,
        usuarioId,
        acao: 'EXPOROU',
        alvo: `Admissao:${admissaoId}`,
      },
    });
    expect(resultado.nomeArquivo).toBe(`admissao-${admissaoId}.csv`);
    expect(resultado.csv).toContain(CSV_LINHA);
  });

  it('segue a ordem trava, leitura, pessoa, update e auditoria', async () => {
    const { service } = montar({ status: 'COMPLETA' });
    await service.exportar(escritorioId, usuarioId, admissaoId);
    expect(eventos).toEqual([
      'trava',
      'leitura',
      'pessoa',
      'update',
      'auditoria',
    ]);
  });

  it('le a admissao filtrando por id e escritorio do token', async () => {
    const { service, findFirst } = montar({ status: 'COMPLETA' });
    await service.exportar(escritorioId, usuarioId, admissaoId);
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: casandoCom({ id: admissaoId, escritorioId }),
      }),
    );
  });

  it('a marca filtra por id, escritorio e status COMPLETA', async () => {
    const { service, updateMany } = montar({ status: 'COMPLETA' });
    await service.exportar(escritorioId, usuarioId, admissaoId);
    expect(updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: casandoCom({ id: admissaoId, escritorioId, status: 'COMPLETA' }),
      }),
    );
  });

  it('le a pessoa pelo servico de pessoas, no escritorio do token', async () => {
    const { service, pessoasLer } = montar({ status: 'COMPLETA' });
    await service.exportar(escritorioId, usuarioId, admissaoId);
    expect(pessoasLer).toHaveBeenCalledWith(
      expect.anything(),
      escritorioId,
      pessoaId,
    );
  });

  it('usa um unico tenant.run com o usuario do token', async () => {
    const { service, tenantRun } = montar({ status: 'COMPLETA' });
    await service.exportar(escritorioId, usuarioId, admissaoId);
    expect(tenantRun).toHaveBeenCalledTimes(1);
    expect(tenantRun).toHaveBeenCalledWith(escritorioId, expect.any(Function), {
      usuarioId,
    });
  });

  it('segunda exportacao concorrente (update com count 0) responde 409 sem segunda marca', async () => {
    const { service, auditoriaCreate } = montar({
      status: 'COMPLETA',
      updateCount: 0,
    });
    const erro = await erroDe(
      service.exportar(escritorioId, usuarioId, admissaoId),
    );
    expect(erro).toBeInstanceOf(ConflictException);
    expect(auditoriaCreate).not.toHaveBeenCalled();
  });

  it('falha na auditoria propaga o erro e nao devolve CSV', async () => {
    const { service } = montar({ status: 'COMPLETA', auditoriaFalha: true });
    await expect(
      service.exportar(escritorioId, usuarioId, admissaoId),
    ).rejects.toThrow('falha de gravacao');
  });
});

describe('ExportacaoService.exportar: EXPORTADA (baixar de novo)', () => {
  it('devolve o CSV sem mudar o estado e audita de novo', async () => {
    const { service, updateMany, auditoriaCreate } = montar({
      status: 'EXPORTADA',
    });
    const resultado = await service.exportar(
      escritorioId,
      usuarioId,
      admissaoId,
    );
    expect(updateMany).not.toHaveBeenCalled();
    expect(auditoriaCreate).toHaveBeenCalledTimes(1);
    expect(resultado.csv).toContain(CSV_LINHA);
  });
});

describe('ExportacaoService.exportar: estados e inexistencia', () => {
  it.each(['AGUARDANDO_CANDIDATO', 'EM_CONFERENCIA', 'CANCELADA'])(
    '%s: 409 "admissao nao esta completa" sem ler a pessoa',
    async (status) => {
      const { service, pessoasLer, auditoriaCreate } = montar({ status });
      const erro = await erroDe(
        service.exportar(escritorioId, usuarioId, admissaoId),
      );
      expect(erro).toBeInstanceOf(ConflictException);
      expect(pessoasLer).not.toHaveBeenCalled();
      expect(auditoriaCreate).not.toHaveBeenCalled();
    },
  );

  it('admissao inexistente ou de outro escritorio: 404 "nao encontrado"', async () => {
    const { service } = montar({ status: null });
    const erro = await erroDe(
      service.exportar(escritorioId, usuarioId, admissaoId),
    );
    expect(erro).toBeInstanceOf(NotFoundException);
    expect((erro as NotFoundException).message).toBe('nao encontrado');
  });

  it('empresa inexistente: 404 "nao encontrado"', async () => {
    const { service } = montar({ status: 'COMPLETA', empresaAusente: true });
    const erro = await erroDe(
      service.exportar(escritorioId, usuarioId, admissaoId),
    );
    expect(erro).toBeInstanceOf(NotFoundException);
  });

  it('campos opcionais nulos saem como celula vazia', async () => {
    const semOpcionais = {
      ...PESSOA,
      cpf: null,
      rg: null,
      nascimento: null,
      endereco: null,
      telefone: null,
    } as unknown as typeof PESSOA;
    const { service } = montar({ status: 'COMPLETA' }, semOpcionais);
    const resultado = await service.exportar(
      escritorioId,
      usuarioId,
      admissaoId,
    );
    expect(resultado.csv).toContain(
      'Praxis Ltda,Maria Teste,,,,,,Analista,2027-01-04',
    );
  });

  it('erro nao ecoa valor de campo da pessoa', async () => {
    const { service } = montar({ status: 'CANCELADA' });
    const erro = await erroDe(
      service.exportar(escritorioId, usuarioId, admissaoId),
    );
    const corpo = JSON.stringify((erro as ConflictException).getResponse());
    for (const valor of [PESSOA.nome, PESSOA.cpf, PESSOA.endereco, PESSOA.rg]) {
      expect(corpo).not.toContain(valor);
    }
  });
});

describe('ExportacaoService.exportar: limite por hora', () => {
  it('a 31a exportacao do usuario lanca 429 antes de tocar no banco', async () => {
    const { service, tenantRun } = montar({ status: 'EXPORTADA' });
    for (let i = 0; i < 30; i++) {
      await service.exportar(escritorioId, usuarioId, admissaoId);
    }
    const erro = await erroDe(
      service.exportar(escritorioId, usuarioId, admissaoId),
    );
    expect(erro).toBeInstanceOf(LimiteExcedidoException);
    expect(tenantRun).toHaveBeenCalledTimes(30);
  });
});
