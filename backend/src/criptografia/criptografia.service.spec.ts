import {
  aadDe,
  CriptografiaService,
  derivarChaveEscritorio,
  kidDe,
} from './criptografia.service';

// Chave publica de teste (SEGREDOS_CONHECIDOS.masterDeTeste): so passa com PRAXIS_RH_PERMITE_SEGREDO_DE_TESTE=1.
const MASTER = '0123456789abcdef'.repeat(4);
// Chaves so para o chaveiro (valores aleatorios de teste, nunca usados em producao).
const CHAVE_A =
  '9a3f51c07e2b48d6a1f0e93c5b7d2a846c1e0f9d3b5a7c28e4f16d0b9a3c5e72';
const CHAVE_B =
  'c4d8e2f1a7b93065d2e8f4a1c6b0973e5a1d9f3e7c2b8a46f0e5d1c9b7a3e268';
const ESC = 'esc-a';
// AAD canonico de uma linha qualquer (tabela|coluna|id|escritorioId).
const AAD = aadDe('Documento', 'texto', 'doc-1', ESC);
const FORMATO = /^v1\.k1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]*$/;

// Vetor conhecido gerado por scripts/vetor-conhecido.py (HKDF e AES-256-GCM em Python, independente).
const VETOR_ESCRITORIO = '6f1c2a9e-3b4d-4e5f-8a7b-9c0d1e2f3a4b';
const VETOR_AAD = 'Pessoa|nome|pes-1|6f1c2a9e-3b4d-4e5f-8a7b-9c0d1e2f3a4b';
const VETOR_CHAVE_HEX =
  'b8a4261798d762424d37324f9d3abd75b8b8a4e0f65fd3eea806beaa9ff93b1a';
const VETOR_VALOR =
  'v1.k1.AAECAwQFBgcICQoL.XRqOGGyoPVe73aCWTU18Ag.wCJeVDxeufQZvvNNHzO_mvLDc8k';

// Env de chaveiro limpa a cada teste; null = variavel ausente.
function servico(chave: string | null = MASTER) {
  delete process.env.PRAXIS_RH_MASTER_KEYS;
  delete process.env.PRAXIS_RH_MASTER_KEY_ATUAL;
  if (chave === null) delete process.env.PRAXIS_RH_MASTER_KEY;
  else process.env.PRAXIS_RH_MASTER_KEY = chave;
  return new CriptografiaService();
}

// Troca 1 caractere da parte i (0=v, 1=kid, 2=iv, 3=tag, 4=ct) na posicao pos.
function adulterar(valor: string, i: number, pos: number): string {
  const partes = valor.split('.');
  const p = partes[i];
  const c = p[pos] === 'A' ? 'B' : 'A';
  partes[i] = p.slice(0, pos) + c + p.slice(pos + 1);
  return partes.join('.');
}

describe('CriptografiaService', () => {
  const original = process.env.PRAXIS_RH_MASTER_KEY;
  const permite = process.env.PRAXIS_RH_PERMITE_SEGREDO_DE_TESTE;
  afterEach(() => {
    if (original === undefined) delete process.env.PRAXIS_RH_MASTER_KEY;
    else process.env.PRAXIS_RH_MASTER_KEY = original;
    if (permite === undefined)
      delete process.env.PRAXIS_RH_PERMITE_SEGREDO_DE_TESTE;
    else process.env.PRAXIS_RH_PERMITE_SEGREDO_DE_TESTE = permite;
  });

  describe('vetor conhecido (Python)', () => {
    it('deriva a chave do vetor conhecido', () => {
      expect(
        derivarChaveEscritorio(
          Buffer.from(MASTER, 'hex'),
          VETOR_ESCRITORIO,
        ).toString('hex'),
      ).toBe(VETOR_CHAVE_HEX);
    });

    it('decifra o valor gerado em Python', () => {
      const c = servico();
      expect(c.decifrar(VETOR_ESCRITORIO, VETOR_VALOR, VETOR_AAD)).toBe(
        'José da Conceição',
      );
    });
  });

  describe('roundtrip', () => {
    it('roundtrip de "José da Conceição", "" e 1 MB', () => {
      const c = servico();
      for (const texto of ['José da Conceição', '', 'x'.repeat(1024 * 1024)]) {
        expect(c.decifrar(ESC, c.cifrar(ESC, texto, AAD), AAD)).toBe(texto);
      }
    });

    it('cifrarBytes e decifrarBytes: Buffer de ida e volta, binario inclusive', () => {
      const c = servico();
      const dados = Buffer.from([0, 1, 2, 254, 255, 0, 128]);
      const v = c.cifrarBytes(ESC, dados, AAD);
      expect(kidDe(v)).toBe('k1');
      expect(c.decifrarBytes(ESC, v, AAD).equals(dados)).toBe(true);
    });

    it('cifrar e decifrar equivalem a cifrarBytes/decifrarBytes em UTF-8', () => {
      const c = servico();
      const v = c.cifrar(ESC, 'ação', AAD);
      expect(c.decifrarBytes(ESC, v, AAD).toString('utf8')).toBe('ação');
    });

    it('outra instancia com a mesma chave mestra decifra', () => {
      const v = servico().cifrar(ESC, 'abc', AAD);
      expect(servico().decifrar(ESC, v, AAD)).toBe('abc');
    });
  });

  describe('formato', () => {
    it('bate o regex, iv tem 16 chars e duas cifragens diferem', () => {
      const c = servico();
      const a = c.cifrar(ESC, 'mesmo texto', AAD);
      const b = c.cifrar(ESC, 'mesmo texto', AAD);
      expect(a).toMatch(FORMATO);
      expect(b).toMatch(FORMATO);
      expect(a.split('.')[2]).toHaveLength(16);
      expect(a).not.toBe(b);
      expect(a.split('.')[2]).not.toBe(b.split('.')[2]);
    });

    it('texto vazio gera ct vazio no formato', () => {
      expect(servico().cifrar(ESC, '', AAD)).toMatch(FORMATO);
    });

    it('nao contem o texto claro (UTF-8 nem base64)', () => {
      const texto = 'segredo clinico do colaborador fulano';
      const v = servico().cifrar(ESC, texto, AAD);
      const buf = Buffer.from(texto, 'utf8');
      expect(v).not.toContain(texto);
      expect(v).not.toContain('segredo');
      expect(v).not.toContain(buf.toString('base64url').slice(0, 12));
      expect(v).not.toContain(buf.toString('base64').slice(0, 12));
    });
  });

  describe('decifrar falha generica', () => {
    const texto = 'conteudo sensivel da avaliacao';
    let c: CriptografiaService;
    let v: string;
    beforeEach(() => {
      c = servico();
      v = c.cifrar(ESC, texto, AAD);
    });

    function falhaSemVazar(fn: () => unknown) {
      let erro: unknown;
      try {
        fn();
      } catch (e) {
        erro = e;
      }
      expect(erro).toBeInstanceOf(Error);
      const msg = (erro as Error).message;
      expect(msg).toBe('falha ao decifrar');
      expect(msg).not.toContain(texto);
      expect(msg).not.toContain(MASTER);
      expect(msg).not.toContain(v);
    }

    it('chave de outro escritorio', () => {
      falhaSemVazar(() => c.decifrar('esc-b', v, AAD));
    });

    it('outra chave mestra', () => {
      const outra = servico('fedcba9876543210'.repeat(4));
      falhaSemVazar(() => outra.decifrar(ESC, v, AAD));
    });

    it.each([
      ['kid', 1, 1],
      ['iv inicio', 2, 0],
      ['iv fim', 2, 15],
      ['tag meio', 3, 5],
      ['tag ultimo char', 3, 21],
      ['ct meio', 4, 3],
      ['ct ultimo char', 4, -1],
    ])('adulterar %s', (_, parte, pos) => {
      const p = v.split('.')[parte];
      falhaSemVazar(() =>
        c.decifrar(ESC, adulterar(v, parte, pos < 0 ? p.length - 1 : pos), AAD),
      );
    });

    it('tag com base64url nao canonico (so bits de preenchimento mudam)', () => {
      // 22 chars = 132 bits para 16 bytes: os 4 bits baixos do ultimo char sao
      // descartados no decode. Trocar so eles da os MESMOS bytes: tem que lancar.
      const abc =
        'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
      const partes = v.split('.');
      const tag = partes[3];
      const trocado = tag.slice(0, 21) + abc[abc.indexOf(tag[21]) ^ 1];
      expect(Buffer.from(trocado, 'base64url')).toEqual(
        Buffer.from(tag, 'base64url'),
      );
      partes[3] = trocado;
      falhaSemVazar(() => c.decifrar(ESC, partes.join('.'), AAD));
    });

    it('caractere invalido de base64url numa parte', () => {
      const partes = v.split('.');
      partes[2] = partes[2].slice(0, 15) + '!';
      falhaSemVazar(() => c.decifrar(ESC, partes.join('.'), AAD));
    });

    it('versão ou kid inválido falha com mensagem genérica', () => {
      falhaSemVazar(() => c.decifrar(ESC, v.replace(/^v1/, 'v2'), AAD));
      falhaSemVazar(() => c.decifrar(ESC, v.replace('.k1.', '.k9.'), AAD));
      falhaSemVazar(() => c.decifrar(ESC, v.replace('.k1.', '.kx.'), AAD));
      falhaSemVazar(() => c.decifrar(ESC, v.replace('.k1.', '.k.'), AAD));
    });

    it('partes faltando e sobrando', () => {
      const partes = v.split('.');
      falhaSemVazar(() => c.decifrar(ESC, partes.slice(0, 4).join('.'), AAD));
      falhaSemVazar(() => c.decifrar(ESC, `${v}.AAAA`, AAD));
    });

    it('iv e tag com tamanho errado', () => {
      const partes = v.split('.');
      const ivCurto = [...partes];
      ivCurto[2] = partes[2].slice(0, 12);
      falhaSemVazar(() => c.decifrar(ESC, ivCurto.join('.'), AAD));
      const tagCurta = [...partes];
      tagCurta[3] = partes[3].slice(0, 16);
      falhaSemVazar(() => c.decifrar(ESC, tagCurta.join('.'), AAD));
    });

    it('string aleatoria, vazia e nao-string', () => {
      falhaSemVazar(() => c.decifrar(ESC, 'qualquer coisa', AAD));
      falhaSemVazar(() => c.decifrar(ESC, '', AAD));
      falhaSemVazar(() => c.decifrar(ESC, 'v1.k1....', AAD));
      falhaSemVazar(() => c.decifrar(ESC, null as unknown as string, AAD));
    });

    it('decifrarBytes falha com a mesma mensagem generica', () => {
      expect(() => c.decifrarBytes(ESC, 'lixo', AAD)).toThrow(
        new Error('falha ao decifrar'),
      );
    });
  });

  describe('AAD (amarra o cifrado a tabela, coluna, linha e escritorio)', () => {
    const texto = 'nota da avaliacao';
    let c: CriptografiaService;
    let v: string;
    beforeEach(() => {
      c = servico();
      v = c.cifrar(ESC, texto, AAD);
    });

    function falhaGenerica(fn: () => unknown) {
      expect(fn).toThrow(new Error('falha ao decifrar'));
    }

    it('roundtrip com o mesmo AAD', () => {
      expect(
        c.decifrar(ESC, v, aadDe('Documento', 'texto', 'doc-1', ESC)),
      ).toBe(texto);
    });

    it('AAD diferente falha', () => {
      falhaGenerica(() =>
        c.decifrar(ESC, v, aadDe('Documento', 'texto', 'doc-2', ESC)),
      );
      falhaGenerica(() =>
        c.decifrar(ESC, v, aadDe('Documento', 'resumo', 'doc-1', ESC)),
      );
      falhaGenerica(() =>
        c.decifrar(ESC, v, aadDe('Avaliacao', 'texto', 'doc-1', ESC)),
      );
      falhaGenerica(() =>
        c.decifrar(ESC, v, aadDe('Documento', 'texto', 'doc-1')),
      );
    });

    it('outro escritorioId falha', () => {
      falhaGenerica(() => c.decifrar('esc-b', v, AAD));
      falhaGenerica(() =>
        c.decifrar(ESC, v, aadDe('Documento', 'texto', 'doc-1', 'esc-b')),
      );
    });

    it('valor copiado para outra linha (id diferente no AAD) falha', () => {
      const linha1 = aadDe('Documento', 'texto', 'doc-1', ESC);
      const linha2 = aadDe('Documento', 'texto', 'doc-2', ESC);
      const daLinha1 = c.cifrar(ESC, 'conteudo da linha 1', linha1);
      expect(c.decifrar(ESC, daLinha1, linha1)).toBe('conteudo da linha 1');
      falhaGenerica(() => c.decifrar(ESC, daLinha1, linha2));
    });

    it.each(['', undefined, null, 42])(
      'AAD vazio ou ausente (%p) lanca no cifrar e no decifrar',
      (aad) => {
        expect(() => c.cifrar(ESC, 'x', aad as string)).toThrow('aad invalido');
        expect(() => c.decifrar(ESC, v, aad as string)).toThrow('aad invalido');
        expect(() =>
          c.cifrarBytes(ESC, Buffer.from('x'), aad as string),
        ).toThrow('aad invalido');
      },
    );
  });

  describe('escritorioId', () => {
    it.each(['', null, undefined, 42])('invalido (%p) lanca', (id) => {
      const c = servico();
      const v = c.cifrar(ESC, 'x', AAD);
      expect(() => c.cifrar(id as string, 'x', AAD)).toThrow();
      expect(() => c.decifrar(id as string, v, AAD)).toThrow();
    });
  });

  describe('chave mestra no construtor', () => {
    it.each([
      ['ausente', null],
      ['vazia', ''],
      ['63 hex', 'a'.repeat(63)],
      ['65 hex', 'a'.repeat(65)],
      ['nao-hex', 'z'.repeat(64)],
      ['com espacos', ` ${'a'.repeat(62)} `],
    ])('%s lanca sem ecoar o valor', (_, chave) => {
      let erro: Error | undefined;
      try {
        servico(chave);
      } catch (e) {
        erro = e as Error;
      }
      expect(erro?.message).toMatch(/PRAXIS_RH_MASTER_KEY/);
      if (chave) expect(erro?.message).not.toContain(chave.trim());
    });

    it.each([
      ['zeros (valor de exemplo antigo do .env.example)', '0'.repeat(64)],
      ['todos os bytes iguais (ff)', 'f'.repeat(64)],
      ['todos os bytes iguais (ab)', 'ab'.repeat(32)],
      ['todos os bytes iguais, maiusculo', 'AB'.repeat(32)],
      ['31 bytes zero e 01 no fim', `${'00'.repeat(31)}01`],
      [
        '15 bytes distintos repetidos',
        '000102030405060708090a0b0c0d0e'.repeat(2).padEnd(64, '0'),
      ],
    ])(
      'chave mestra fraca (menos de 16 bytes distintos): %s lanca sem ecoar o valor',
      (_, chave) => {
        let erro: Error | undefined;
        try {
          servico(chave);
        } catch (e) {
          erro = e as Error;
        }
        expect(erro?.message).toMatch(/PRAXIS_RH_MASTER_KEY/);
        expect(erro?.message).not.toContain(chave);
        expect(erro?.message).not.toContain(chave.slice(0, 8));
      },
    );

    it.each([
      ['0123456789abcdef x4', MASTER],
      ['e2e0 x16', 'e2e0'.repeat(16)],
      ['maiusculo', MASTER.toUpperCase()],
    ])(
      'chave de teste de suite (%s) so passa com PRAXIS_RH_PERMITE_SEGREDO_DE_TESTE=1',
      (_, chave) => {
        delete process.env.PRAXIS_RH_PERMITE_SEGREDO_DE_TESTE;
        expect(() => servico(chave)).toThrow(/PRAXIS_RH_MASTER_KEY/);
        process.env.PRAXIS_RH_PERMITE_SEGREDO_DE_TESTE = '1';
        expect(() => servico(chave)).not.toThrow();
      },
    );

    it('aceita 64 hex minusculo e maiusculo', () => {
      expect(() => servico(MASTER)).not.toThrow();
      expect(() => servico(MASTER.toUpperCase())).not.toThrow();
      const v = servico(MASTER.toUpperCase()).cifrar(ESC, 'x', AAD);
      expect(servico(MASTER).decifrar(ESC, v, AAD)).toBe('x');
    });

    it('PRAXIS_RH_MASTER_KEY e PRAXIS_RH_MASTER_KEYS juntas sao recusadas', () => {
      process.env.PRAXIS_RH_MASTER_KEYS = `k1:${CHAVE_A}`;
      process.env.PRAXIS_RH_MASTER_KEY_ATUAL = 'k1';
      process.env.PRAXIS_RH_MASTER_KEY = CHAVE_B;
      let erro: Error | undefined;
      try {
        new CriptografiaService();
      } catch (e) {
        erro = e as Error;
      }
      expect(erro?.message).toMatch(/PRAXIS_RH_MASTER_KEY/);
      expect(erro?.message).not.toContain(CHAVE_A);
      expect(erro?.message).not.toContain(CHAVE_B);
      delete process.env.PRAXIS_RH_MASTER_KEYS;
      delete process.env.PRAXIS_RH_MASTER_KEY_ATUAL;
    });
  });
});

describe('derivarChaveEscritorio', () => {
  const m = Buffer.from(MASTER, 'hex');

  it('32 bytes, deterministica, difere por escritorio e por chave mestra', () => {
    const a = derivarChaveEscritorio(m, 'esc-a');
    expect(a).toHaveLength(32);
    expect(derivarChaveEscritorio(m, 'esc-a').equals(a)).toBe(true);
    expect(derivarChaveEscritorio(m, 'esc-b').equals(a)).toBe(false);
    const outra = Buffer.from('fedcba9876543210'.repeat(4), 'hex');
    expect(derivarChaveEscritorio(outra, 'esc-a').equals(a)).toBe(false);
  });
});

describe('aadDe', () => {
  it('monta tabela|coluna|id|escritorioId (escritorioId opcional)', () => {
    expect(aadDe('Documento', 'texto', 'doc-1', 'esc-1')).toBe(
      'Documento|texto|doc-1|esc-1',
    );
    expect(aadDe('Pessoa', 'nome', 'pes-1')).toBe('Pessoa|nome|pes-1');
  });

  it.each([
    ['tabela vazia', ['', 'texto', 'doc-1', 'esc-1']],
    ['coluna vazia', ['Documento', '', 'doc-1', 'esc-1']],
    ['id vazio', ['Documento', 'texto', '', 'esc-1']],
    ['escritorioId vazio', ['Documento', 'texto', 'doc-1', '']],
    ['| na tabela', ['Doc|umento', 'texto', 'doc-1', 'esc-1']],
    ['| na coluna', ['Documento', 'te|xto', 'doc-1', 'esc-1']],
    ['| no id', ['Documento', 'texto', 'doc|1', 'esc-1']],
    ['| no escritorioId', ['Documento', 'texto', 'doc-1', 'esc|1']],
    ['id nao-string', ['Documento', 'texto', 42, 'esc-1']],
  ])('aadDe recusa %s', (_, partes) => {
    const [t, c, i, e] = partes as [string, string, string, string];
    expect(() => aadDe(t, c, i, e)).toThrow('aad invalido');
  });
});

describe('chaveiro com varias chaves', () => {
  const ENV_LISTA = [
    'PRAXIS_RH_MASTER_KEYS',
    'PRAXIS_RH_MASTER_KEY_ATUAL',
  ] as const;
  const salvo = ENV_LISTA.map((n) => process.env[n]);
  afterEach(() => {
    ENV_LISTA.forEach((n, i) => {
      const v = salvo[i];
      if (v === undefined) delete process.env[n];
      else process.env[n] = v;
    });
    delete process.env.PRAXIS_RH_MASTER_KEY;
  });

  // undefined = variavel ausente. PRAXIS_RH_MASTER_KEY fica so se passada.
  function multi(
    lista: string | undefined,
    atual: string | undefined,
    unica?: string,
  ) {
    if (unica === undefined) delete process.env.PRAXIS_RH_MASTER_KEY;
    else process.env.PRAXIS_RH_MASTER_KEY = unica;
    if (lista === undefined) delete process.env.PRAXIS_RH_MASTER_KEYS;
    else process.env.PRAXIS_RH_MASTER_KEYS = lista;
    if (atual === undefined) delete process.env.PRAXIS_RH_MASTER_KEY_ATUAL;
    else process.env.PRAXIS_RH_MASTER_KEY_ATUAL = atual;
    return new CriptografiaService();
  }

  const falha = (fn: () => unknown) =>
    expect(fn).toThrow(new Error('falha ao decifrar'));

  it('so PRAXIS_RH_MASTER_KEY (compat): vira k1, atual, cifra e decifra', () => {
    const c = multi(undefined, undefined, CHAVE_A);
    const v = c.cifrar(ESC, 'compat', AAD);
    expect(kidDe(v)).toBe('k1');
    expect(c.decifrar(ESC, v, AAD)).toBe('compat');
  });

  it('cifra com a ATUAL e le valores de qualquer kid da lista', () => {
    const antigo = multi(undefined, undefined, CHAVE_A).cifrar(
      ESC,
      'de k1',
      AAD,
    );
    const novo = multi(`k1:${CHAVE_A},k2:${CHAVE_B}`, 'k2').cifrar(
      ESC,
      'de k2',
      AAD,
    );
    expect(kidDe(novo)).toBe('k2');
    const c = multi(`k1:${CHAVE_A},k2:${CHAVE_B}`, 'k2');
    expect(c.decifrar(ESC, antigo, AAD)).toBe('de k1');
    expect(c.decifrar(ESC, novo, AAD)).toBe('de k2');
  });

  it('chaveiro: valor cifrado com k1 decifra apos k2 virar atual, e recifrarValor migra para k2', () => {
    const v1 = multi(undefined, undefined, CHAVE_A).cifrar(
      ESC,
      'texto de k1',
      AAD,
    );
    const c = multi(`k1:${CHAVE_A},k2:${CHAVE_B}`, 'k2');
    expect(kidDe(v1)).toBe('k1');
    expect(c.decifrar(ESC, v1, AAD)).toBe('texto de k1');
    const v2 = c.recifrarValor(ESC, v1, AAD);
    expect(kidDe(v2)).toBe('k2');
    expect(c.decifrar(ESC, v2, AAD)).toBe('texto de k1');
    expect(c.recifrarValor(ESC, v2, AAD)).toBe(v2);
  });

  it('ATUAL voltando para k1 cifra com k1 e ainda le k2', () => {
    const novo = multi(`k1:${CHAVE_A},k2:${CHAVE_B}`, 'k2').cifrar(
      ESC,
      'de k2',
      AAD,
    );
    const c = multi(`k1:${CHAVE_A},k2:${CHAVE_B}`, 'k1');
    const agora = c.cifrar(ESC, 'x', AAD);
    expect(kidDe(agora)).toBe('k1');
    expect(c.decifrar(ESC, novo, AAD)).toBe('de k2');
  });

  it('kid com mais de um digito funciona (k10)', () => {
    const c = multi(`k1:${CHAVE_A},k10:${CHAVE_B}`, 'k10');
    const v = c.cifrar(ESC, 'dez', AAD);
    expect(v.startsWith('v1.k10.')).toBe(true);
    expect(c.decifrar(ESC, v, AAD)).toBe('dez');
  });

  it('kid fora do ambiente nunca cai para a chave atual', () => {
    // Cifra de verdade com kid k9 e a MESMA chave que sera a atual do leitor (CHAVE_A).
    // Se o leitor caisse para a atual, o GCM decifraria: so a falta do kid no ambiente impede.
    const v = multi(`k9:${CHAVE_A}`, 'k9').cifrar(ESC, 'x', AAD);
    expect(kidDe(v)).toBe('k9');
    falha(() => multi(`k1:${CHAVE_A}`, 'k1').decifrar(ESC, v, AAD));
    falha(() => multi(`k1:${CHAVE_A}`, 'k1').recifrarValor(ESC, v, AAD));
  });

  it('kid ausente com a mesma chave da atual: recifrarValor falha, nao migra', () => {
    const v = multi(`k9:${CHAVE_A}`, 'k9').cifrar(ESC, 'x', AAD);
    const c = multi(`k1:${CHAVE_A}`, 'k1');
    let migrado: string | undefined;
    try {
      migrado = c.recifrarValor(ESC, v, AAD);
    } catch {
      migrado = undefined;
    }
    expect(migrado).toBeUndefined();
    falha(() => c.recifrarValor(ESC, v, AAD));
  });

  it('cifrar com ATUAL k2 nao e lido por um servico so com k1', () => {
    const v = multi(`k1:${CHAVE_A},k2:${CHAVE_B}`, 'k2').cifrar(ESC, 'x', AAD);
    expect(v.startsWith('v1.k2.')).toBe(true);
    falha(() => multi(`k1:${CHAVE_A}`, 'k1').decifrar(ESC, v, AAD));
  });

  it('kidDe le o kid do valor e recusa valor mal formado', () => {
    expect(kidDe('v1.k7.AAAA.AAAA.AAAA')).toBe('k7');
    falha(() => kidDe('lixo'));
    falha(() => kidDe(null));
  });

  it('ATUAL inexistente na lista = erro de boot', () => {
    expect(() => multi(`k1:${CHAVE_A}`, 'k2')).toThrow(/PRAXIS_RH_MASTER_KEY/);
  });

  it.each([
    [
      'PRAXIS_RH_MASTER_KEYS sem ATUAL',
      () => multi(`k1:${CHAVE_A}`, undefined),
    ],
    ['ATUAL sem PRAXIS_RH_MASTER_KEYS', () => multi(undefined, 'k1', CHAVE_A)],
  ])('%s = erro de boot', (_, fn) => {
    expect(fn).toThrow(/PRAXIS_RH_MASTER_KEY/);
  });

  it.each([
    ['chave curta', `k1:${'a'.repeat(62)}`],
    ['nao hex', `k1:${'z'.repeat(64)}`],
    ['fraca (bytes iguais)', `k1:${'ab'.repeat(32)}`],
    ['kid sem k', `x1:${CHAVE_A}`],
    ['kid maiusculo', `K1:${CHAVE_A}`],
    ['kid sem numero', `k:${CHAVE_A}`],
    ['kid repetido', `k1:${CHAVE_A},k1:${CHAVE_B}`],
    ['item sem dois-pontos', CHAVE_A],
    ['item vazio (virgula sobrando)', `k1:${CHAVE_A},`],
  ])('lista invalida (%s) lanca sem ecoar chave', (_, lista) => {
    let erro: Error | undefined;
    try {
      multi(lista, 'k1');
    } catch (e) {
      erro = e as Error;
    }
    expect(erro).toBeInstanceOf(Error);
    expect(erro?.message).toMatch(/PRAXIS_RH_MASTER_KEYS/);
    for (const c of [CHAVE_A, CHAVE_B, 'a'.repeat(62), 'z'.repeat(64)]) {
      expect(erro?.message).not.toContain(c);
    }
  });

  it('chave de teste de suite na lista so passa com PRAXIS_RH_PERMITE_SEGREDO_DE_TESTE=1', () => {
    const deTeste = '0123456789abcdef'.repeat(4);
    delete process.env.PRAXIS_RH_PERMITE_SEGREDO_DE_TESTE;
    expect(() => multi(`k1:${deTeste}`, 'k1')).toThrow(/PRAXIS_RH_MASTER_KEYS/);
    process.env.PRAXIS_RH_PERMITE_SEGREDO_DE_TESTE = '1';
    expect(() => multi(`k1:${deTeste}`, 'k1')).not.toThrow();
  });

  it('recifrarValor com AAD diferente falha generico', () => {
    const v1 = multi(undefined, undefined, CHAVE_A).cifrar(ESC, 'x', AAD);
    const c = multi(`k1:${CHAVE_A},k2:${CHAVE_B}`, 'k2');
    falha(() =>
      c.recifrarValor(ESC, v1, aadDe('Documento', 'texto', 'doc-2', ESC)),
    );
  });
});

describe('selo HMAC (assinatura eletronica)', () => {
  function multi(
    lista: string | undefined,
    atual: string | undefined,
    unica?: string,
  ) {
    if (unica === undefined) delete process.env.PRAXIS_RH_MASTER_KEY;
    else process.env.PRAXIS_RH_MASTER_KEY = unica;
    if (lista === undefined) delete process.env.PRAXIS_RH_MASTER_KEYS;
    else process.env.PRAXIS_RH_MASTER_KEYS = lista;
    if (atual === undefined) delete process.env.PRAXIS_RH_MASTER_KEY_ATUAL;
    else process.env.PRAXIS_RH_MASTER_KEY_ATUAL = atual;
    return new CriptografiaService();
  }

  const MSG = 'mensagem canonica de teste';

  it('sela e verifica; formato v1.<kid>.<64 hex>', () => {
    const s = servico();
    const selo = s.selar(ESC, MSG);
    expect(selo).toMatch(/^v1\.k1\.[0-9a-f]{64}$/);
    expect(s.verificarSelo(ESC, MSG, selo)).toBe(true);
  });

  it('e deterministico para a mesma entrada', () => {
    const s = servico();
    expect(s.selar(ESC, MSG)).toBe(s.selar(ESC, MSG));
  });

  it('nao confere com outra mensagem, outro escritorio ou selo adulterado', () => {
    const s = servico();
    const selo = s.selar(ESC, MSG);
    expect(s.verificarSelo(ESC, MSG + 'x', selo)).toBe(false);
    expect(s.verificarSelo('esc-b', MSG, selo)).toBe(false);
    const hex = selo.split('.')[2];
    const adulterado = selo.replace(
      hex,
      (hex[0] === 'a' ? 'b' : 'a') + hex.slice(1),
    );
    expect(s.verificarSelo(ESC, MSG, adulterado)).toBe(false);
  });

  it.each([
    '',
    'lixo',
    'v1.k1',
    'v2.k1.' + 'a'.repeat(64),
    'v1.k9.' + 'a'.repeat(64),
    'v1.k1.zz',
    'v1.k1.' + 'a'.repeat(62),
  ])('selo malformado %p nao confere (sem lancar)', (selo) => {
    expect(servico().verificarSelo(ESC, MSG, selo)).toBe(false);
  });

  it('vetor conhecido (HKDF e HMAC feitos em Python, independentes)', () => {
    expect(servico().selar(ESC, MSG)).toBe(
      'v1.k1.5ab868c0a77b58958ce765fe0e7e64826649ba826a39a2999a3b423cd27c97d9',
    );
  });

  it.each([
    ['lixo no fim', (h: string) => h + 'zz'],
    ['nibble impar', (h: string) => h + 'f'],
    ['maiusculas', (h: string) => h.toUpperCase()],
  ])('hex nao estrito (%s) nao confere', (_nome, alterar) => {
    const s = servico();
    const [v, kid, hex] = s.selar(ESC, MSG).split('.');
    expect(s.verificarSelo(ESC, MSG, [v, kid, alterar(hex)].join('.'))).toBe(
      false,
    );
  });

  it('o selo nao e a chave de cifragem: subchave propria (selo muda se o rotulo mudar)', () => {
    const s = servico();
    const chave = derivarChaveEscritorio(Buffer.from(MASTER, 'hex'), ESC);
    const { createHmac } =
      jest.requireActual<typeof import('node:crypto')>('node:crypto');
    const ingenuo = createHmac('sha256', chave).update(MSG).digest('hex');
    expect(s.selar(ESC, MSG).split('.')[2]).not.toBe(ingenuo);
  });

  it('depois da rotacao o selo antigo (k1) ainda confere e o novo usa k2', () => {
    const antigo = multi(undefined, undefined, CHAVE_A).selar(ESC, MSG);
    expect(antigo.startsWith('v1.k1.')).toBe(true);
    const c = multi(`k1:${CHAVE_A},k2:${CHAVE_B}`, 'k2');
    expect(c.verificarSelo(ESC, MSG, antigo)).toBe(true);
    const novo = c.selar(ESC, MSG);
    expect(novo.startsWith('v1.k2.')).toBe(true);
    expect(c.verificarSelo(ESC, MSG, novo)).toBe(true);
  });

  it('kid ausente do ambiente nao confere', () => {
    const c = multi(`k1:${CHAVE_A},k2:${CHAVE_B}`, 'k2');
    const selo = c.selar(ESC, MSG);
    expect(
      multi(undefined, undefined, CHAVE_A).verificarSelo(ESC, MSG, selo),
    ).toBe(false);
  });
});
