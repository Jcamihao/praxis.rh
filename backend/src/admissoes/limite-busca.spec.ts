import { LimiteExcedidoException } from '../comum/limite-excedido';
import { LimiteTentativasService } from '../limite-tentativas/limite-tentativas.guard';
import { LimiteBusca, MAX_BUSCAS_POR_MINUTO } from './limite-busca';

const AGORA = new Date('2026-12-03T12:00:00.000Z');
const UM_MINUTO_MS = 60 * 1000;
const USUARIO_A = '11111111-1111-4111-8111-111111111111';
const USUARIO_B = '22222222-2222-4222-8222-222222222222';

function montar(): LimiteBusca {
  return new LimiteBusca(new LimiteTentativasService());
}

function esgotar(limite: LimiteBusca, usuarioId: string): void {
  for (let i = 0; i < MAX_BUSCAS_POR_MINUTO; i++) limite.contar(usuarioId);
}

function esperaDaRecusa(limite: LimiteBusca, usuarioId: string): number {
  try {
    limite.contar(usuarioId);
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

describe('LimiteBusca.contar', () => {
  it('sao 60 buscas por usuario por minuto', () => {
    expect(MAX_BUSCAS_POR_MINUTO).toBe(60);
  });

  it('deixa passar 60 buscas no mesmo minuto', () => {
    const limite = montar();
    expect(() => esgotar(limite, USUARIO_A)).not.toThrow();
  });

  it('a 61a busca no mesmo minuto lanca LimiteExcedidoException', () => {
    const limite = montar();
    esgotar(limite, USUARIO_A);
    expect(() => limite.contar(USUARIO_A)).toThrow(LimiteExcedidoException);
  });

  it('a recusa informa a espera em segundos, dentro do minuto', () => {
    const limite = montar();
    esgotar(limite, USUARIO_A);
    const espera = esperaDaRecusa(limite, USUARIO_A);
    expect(espera).toBeGreaterThanOrEqual(1);
    expect(espera).toBeLessThanOrEqual(60);
  });

  it('o limite e por usuario: outro usuario continua liberado', () => {
    const limite = montar();
    esgotar(limite, USUARIO_A);
    expect(() => limite.contar(USUARIO_B)).not.toThrow();
  });

  it('passado o minuto, o usuario volta a buscar', () => {
    const limite = montar();
    esgotar(limite, USUARIO_A);
    jest.setSystemTime(AGORA.getTime() + UM_MINUTO_MS + 1000);
    expect(() => limite.contar(USUARIO_A)).not.toThrow();
  });

  it('conta na chave bus:<usuarioId>', () => {
    const servico = new LimiteTentativasService();
    const registrar = jest.spyOn(servico, 'registrarFalha');
    new LimiteBusca(servico).contar(USUARIO_A);
    expect(registrar).toHaveBeenCalledWith([`bus:${USUARIO_A}`], UM_MINUTO_MS);
  });
});
