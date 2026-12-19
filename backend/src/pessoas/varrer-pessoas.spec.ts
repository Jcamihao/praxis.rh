import {
  criterioDeLote,
  TETO_LIDAS,
  varrerPessoas,
  type LinhaVarrida,
} from './varrer-pessoas';

// Lista falsa na ordem do banco (mais recente primeiro). O cursor e o id da ultima linha lida.
function lerLoteFalso(linhas: LinhaVarrida[]) {
  return jest.fn((cursor: string | null, tamanho: number) => {
    const inicio =
      cursor === null ? 0 : linhas.findIndex((l) => l.id === cursor) + 1;
    return Promise.resolve(linhas.slice(inicio, inicio + tamanho));
  });
}

const gerar = (n: number): LinhaVarrida[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `p${String(i).padStart(5, '0')}`,
    nome: `Pessoa ${i}`,
  }));

const casaNome = (alvo: string) => (l: LinhaVarrida) =>
  l.nome === alvo ? { id: l.id } : null;

describe('varrerPessoas', () => {
  it('acha a pessoa na posição 1.100 de 1.200 (além das 500 mais recentes)', async () => {
    const linhas = gerar(1200);
    linhas[1099].nome = 'Alvo';
    const lerLote = lerLoteFalso(linhas);
    const achados = await varrerPessoas({
      lerLote,
      casa: casaNome('Alvo'),
      limite: 50,
    });
    expect(achados).toEqual([{ id: linhas[1099].id }]);
    expect(lerLote).toHaveBeenCalledTimes(3);
  });

  it('para no teto: a mais antiga de 5.001 não é achada e só 5.000 linhas são lidas', async () => {
    const linhas = gerar(TETO_LIDAS + 1);
    linhas[TETO_LIDAS].nome = 'Alvo';
    const casa = jest.fn(casaNome('Alvo'));
    const achados = await varrerPessoas({
      lerLote: lerLoteFalso(linhas),
      casa,
      limite: 50,
    });
    expect(achados).toEqual([]);
    expect(casa).toHaveBeenCalledTimes(TETO_LIDAS);
  });

  it('lote que não divide o teto: o último pedido é aparado e nunca passa de 5.000 lidas', async () => {
    const lerLote = lerLoteFalso(gerar(TETO_LIDAS + 500));
    await varrerPessoas({ lerLote, casa: () => null, tamanhoLote: 300 });
    const pedidos = lerLote.mock.calls.map((c) => c[1]);
    expect(pedidos.reduce((a, b) => a + b, 0)).toBe(TETO_LIDAS);
    expect(pedidos[pedidos.length - 1]).toBe(TETO_LIDAS % 300);
  });

  it('a linha 5.000 ainda é lida e achada', async () => {
    const linhas = gerar(TETO_LIDAS + 1);
    linhas[TETO_LIDAS - 1].nome = 'Alvo';
    const achados = await varrerPessoas({
      lerLote: lerLoteFalso(linhas),
      casa: casaNome('Alvo'),
    });
    expect(achados).toEqual([{ id: linhas[TETO_LIDAS - 1].id }]);
  });

  it('para ao atingir o limite de resultados, sem ler mais lotes', async () => {
    const linhas = gerar(2000).map((l) => ({ ...l, nome: 'Igual' }));
    const lerLote = lerLoteFalso(linhas);
    const achados = await varrerPessoas({
      lerLote,
      casa: (l) => ({ id: l.id }),
      limite: 50,
    });
    expect(achados).toHaveLength(50);
    expect(lerLote).toHaveBeenCalledTimes(1);
  });

  it('lotes pequenos entregam cada linha uma vez, na ordem, sem pular nem repetir', async () => {
    const linhas = gerar(7);
    const achados = await varrerPessoas({
      lerLote: lerLoteFalso(linhas),
      casa: (l) => ({ id: l.id }),
      tamanhoLote: 2,
    });
    expect(achados.map((a) => a.id)).toEqual(linhas.map((l) => l.id));
  });

  it('lote curto encerra a varredura', async () => {
    const lerLote = lerLoteFalso(gerar(3));
    const achados = await varrerPessoas({
      lerLote,
      casa: () => null,
      tamanhoLote: 500,
    });
    expect(achados).toEqual([]);
    expect(lerLote).toHaveBeenCalledTimes(1);
  });
});

describe('criterioDeLote', () => {
  it('sem cursor: ordem criadoEm desc, id desc, tamanho do lote', () => {
    expect(criterioDeLote(null, 500)).toEqual({
      orderBy: [{ criadoEm: 'desc' }, { id: 'desc' }],
      take: 500,
    });
  });

  it('com cursor: pula a linha do cursor e mantém a mesma ordem', () => {
    expect(criterioDeLote('abc', 500)).toEqual({
      orderBy: [{ criadoEm: 'desc' }, { id: 'desc' }],
      take: 500,
      cursor: { id: 'abc' },
      skip: 1,
    });
  });
});
