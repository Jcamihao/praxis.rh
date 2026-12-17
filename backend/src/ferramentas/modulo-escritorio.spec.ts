import { randomUUID } from 'node:crypto';
import { descreverErro, ErroDeUso } from './criar-escritorio';
import {
  executar,
  formatarSaida,
  lerArgumentos,
  recusaDaMudanca,
} from './modulo-escritorio';

const ESCRITORIO = randomUUID();
const STARTER = ['PESSOAS', 'ADMISSAO', 'FERIAS', 'PONTO'] as const;

function erroDe(fn: () => unknown): unknown {
  try {
    fn();
  } catch (e) {
    return e;
  }
  return undefined;
}

describe('lerArgumentos', () => {
  it('le escritorio e --ligar com um modulo', () => {
    expect(
      lerArgumentos(['--escritorio', ESCRITORIO, '--ligar', 'FOLHA']),
    ).toEqual({ escritorioId: ESCRITORIO, acao: 'ligar', modulo: 'FOLHA' });
  });

  it('le --desligar', () => {
    expect(
      lerArgumentos(['--escritorio', ESCRITORIO, '--desligar', 'DP']),
    ).toEqual({ escritorioId: ESCRITORIO, acao: 'desligar', modulo: 'DP' });
  });

  it('recusa faltando escritorio ou acao', () => {
    expect(() => lerArgumentos(['--ligar', 'FOLHA'])).toThrow(ErroDeUso);
    expect(() => lerArgumentos(['--escritorio', ESCRITORIO])).toThrow(
      ErroDeUso,
    );
  });

  it('recusa ligar e desligar juntos', () => {
    expect(() =>
      lerArgumentos([
        '--escritorio',
        ESCRITORIO,
        '--ligar',
        'FOLHA',
        '--desligar',
        'DP',
      ]),
    ).toThrow(ErroDeUso);
  });

  it('recusa uuid ruim sem ecoar o valor', () => {
    const erro = erroDe(() =>
      lerArgumentos(['--escritorio', 'nao-e-uuid-segredo', '--ligar', 'FOLHA']),
    );
    expect(erro).toBeInstanceOf(ErroDeUso);
    expect(descreverErro(erro)).toBe(
      'escritorio invalido: use o uuid do escritorio',
    );
    expect(descreverErro(erro)).not.toContain('segredo');
  });

  it('recusa modulo fora da lista sem ecoar o valor', () => {
    const erro = erroDe(() =>
      lerArgumentos(['--escritorio', ESCRITORIO, '--ligar', 'FINANCEIRO-x']),
    );
    expect(erro).toBeInstanceOf(ErroDeUso);
    expect(descreverErro(erro)).toContain('modulo invalido');
    expect(descreverErro(erro)).not.toContain('FINANCEIRO-x');
  });

  it('recusa flag desconhecida, inclusive --senha', () => {
    expect(() =>
      lerArgumentos([
        '--escritorio',
        ESCRITORIO,
        '--ligar',
        'FOLHA',
        '--senha',
        'x',
      ]),
    ).toThrow(ErroDeUso);
  });
});

describe('recusaDaMudanca', () => {
  it('ligar extra com Starter completo: liberado', () => {
    expect(
      recusaDaMudanca([...STARTER], { acao: 'ligar', modulo: 'FOLHA' }),
    ).toBeNull();
  });

  it('ligar extra com Starter incompleto: recusado', () => {
    expect(
      recusaDaMudanca(['PESSOAS', 'ADMISSAO'], { acao: 'ligar', modulo: 'DP' }),
    ).toBe('extra exige o Starter Pack ligado');
  });

  it('desligar Starter com extra ligado: recusado', () => {
    expect(
      recusaDaMudanca([...STARTER, 'DP'], {
        acao: 'desligar',
        modulo: 'PONTO',
      }),
    ).toBe('desligue os extras antes');
  });

  it('desligar Starter sem extra ligado: liberado; desligar extra: liberado', () => {
    expect(
      recusaDaMudanca([...STARTER], { acao: 'desligar', modulo: 'PONTO' }),
    ).toBeNull();
    expect(
      recusaDaMudanca([...STARTER, 'FOLHA'], {
        acao: 'desligar',
        modulo: 'FOLHA',
      }),
    ).toBeNull();
  });
});

describe('formatarSaida', () => {
  it('mostra so a lista ativa, na ordem de MODULOS', () => {
    expect(formatarSaida(['PESSOAS', 'FOLHA'])).toBe('modulos=PESSOAS,FOLHA');
  });
});

describe('executar', () => {
  it('sem DATABASE_URL_OWNER falha, sem abrir conexao', async () => {
    const erro = await executar(
      ['--escritorio', ESCRITORIO, '--ligar', 'FOLHA'],
      {},
    ).catch((e: unknown) => e);
    expect(descreverErro(erro)).toBe(
      'DATABASE_URL_OWNER ausente (papel praxis_rh_owner)',
    );
  });

  it('argumento errado falha antes de tudo (sem DATABASE_URL_OWNER nem banco)', async () => {
    const erro = await executar(['--escritorio', 'x-segredo'], {
      DATABASE_URL_OWNER: 'postgresql://x:y@127.0.0.1:1/z',
    }).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ErroDeUso);
    expect(descreverErro(erro)).not.toContain('x-segredo');
  });
});
