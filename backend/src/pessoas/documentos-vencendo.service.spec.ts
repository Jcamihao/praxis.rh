import {
  DocumentosVencendoService,
  TETO_DOCUMENTOS_VENCENDO,
} from './documentos-vencendo.service';
import type { PessoasService } from './pessoas.service';
import type { TenantPrismaService } from '../prisma/tenant-prisma.service';

const AGORA = new Date('2026-12-09T15:00:00Z'); // 12:00 em Sao Paulo, 09/12
type FiltroVencendo = {
  where: {
    escritorioId: string;
    status?: string;
    validade?: Record<string, Date>;
    admissao: {
      vinculo: {
        is: { escritorioId: string; OR: unknown[]; pessoaId?: string };
      };
    };
  };
  orderBy?: unknown;
  take?: number;
};

// Argumentos da chamada n-esima do mock (o jest.fn sem parametros tipa mock.calls como vazio).
function argsDe(mock: jest.Mock, indice = 0): FiltroVencendo {
  return (mock.mock.calls[indice] as unknown as [FiltroVencendo])[0];
}
const ESC = '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b';

type Linha = {
  id: string;
  tipo: string;
  validade: Date | null;
  admissao: {
    vinculo: {
      id: string;
      pessoaId: string;
      empresaClienteId: string;
      empresa: { nome: string };
    } | null;
  };
};

function linha(id: string, validade: string, pessoa = 'p1'): Linha {
  return {
    id,
    tipo: 'CPF',
    validade: new Date(`${validade}T00:00:00Z`),
    admissao: {
      vinculo: {
        id: `v-${id}`,
        pessoaId: pessoa,
        empresaClienteId: 'e1',
        empresa: { nome: 'Empresa A' },
      },
    },
  };
}

function montar(linhas: Linha[], total = linhas.length) {
  const count = jest.fn(() => Promise.resolve(total));
  const findMany = jest.fn(() => Promise.resolve(linhas));
  const lerNomes = jest.fn(() =>
    Promise.resolve(new Map([['p1', 'Maria Teste']])),
  );
  const tx = { documentoEnviado: { count, findMany } };
  const tenant = {
    run: jest.fn((_esc: string, fn: (t: unknown) => unknown) => fn(tx)),
  } as unknown as TenantPrismaService;
  const pessoas = { lerNomes } as unknown as PessoasService;
  const relogio = () => AGORA;
  const servico = new DocumentosVencendoService(tenant, pessoas, relogio);
  return { servico, count, findMany, lerNomes };
}

describe('DocumentosVencendoService.listar', () => {
  it('filtra por validade <= hoje + dias (sem limite inferior: vencidos entram)', async () => {
    const { servico, findMany } = montar([]);
    await servico.listar(ESC, 30);
    const where = argsDe(findMany).where;
    expect(where.validade).toEqual({ lte: new Date('2027-01-08T00:00:00Z') });
  });

  it('so documentos APROVADOS entram (enviado, ilegivel ou pendente ficam fora)', async () => {
    const { servico, findMany, count } = montar([]);
    await servico.listar(ESC, 30);
    expect(argsDe(findMany).where.status).toBe('APROVADO');
    expect(argsDe(count).where.status).toBe('APROVADO');
  });

  it('so vinculos ativos: sem desligamento ou desligamento hoje/futuro', async () => {
    const { servico, findMany } = montar([]);
    await servico.listar(ESC, 30);
    const where = argsDe(findMany).where;
    expect(where.admissao.vinculo.is.OR).toEqual([
      { dataDesligamento: null },
      { dataDesligamento: { gte: new Date('2026-12-09T00:00:00Z') } },
    ]);
  });

  it('restringe ao escritorio do token nos dois niveis (documento e vinculo)', async () => {
    const { servico, findMany } = montar([]);
    await servico.listar(ESC, 30);
    const where = argsDe(findMany).where;
    expect(where.escritorioId).toBe(ESC);
    expect(where.admissao.vinculo.is.escritorioId).toBe(ESC);
  });

  it('ordena por validade crescente e depois por id', async () => {
    const { servico, findMany } = montar([]);
    await servico.listar(ESC, 30);
    expect(argsDe(findMany).orderBy).toEqual([
      { validade: 'asc' },
      { id: 'asc' },
    ]);
  });

  it('teto de 200 itens: take 200 e total real com truncado', async () => {
    const linhas = Array.from({ length: TETO_DOCUMENTOS_VENCENDO }, (_, i) =>
      linha(`d${i}`, '2026-12-10'),
    );
    const { servico, findMany } = montar(linhas, 250);
    const r = await servico.listar(ESC, 30);
    expect(argsDe(findMany).take).toBe(200);
    expect(r.total).toBe(250);
    expect(r.truncado).toBe(true);
    expect(r.itens).toHaveLength(200);
  });

  it('sem corte: truncado falso e total igual aos itens', async () => {
    const { servico } = montar([linha('d1', '2026-12-10')], 1);
    const r = await servico.listar(ESC, 30);
    expect(r.truncado).toBe(false);
    expect(r.total).toBe(1);
  });

  it('item traz ids, nome, tipo, validade e dias restantes (vencido e vence hoje entram)', async () => {
    const { servico } = montar(
      [
        linha('d1', '2026-12-08'),
        linha('d2', '2026-12-09'),
        linha('d3', '2026-12-10'),
      ],
      3,
    );
    const r = await servico.listar(ESC, 30);
    expect(
      r.itens.map((i) => [i.validade, i.diasRestantes, i.situacao]),
    ).toEqual([
      ['2026-12-08', -1, 'VENCIDO'],
      ['2026-12-09', 0, 'VENCE_HOJE'],
      ['2026-12-10', 1, 'A_VENCER'],
    ]);
    expect(r.itens[0]).toEqual({
      vinculoId: 'v-d1',
      pessoaId: 'p1',
      pessoaNome: 'Maria Teste',
      empresaClienteId: 'e1',
      empresaNome: 'Empresa A',
      documentoId: 'd1',
      tipo: 'CPF',
      validade: '2026-12-08',
      diasRestantes: -1,
      situacao: 'VENCIDO',
    });
  });

  it('nunca devolve CPF, e-mail ou telefone (so as chaves de id, nome, tipo e datas)', async () => {
    const { servico } = montar([linha('d1', '2026-12-10')], 1);
    const [item] = (await servico.listar(ESC, 30)).itens;
    expect(Object.keys(item).sort()).toEqual(
      [
        'documentoId',
        'diasRestantes',
        'empresaClienteId',
        'empresaNome',
        'pessoaId',
        'pessoaNome',
        'situacao',
        'tipo',
        'validade',
        'vinculoId',
      ].sort(),
    );
  });

  it('nome decifrado uma vez, em lote, so das pessoas da lista', async () => {
    const { servico, lerNomes } = montar([linha('d1', '2026-12-10')], 1);
    await servico.listar(ESC, 30);
    expect(lerNomes).toHaveBeenCalledWith(expect.anything(), ESC, ['p1']);
  });

  it('documento que sobrou sem vinculo e ignorado (defesa)', async () => {
    const semVinculo: Linha = {
      id: 'x',
      tipo: 'CPF',
      validade: new Date('2026-12-10T00:00:00Z'),
      admissao: { vinculo: null },
    };
    const { servico } = montar([semVinculo, linha('d1', '2026-12-10')], 2);
    const r = await servico.listar(ESC, 30);
    expect(r.itens.map((i) => i.documentoId)).toEqual(['d1']);
  });
});

describe('DocumentosVencendoService.contagemDaPessoa', () => {
  it('vencidos (validade antes de hoje) e a vencer em 30 dias (hoje ate hoje+30), so vinculo ativo', async () => {
    const count = jest.fn().mockResolvedValueOnce(2).mockResolvedValueOnce(1);
    const tx = { documentoEnviado: { count } };
    const tenant = {} as unknown as TenantPrismaService;
    const servico = new DocumentosVencendoService(
      tenant,
      {} as PessoasService,
      () => AGORA,
    );
    const r = await servico.contagemDaPessoa(tx as never, ESC, 'p1', AGORA);
    expect(r).toEqual({ vencidos: 2, aVencer30: 1 });
    const [vencidos, aVencer] = [argsDe(count, 0), argsDe(count, 1)].map(
      (a) => a.where,
    );
    expect(vencidos.validade).toEqual({ lt: new Date('2026-12-09T00:00:00Z') });
    expect(aVencer.validade).toEqual({
      gte: new Date('2026-12-09T00:00:00Z'),
      lte: new Date('2027-01-08T00:00:00Z'),
    });
    expect(vencidos.status).toBe('APROVADO');
    expect(aVencer.status).toBe('APROVADO');
    expect(vencidos.admissao.vinculo.is.pessoaId).toBe('p1');
  });
});

describe('DocumentosVencendoService.contagemDaPessoa: status nas duas consultas', () => {
  it('vencidos e a vencer em 30 dias filtram APROVADO', async () => {
    const count = jest.fn(() => Promise.resolve(0));
    const tx = { documentoEnviado: { count } };
    const servico = new DocumentosVencendoService(
      {} as TenantPrismaService,
      {} as PessoasService,
      () => AGORA,
    );
    await servico.contagemDaPessoa(tx as never, ESC, 'p1', AGORA);
    expect(argsDe(count, 0).where.status).toBe('APROVADO');
    expect(argsDe(count, 1).where.status).toBe('APROVADO');
  });
});
