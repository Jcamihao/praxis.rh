import { PrismaClient } from '@prisma/client';

// Privilegios do papel do app (praxis_rh_app) sobre as tabelas do R0. Consulta o catalogo do
// Postgres: falha se alguem der UPDATE ou DELETE a mais na migration.
const prisma = new PrismaClient({
  datasources: { db: { url: process.env.DATABASE_URL! } },
});
const PAPEL = 'praxis_rh_app';

afterAll(async () => {
  await prisma.$disconnect();
});

async function colunasDe(tabela: string): Promise<string[]> {
  const linhas = await prisma.$queryRaw<{ coluna: string }[]>`
    SELECT column_name AS coluna FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = ${tabela}
    ORDER BY ordinal_position`;
  return linhas.map((l) => l.coluna);
}

async function temPrivilegioEmColuna(
  tabela: string,
  coluna: string,
  privilegio: 'UPDATE',
) {
  const [linha] = await prisma.$queryRaw<{ ok: boolean }[]>`
    SELECT has_column_privilege(${PAPEL}, ${`"${tabela}"`}, ${coluna}, ${privilegio}) AS ok`;
  return linha.ok;
}

async function temPrivilegioDeTabela(
  tabela: string,
  privilegio: 'SELECT' | 'INSERT' | 'UPDATE' | 'DELETE',
) {
  const [linha] = await prisma.$queryRaw<{ ok: boolean }[]>`
    SELECT has_table_privilege(${PAPEL}, ${`"${tabela}"`}, ${privilegio}) AS ok`;
  return linha.ok;
}

async function colunasComUpdate(tabela: string): Promise<string[]> {
  const colunas = await colunasDe(tabela);
  const com: string[] = [];
  for (const c of colunas) {
    if (await temPrivilegioEmColuna(tabela, c, 'UPDATE')) com.push(c);
  }
  return com.sort();
}

describe('grants do papel praxis_rh_app', () => {
  it('conecta como praxis_rh_app', async () => {
    const [linha] = await prisma.$queryRaw<
      { usuario: string }[]
    >`SELECT current_user AS usuario`;
    expect(linha.usuario).toBe(PAPEL);
  });

  describe('Usuario', () => {
    it('UPDATE de coluna so em ativo, desativadoEm, papel e senhaHash (conferido em todas as colunas)', async () => {
      expect(await colunasComUpdate('Usuario')).toEqual([
        'ativo',
        'desativadoEm',
        'papel',
        'senhaHash',
      ]);
    });

    it('information_schema confirma as mesmas quatro colunas', async () => {
      const linhas = await prisma.$queryRaw<{ coluna: string }[]>`
        SELECT column_name AS coluna FROM information_schema.column_privileges
        WHERE table_schema = 'public' AND table_name = 'Usuario'
          AND grantee = ${PAPEL} AND privilege_type = 'UPDATE'
        ORDER BY column_name`;
      expect(linhas.map((l) => l.coluna)).toEqual([
        'ativo',
        'desativadoEm',
        'papel',
        'senhaHash',
      ]);
    });

    it.each(['escritorioId', 'email', 'nome'])(
      'UPDATE negado na coluna %s',
      async (coluna) => {
        expect(await temPrivilegioEmColuna('Usuario', coluna, 'UPDATE')).toBe(
          false,
        );
      },
    );

    it('UPDATE negado na tabela inteira', async () => {
      expect(await temPrivilegioDeTabela('Usuario', 'UPDATE')).toBe(false);
    });

    it('DELETE negado', async () => {
      expect(await temPrivilegioDeTabela('Usuario', 'DELETE')).toBe(false);
    });
  });

  describe('Escritorio', () => {
    it('UPDATE negado na tabela e em nenhuma coluna', async () => {
      expect(await temPrivilegioDeTabela('Escritorio', 'UPDATE')).toBe(false);
      expect(await colunasComUpdate('Escritorio')).toEqual([]);
    });

    it('DELETE negado', async () => {
      expect(await temPrivilegioDeTabela('Escritorio', 'DELETE')).toBe(false);
    });
  });
});

describe('grants do papel praxis_rh_app (R1: pessoa)', () => {
  describe('Pessoa', () => {
    it('SELECT e INSERT na tabela', async () => {
      expect(await temPrivilegioDeTabela('Pessoa', 'SELECT')).toBe(true);
      expect(await temPrivilegioDeTabela('Pessoa', 'INSERT')).toBe(true);
    });

    it('UPDATE so em nome, cpf, rg, nascimento, endereco, telefone e email (conferido em todas as colunas)', async () => {
      expect(await colunasComUpdate('Pessoa')).toEqual([
        'cpf',
        'email',
        'endereco',
        'nascimento',
        'nome',
        'rg',
        'telefone',
      ]);
    });

    it('UPDATE negado na tabela inteira (escritorioId e criadoEm de fora)', async () => {
      expect(await temPrivilegioDeTabela('Pessoa', 'UPDATE')).toBe(false);
      expect(
        await temPrivilegioEmColuna('Pessoa', 'escritorioId', 'UPDATE'),
      ).toBe(false);
    });

    it('DELETE negado', async () => {
      expect(await temPrivilegioDeTabela('Pessoa', 'DELETE')).toBe(false);
    });
  });
});

describe('grants do papel praxis_rh_app (R1: empresa e modelo)', () => {
  describe('EmpresaCliente', () => {
    it('UPDATE so em regimeTributario, grauRisco, fap e convencaoPadraoId (conferido em todas as colunas)', async () => {
      expect(await colunasComUpdate('EmpresaCliente')).toEqual([
        'convencaoPadraoId',
        'fap',
        'grauRisco',
        'regimeTributario',
      ]);
    });

    it('UPDATE negado na tabela inteira e na coluna nome', async () => {
      expect(await temPrivilegioDeTabela('EmpresaCliente', 'UPDATE')).toBe(
        false,
      );
      expect(
        await temPrivilegioEmColuna('EmpresaCliente', 'nome', 'UPDATE'),
      ).toBe(false);
    });

    it('DELETE negado', async () => {
      expect(await temPrivilegioDeTabela('EmpresaCliente', 'DELETE')).toBe(
        false,
      );
    });
  });

  describe('ModeloDocumentos', () => {
    it('UPDATE negado na tabela e em nenhuma coluna', async () => {
      expect(await temPrivilegioDeTabela('ModeloDocumentos', 'UPDATE')).toBe(
        false,
      );
      expect(await colunasComUpdate('ModeloDocumentos')).toEqual([]);
    });

    it('DELETE negado', async () => {
      expect(await temPrivilegioDeTabela('ModeloDocumentos', 'DELETE')).toBe(
        false,
      );
    });
  });

  describe('ItemModelo', () => {
    it('UPDATE so em obrigatorio e ordem (conferido em todas as colunas)', async () => {
      expect(await colunasComUpdate('ItemModelo')).toEqual([
        'obrigatorio',
        'ordem',
      ]);
    });

    it('DELETE permitido (substituir o modelo apaga os itens antigos)', async () => {
      expect(await temPrivilegioDeTabela('ItemModelo', 'DELETE')).toBe(true);
    });
  });
});

describe('grants do papel praxis_rh_app (R1: admissao, documento e link)', () => {
  describe('Admissao', () => {
    it('SELECT e INSERT na tabela, sem DELETE', async () => {
      expect(await temPrivilegioDeTabela('Admissao', 'SELECT')).toBe(true);
      expect(await temPrivilegioDeTabela('Admissao', 'INSERT')).toBe(true);
      expect(await temPrivilegioDeTabela('Admissao', 'DELETE')).toBe(false);
    });

    it('UPDATE so em status, completaEm, exportadoEm e exportadoPorId (conferido em todas as colunas)', async () => {
      expect(await colunasComUpdate('Admissao')).toEqual([
        'completaEm',
        'exportadoEm',
        'exportadoPorId',
        'status',
      ]);
    });
  });

  describe('DocumentoEnviado', () => {
    it('SELECT e INSERT na tabela, sem DELETE', async () => {
      expect(await temPrivilegioDeTabela('DocumentoEnviado', 'SELECT')).toBe(
        true,
      );
      expect(await temPrivilegioDeTabela('DocumentoEnviado', 'INSERT')).toBe(
        true,
      );
      expect(await temPrivilegioDeTabela('DocumentoEnviado', 'DELETE')).toBe(
        false,
      );
    });

    it('UPDATE so nas colunas de envio e conferencia (conferido em todas as colunas)', async () => {
      expect(await colunasComUpdate('DocumentoEnviado')).toEqual([
        'arquivoId',
        'conferidoEm',
        'conferidoPor',
        'enviadoEm',
        'mime',
        'status',
        'tamanho',
        'validade',
      ]);
    });
  });

  describe('LinkCandidato', () => {
    it('SELECT e INSERT na tabela, sem DELETE', async () => {
      expect(await temPrivilegioDeTabela('LinkCandidato', 'SELECT')).toBe(true);
      expect(await temPrivilegioDeTabela('LinkCandidato', 'INSERT')).toBe(true);
      expect(await temPrivilegioDeTabela('LinkCandidato', 'DELETE')).toBe(
        false,
      );
    });

    it('UPDATE so em revogadoEm e usadoEm (hashToken e expiraEm nunca mudam)', async () => {
      expect(await colunasComUpdate('LinkCandidato')).toEqual([
        'revogadoEm',
        'usadoEm',
      ]);
    });
  });
});

describe('grants do papel praxis_rh_app (R3: armazenamento de arquivo)', () => {
  describe('Arquivo', () => {
    it('SELECT, INSERT e DELETE na tabela', async () => {
      expect(await temPrivilegioDeTabela('Arquivo', 'SELECT')).toBe(true);
      expect(await temPrivilegioDeTabela('Arquivo', 'INSERT')).toBe(true);
      expect(await temPrivilegioDeTabela('Arquivo', 'DELETE')).toBe(true);
    });

    it('UPDATE negado na tabela e em nenhuma coluna (inclui local)', async () => {
      expect(await temPrivilegioDeTabela('Arquivo', 'UPDATE')).toBe(false);
      expect(await colunasComUpdate('Arquivo')).toEqual([]);
    });
  });
});

describe('grants do papel praxis_rh_app (lembretes: Lembrete)', () => {
  it('SELECT, INSERT e DELETE na tabela', async () => {
    expect(await temPrivilegioDeTabela('Lembrete', 'SELECT')).toBe(true);
    expect(await temPrivilegioDeTabela('Lembrete', 'INSERT')).toBe(true);
    expect(await temPrivilegioDeTabela('Lembrete', 'DELETE')).toBe(true);
  });

  it('UPDATE so em titulo, venceEm, concluidoEm e concluidoPorId (conferido em todas as colunas)', async () => {
    expect(await colunasComUpdate('Lembrete')).toEqual([
      'concluidoEm',
      'concluidoPorId',
      'titulo',
      'venceEm',
    ]);
  });

  it('UPDATE negado na tabela inteira', async () => {
    expect(await temPrivilegioDeTabela('Lembrete', 'UPDATE')).toBe(false);
  });
});

describe('grants do papel praxis_rh_app (ferias: Ausencia)', () => {
  it('SELECT e INSERT na tabela, sem DELETE', async () => {
    expect(await temPrivilegioDeTabela('Ausencia', 'SELECT')).toBe(true);
    expect(await temPrivilegioDeTabela('Ausencia', 'INSERT')).toBe(true);
    expect(await temPrivilegioDeTabela('Ausencia', 'DELETE')).toBe(false);
  });

  it('UPDATE so em inicio, fim, situacao, observacao, canceladoEm, abonoDias, especie e a decisao do pedido (origem nao muda; conferido em todas as colunas)', async () => {
    expect(await colunasComUpdate('Ausencia')).toEqual([
      'abonoDias',
      'canceladoEm',
      'decididoEm',
      'decididoPorId',
      'especie',
      'fim',
      'inicio',
      'motivoRecusa',
      'observacao',
      'situacao',
    ]);
  });
});

describe('grants do papel praxis_rh_app (pessoas: Vinculo)', () => {
  it('SELECT e INSERT na tabela, sem DELETE', async () => {
    expect(await temPrivilegioDeTabela('Vinculo', 'SELECT')).toBe(true);
    expect(await temPrivilegioDeTabela('Vinculo', 'INSERT')).toBe(true);
    expect(await temPrivilegioDeTabela('Vinculo', 'DELETE')).toBe(false);
  });

  it('UPDATE so em area, cargo, dataDesligamento e gestorVinculoId (conferido em todas as colunas)', async () => {
    expect(await colunasComUpdate('Vinculo')).toEqual([
      'area',
      'cargo',
      'dataDesligamento',
      'gestorVinculoId',
    ]);
  });

  it('UPDATE negado na tabela inteira', async () => {
    expect(await temPrivilegioDeTabela('Vinculo', 'UPDATE')).toBe(false);
  });
});

describe('grants do papel praxis_rh_app (guarda: convencao padrao)', () => {
  it('ConvencaoFolha: sem UPDATE em empresaClienteId nem em escritorioId', async () => {
    expect(
      await temPrivilegioEmColuna(
        'ConvencaoFolha',
        'empresaClienteId',
        'UPDATE',
      ),
    ).toBe(false);
    expect(
      await temPrivilegioEmColuna('ConvencaoFolha', 'escritorioId', 'UPDATE'),
    ).toBe(false);
  });
});

describe('grants do papel praxis_rh_app: VinculoAlteracao (historico imutavel)', () => {
  it('SELECT e INSERT na tabela inteira', async () => {
    expect(await temPrivilegioDeTabela('VinculoAlteracao', 'SELECT')).toBe(
      true,
    );
    expect(await temPrivilegioDeTabela('VinculoAlteracao', 'INSERT')).toBe(
      true,
    );
  });

  it('UPDATE negado na tabela inteira e em nenhuma coluna', async () => {
    expect(await temPrivilegioDeTabela('VinculoAlteracao', 'UPDATE')).toBe(
      false,
    );
    expect(await colunasComUpdate('VinculoAlteracao')).toEqual([]);
  });

  it('DELETE negado na tabela inteira', async () => {
    expect(await temPrivilegioDeTabela('VinculoAlteracao', 'DELETE')).toBe(
      false,
    );
  });
});

describe('grants do papel praxis_rh_app (item 18: PendenciaRegra)', () => {
  it('SELECT e INSERT na tabela, sem DELETE', async () => {
    expect(await temPrivilegioDeTabela('PendenciaRegra', 'SELECT')).toBe(true);
    expect(await temPrivilegioDeTabela('PendenciaRegra', 'INSERT')).toBe(true);
    expect(await temPrivilegioDeTabela('PendenciaRegra', 'DELETE')).toBe(false);
  });

  it('UPDATE so em estado, lembreteId, decididoPorId, decididoEm e resolvidoEm (conferido em todas as colunas)', async () => {
    expect(await colunasComUpdate('PendenciaRegra')).toEqual([
      'decididoEm',
      'decididoPorId',
      'estado',
      'lembreteId',
      'resolvidoEm',
    ]);
  });

  it.each([
    'origem',
    'chave',
    'titulo',
    'venceEm',
    'escritorioId',
    'vinculoId',
    'pessoaId',
    'empresaClienteId',
    'criadoEm',
  ])('UPDATE negado na coluna %s', async (coluna) => {
    expect(
      await temPrivilegioEmColuna('PendenciaRegra', coluna, 'UPDATE'),
    ).toBe(false);
  });
});

describe('grants do papel praxis_rh_app (fatia 3b: UsuarioModulo)', () => {
  it('SELECT, INSERT e DELETE; UPDATE negado na tabela e em nenhuma coluna', async () => {
    expect(await temPrivilegioDeTabela('UsuarioModulo', 'SELECT')).toBe(true);
    expect(await temPrivilegioDeTabela('UsuarioModulo', 'INSERT')).toBe(true);
    expect(await temPrivilegioDeTabela('UsuarioModulo', 'DELETE')).toBe(true);
    expect(await temPrivilegioDeTabela('UsuarioModulo', 'UPDATE')).toBe(false);
    expect(await colunasComUpdate('UsuarioModulo')).toEqual([]);
  });
});
