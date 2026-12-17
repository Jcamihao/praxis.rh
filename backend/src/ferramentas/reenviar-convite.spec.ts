import { ErroDeUso } from './criar-escritorio';
import { executar, formatarSaida, lerArgumentos } from './reenviar-convite';

const UUID = '6f1c2a3e-1111-4222-8333-444455556666';
const BASE = ['--escritorio', UUID, '--email', 'Ana@Escritorio.com'];

describe('lerArgumentos (escritorio:convite)', () => {
  it('aceita escritorio e e-mail; enviar falso por padrao', () => {
    expect(lerArgumentos(BASE)).toEqual({
      escritorioId: UUID,
      email: 'Ana@Escritorio.com',
      enviar: false,
    });
  });

  it('--enviar e flag sem valor', () => {
    expect(lerArgumentos([...BASE, '--enviar']).enviar).toBe(true);
    expect(lerArgumentos(['--enviar', ...BASE]).enviar).toBe(true);
  });

  it('uuid invalido: erro sem eco do valor', () => {
    const erro = (() => {
      try {
        lerArgumentos(['--escritorio', 'segredo-123', '--email', 'a@b.co']);
      } catch (e) {
        return e;
      }
      return null;
    })();
    expect(erro).toBeInstanceOf(ErroDeUso);
    expect((erro as Error).message).not.toContain('segredo-123');
  });

  it('e-mail invalido: erro de uso', () => {
    expect(() =>
      lerArgumentos(['--escritorio', UUID, '--email', 'nao-e-email']),
    ).toThrow('e-mail invalido');
  });

  it('falta o e-mail: uso', () => {
    expect(() => lerArgumentos(['--escritorio', UUID])).toThrow(ErroDeUso);
  });
});

describe('executar (escritorio:convite)', () => {
  it('--enviar sem PRAXIS_RH_URL_APP: recusa antes de tocar o banco', async () => {
    const erro: unknown = await executar([...BASE, '--enviar'], {
      DATABASE_URL_OWNER: 'postgresql://x:y@127.0.0.1:1/z',
    }).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ErroDeUso);
    expect((erro as Error).message).toBe(
      'PRAXIS_RH_URL_APP ausente (necessaria para --enviar)',
    );
  });
});

describe('formatarSaida (escritorio:convite)', () => {
  const resultado = {
    link: 'https://x.test/convite/tok',
    expiraEm: new Date('2026-12-19T00:00:00.000Z'),
  };

  it('imprime link e expiracao, sem linha de e-mail sem --enviar', () => {
    expect(formatarSaida(resultado)).toBe(
      'convite=https://x.test/convite/tok\nexpira em 2026-12-19T00:00:00.000Z',
    );
  });

  it('com envio imprime email=ESTADO', () => {
    expect(formatarSaida({ ...resultado, envio: 'FALHA' })).toContain(
      'email=FALHA',
    );
  });
});
