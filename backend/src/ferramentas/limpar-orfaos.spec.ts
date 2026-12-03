import { Readable } from 'node:stream';
import type {
  ObjetoListado,
  RepositorioObjetos,
} from '../armazenamento/repositorio-objetos';
import { IDADE_MINIMA_MS, limparOrfaos } from './limpar-orfaos';

const AGORA = new Date('2026-12-03T12:00:00Z');
const ESCRITORIO = '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b';
const COM_LINHA = '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d';
const SEM_LINHA = '2b3c4d5e-6f70-4b8c-9d0e-1f2a3b4c5d6e';
const VELHO = new Date(AGORA.getTime() - 2 * 60 * 60 * 1000);
const NOVO = new Date(AGORA.getTime() - 10 * 60 * 1000);

function objetosFalsos(itens: ObjetoListado[]) {
  const removidos: string[] = [];
  const repositorio: RepositorioObjetos = {
    colocar: jest.fn().mockResolvedValue(undefined),
    obter: jest.fn().mockResolvedValue(null),
    remover: jest.fn((chave: string) => {
      removidos.push(chave);
      return Promise.resolve();
    }),
    listar: () => Readable.from(itens),
  };
  return { repositorio, removidos };
}

function linhasFalsas(ids: string[]) {
  return jest.fn((_escritorioId: string, arquivoId: string) =>
    Promise.resolve(ids.includes(arquivoId)),
  );
}

describe('limparOrfaos', () => {
  it('apaga objeto sem linha e mais velho que a idade minima', async () => {
    const chave = `${ESCRITORIO}/${SEM_LINHA}`;
    const { repositorio, removidos } = objetosFalsos([
      { chave, modificadoEm: VELHO },
    ]);
    await limparOrfaos({
      objetos: repositorio,
      existeLinha: linhasFalsas([]),
      agora: () => AGORA,
      idadeMinimaMs: IDADE_MINIMA_MS,
    });
    expect(removidos).toEqual([chave]);
  });

  it('mantem objeto que tem linha em Arquivo, mesmo velho', async () => {
    const { repositorio, removidos } = objetosFalsos([
      { chave: `${ESCRITORIO}/${COM_LINHA}`, modificadoEm: VELHO },
    ]);
    await limparOrfaos({
      objetos: repositorio,
      existeLinha: linhasFalsas([COM_LINHA]),
      agora: () => AGORA,
      idadeMinimaMs: IDADE_MINIMA_MS,
    });
    expect(removidos).toEqual([]);
  });

  it('mantem objeto novo sem linha, dentro da idade minima', async () => {
    const existeLinha = linhasFalsas([]);
    const { repositorio, removidos } = objetosFalsos([
      { chave: `${ESCRITORIO}/${SEM_LINHA}`, modificadoEm: NOVO },
    ]);
    await limparOrfaos({
      objetos: repositorio,
      existeLinha,
      agora: () => AGORA,
      idadeMinimaMs: IDADE_MINIMA_MS,
    });
    expect(removidos).toEqual([]);
    expect(existeLinha).not.toHaveBeenCalled();
  });

  it('mantem chave fora do formato escritorio/arquivo sem consultar linha', async () => {
    const existeLinha = linhasFalsas([]);
    const { repositorio, removidos } = objetosFalsos([
      { chave: 'fora-do-formato', modificadoEm: VELHO },
      { chave: `${ESCRITORIO}/nao-e-uuid`, modificadoEm: VELHO },
    ]);
    const resultado = await limparOrfaos({
      objetos: repositorio,
      existeLinha,
      agora: () => AGORA,
      idadeMinimaMs: IDADE_MINIMA_MS,
    });
    expect(removidos).toEqual([]);
    expect(existeLinha).not.toHaveBeenCalled();
    expect(resultado).toEqual({ apagados: 0, mantidos: 2 });
  });

  it('devolve as contagens de apagados e mantidos', async () => {
    const { repositorio, removidos } = objetosFalsos([
      { chave: `${ESCRITORIO}/${SEM_LINHA}`, modificadoEm: VELHO },
      { chave: `${ESCRITORIO}/${COM_LINHA}`, modificadoEm: VELHO },
      { chave: `${ESCRITORIO}/${SEM_LINHA}`, modificadoEm: NOVO },
    ]);
    const resultado = await limparOrfaos({
      objetos: repositorio,
      existeLinha: linhasFalsas([COM_LINHA]),
      agora: () => AGORA,
      idadeMinimaMs: IDADE_MINIMA_MS,
    });
    expect(removidos).toHaveLength(1);
    expect(resultado).toEqual({ apagados: 1, mantidos: 2 });
  });
});
