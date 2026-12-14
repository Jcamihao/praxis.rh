import { randomBytes, randomUUID } from 'node:crypto';
import { BadRequestException, Logger } from '@nestjs/common';
import {
  aadDe,
  CriptografiaService,
} from '../criptografia/criptografia.service';
import { FolhaCandidatoRepositorio } from './folha-candidato.repositorio';

const MASTER = randomBytes(32).toString('hex');
const ESC = '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b';
const PESSOA = '33333333-4444-4555-8666-777777777777';
const PIS = '12345678900';
const BANCO = {
  banco: '341',
  agencia: '1234',
  conta: '123456',
  tipo: 'POUPANCA',
};

function criptoReal(): CriptografiaService {
  delete process.env.PRAXIS_RH_MASTER_KEYS;
  delete process.env.PRAXIS_RH_MASTER_KEY_ATUAL;
  process.env.PRAXIS_RH_MASTER_KEY = MASTER;
  return new CriptografiaService();
}

type CriadaFolha = {
  id: string;
  pisCifrado: string | null;
  bancoCifrado: string | null;
  escolaridade: string | null;
};

function montar(linhaExistente: object | null = null) {
  const tx = {
    folhaCandidato: {
      findFirst: jest.fn(() => Promise.resolve(linhaExistente)),
      create: jest.fn(({ data }: { data: object }) => Promise.resolve(data)),
      update: jest.fn(({ data }: { data: object }) => Promise.resolve(data)),
    },
  };
  const cripto = criptoReal();
  const repo = new FolhaCandidatoRepositorio(cripto);
  return { repo, tx, cripto };
}

describe('FolhaCandidatoRepositorio.salvar', () => {
  it('cria a linha com o PIS cifrado com o AAD da propria coluna e id', async () => {
    const { repo, tx, cripto } = montar();
    await repo.salvar(tx as never, ESC, PESSOA, { pis: '123.45678.90-0' });
    const data = tx.folhaCandidato.create.mock.calls[0][0].data as {
      id: string;
      pisCifrado: string;
    };
    expect(data.pisCifrado).not.toContain(PIS);
    expect(
      cripto.decifrar(
        ESC,
        data.pisCifrado,
        aadDe('FolhaCandidato', 'pisCifrado', data.id, ESC),
      ),
    ).toBe(PIS);
  });

  it('linha existente: reusa o id e grava so os campos enviados', async () => {
    const id = randomUUID();
    const { repo, tx } = montar({ id });
    await repo.salvar(tx as never, ESC, PESSOA, { escolaridade: 'MESTRADO' });
    expect(tx.folhaCandidato.create).not.toHaveBeenCalled();
    expect(tx.folhaCandidato.update).toHaveBeenCalledWith({
      where: { id },
      data: { escolaridade: 'MESTRADO' },
    });
  });

  it('null limpa a coluna cifrada', async () => {
    const { repo, tx } = montar({ id: randomUUID() });
    await repo.salvar(tx as never, ESC, PESSOA, { pis: null });
    expect(tx.folhaCandidato.update.mock.calls[0][0].data).toEqual({
      pisCifrado: null,
    });
  });

  it('banco e dependentes entram como JSON cifrado', async () => {
    const { repo, tx, cripto } = montar();
    await repo.salvar(tx as never, ESC, PESSOA, {
      banco: BANCO,
      dependentes: [],
    });
    const data = tx.folhaCandidato.create.mock.calls[0][0].data as {
      id: string;
      bancoCifrado: string;
      dependentesCifrado: string;
    };
    expect(
      JSON.parse(
        cripto.decifrar(
          ESC,
          data.bancoCifrado,
          aadDe('FolhaCandidato', 'bancoCifrado', data.id, ESC),
        ),
      ),
    ).toEqual(BANCO);
    expect(
      cripto.decifrar(
        ESC,
        data.dependentesCifrado,
        aadDe('FolhaCandidato', 'dependentesCifrado', data.id, ESC),
      ),
    ).toBe('[]');
  });

  it('valor invalido recusa antes de tocar o banco', async () => {
    const { repo, tx } = montar();
    await expect(
      repo.salvar(tx as never, ESC, PESSOA, { pis: '1' }),
    ).rejects.toThrow(new BadRequestException('pis invalido'));
    expect(tx.folhaCandidato.findFirst).not.toHaveBeenCalled();
    expect(tx.folhaCandidato.create).not.toHaveBeenCalled();
  });

  it('sem nenhum campo nao grava nem cria linha vazia', async () => {
    const { repo, tx } = montar();
    const recibo = await repo.salvar(tx as never, ESC, PESSOA, {});
    expect(recibo).toEqual({ gravados: [] });
    expect(tx.folhaCandidato.findFirst).not.toHaveBeenCalled();
  });

  it('recibo lista os campos gravados, sem valores', async () => {
    const { repo, tx } = montar();
    const recibo = await repo.salvar(tx as never, ESC, PESSOA, {
      pis: PIS,
      escolaridade: 'MEDIO_COMPLETO',
    });
    expect(recibo).toEqual({ gravados: ['pis', 'escolaridade'] });
    expect(JSON.stringify(recibo)).not.toContain(PIS);
  });
});

describe('FolhaCandidatoRepositorio.ler', () => {
  it('sem linha devolve tudo vazio', async () => {
    const { repo, tx } = montar();
    expect(await repo.ler(tx as never, ESC, PESSOA)).toEqual({
      pis: null,
      banco: null,
      dependentes: null,
      escolaridade: null,
    });
  });

  it('decifra o que foi salvo', async () => {
    const { repo, tx } = montar();
    await repo.salvar(tx as never, ESC, PESSOA, {
      pis: PIS,
      banco: BANCO,
      escolaridade: 'DOUTORADO',
    });
    const criada = tx.folhaCandidato.create.mock.calls[0][0]
      .data as CriadaFolha;
    tx.folhaCandidato.findFirst.mockResolvedValueOnce({
      id: criada.id,
      pisCifrado: criada.pisCifrado,
      bancoCifrado: criada.bancoCifrado,
      dependentesCifrado: null,
      escolaridade: criada.escolaridade,
    });
    expect(await repo.ler(tx as never, ESC, PESSOA)).toEqual({
      pis: PIS,
      banco: BANCO,
      dependentes: null,
      escolaridade: 'DOUTORADO',
    });
  });

  it('valor copiado para outra coluna nao decifra (AAD por coluna)', async () => {
    const { repo, tx } = montar();
    await repo.salvar(tx as never, ESC, PESSOA, { pis: PIS });
    const criada = tx.folhaCandidato.create.mock.calls[0][0]
      .data as CriadaFolha;
    tx.folhaCandidato.findFirst.mockResolvedValueOnce({
      id: criada.id,
      pisCifrado: null,
      bancoCifrado: criada.pisCifrado,
      dependentesCifrado: null,
      escolaridade: null,
    });
    expect((await repo.ler(tx as never, ESC, PESSOA)).pis).toBeNull();
  });
});

describe('FolhaCandidatoRepositorio.ler: coluna corrompida e AAD', () => {
  afterEach(() => jest.restoreAllMocks());

  it('coluna ilegivel vira null so nela; log com nome da coluna e id, sem valor', async () => {
    const id = randomUUID();
    const { repo, tx, cripto } = montar();
    const bancoCifrado = cripto.cifrar(
      ESC,
      JSON.stringify(BANCO),
      aadDe('FolhaCandidato', 'bancoCifrado', id, ESC),
    );
    tx.folhaCandidato.findFirst.mockResolvedValueOnce({
      id,
      pisCifrado: 'lixo-cifrado',
      bancoCifrado,
      dependentesCifrado: null,
      escolaridade: 'MEDIO_COMPLETO',
    });
    const warn = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    expect(await repo.ler(tx as never, ESC, PESSOA)).toEqual({
      pis: null,
      banco: BANCO,
      dependentes: null,
      escolaridade: 'MEDIO_COMPLETO',
    });
    expect(warn).toHaveBeenCalledTimes(1);
    const msg = String(warn.mock.calls[0][0]);
    expect(msg).toContain('pisCifrado');
    expect(msg).toContain(id);
    expect(msg).not.toContain('lixo-cifrado');
  });

  it('JSON corrompido em banco vira null e nao vaza o conteudo', async () => {
    const id = randomUUID();
    const { repo, tx, cripto } = montar();
    const bancoCifrado = cripto.cifrar(
      ESC,
      'nao-e-json-secreto',
      aadDe('FolhaCandidato', 'bancoCifrado', id, ESC),
    );
    tx.folhaCandidato.findFirst.mockResolvedValueOnce({
      id,
      pisCifrado: null,
      bancoCifrado,
      dependentesCifrado: null,
      escolaridade: null,
    });
    const warn = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    expect((await repo.ler(tx as never, ESC, PESSOA)).banco).toBeNull();
    const msg = String(warn.mock.calls[0][0]);
    expect(msg).toContain('bancoCifrado');
    expect(msg).not.toContain('nao-e-json-secreto');
  });

  it('AAD prende o valor ao id da linha e ao escritorio', async () => {
    const id1 = randomUUID();
    const id2 = randomUUID();
    const { repo, tx, cripto } = montar();
    const pisCifrado = cripto.cifrar(
      ESC,
      PIS,
      aadDe('FolhaCandidato', 'pisCifrado', id1, ESC),
    );
    const linha = (id: string) => ({
      id,
      pisCifrado,
      bancoCifrado: null,
      dependentesCifrado: null,
      escolaridade: null,
    });
    const warn = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    tx.folhaCandidato.findFirst.mockResolvedValueOnce(linha(id1));
    expect((await repo.ler(tx as never, ESC, PESSOA)).pis).toBe(PIS);
    tx.folhaCandidato.findFirst.mockResolvedValueOnce(linha(id2));
    expect((await repo.ler(tx as never, ESC, PESSOA)).pis).toBeNull();
    tx.folhaCandidato.findFirst.mockResolvedValueOnce(linha(id1));
    expect((await repo.ler(tx as never, randomUUID(), PESSOA)).pis).toBeNull();
    expect(warn).toHaveBeenCalledTimes(2);
  });
});
