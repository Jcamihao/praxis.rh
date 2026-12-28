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
import { AvisoPrevioRepositorio } from '../pessoas/aviso-previo.repositorio';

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
  opcoes: {
    vinculos?: number;
    marcacaoExistente?: boolean;
    agora?: Date;
    marcacoes?: unknown[];
    avisos?: unknown[];
    ausencias?: { situacao: string }[];
    dataDesligamento?: Date;
    feriados?: string[];
    jornada?: {
      entradaPrevistaMin: number;
      jornadaDiariaMin: number;
      diasUteis: number;
    };
  } = {},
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
      const lidos = todos.slice(0, (args.take as number) ?? todos.length);
      const { dataDesligamento } = opcoes;
      return dataDesligamento
        ? lidos.map((v) => ({ ...v, dataDesligamento }))
        : lidos;
    }
    if (modelo === 'marcacaoPonto' && metodo === 'findMany') {
      return opcoes.marcacoes ?? [];
    }
    if (modelo === 'avisoPrevio' && metodo === 'findMany') {
      return opcoes.avisos ?? [];
    }
    if (modelo === 'ausencia' && metodo === 'findMany') {
      const { situacao } = args.where as {
        situacao: { in?: string[]; not?: string };
      };
      return (opcoes.ausencias ?? []).filter((a) =>
        situacao.in
          ? situacao.in.includes(a.situacao)
          : a.situacao !== situacao.not,
      );
    }
    if (modelo === 'jornadaVinculo' && metodo === 'findMany') {
      return opcoes.jornada ? [{ vinculoId: VIN, ...opcoes.jornada }] : [];
    }
    if (modelo === 'jornadaVinculo' && metodo === 'findUnique') {
      return opcoes.jornada ?? null;
    }
    if (modelo === 'avisoPrevio' && metodo === 'findFirst') {
      return opcoes.avisos?.[0] ?? null;
    }
    if (modelo === 'diaNaoUtil' && metodo !== 'create') {
      const feriados = (opcoes.feriados ?? []).map((d) => ({
        dia: new Date(`${d}T00:00:00Z`),
      }));
      if (metodo === 'findMany') return feriados;
      if (metodo === 'findFirst') return feriados[0] ?? null;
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
  const relogio = () => opcoes.agora ?? AGORA;
  const leitura = new PontoLeitura(modulos, new AvisoPrevioRepositorio());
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
  'avisoPrevio',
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
    // Painel le em lote; a gravacao trava (findFirst) e le de novo para o atraso do recibo.
    expect(aus.map((c) => c.metodo).sort()).toEqual([
      'findFirst',
      'findMany',
      'findMany',
    ]);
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

describe('aviso trabalhado no mes e no painel', () => {
  const aviso = (reducao: string, fim: string) => ({
    id: 'a1',
    vinculoId: VIN,
    tipo: 'TRABALHADO',
    inicio: new Date('2026-11-01T00:00:00Z'),
    fim: new Date(fim),
    reducao,
    criadoPorId: USR,
    criadoEm: AGORA,
  });
  // Quarta 2026-12-02: entrada 540, saida 960, intervalo 60 = 6 h trabalhadas.
  const seisHoras = {
    id: 'm1',
    vinculoId: VIN,
    dia: new Date('2026-12-02T00:00:00Z'),
    entrada: 540,
    saidaIntervalo: 720,
    retornoIntervalo: 780,
    saida: 960,
    observacao: null,
    origem: 'MANUAL',
    atualizadoEm: AGORA,
    criadoEm: AGORA,
  };

  it('mes: aviso DUAS_HORAS zera o saldo das 6 h; sem aviso o saldo e -120', async () => {
    const comAviso = montar({
      marcacoes: [seisHoras],
      avisos: [aviso('DUAS_HORAS_POR_DIA', '2026-12-31T00:00:00Z')],
    });
    expect(
      (await comAviso.marcacoes.mes(ESC, VIN, '2026-12')).saldoMesMin,
    ).toBe(0);
    const sem = montar({ marcacoes: [seisHoras] });
    expect((await sem.marcacoes.mes(ESC, VIN, '2026-12')).saldoMesMin).toBe(
      -120,
    );
  });

  // Aviso que abona os dias 2026-12-01 a 2026-12-07; batida as 10:00 (1 h depois da entrada prevista).
  const abono = () => aviso('SETE_DIAS_CORRIDOS', '2026-12-07T00:00:00Z');
  const chegadaTarde = {
    ...seisHoras,
    dia: new Date('2026-12-07T00:00:00Z'),
    entrada: 600,
  };

  it('painel: batida em dia abonado nao conta atraso; sem aviso conta', async () => {
    const agora = new Date('2026-12-07T15:00:00Z');
    const com = await montar({
      agora,
      marcacoes: [chegadaTarde],
      avisos: [abono()],
    }).painel.hoje(ESC);
    expect(com.itens[0]).toMatchObject({ situacao: 'PRESENTE', atrasoMin: 0 });
    expect(com.atrasos).toBe(0);
    const sem = await montar({
      agora,
      marcacoes: [chegadaTarde],
    }).painel.hoje(ESC);
    expect(sem.itens[0]).toMatchObject({
      situacao: 'ATRASADO',
      atrasoMin: 60,
    });
  });

  it('mes: dia abonado com batida tem atrasoMin 0', async () => {
    const opcoes = {
      agora: new Date('2026-12-07T15:00:00Z'),
      marcacoes: [chegadaTarde],
    };
    const com = montar({ ...opcoes, avisos: [abono()] });
    expect(
      (await com.marcacoes.mes(ESC, VIN, '2026-12')).dias[0].atrasoMin,
    ).toBe(0);
    const sem = montar(opcoes);
    expect(
      (await sem.marcacoes.mes(ESC, VIN, '2026-12')).dias[0].atrasoMin,
    ).toBe(60);
  });

  it('recibo da gravacao: dia abonado tem atrasoMin 0', async () => {
    const gravar = (avisos: unknown[]) =>
      montar({ avisos }).marcacoes.gravar(ESC, USR, VIN, '2026-12-03', {
        entrada: '10:00',
      });
    expect((await gravar([abono()])).atrasoMin).toBe(0);
    expect((await gravar([])).atrasoMin).toBe(60);
  });

  it('DUAS_HORAS: atraso ate 120 min nao conta; so o excedente conta (painel e mes)', async () => {
    const agora = new Date('2026-12-07T15:00:00Z');
    const dia = new Date('2026-12-07T00:00:00Z');
    const avisos = [aviso('DUAS_HORAS_POR_DIA', '2026-12-31T00:00:00Z')];
    const ate2h = montar({
      agora,
      marcacoes: [{ ...seisHoras, dia, entrada: 660 }],
      avisos,
    });
    const painel = await ate2h.painel.hoje(ESC);
    expect(painel.itens[0]).toMatchObject({
      situacao: 'PRESENTE',
      atrasoMin: 0,
    });
    expect(painel.atrasos).toBe(0);
    const alem = montar({
      agora,
      marcacoes: [{ ...seisHoras, dia, entrada: 661 }],
      avisos,
    });
    const painelAlem = await alem.painel.hoje(ESC);
    expect(painelAlem.itens[0]).toMatchObject({
      situacao: 'ATRASADO',
      atrasoMin: 1,
    });
    expect(
      (await alem.marcacoes.mes(ESC, VIN, '2026-12')).dias[0].atrasoMin,
    ).toBe(1);
  });

  // Sabado 2026-12-05 (folga) e segunda 2026-12-07 cadastrada como feriado: batida atrasada nao atrasa.
  it.each([
    ['folga', '2026-12-05', []],
    ['feriado', '2026-12-07', ['2026-12-07']],
  ])(
    'DUAS_HORAS em %s: sem atraso (painel, mes e recibo)',
    async (_nome, dia, feriados) => {
      const m = montar({
        agora: new Date(`${dia}T15:00:00Z`),
        marcacoes: [
          { ...seisHoras, dia: new Date(`${dia}T00:00:00Z`), entrada: 600 },
        ],
        avisos: [aviso('DUAS_HORAS_POR_DIA', '2026-12-31T00:00:00Z')],
        feriados,
      });
      expect((await m.painel.hoje(ESC)).itens[0].atrasoMin).toBe(0);
      expect(
        (await m.marcacoes.mes(ESC, VIN, '2026-12')).dias[0].atrasoMin,
      ).toBe(0);
      const recibo = await m.marcacoes.gravar(ESC, USR, VIN, dia, {
        entrada: '10:00',
      });
      expect(recibo.atrasoMin).toBe(0);
    },
  );

  it.each([
    ['folga', '2026-12-05', []],
    ['feriado', '2026-12-07', ['2026-12-07']],
  ])(
    '%s sem aviso: batida atrasada nao conta atraso nem vira ATRASADO',
    async (_nome, dia, feriados) => {
      const m = montar({
        agora: new Date(`${dia}T15:00:00Z`),
        marcacoes: [
          { ...seisHoras, dia: new Date(`${dia}T00:00:00Z`), entrada: 600 },
        ],
        feriados,
      });
      const painel = await m.painel.hoje(ESC);
      expect(painel.itens[0]).toMatchObject({
        situacao: 'PRESENTE',
        atrasoMin: 0,
      });
      expect(painel.atrasos).toBe(0);
      expect(
        (await m.marcacoes.mes(ESC, VIN, '2026-12')).dias[0].atrasoMin,
      ).toBe(0);
      expect(
        (await m.marcacoes.gravar(ESC, USR, VIN, dia, { entrada: '10:00' }))
          .atrasoMin,
      ).toBe(0);
    },
  );

  // Quinta 2026-12-03, entrada 10:00 (60 min depois). A folha nao desconta atraso em dia com ausencia.
  const ausenciaEm = (tipo: string, situacao: string) => ({
    id: 'au1',
    vinculoId: VIN,
    tipo,
    situacao,
    inicio: new Date('2026-12-03T00:00:00Z'),
    fim: new Date('2026-12-03T00:00:00Z'),
    abonoDias: null,
  });
  const comAusencia = (tipo: string, situacao: string) =>
    montar({
      agora: new Date('2026-12-03T15:00:00Z'),
      marcacoes: [
        { ...seisHoras, dia: new Date('2026-12-03T00:00:00Z'), entrada: 600 },
      ],
      ausencias: [ausenciaEm(tipo, situacao)],
    });

  it.each(['FALTA', 'ATESTADO', 'LICENCA', 'FERIAS'])(
    'dia com %s registrada: sem atraso no painel e no mes, como na folha',
    async (tipo) => {
      const m = comAusencia(tipo, 'REGISTRADA');
      const painel = await m.painel.hoje(ESC);
      expect(painel.itens[0]).toMatchObject({
        situacao: 'PRESENTE',
        atrasoMin: 0,
      });
      expect(
        (await m.marcacoes.mes(ESC, VIN, '2026-12')).dias[0].atrasoMin,
      ).toBe(0);
    },
  );

  it('recibo: dia com FALTA registrada nao conta atraso e consulta com o escritorio', async () => {
    const m = comAusencia('FALTA', 'PREVISTA');
    const recibo = await m.marcacoes.gravar(ESC, USR, VIN, '2026-12-03', {
      entrada: '10:00',
    });
    expect(recibo.atrasoMin).toBe(0);
    const consulta = m.chamadas.find(
      (c) => c.modelo === 'ausencia' && c.metodo === 'findMany',
    );
    expect(consulta?.args.where).toMatchObject({ escritorioId: ESC });
  });

  it.each([
    ['OUTRO', 'REGISTRADA'],
    ['ATESTADO', 'PEDIDA'],
    ['ATESTADO', 'RECUSADA'],
  ])('%s %s nao tira o atraso', async (tipo, situacao) => {
    const m = comAusencia(tipo, situacao);
    expect((await m.painel.hoje(ESC)).itens[0].atrasoMin).toBe(60);
    expect((await m.marcacoes.mes(ESC, VIN, '2026-12')).dias[0].atrasoMin).toBe(
      60,
    );
  });

  it('mes: batida fora do vinculo nao conta atraso, como na folha', async () => {
    // Antes da admissao (vinculo comeca em 2026-01-01).
    const m = montar({
      agora: new Date('2026-12-03T15:00:00Z'),
      marcacoes: [
        { ...seisHoras, dia: new Date('2025-12-04T00:00:00Z'), entrada: 600 },
      ],
    });
    expect((await m.marcacoes.mes(ESC, VIN, '2025-12')).dias[0].atrasoMin).toBe(
      0,
    );
  });

  it('mes: desligamento retroativo tira o atraso so dos dias depois dele', async () => {
    const batida = (dia: string) => ({
      ...seisHoras,
      dia: new Date(`${dia}T00:00:00Z`),
      entrada: 600,
    });
    const m = montar({
      agora: new Date('2026-12-03T15:00:00Z'),
      marcacoes: [batida('2026-12-02'), batida('2026-12-03')],
      dataDesligamento: new Date('2026-12-02T00:00:00Z'),
    });
    const { dias } = await m.marcacoes.mes(ESC, VIN, '2026-12');
    expect(dias.map((d) => d.atrasoMin)).toEqual([60, 0]);
  });

  // Jornada so de sabado: sabado e dia de trabalho, segunda nao (mascara 64 = bit do sabado).
  describe('jornada com dias uteis proprios', () => {
    const SO_SABADO = {
      entradaPrevistaMin: 540,
      jornadaDiariaMin: 480,
      diasUteis: 64,
    };

    it('sabado e dia de trabalho: atraso de 60 min conta no painel e no recibo', async () => {
      const m = montar({
        agora: new Date('2026-12-05T15:00:00Z'),
        jornada: SO_SABADO,
        marcacoes: [
          { ...seisHoras, dia: new Date('2026-12-05T00:00:00Z'), entrada: 600 },
        ],
      });
      expect(await m.painel.hoje(ESC)).toMatchObject({ atrasos: 1 });
      expect((await m.painel.hoje(ESC)).itens[0]).toMatchObject({
        situacao: 'ATRASADO',
        atrasoMin: 60,
      });
      const recibo = await montar({
        agora: new Date('2026-12-08T15:00:00Z'),
        jornada: SO_SABADO,
      }).marcacoes.gravar(ESC, USR, VIN, '2026-12-05', { entrada: '10:00' });
      expect(recibo.atrasoMin).toBe(60);
    });

    it('segunda nao e dia de trabalho: batida atrasada nao conta atraso', async () => {
      const m = montar({
        agora: new Date('2026-12-07T15:00:00Z'),
        jornada: SO_SABADO,
        marcacoes: [
          { ...seisHoras, dia: new Date('2026-12-07T00:00:00Z'), entrada: 600 },
        ],
      });
      expect((await m.painel.hoje(ESC)).itens[0]).toMatchObject({
        situacao: 'PRESENTE',
        atrasoMin: 0,
      });
      const recibo = await montar({
        agora: new Date('2026-12-08T15:00:00Z'),
        jornada: SO_SABADO,
      }).marcacoes.gravar(ESC, USR, VIN, '2026-12-07', { entrada: '10:00' });
      expect(recibo.atrasoMin).toBe(0);
    });
  });

  it('recibo: DUAS_HORAS em dia de trabalho desconta a reducao; feriado consultado com o escritorio', async () => {
    const m = montar({
      avisos: [aviso('DUAS_HORAS_POR_DIA', '2026-12-31T00:00:00Z')],
    });
    const recibo = await m.marcacoes.gravar(ESC, USR, VIN, '2026-12-03', {
      entrada: '11:01',
    });
    expect(recibo.atrasoMin).toBe(1);
    const feriado = m.chamadas.find(
      (c) => c.modelo === 'diaNaoUtil' && c.metodo === 'findFirst',
    );
    expect(feriado?.args.where).toEqual({
      escritorioId: ESC,
      dia: new Date('2026-12-03T00:00:00Z'),
    });
  });

  it('abono vale tambem em folga: atraso 0 no sabado dentro dos 7 dias', async () => {
    const m = montar({
      agora: new Date('2026-12-05T15:00:00Z'),
      marcacoes: [
        { ...seisHoras, dia: new Date('2026-12-05T00:00:00Z'), entrada: 600 },
      ],
      avisos: [abono()],
    });
    expect((await m.painel.hoje(ESC)).itens[0].atrasoMin).toBe(0);
  });

  it('mes: dia abonado sem batida nao vira pendencia', async () => {
    const agora = new Date('2026-12-09T15:00:00Z');
    const pendencias = async (avisos: unknown[]) =>
      (await montar({ agora, avisos }).marcacoes.mes(ESC, VIN, '2026-12'))
        .pendencias;
    expect(await pendencias([abono()])).toEqual(['2026-12-08']);
    expect(await pendencias([])).toContain('2026-12-01');
  });

  it('painel: dia abonado sem batida e NAO_UTIL; sem aviso continua AUSENTE', async () => {
    const segunda = new Date('2026-12-07T15:00:00Z');
    const abonado = montar({
      agora: segunda,
      avisos: [aviso('SETE_DIAS_CORRIDOS', '2026-12-07T00:00:00Z')],
    });
    const comAviso = await abonado.painel.hoje(ESC);
    expect(comAviso.itens[0].situacao).toBe('NAO_UTIL');
    const sem = await montar({ agora: segunda }).painel.hoje(ESC);
    expect(sem.itens[0].situacao).toBe('AUSENTE');
  });
});
