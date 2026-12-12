import { randomUUID } from 'node:crypto';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { CriptografiaService } from '../criptografia/criptografia.service';
import { ModulosService } from '../modulos/modulos.service';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { BancoHorasService } from './banco-horas.service';
import { FeriadosService } from './feriados.service';
import { JornadaService } from './jornada.service';
import { MarcacoesService } from './marcacoes.service';
import { PainelHojeService } from './painel-hoje.service';
import { PendenciasService } from './pendencias.service';
import { LIMITE_VINCULOS, PontoLeitura } from './ponto-leitura';

// Servicos do ponto contra um tx falso que registra cada consulta. Cobre o que a RLS esconde nos
// testes de banco: escritorioId em todo where (defesa em profundidade), AAD dos campos cifrados,
// alvo da auditoria sem dado pessoal, nada de dado pessoal em log ou erro, fuso de Sao Paulo
// (instante 2026-12-05T01:00Z = sexta 2026-12-04 22:00 em Sao Paulo) e consultas em lote.
const ESC = randomUUID();
const USR = randomUUID();
const VIN = randomUUID();
const AGORA = new Date('2026-12-05T01:00:00Z');

type Chamada = {
  modelo: string;
  metodo: string;
  args: Record<string, unknown>;
};

function vinculoLinha(i: number) {
  return {
    id: i === 0 ? VIN : randomUUID(),
    empresaClienteId: randomUUID(),
    dataAdmissao: new Date('2026-01-01T00:00:00Z'),
    dataDesligamento: null,
  };
}

function montar(
  opcoes: { vinculos?: number; marcacaoExistente?: boolean } = {},
) {
  const chamadas: Chamada[] = [];
  const brutas: unknown[][] = [];
  const todos = Array.from({ length: opcoes.vinculos ?? 1 }, (_, i) =>
    vinculoLinha(i),
  );
  const linha = {
    id: 'x',
    vinculoId: VIN,
    dia: new Date('2026-12-03T00:00:00Z'),
    entrada: 540,
    saidaIntervalo: null,
    retornoIntervalo: null,
    saida: null,
    observacao: null,
    origem: 'MANUAL',
    atualizadoEm: AGORA,
    criadoEm: AGORA,
  };
  const responder = (
    modelo: string,
    metodo: string,
    args: Record<string, unknown>,
  ) => {
    if (modelo === 'vinculo' && metodo === 'findMany') {
      return todos.slice(0, (args.take as number) ?? todos.length);
    }
    if (metodo === 'findMany' || metodo === 'groupBy') return [];
    if (metodo === 'deleteMany') return { count: 1 };
    if (modelo === 'vinculo') return { id: VIN };
    if (modelo === 'marcacaoPonto' && metodo === 'findUnique') {
      return opcoes.marcacaoExistente ? { id: randomUUID() } : null;
    }
    if (metodo === 'findUnique' || metodo === 'findFirst') return null;
    return { ...linha, ...((args.data as object) ?? {}) };
  };
  const tx = new Proxy(
    {},
    {
      get: (_, modelo: string) => {
        if (modelo === '$queryRaw') {
          return (_s: unknown, ...valores: unknown[]) => {
            brutas.push(valores);
            return Promise.resolve([
              {
                dataAdmissao: new Date('2026-01-01T00:00:00Z'),
                dataDesligamento: null,
              },
            ]);
          };
        }
        return new Proxy(
          {},
          {
            get: (_o, metodo: string) => (args: Record<string, unknown>) => {
              chamadas.push({ modelo, metodo, args });
              return Promise.resolve(responder(modelo, metodo, args));
            },
          },
        );
      },
    },
  );
  const tenant = {
    run: (_e: string, fn: (t: unknown) => Promise<unknown>) => fn(tx),
  } as unknown as TenantPrismaService;
  const alvos: { acao: string; recurso: string; alvo: string }[] = [];
  const auditoria = {
    registrar: (
      _t: unknown,
      _a: unknown,
      acao: string,
      recurso: string,
      alvo: string,
    ) => {
      alvos.push({ acao, recurso, alvo });
      return Promise.resolve();
    },
  } as unknown as AuditoriaService;
  const aads: string[] = [];
  const cripto = {
    cifrar: (_e: string, texto: string, aad: string) => {
      aads.push(aad);
      return `cifrado:${texto.length}`;
    },
    decifrar: () => 'texto',
  } as unknown as CriptografiaService;
  const modulos = {
    estaAtivo: () => Promise.resolve(true),
  } as unknown as ModulosService;
  const relogio = () => AGORA;
  const leitura = new PontoLeitura(modulos);
  return {
    chamadas,
    brutas,
    alvos,
    aads,
    leitura,
    painel: new PainelHojeService(tenant, leitura, relogio),
    pendencias: new PendenciasService(tenant, auditoria, leitura, relogio),
    banco: new BancoHorasService(tenant, auditoria, cripto, leitura, relogio),
    feriados: new FeriadosService(tenant, auditoria, relogio),
    jornada: new JornadaService(tenant, auditoria, relogio),
    marcacoes: new MarcacoesService(
      tenant,
      auditoria,
      cripto,
      modulos,
      leitura,
      relogio,
    ),
  };
}

const MODELOS = [
  'vinculo',
  'marcacaoPonto',
  'ajusteBancoHoras',
  'diaNaoUtil',
  'jornadaVinculo',
  'lembretePonto',
  'ausencia',
];

describe('escritorioId em toda consulta (defesa em profundidade alem da RLS)', () => {
  it('cada consulta a tabela do ponto leva o escritorio no where ou no data', async () => {
    const dia = '2026-12-03';
    for (const existente of [false, true]) {
      const m = montar({ marcacaoExistente: existente });
      await m.painel.hoje(ESC);
      await m.pendencias.listar(ESC);
      await m.pendencias.lembrar(ESC, USR, VIN, dia);
      await m.banco.equipe(ESC);
      await m.banco.listarAjustes(ESC, VIN);
      await m.banco.criarAjuste(ESC, USR, VIN, {
        dia,
        minutos: 10,
        motivo: 'm',
      });
      await m.banco.excluirAjuste(ESC, USR, VIN, randomUUID());
      await m.feriados.listar(ESC, 2026);
      await m.feriados.criar(ESC, USR, { dia, nome: 'F' });
      await m.feriados.excluir(ESC, USR, randomUUID());
      await m.jornada.obter(ESC, VIN);
      await m.jornada.gravar(ESC, USR, VIN, {
        entradaPrevista: '09:00',
        jornadaDiariaMin: 480,
        diasUteis: [1],
      });
      await m.marcacoes.mes(ESC, VIN, '2026-12');
      await m.marcacoes.gravar(ESC, USR, VIN, dia, { entrada: '09:00' });
      await m.marcacoes.excluir(ESC, USR, VIN, dia);
      const vistos = new Set<string>();
      for (const c of m.chamadas.filter((x) => MODELOS.includes(x.modelo))) {
        vistos.add(c.modelo);
        const alvo = JSON.stringify(c.args.where ?? c.args.data ?? {});
        expect({
          c: `${c.modelo}.${c.metodo}`,
          ok: alvo.includes(ESC),
        }).toEqual({
          c: `${c.modelo}.${c.metodo}`,
          ok: true,
        });
      }
      expect([...vistos].sort()).toEqual([...MODELOS].sort());
      expect(m.brutas.length).toBeGreaterThan(0);
      for (const valores of m.brutas) expect(valores).toContain(ESC);
    }
  });
});

describe('campos cifrados e auditoria', () => {
  it('AAD canonico: tabela|coluna|id|escritorioId; alvo da auditoria e so o id', async () => {
    const m = montar();
    await m.marcacoes.gravar(ESC, USR, VIN, '2026-12-03', {
      entrada: '08:15',
      observacao: 'obs secreta',
    });
    const criada = m.chamadas.find(
      (c) => c.modelo === 'marcacaoPonto' && c.metodo === 'create',
    );
    const id = (criada?.args.data as { id: string }).id;
    expect(m.aads).toEqual([`MarcacaoPonto|observacao|${id}|${ESC}`]);
    expect(m.alvos).toEqual([
      { acao: 'CRIOU', recurso: 'MarcacaoPonto', alvo: id },
    ]);

    const aj = montar();
    const r = await aj.banco.criarAjuste(ESC, USR, VIN, {
      dia: '2026-12-03',
      minutos: -30,
      motivo: 'motivo secreto',
    });
    expect(aj.aads).toEqual([`AjusteBancoHoras|motivo|${r.id}|${ESC}`]);
    expect(aj.alvos).toEqual([
      { acao: 'CRIOU', recurso: 'AjusteBancoHoras', alvo: r.id },
    ]);
  });

  it('observacao e motivo nunca vao para log nem para mensagem de erro', async () => {
    const escritos: string[] = [];
    const espioes = (['log', 'info', 'warn', 'error', 'debug'] as const).map(
      (n) =>
        jest
          .spyOn(console, n)
          .mockImplementation(
            (...a: unknown[]) => void escritos.push(a.map(String).join(' ')),
          ),
    );
    const out = jest
      .spyOn(process.stdout, 'write')
      .mockImplementation((s: unknown) => {
        escritos.push(String(s));
        return true;
      });
    try {
      const m = montar();
      await m.marcacoes.gravar(ESC, USR, VIN, '2026-12-03', {
        entrada: '08:15',
        observacao: 'obs secreta',
      });
      await m.banco.criarAjuste(ESC, USR, VIN, {
        dia: '2026-12-03',
        minutos: 5,
        motivo: 'motivo secreto',
      });
      const mensagens: string[] = [];
      for (const invalida of [12345, { x: 'obs secreta' }, 'S'.repeat(301)]) {
        try {
          await m.marcacoes.gravar(ESC, USR, VIN, '2026-12-03', {
            entrada: '09:00',
            observacao: invalida as never,
          });
        } catch (e) {
          mensagens.push((e as Error).message);
        }
      }
      expect(mensagens).toHaveLength(3);
      escritos.push(...mensagens);
    } finally {
      espioes.forEach((e) => e.mockRestore());
      out.mockRestore();
    }
    const tudo = escritos.join('\n');
    for (const segredo of ['obs secreta', 'motivo secreto', '12345', 'SSSS']) {
      expect(tudo).not.toContain(segredo);
    }
  });
});

describe('fuso de Sao Paulo (sexta 22:00 em SP ja e sabado em UTC)', () => {
  it('painel e pendencias usam o dia de SP; janela de 30 dias exata', async () => {
    const m = montar();
    expect((await m.painel.hoje(ESC)).data).toBe('2026-12-04');
    const { itens } = await m.pendencias.listar(ESC);
    expect(itens[0].dia).toBe('2026-12-03');
    expect(itens[itens.length - 1].dia).toBe('2026-11-04');
  });

  it('mes: pendencias param em ontem (hoje e futuro do mes nao entram)', async () => {
    const m = montar();
    const mes = await m.marcacoes.mes(ESC, VIN, '2026-12');
    expect(mes.pendencias).toEqual(['2026-12-01', '2026-12-02', '2026-12-03']);
  });

  it('PUT no dia que ainda e futuro em SP, mas ja e hoje em UTC, = 400', async () => {
    const m = montar();
    await expect(async () =>
      m.marcacoes.gravar(ESC, USR, VIN, '2026-12-05', { entrada: '09:00' }),
    ).rejects.toThrow('dia no futuro');
    await expect(
      m.marcacoes.gravar(ESC, USR, VIN, '2026-12-04', { entrada: '09:00' }),
    ).resolves.toBeDefined();
  });
});

describe('consultas em lote e teto', () => {
  it('painel, banco e pendencias fazem o mesmo numero de consultas com 1 ou 300 vinculos', async () => {
    const pequeno = montar({ vinculos: 1 });
    const grande = montar({ vinculos: 300 });
    for (const m of [pequeno, grande]) {
      await m.painel.hoje(ESC);
      await m.banco.equipe(ESC);
      await m.pendencias.listar(ESC);
    }
    expect(grande.chamadas.length).toBe(pequeno.chamadas.length);
  });

  it('teto: LIMITE_VINCULOS vinculos passam, um a mais = 422 (a consulta pede teto + 1)', async () => {
    await expect(
      montar({ vinculos: LIMITE_VINCULOS }).painel.hoje(ESC),
    ).resolves.toBeDefined();
    await expect(
      montar({ vinculos: LIMITE_VINCULOS + 1 }).painel.hoje(ESC),
    ).rejects.toThrow('muitos vinculos');
  });

  it('ausencia cancelada nunca conta: na leitura e na trava de marcacao', async () => {
    const m = montar();
    await m.painel.hoje(ESC);
    await m.marcacoes.gravar(ESC, USR, VIN, '2026-12-03', { entrada: '09:00' });
    const aus = m.chamadas.filter((c) => c.modelo === 'ausencia');
    expect(aus.map((c) => c.metodo).sort()).toEqual(['findFirst', 'findMany']);
    for (const c of aus) {
      expect((c.args.where as { situacao: unknown }).situacao).toEqual({
        not: 'CANCELADA',
      });
    }
    const trava = aus.find((c) => c.metodo === 'findFirst');
    expect((trava?.args.where as { tipo: unknown }).tipo).toEqual({
      in: ['FERIAS', 'LICENCA', 'ATESTADO'],
    });
  });
});
