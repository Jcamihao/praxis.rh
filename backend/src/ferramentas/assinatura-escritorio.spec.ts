import { Prisma } from '@prisma/client';
import { ErroDeRegraFatura } from '../cobranca/dominio/regras-fatura';
import { ErroDeUso } from './criar-escritorio';
import {
  codigoDeSaida,
  ErroDeEstado,
  executar,
  lerArgumentos,
} from './assinatura-escritorio';

const UUID = '6f1c2a3e-1111-4222-8333-444455556666';
const ENV = {};
const AGORA = new Date('2026-12-20T12:00:00.000Z');

// Cliente falso: o tx responde conforme a consulta; cada gravacao fica registrada.
function clienteFalso(linhasDaTrava: { id: string; situacao: string }[]) {
  const tx = {
    $queryRaw: jest.fn((strings: TemplateStringsArray) =>
      strings.join('?').includes('FOR NO KEY UPDATE')
        ? Promise.resolve(linhasDaTrava)
        : Promise.resolve([]),
    ),
    escritorio: {
      findUnique: jest.fn().mockResolvedValue({ id: UUID }),
    },
    assinatura: {
      findUnique: jest.fn().mockResolvedValue({ id: 'ass-1' }),
      create: jest.fn(),
      update: jest.fn(),
    },
    fatura: {
      findFirst: jest.fn().mockResolvedValue(null),
      create: jest.fn(),
      update: jest.fn(),
    },
    auditoria: { create: jest.fn() },
  };
  const cliente = {
    $transaction: (fn: (t: typeof tx) => Promise<unknown>) => fn(tx),
    $disconnect: jest.fn().mockResolvedValue(undefined),
  };
  return { cliente, tx };
}

describe('lerArgumentos (escritorio:assinatura)', () => {
  it('criar sem --situacao vira ATIVA', () => {
    expect(
      lerArgumentos(['criar', '--escritorio', UUID, '--plano', 'STARTER']),
    ).toEqual({
      tipo: 'criar',
      escritorioId: UUID,
      plano: 'STARTER',
      situacao: 'ATIVA',
    });
  });

  it('fatura aceita url https e valor inteiro', () => {
    expect(
      lerArgumentos([
        'fatura',
        '--escritorio',
        UUID,
        '--competencia',
        '2026-12',
        '--valor-centavos',
        '9900',
        '--vencimento',
        '2026-12-10',
        '--url-pagamento',
        'https://pagamento.test/x',
      ]),
    ).toMatchObject({
      tipo: 'fatura',
      valorCentavos: 9900,
      vencimento: '2026-12-10',
    });
  });

  it('sem subcomando, subcomando desconhecido ou sem --escritorio: erro de uso', () => {
    expect(() => lerArgumentos([])).toThrow(ErroDeUso);
    expect(() => lerArgumentos(['apagar', '--escritorio', UUID])).toThrow(
      ErroDeUso,
    );
    expect(() => lerArgumentos(['criar', '--plano', 'STARTER'])).toThrow(
      ErroDeUso,
    );
  });

  it('flag desconhecida ou repetida: erro de uso', () => {
    expect(() =>
      lerArgumentos([
        'criar',
        '--escritorio',
        UUID,
        '--plano',
        'X',
        '--valor',
        '1',
      ]),
    ).toThrow(ErroDeUso);
    expect(() =>
      lerArgumentos([
        'criar',
        '--escritorio',
        UUID,
        '--plano',
        'X',
        '--plano',
        'Y',
      ]),
    ).toThrow(ErroDeUso);
  });

  it('valor invalido vira erro de regra sem ecoar o valor', () => {
    const erro: unknown = (() => {
      try {
        lerArgumentos([
          'fatura',
          '--escritorio',
          UUID,
          '--competencia',
          '2026-12',
          '--valor-centavos',
          'segredo-99',
          '--vencimento',
          '2026-12-10',
        ]);
      } catch (e) {
        return e;
      }
      return null;
    })();
    expect(erro).toBeInstanceOf(ErroDeRegraFatura);
    expect((erro as Error).message).not.toContain('segredo-99');
  });

  it('escritorio invalido: erro sem eco', () => {
    expect(() =>
      lerArgumentos(['criar', '--escritorio', 'segredo-123', '--plano', 'X']),
    ).toThrow(ErroDeUso);
  });
});

describe('executar (escritorio:assinatura) com cliente falso', () => {
  it('criar com assinatura ja existente: recusa, sem create', async () => {
    const { cliente, tx } = clienteFalso([]);
    await expect(
      executar(
        ['criar', '--escritorio', UUID, '--plano', 'STARTER'],
        ENV,
        cliente as never,
        AGORA,
      ),
    ).rejects.toBeInstanceOf(ErroDeEstado);
    expect(tx.assinatura.create).not.toHaveBeenCalled();
  });

  it('paga em fatura ja paga: informa, sem update', async () => {
    const { cliente, tx } = clienteFalso([{ id: 'ass-1', situacao: 'ATIVA' }]);
    tx.fatura.findFirst.mockResolvedValue({
      id: 'fat-1',
      situacao: 'PAGA',
      vencimentoEm: new Date('2026-12-10T00:00:00.000Z'),
    });
    const linha = await executar(
      ['paga', '--escritorio', UUID, '--competencia', '2026-12'],
      ENV,
      cliente as never,
      AGORA,
    );
    expect(linha).toBe('fatura ja paga: id=fat-1 competencia=2026-12');
    expect(tx.fatura.update).not.toHaveBeenCalled();
  });

  it('cancelar fatura paga: recusa, sem update', async () => {
    const { cliente, tx } = clienteFalso([{ id: 'ass-1', situacao: 'ATIVA' }]);
    tx.fatura.findFirst.mockResolvedValue({
      id: 'fat-1',
      situacao: 'PAGA',
      vencimentoEm: new Date('2026-12-10T00:00:00.000Z'),
    });
    await expect(
      executar(
        [
          'cancelar-fatura',
          '--escritorio',
          UUID,
          '--competencia',
          '2026-12',
          '--motivo',
          'x',
        ],
        ENV,
        cliente as never,
        AGORA,
      ),
    ).rejects.toBeInstanceOf(ErroDeEstado);
    expect(tx.fatura.update).not.toHaveBeenCalled();
  });
});

describe('executar: corrida na criacao', () => {
  it('violacao de unicidade (P2002) vira recusa de estado, sem vazar o erro do banco', async () => {
    const { cliente } = clienteFalso([]);
    const falha = new Prisma.PrismaClientKnownRequestError('segredo-do-banco', {
      code: 'P2002',
      clientVersion: 'x',
    });
    cliente.$transaction = () => Promise.reject(falha);
    const resultado = executar(
      ['criar', '--escritorio', UUID, '--plano', 'STARTER'],
      ENV,
      cliente as never,
      AGORA,
    );
    await expect(resultado).rejects.toBeInstanceOf(ErroDeEstado);
    await expect(resultado).rejects.not.toThrow(/segredo-do-banco/);
  });
});

describe('codigoDeSaida', () => {
  it('uso e regra: 2; estado: 3; demais: 1', () => {
    expect(codigoDeSaida(new ErroDeUso('x'))).toBe(2);
    expect(codigoDeSaida(new ErroDeRegraFatura('x'))).toBe(2);
    expect(codigoDeSaida(new ErroDeEstado('x'))).toBe(3);
    expect(codigoDeSaida(new Error('x'))).toBe(1);
  });
});
