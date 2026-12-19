import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { AuditoriaService } from '../auditoria/auditoria.service';
import {
  aadDe,
  CriptografiaService,
} from '../criptografia/criptografia.service';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import {
  DadosCandidato,
  DadosPessoa,
  dadosPreenchidos,
  PessoasService,
} from './pessoas.service';

// Chave de teste fora da lista de segredos conhecidos (nao precisa de permissao de teste).
const CHAVE =
  '9a3f51c07e2b48d6a1f0e93c5b7d2a846c1e0f9d3b5a7c28e4f16d0b9a3c5e72';
const ESC = '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b';
const OUTRO = '0b1c2d3e-4f50-4a6b-8c7d-9e0f1a2b3c4d';
const CPF_COM_MASCARA = ' 529.982.247-25 ';
const DADOS: DadosCandidato = {
  cpf: CPF_COM_MASCARA,
  rg: '12.345.678-9',
  nascimento: '1990-05-17',
  endereco: 'Rua Exemplo, 100, Centro',
  telefone: '(11) 99999-0000',
};

type Linha = {
  id: string;
  escritorioId: string;
  nome: string;
  cpf: string | null;
  rg: string | null;
  nascimento: string | null;
  endereco: string | null;
  telefone: string | null;
  criadoEm: Date;
};

type Pessoa = Omit<Linha, 'criadoEm'>;

// tx falso com tabelas em memoria. Os metodos honram o where como recebido: se o codigo deixar
// escritorioId de fora, a linha de outro escritorio aparece e o teste cai.
function montarTx() {
  const linhas: Linha[] = [];
  const criar = jest.fn(
    ({
      data,
    }: {
      data: Pick<Linha, 'id' | 'escritorioId' | 'nome'> & Partial<Linha>;
    }) => {
      const linha: Linha = {
        cpf: null,
        rg: null,
        nascimento: null,
        endereco: null,
        telefone: null,
        criadoEm: new Date(),
        ...data,
      };
      linhas.push(linha);
      return Promise.resolve(linha);
    },
  );
  const findFirst = jest.fn(
    ({ where }: { where: { id: string; escritorioId: string } }) =>
      Promise.resolve(
        linhas.find(
          (l) => l.id === where.id && l.escritorioId === where.escritorioId,
        ) ?? null,
      ),
  );
  const findMany = jest.fn(
    ({
      where,
      take,
      cursor,
      skip,
    }: {
      where: { escritorioId: string; id?: { in: string[] } };
      take?: number;
      cursor?: { id: string };
      skip?: number;
    }) => {
      const ordenadas = linhas
        .filter((l) => l.escritorioId === where.escritorioId)
        .filter((l) => !where.id || where.id.in.includes(l.id))
        .sort(
          (a, b) =>
            b.criadoEm.getTime() - a.criadoEm.getTime() ||
            (a.id < b.id ? 1 : -1),
        );
      const inicio = cursor
        ? ordenadas.findIndex((l) => l.id === cursor.id) + (skip ?? 0)
        : 0;
      const fim = take === undefined ? undefined : inicio + take;
      return Promise.resolve(
        ordenadas.slice(inicio, fim).map((l) => ({ id: l.id, nome: l.nome })),
      );
    },
  );
  const updateMany = jest.fn(
    ({
      where,
      data,
    }: {
      where: { id: string; escritorioId: string };
      data: Partial<Pessoa>;
    }) => {
      const alvo = linhas.find(
        (l) => l.id === where.id && l.escritorioId === where.escritorioId,
      );
      if (alvo) Object.assign(alvo, data);
      return Promise.resolve({ count: alvo ? 1 : 0 });
    },
  );
  const auditoriaCriar = jest.fn(() => Promise.resolve({}));
  const tx = {
    pessoa: { create: criar, findFirst, findMany, updateMany },
    auditoria: { create: auditoriaCriar },
  };
  return {
    tx: tx as never,
    linhas,
    criar,
    findMany,
    updateMany,
    auditoriaCriar,
  };
}

function montar() {
  const criptografia = new CriptografiaService();
  const auditoria = new AuditoriaService();
  const mock = montarTx();
  const run = jest.fn((_esc: string, fn: (t: never) => Promise<unknown>) =>
    fn(mock.tx),
  );
  const tenant = { run } as unknown as TenantPrismaService;
  const service = new PessoasService(tenant, auditoria, criptografia);
  return { service, criptografia, run, ...mock };
}

// Semeia uma pessoa direto na tabela falsa (nome cifrado com o AAD canonico), com data controlada.
function semear(
  m: ReturnType<typeof montar>,
  nome: string,
  criadoEm: Date,
  escritorioId = ESC,
): string {
  const id = randomUUID();
  const cifrado = m.criptografia.cifrar(
    escritorioId,
    nome,
    aadDe('Pessoa', 'nome', id, escritorioId),
  );
  m.linhas.push({
    id,
    escritorioId,
    nome: cifrado,
    cpf: null,
    rg: null,
    nascimento: null,
    endereco: null,
    telefone: null,
    criadoEm,
  });
  return id;
}

describe('PessoasService.criar', () => {
  const original = process.env.PRAXIS_RH_MASTER_KEY;
  beforeAll(() => {
    process.env.PRAXIS_RH_MASTER_KEY = CHAVE;
  });
  afterAll(() => {
    if (original === undefined) delete process.env.PRAXIS_RH_MASTER_KEY;
    else process.env.PRAXIS_RH_MASTER_KEY = original;
  });

  it('grava o nome cifrado com o AAD do id e devolve o nome em claro', async () => {
    const m = montar();
    const usuarioId = randomUUID();
    const criada = await m.service.criar(ESC, usuarioId, 'José da Conceição');
    expect(criada.nome).toBe('José da Conceição');
    const gravado = m.criar.mock.lastCall![0] as {
      data: { id: string; nome: string };
    };
    expect(gravado.data.id).toBe(criada.id);
    expect(gravado.data.nome.startsWith('v1.')).toBe(true);
    expect(gravado.data.nome).not.toContain('Conceição');
    expect(
      m.criptografia.decifrar(
        ESC,
        gravado.data.nome,
        aadDe('Pessoa', 'nome', criada.id, ESC),
      ),
    ).toBe('José da Conceição');
  });

  it('registra CRIOU Pessoa com o id, sem o nome', async () => {
    const m = montar();
    const usuarioId = randomUUID();
    const criada = await m.service.criar(ESC, usuarioId, 'Maria Teste');
    expect(m.auditoriaCriar).toHaveBeenCalledWith({
      data: {
        escritorioId: ESC,
        usuarioId,
        acao: 'CRIOU',
        alvo: `Pessoa:${criada.id}`,
      },
    });
  });
});

describe('PessoasService.salvarDados', () => {
  const original = process.env.PRAXIS_RH_MASTER_KEY;
  beforeAll(() => {
    process.env.PRAXIS_RH_MASTER_KEY = CHAVE;
  });
  afterAll(() => {
    if (original === undefined) delete process.env.PRAXIS_RH_MASTER_KEY;
    else process.env.PRAXIS_RH_MASTER_KEY = original;
  });

  async function pessoaCom(
    m: ReturnType<typeof montar>,
    dados: Partial<DadosCandidato>,
  ) {
    const { id } = await m.service.criar(ESC, randomUUID(), 'Pessoa Teste');
    await m.service.salvarDados(m.tx, ESC, id, { ...DADOS, ...dados });
    return id;
  }

  it('grava cada campo cifrado: valor começa com v1. e nunca tem o texto claro', async () => {
    const m = montar();
    await pessoaCom(m, {});
    const linha = m.linhas[m.linhas.length - 1];
    for (const valor of [
      linha.cpf,
      linha.rg,
      linha.nascimento,
      linha.endereco,
      linha.telefone,
    ]) {
      expect(valor?.startsWith('v1.')).toBe(true);
    }
    expect(linha.cpf).not.toContain('52998224725');
    expect(linha.rg).not.toContain('12.345.678-9');
    expect(linha.nascimento).not.toContain('1990');
    expect(linha.endereco).not.toContain('Rua Exemplo');
    expect(linha.telefone).not.toContain('99999');
  });

  it('CPF com máscara e espaços é salvo sem máscara e lido de volta', async () => {
    const m = montar();
    const id = await pessoaCom(m, {});
    const dados = await m.service.ler(m.tx, ESC, id);
    expect(dados.cpf).toBe('52998224725');
  });

  it('CPF inválido lança 422 sem ecoar o valor digitado', async () => {
    const m = montar();
    const { id } = await m.service.criar(ESC, randomUUID(), 'Pessoa Teste');
    const erro = await m.service
      .salvarDados(m.tx, ESC, id, { ...DADOS, cpf: '123.456.789-00' })
      .catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(UnprocessableEntityException);
    expect(JSON.stringify(erro)).not.toContain('123.456.789-00');
    expect((erro as Error).message).toBe('cpf invalido');
  });

  it('nascimento com formato errado é 400; data inexistente ou no futuro é 422', async () => {
    const m = montar();
    const { id } = await m.service.criar(ESC, randomUUID(), 'Pessoa Teste');
    await expect(
      m.service.salvarDados(m.tx, ESC, id, {
        ...DADOS,
        nascimento: '17/05/1990',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      m.service.salvarDados(m.tx, ESC, id, {
        ...DADOS,
        nascimento: '2026-02-30',
      }),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    await expect(
      m.service.salvarDados(m.tx, ESC, id, {
        ...DADOS,
        nascimento: '2999-01-01',
      }),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  it('nascimento hoje (São Paulo) é recusado; ontem vale (passada estrita)', async () => {
    jest.useFakeTimers({ now: new Date('2026-12-02T02:30:00Z') });
    try {
      const m = montar();
      const { id } = await m.service.criar(ESC, randomUUID(), 'Pessoa Teste');
      await expect(
        m.service.salvarDados(m.tx, ESC, id, {
          ...DADOS,
          nascimento: '2026-12-01',
        }),
      ).rejects.toBeInstanceOf(UnprocessableEntityException);
      await expect(
        m.service.salvarDados(m.tx, ESC, id, {
          ...DADOS,
          nascimento: '2026-11-30',
        }),
      ).resolves.toBeUndefined();
    } finally {
      jest.useRealTimers();
    }
  });

  it('nenhuma mensagem de erro repete o valor digitado', async () => {
    const m = montar();
    const { id } = await m.service.criar(ESC, randomUUID(), 'Pessoa Teste');
    const casos: [Partial<DadosCandidato>, string][] = [
      [{ endereco: 'x'.repeat(201) }, 'xxxxxxxxxx'],
      [{ telefone: '12AB' }, '12AB'],
      [{ nascimento: '17/05/1990' }, '17/05/1990'],
      [{ nascimento: '2999-01-01' }, '2999-01-01'],
      [{ cpf: '111.444.777-00' }, '111.444.777-00'],
    ];
    for (const [parcial, segredo] of casos) {
      const erro = await m.service
        .salvarDados(m.tx, ESC, id, { ...DADOS, ...parcial })
        .catch((e: unknown) => e);
      expect(erro).toBeInstanceOf(Error);
      expect(JSON.stringify(erro)).not.toContain(segredo);
      expect((erro as Error).message).not.toContain(segredo);
    }
  });

  it('grava só as cinco colunas do candidato, nunca o nome', async () => {
    const m = montar();
    const id = await pessoaCom(m, {});
    const { data } = m.updateMany.mock.lastCall![0] as {
      data: Record<string, unknown>;
    };
    expect(Object.keys(data).sort()).toEqual([
      'cpf',
      'endereco',
      'nascimento',
      'rg',
      'telefone',
    ]);
    expect(data).not.toHaveProperty('nome');
    expect(m.linhas.find((l) => l.id === id)!.nome.startsWith('v1.')).toBe(
      true,
    );
  });

  it('texto vazio é recusado (400); 200 caracteres passa e 201 falha', async () => {
    const m = montar();
    const { id } = await m.service.criar(ESC, randomUUID(), 'Pessoa Teste');
    await expect(
      m.service.salvarDados(m.tx, ESC, id, { ...DADOS, endereco: '   ' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      m.service.salvarDados(m.tx, ESC, id, { ...DADOS, rg: '' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      m.service.salvarDados(m.tx, ESC, id, {
        ...DADOS,
        endereco: 'a'.repeat(200),
      }),
    ).resolves.toBeUndefined();
    await expect(
      m.service.salvarDados(m.tx, ESC, id, {
        ...DADOS,
        endereco: 'a'.repeat(201),
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('telefone vale com 8 a 15 dígitos após remover máscara; fora disso é 400', async () => {
    const m = montar();
    const id = await pessoaCom(m, { telefone: '(11) 99999-0000' });
    expect((await m.service.ler(m.tx, ESC, id)).telefone).toBe('11999990000');
    await expect(
      m.service.salvarDados(m.tx, ESC, id, { ...DADOS, telefone: '1234567' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      m.service.salvarDados(m.tx, ESC, id, {
        ...DADOS,
        telefone: '1'.repeat(16),
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('pessoa de outro escritório ou inexistente: 404 e nada gravado', async () => {
    const m = montar();
    const { id } = await m.service.criar(ESC, randomUUID(), 'Pessoa Teste');
    await expect(
      m.service.salvarDados(m.tx, OUTRO, id, DADOS),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(m.linhas[0].cpf).toBeNull();
  });
});

describe('PessoasService.ler', () => {
  const original = process.env.PRAXIS_RH_MASTER_KEY;
  beforeAll(() => {
    process.env.PRAXIS_RH_MASTER_KEY = CHAVE;
  });
  afterAll(() => {
    if (original === undefined) delete process.env.PRAXIS_RH_MASTER_KEY;
    else process.env.PRAXIS_RH_MASTER_KEY = original;
  });

  it('devolve o texto original, com acento', async () => {
    const m = montar();
    const { id } = await m.service.criar(
      ESC,
      randomUUID(),
      'José da Conceição',
    );
    await m.service.salvarDados(m.tx, ESC, id, DADOS);
    const dados = await m.service.ler(m.tx, ESC, id);
    expect(dados.nome).toBe('José da Conceição');
    expect(dados.rg).toBe('12.345.678-9');
    expect(dados.endereco).toBe('Rua Exemplo, 100, Centro');
    expect(dados.nascimento).toBe('1990-05-17');
  });

  it('AAD ligado à coluna: valor de cpf copiado para rg não decifra', async () => {
    const m = montar();
    const { id } = await m.service.criar(ESC, randomUUID(), 'Pessoa Teste');
    await m.service.salvarDados(m.tx, ESC, id, DADOS);
    const linha = m.linhas[0];
    linha.rg = linha.cpf;
    await expect(m.service.ler(m.tx, ESC, id)).rejects.toThrow(
      'falha ao decifrar',
    );
  });

  it('AAD ligado ao id: valor copiado para outra pessoa não decifra', async () => {
    const m = montar();
    const { id } = await m.service.criar(ESC, randomUUID(), 'Pessoa Teste');
    await m.service.salvarDados(m.tx, ESC, id, DADOS);
    const outra = await m.service.criar(ESC, randomUUID(), 'Outra Pessoa');
    const origem = m.linhas.find((l) => l.id === id)!;
    const destino = m.linhas.find((l) => l.id === outra.id)!;
    destino.cpf = origem.cpf;
    await expect(m.service.ler(m.tx, ESC, outra.id)).rejects.toThrow(
      'falha ao decifrar',
    );
  });

  it('pessoa de outro escritório: 404', async () => {
    const m = montar();
    const { id } = await m.service.criar(ESC, randomUUID(), 'Pessoa Teste');
    await expect(m.service.ler(m.tx, OUTRO, id)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});

describe('dadosPreenchidos', () => {
  const completos = { id: 'p', nome: 'Pessoa', ...DADOS };

  it('verdadeiro quando os cinco campos do candidato estão preenchidos', () => {
    expect(dadosPreenchidos(completos)).toBe(true);
  });

  it.each(['cpf', 'rg', 'nascimento', 'endereco', 'telefone'] as const)(
    'falso quando falta %s',
    (campo) => {
      const resto: DadosPessoa = { ...completos };
      delete resto[campo];
      expect(dadosPreenchidos(resto)).toBe(false);
    },
  );

  it('falso quando um campo está vazio', () => {
    expect(dadosPreenchidos({ ...completos, rg: '' })).toBe(false);
  });
});

describe('PessoasService.buscar', () => {
  const original = process.env.PRAXIS_RH_MASTER_KEY;
  beforeAll(() => {
    process.env.PRAXIS_RH_MASTER_KEY = CHAVE;
  });
  afterAll(() => {
    if (original === undefined) delete process.env.PRAXIS_RH_MASTER_KEY;
    else process.env.PRAXIS_RH_MASTER_KEY = original;
  });

  it('acha pelo nome sem acento e sem diferença de maiúscula', async () => {
    const m = montar();
    await m.service.criar(ESC, randomUUID(), 'José da Conceição');
    const achados = await m.service.buscar(ESC, 'jose');
    expect(achados.map((p) => p.nome)).toEqual(['José da Conceição']);
    const caixa = await m.service.buscar(ESC, 'CONCEICAO');
    expect(caixa.map((p) => p.nome)).toEqual(['José da Conceição']);
  });

  it('termo vazio devolve os mais recentes, no máximo 50', async () => {
    const m = montar();
    const base = Date.parse('2026-12-01T12:00:00Z');
    for (let i = 0; i < 60; i++) {
      semear(m, `Pessoa ${i}`, new Date(base + i * 1000));
    }
    const achados = await m.service.buscar(ESC, '');
    expect(achados).toHaveLength(50);
    expect(achados[0].nome).toBe('Pessoa 59');
    expect(achados[49].nome).toBe('Pessoa 10');
  });

  it('acha a pessoa mais antiga entre 1.200 (além das 500 mais recentes)', async () => {
    const m = montar();
    const base = Date.parse('2026-01-01T00:00:00Z');
    const antiga = semear(m, 'Alvo Antigo', new Date(base));
    for (let i = 1; i <= 1199; i++) {
      semear(m, `Pessoa ${i}`, new Date(base + i * 1000));
    }
    const achados = await m.service.buscar(ESC, 'alvo');
    expect(achados).toEqual([{ id: antiga, nome: 'Alvo Antigo' }]);
    expect(m.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: 500 }),
    );
  });

  it('termo vazio faz uma só consulta e para nas 50 primeiras', async () => {
    const m = montar();
    const base = Date.parse('2026-01-01T00:00:00Z');
    for (let i = 0; i < 1200; i++) {
      semear(m, `Pessoa ${i}`, new Date(base + i * 1000));
    }
    const achados = await m.service.buscar(ESC, '');
    expect(achados).toHaveLength(50);
    expect(m.findMany).toHaveBeenCalledTimes(1);
  });

  it('não devolve pessoa de outro escritório', async () => {
    const m = montar();
    semear(m, 'Maria Outra', new Date(), OUTRO);
    await expect(m.service.buscar(ESC, 'maria')).resolves.toEqual([]);
  });
});

describe('PessoasService.lerNomes', () => {
  const original = process.env.PRAXIS_RH_MASTER_KEY;
  beforeAll(() => {
    process.env.PRAXIS_RH_MASTER_KEY = CHAVE;
  });
  afterAll(() => {
    if (original === undefined) delete process.env.PRAXIS_RH_MASTER_KEY;
    else process.env.PRAXIS_RH_MASTER_KEY = original;
  });

  it('uma so consulta ao banco para todos os ids, e devolve o nome decifrado por id', async () => {
    const m = montar();
    const a = semear(m, 'José da Conceição', new Date());
    const b = semear(m, 'Maria', new Date());
    const nomes = await m.service.lerNomes(m.tx, ESC, [a, b]);
    expect(m.findMany).toHaveBeenCalledTimes(1);
    expect(nomes.get(a)).toBe('José da Conceição');
    expect(nomes.get(b)).toBe('Maria');
  });

  it('pessoa de outro escritorio nao volta no mapa', async () => {
    const m = montar();
    const deOutro = semear(m, 'Maria Outra', new Date(), OUTRO);
    const nomes = await m.service.lerNomes(m.tx, ESC, [deOutro]);
    expect(nomes.has(deOutro)).toBe(false);
  });

  it('nome cifrado de outra pessoa nao decifra: AAD errado falha', async () => {
    const m = montar();
    const a = semear(m, 'Ana', new Date());
    const b = semear(m, 'Bia', new Date());
    const linhaB = m.linhas.find((l) => l.id === b);
    const linhaA = m.linhas.find((l) => l.id === a);
    if (!linhaA || !linhaB) throw new Error('semeadura');
    linhaB.nome = linhaA.nome;
    await expect(m.service.lerNomes(m.tx, ESC, [b])).rejects.toThrow();
  });
});

describe('PessoasService.atualizarCampos', () => {
  const original = process.env.PRAXIS_RH_MASTER_KEY;
  beforeAll(() => {
    process.env.PRAXIS_RH_MASTER_KEY = CHAVE;
  });
  afterAll(() => {
    if (original === undefined) delete process.env.PRAXIS_RH_MASTER_KEY;
    else process.env.PRAXIS_RH_MASTER_KEY = original;
  });

  it('null explicito limpa a coluna cifrada; os outros campos ficam intactos', async () => {
    const m = montar();
    const { id } = await m.service.criar(ESC, randomUUID(), 'Pessoa Teste');
    await m.service.salvarDados(m.tx, ESC, id, DADOS);
    await m.service.atualizarCampos(m.tx, ESC, id, {
      cpf: null,
      telefone: null,
    });
    const dados = await m.service.ler(m.tx, ESC, id);
    expect(dados.cpf).toBeUndefined();
    expect(dados.telefone).toBeUndefined();
    expect(dados.rg).toBe('12.345.678-9');
    expect(dados.nascimento).toBe('1990-05-17');
    expect(dados.endereco).toBe('Rua Exemplo, 100, Centro');
  });

  it('null no nome lanca 400 antes de gravar: nome nao se limpa', async () => {
    const m = montar();
    const { id } = await m.service.criar(ESC, randomUUID(), 'Pessoa Teste');
    await expect(
      m.service.atualizarCampos(m.tx, ESC, id, { nome: null }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(m.updateMany).not.toHaveBeenCalled();
    const dados = await m.service.ler(m.tx, ESC, id);
    expect(dados.nome).toBe('Pessoa Teste');
  });

  it('texto troca e null limpa no mesmo chamado', async () => {
    const m = montar();
    const { id } = await m.service.criar(ESC, randomUUID(), 'Pessoa Teste');
    await m.service.salvarDados(m.tx, ESC, id, DADOS);
    await m.service.atualizarCampos(m.tx, ESC, id, {
      telefone: null,
      rg: '98.765.432-1',
    });
    const dados = await m.service.ler(m.tx, ESC, id);
    expect(dados.telefone).toBeUndefined();
    expect(dados.rg).toBe('98.765.432-1');
  });
});

describe('PessoasService.dadosParaHolerite', () => {
  const original = process.env.PRAXIS_RH_MASTER_KEY;
  beforeAll(() => {
    process.env.PRAXIS_RH_MASTER_KEY = CHAVE;
  });
  afterAll(() => {
    if (original === undefined) delete process.env.PRAXIS_RH_MASTER_KEY;
    else process.env.PRAXIS_RH_MASTER_KEY = original;
  });

  it('devolve so nome e cpf em claro, lendo so essas duas colunas', async () => {
    const m = montar();
    const { id } = await m.service.criar(
      ESC,
      randomUUID(),
      'José da Conceição',
    );
    await m.service.salvarDados(m.tx, ESC, id, DADOS);
    const dados = await m.service.dadosParaHolerite(m.tx, ESC, id);
    expect(dados).toEqual({ nome: 'José da Conceição', cpf: '52998224725' });
    const findFirst = (m.tx as unknown as { pessoa: { findFirst: jest.Mock } })
      .pessoa.findFirst;
    expect(findFirst).toHaveBeenLastCalledWith({
      where: { id, escritorioId: ESC },
      select: { id: true, nome: true, cpf: true },
    });
  });

  it('pessoa sem CPF devolve cpf null', async () => {
    const m = montar();
    const { id } = await m.service.criar(ESC, randomUUID(), 'Sem Cpf');
    await expect(m.service.dadosParaHolerite(m.tx, ESC, id)).resolves.toEqual({
      nome: 'Sem Cpf',
      cpf: null,
    });
  });

  it('pessoa de outro escritorio: 404', async () => {
    const m = montar();
    const { id } = await m.service.criar(ESC, randomUUID(), 'Pessoa Teste');
    await expect(
      m.service.dadosParaHolerite(m.tx, OUTRO, id),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('CPF copiado para a coluna do nome nao decifra', async () => {
    const m = montar();
    const { id } = await m.service.criar(ESC, randomUUID(), 'Pessoa Teste');
    await m.service.salvarDados(m.tx, ESC, id, DADOS);
    const linha = m.linhas.find((l) => l.id === id)!;
    linha.nome = linha.cpf!;
    await expect(m.service.dadosParaHolerite(m.tx, ESC, id)).rejects.toThrow(
      'falha ao decifrar',
    );
  });
});
