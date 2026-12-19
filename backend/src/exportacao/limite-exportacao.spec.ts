import { LimiteExcedidoException } from '../comum/limite-excedido';
import { LimiteTentativasService } from '../limite-tentativas/limite-tentativas.guard';
import { LimiteExportacao, type RecursoExportacao } from './limite-exportacao';

const AGORA = new Date('2026-12-03T12:00:00.000Z');
const UMA_HORA_MS = 60 * 60 * 1000;
const USUARIO_A = '11111111-1111-4111-8111-111111111111';
const USUARIO_B = '22222222-2222-4222-8222-222222222222';

function montar(): LimiteExportacao {
  return new LimiteExportacao(new LimiteTentativasService());
}

function esgotar(limite: LimiteExportacao, usuarioId: string): void {
  for (let i = 0; i < 30; i++) limite.contar(usuarioId);
}

function esperaDaRecusa(
  limite: LimiteExportacao,
  usuarioId: string,
  recurso?: RecursoExportacao,
): number {
  try {
    limite.contar(usuarioId, recurso);
  } catch (erro) {
    if (erro instanceof LimiteExcedidoException) return erro.esperaSegundos;
    throw erro;
  }
  throw new Error('esperado LimiteExcedidoException');
}

beforeEach(() => {
  jest.useFakeTimers().setSystemTime(AGORA);
});

afterEach(() => {
  jest.useRealTimers();
});

describe('LimiteExportacao.contar', () => {
  it('deixa passar 30 exportacoes na mesma hora', () => {
    const limite = montar();
    expect(() => esgotar(limite, USUARIO_A)).not.toThrow();
  });

  it('a 31a exportacao na mesma hora lanca LimiteExcedidoException', () => {
    const limite = montar();
    esgotar(limite, USUARIO_A);
    expect(() => limite.contar(USUARIO_A)).toThrow(LimiteExcedidoException);
  });

  it('a recusa informa a espera em segundos, dentro da hora', () => {
    const limite = montar();
    esgotar(limite, USUARIO_A);
    const espera = esperaDaRecusa(limite, USUARIO_A);
    expect(espera).toBeGreaterThanOrEqual(1);
    expect(espera).toBeLessThanOrEqual(UMA_HORA_MS / 1000);
  });

  it('o limite e por usuario: outro usuario do mesmo escritorio continua liberado', () => {
    const limite = montar();
    esgotar(limite, USUARIO_A);
    expect(() => limite.contar(USUARIO_B)).not.toThrow();
  });

  it('passada a hora, o usuario volta a exportar', () => {
    const limite = montar();
    esgotar(limite, USUARIO_A);
    jest.setSystemTime(AGORA.getTime() + UMA_HORA_MS + 1000);
    expect(() => limite.contar(USUARIO_A)).not.toThrow();
  });
});

describe('LimiteExportacao: recurso FOLHA', () => {
  it('tem limite proprio: esgotar a admissao nao bloqueia a folha', () => {
    const limite = montar();
    for (let i = 0; i < 30; i++) limite.contar(USUARIO_A);
    expect(() => limite.contar(USUARIO_A, 'FOLHA')).not.toThrow();
  });

  it('a 31a exportacao de folha na hora lanca LimiteExcedidoException', () => {
    const limite = montar();
    for (let i = 0; i < 30; i++) limite.contar(USUARIO_A, 'FOLHA');
    expect(() => limite.contar(USUARIO_A, 'FOLHA')).toThrow(
      LimiteExcedidoException,
    );
  });

  it('o recurso FOLHA tem o mesmo maximo e a mesma janela da admissao', () => {
    const limite = montar();
    for (let i = 0; i < 30; i++) limite.contar(USUARIO_A, 'FOLHA');
    const espera = esperaDaRecusa(limite, USUARIO_A, 'FOLHA');
    expect(espera).toBeGreaterThanOrEqual(1);
    expect(espera).toBeLessThanOrEqual(UMA_HORA_MS / 1000);
    jest.setSystemTime(AGORA.getTime() + UMA_HORA_MS + 1000);
    expect(() => limite.contar(USUARIO_A, 'FOLHA')).not.toThrow();
  });
});

describe('LimiteExportacao: recurso DOSSIE_DESLIGAMENTO', () => {
  it('tem contador proprio: esgotar a admissao nao bloqueia o dossie', () => {
    const limite = montar();
    esgotar(limite, USUARIO_A);
    expect(() => limite.contar(USUARIO_A, 'DOSSIE_DESLIGAMENTO')).not.toThrow();
  });

  it('a 31a consulta de dossie na hora lanca LimiteExcedidoException', () => {
    const limite = montar();
    for (let i = 0; i < 30; i++)
      limite.contar(USUARIO_A, 'DOSSIE_DESLIGAMENTO');
    expect(() => limite.contar(USUARIO_A, 'DOSSIE_DESLIGAMENTO')).toThrow(
      LimiteExcedidoException,
    );
  });
});
