import { randomUUID } from 'node:crypto';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { CriptografiaService } from '../src/criptografia/criptografia.service';
import { aadDaPessoa } from '../src/pessoas/campos';
import { PessoasService } from '../src/pessoas/pessoas.service';
import { TETO_LIDAS } from '../src/pessoas/varrer-pessoas';
import { apagarEscritorios, comoOwner } from './acesso-owner';
import { criarEscritorio, tenant } from './auth-fixtures';

// Banco real (Postgres descartavel): busca varre as pessoas em lotes com cursor, com criadoEm empatado.
// i=0 e a mais antiga; criadoEm cresce com i. A ordem da varredura e a inversa de i.
const cripto = new CriptografiaService();
const pessoas = new PessoasService(tenant, new AuditoriaService(), cripto);
const BASE = Date.parse('2026-01-01T00:00:00Z');
const sufixo = randomUUID().slice(0, 8);
const escritorios: string[] = [];

async function semear(
  escritorioId: string,
  total: number,
  nomeDe: (i: number) => string,
  dataDe: (i: number) => Date,
): Promise<string[]> {
  const linhas = Array.from({ length: total }, (_, i) => {
    const id = randomUUID();
    return {
      id,
      escritorioId,
      nome: cripto.cifrar(
        escritorioId,
        nomeDe(i),
        aadDaPessoa('nome', id, escritorioId),
      ),
      criadoEm: dataDe(i),
    };
  });
  await comoOwner((tx) => tx.pessoa.createMany({ data: linhas }), escritorioId);
  return linhas.map((l) => l.id);
}

const dataPadrao = (i: number) => new Date(BASE + i * 1000);

beforeAll(async () => {
  for (const nome of ['Busca 1200', 'Busca teto']) {
    escritorios.push(await criarEscritorio(`${nome} ${sufixo}`));
  }
});

afterAll(async () => {
  await apagarEscritorios(escritorios);
});

describe('PessoasService.buscar com varredura (banco real)', () => {
  it('acha a pessoa na posição 1.100 e a mais antiga entre 1.200', async () => {
    const [A] = escritorios;
    const ids = await semear(
      A,
      1200,
      (i) =>
        i === 100
          ? 'Alvo Posicao 1100'
          : i === 0
            ? 'Alvo Antiga'
            : `Pessoa ${i}`,
      dataPadrao,
    );
    const achados = await pessoas.buscar(A, 'alvo');
    expect(achados.map((p) => p.id).sort()).toEqual([ids[0], ids[100]].sort());
    expect(achados.map((p) => p.nome).sort()).toEqual(
      ['Alvo Antiga', 'Alvo Posicao 1100'].sort(),
    );
  });

  it('pessoas com o mesmo criadoEm, uma de cada lado da fronteira de 500, saem uma vez cada', async () => {
    const escritorio = await criarEscritorio(`Empate ${sufixo}`);
    escritorios.push(escritorio);
    // Posicoes 500 e 501 na varredura (i = 699 e 700) com o mesmo criadoEm.
    const datas = (i: number) =>
      i === 699 || i === 700 ? new Date(BASE + 700 * 1000) : dataPadrao(i);
    await semear(
      escritorio,
      1200,
      (i) => (i === 699 ? 'Empate B' : i === 700 ? 'Empate A' : `Pessoa ${i}`),
      datas,
    );
    const achados = await pessoas.buscar(escritorio, 'empate');
    expect(achados.map((p) => p.nome).sort()).toEqual(['Empate A', 'Empate B']);
    expect(new Set(achados.map((p) => p.id)).size).toBe(2);
  });

  it('teto de 5.000: a mais antiga de 5.001 não aparece; a de posição 5.000 aparece (tempo medido)', async () => {
    const [, B] = escritorios;
    await semear(
      B,
      TETO_LIDAS + 1,
      (i) => (i === 0 ? 'Alvo Limite' : i === 1 ? 'Alvo Borda' : `Pessoa ${i}`),
      dataPadrao,
    );
    const inicio = Date.now();
    const achados = await pessoas.buscar(B, 'alvo');
    const ms = Date.now() - inicio;
    console.log(`buscar com 5.001 pessoas: ${ms} ms`);
    expect(achados.map((p) => p.nome)).toEqual(['Alvo Borda']);
    expect(ms).toBeLessThan(2000);
  });

  it('termo vazio devolve só as 50 mais recentes', async () => {
    const [, B] = escritorios;
    const achados = await pessoas.buscar(B, '');
    expect(achados).toHaveLength(50);
  });
});
