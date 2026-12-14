import { conteudoCanonico, hashDoConteudo, mensagemDoSelo } from './assinatura';

describe('conteudoCanonico', () => {
  it('nao depende da ordem das chaves', () => {
    expect(conteudoCanonico('ASO', 'a1', { b: '2', a: '1' })).toBe(
      conteudoCanonico('ASO', 'a1', { a: '1', b: '2' }),
    );
  });

  it('muda com o tipo, o alvo e qualquer valor (inclusive null vs vazio)', () => {
    const base = conteudoCanonico('ASO', 'a1', { a: '1', b: null });
    expect(conteudoCanonico('PGR', 'a1', { a: '1', b: null })).not.toBe(base);
    expect(conteudoCanonico('ASO', 'a2', { a: '1', b: null })).not.toBe(base);
    expect(conteudoCanonico('ASO', 'a1', { a: '2', b: null })).not.toBe(base);
    expect(conteudoCanonico('ASO', 'a1', { a: '1', b: '' })).not.toBe(base);
  });

  it('nao confunde fronteiras entre campos', () => {
    expect(conteudoCanonico('ASO', 'a1', { a: 'x|y', b: 'z' })).not.toBe(
      conteudoCanonico('ASO', 'a1', { a: 'x', b: 'y|z' }),
    );
  });
});

describe('hashDoConteudo', () => {
  it('SHA-256 hex conhecido', () => {
    expect(hashDoConteudo('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });
});

describe('mensagemDoSelo', () => {
  const dados = {
    escritorioId: 'e1',
    tipo: 'ASO' as const,
    alvoId: 'a1',
    hashConteudo: 'h',
    assinadoPorId: 'u1',
    assinadoEm: '2026-12-14T10:00:00.000Z',
  };

  it.each([
    ['escritorioId', 'e2'],
    ['tipo', 'PGR'],
    ['alvoId', 'a2'],
    ['hashConteudo', 'h2'],
    ['assinadoPorId', 'u2'],
    ['assinadoEm', '2026-12-14T10:00:00.001Z'],
  ])('muda ao trocar %s', (campo, valor) => {
    expect(mensagemDoSelo({ ...dados, [campo]: valor })).not.toBe(
      mensagemDoSelo(dados),
    );
  });
});
