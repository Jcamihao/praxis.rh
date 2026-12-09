import {
  HoleriteInvalidoError,
  validarHolerite,
  LIMITE_VERBAS,
} from './holerite-validacao';
import { HoleriteJson } from './holerite-tipos';
import {
  holeriteBase,
  holeriteComVerbas,
  verbasAlternadas,
} from './holerite-fixtura-teste';

function falhaDe(h: unknown): unknown {
  try {
    validarHolerite(h as HoleriteJson);
  } catch (erro) {
    return erro;
  }
  throw new Error('esperava falha');
}

function mensagemDeFalha(h: unknown): string {
  return (falhaDe(h) as Error).message;
}

describe('validarHolerite', () => {
  it('aceita holerite consistente', () => {
    expect(() => validarHolerite(holeriteBase())).not.toThrow();
  });

  it('aceita liquido negativo quando o resumo bate com as verbas', () => {
    const h = holeriteComVerbas([
      { codigo: '0001', descricao: 'Salario', evento: 'PROVENTO', valor: 1000 },
      { codigo: '0100', descricao: 'Desconto', evento: 'DEDUCAO', valor: 3000 },
    ]);
    expect(h.resumo.liquido).toBe(-2000);
    expect(() => validarHolerite(h)).not.toThrow();
  });

  it.each(['proventos', 'deducoes', 'liquido'] as const)(
    'rejeita resumo.%s que nao bate',
    (campo) => {
      const h = holeriteBase();
      h.resumo = { ...h.resumo, [campo]: h.resumo[campo] + 1 };
      expect(mensagemDeFalha(h)).toBe('holerite invalido');
    },
  );

  it.each([10.5, -1, 2 ** 53, Number.NaN, Number.POSITIVE_INFINITY])(
    'rejeita valor de verba invalido: %s',
    (valor) => {
      const h = holeriteBase();
      h.verbas[0] = { ...h.verbas[0], valor };
      expect(mensagemDeFalha(h)).toBe('holerite invalido');
    },
  );

  it('rejeita valor fracionario no resumo', () => {
    const h = holeriteBase();
    h.resumo = { ...h.resumo, proventos: 100000.5 };
    expect(mensagemDeFalha(h)).toBe('holerite invalido');
  });

  it.each(['inss', 'irrf', 'fgts'] as const)(
    'rejeita base %s fracionaria',
    (campo) => {
      const h = holeriteBase();
      h.bases = { ...h.bases, [campo]: 1.5 };
      expect(mensagemDeFalha(h)).toBe('holerite invalido');
    },
  );

  it.each(['inss', 'irrf', 'fgts'] as const)(
    'rejeita base %s negativa',
    (campo) => {
      const h = holeriteBase();
      h.bases = { ...h.bases, [campo]: -1 };
      expect(mensagemDeFalha(h)).toBe('holerite invalido');
    },
  );

  it('aceita base zero', () => {
    const h = holeriteBase();
    h.bases = { inss: 0, irrf: 0, fgts: 0 };
    expect(() => validarHolerite(h)).not.toThrow();
  });

  it('rejeita evento fora de PROVENTO e DEDUCAO', () => {
    const h = holeriteBase();
    h.verbas[0] = { ...h.verbas[0], evento: 'OUTRO' as 'PROVENTO' };
    expect(mensagemDeFalha(h)).toBe('holerite invalido');
  });

  it('rejeita evento invalido mesmo com valor zero (fora da soma)', () => {
    const h = holeriteBase();
    h.verbas.push({
      codigo: '0900',
      descricao: 'Estranha',
      evento: 'OUTRO' as 'PROVENTO',
      valor: 0,
    });
    expect(mensagemDeFalha(h)).toBe('holerite invalido');
  });

  it('rejeita total de proventos que estoura o inteiro seguro (liquido ainda seguro)', () => {
    const metade = Math.floor(Number.MAX_SAFE_INTEGER / 2);
    const h = holeriteComVerbas([
      { codigo: '0001', descricao: 'A', evento: 'PROVENTO', valor: metade },
      { codigo: '0002', descricao: 'B', evento: 'PROVENTO', valor: metade },
      { codigo: '0003', descricao: 'C', evento: 'PROVENTO', valor: 2 },
      { codigo: '0004', descricao: 'D', evento: 'DEDUCAO', valor: 2 },
    ]);
    h.bases = { inss: 0, irrf: 0, fgts: 0 };
    expect(Number.isSafeInteger(h.resumo.liquido)).toBe(true);
    expect(mensagemDeFalha(h)).toBe('holerite invalido');
  });

  it.each(['2026-13', '2026-00', '2026-5', '26-05', '2026/05', ''])(
    'rejeita competencia %j',
    (competencia) => {
      expect(mensagemDeFalha({ ...holeriteBase(), competencia })).toBe(
        'holerite invalido',
      );
    },
  );

  it('aceita CPF mascarado no formato do projeto (***.123.456-**)', () => {
    expect(() => validarHolerite(holeriteBase())).not.toThrow();
  });

  it.each([
    ['9 digitos sem mascara', '123.456.789'],
    ['10 digitos sem mascara', '1234567890'],
    ['11 digitos sem mascara', '12345678909'],
    ['CPF formatado completo', '123.456.789-09'],
    ['mascara com 10 digitos', '***.123.456-*'],
    ['mascara com 9 digitos', '***.123.45-**'],
    ['mascara sem asteriscos do meio', '***.***.***-09'],
  ])('rejeita CPF (%s)', (_nome, cpfMascarado) => {
    const h = holeriteBase();
    h.empregado = { ...h.empregado, cpfMascarado };
    expect(mensagemDeFalha(h)).toBe('holerite invalido');
  });

  const camposObrigatorios: [
    string,
    (h: HoleriteJson, valor: string) => void,
  ][] = [
    ['empresa.nome', (h, valor) => (h.empresa = { ...h.empresa, nome: valor })],
    ['empresa.cnpj', (h, valor) => (h.empresa = { ...h.empresa, cnpj: valor })],
    [
      'empregado.nome',
      (h, valor) => (h.empregado = { ...h.empregado, nome: valor }),
    ],
    [
      'empregado.cargo',
      (h, valor) => (h.empregado = { ...h.empregado, cargo: valor }),
    ],
    [
      'verba.codigo',
      (h, valor) => (h.verbas[0] = { ...h.verbas[0], codigo: valor }),
    ],
    [
      'verba.descricao',
      (h, valor) => (h.verbas[0] = { ...h.verbas[0], descricao: valor }),
    ],
    ['mensagem', (h, valor) => (h.mensagem = valor)],
  ];

  it.each(camposObrigatorios)(
    'rejeita texto vazio em %s',
    (_campo, alterar) => {
      const h = holeriteBase();
      alterar(h, '   ');
      expect(mensagemDeFalha(h)).toBe('holerite invalido');
    },
  );

  it.each([
    [
      'codigo',
      12,
      13,
      (h: HoleriteJson, t: string) =>
        (h.verbas[0] = { ...h.verbas[0], codigo: t }),
    ],
    [
      'empresa.nome',
      120,
      121,
      (h: HoleriteJson, t: string) => (h.empresa = { ...h.empresa, nome: t }),
    ],
    [
      'empregado.nome',
      120,
      121,
      (h: HoleriteJson, t: string) =>
        (h.empregado = { ...h.empregado, nome: t }),
    ],
    [
      'cargo',
      80,
      81,
      (h: HoleriteJson, t: string) =>
        (h.empregado = { ...h.empregado, cargo: t }),
    ],
    [
      'matricula',
      20,
      21,
      (h: HoleriteJson, t: string) =>
        (h.empregado = { ...h.empregado, matricula: t }),
    ],
    [
      'cnpj',
      18,
      19,
      (h: HoleriteJson, t: string) => (h.empresa = { ...h.empresa, cnpj: t }),
    ],
  ])('limite de %s: %i aceito, %i recusado', (_campo, ok, excesso, alterar) => {
    const aceito = holeriteBase();
    alterar(aceito, 'a'.repeat(ok));
    expect(() => validarHolerite(aceito)).not.toThrow();
    const recusado = holeriteBase();
    alterar(recusado, 'a'.repeat(excesso));
    expect(mensagemDeFalha(recusado)).toBe('holerite invalido');
  });

  it('rejeita matricula null e aceita matricula ausente', () => {
    const nulo = holeriteBase();
    nulo.empregado = {
      ...nulo.empregado,
      matricula: null as unknown as string,
    };
    const ausente = holeriteBase();
    delete ausente.empregado.matricula;
    expect(mensagemDeFalha(nulo)).toBe('holerite invalido');
    expect(() => validarHolerite(ausente)).not.toThrow();
  });

  it('rejeita matricula vazia', () => {
    const h = holeriteBase();
    h.empregado = { ...h.empregado, matricula: '  ' };
    expect(mensagemDeFalha(h)).toBe('holerite invalido');
  });

  it.each([
    ['holerite nulo', null],
    ['empresa ausente', { ...holeriteBase(), empresa: undefined }],
    ['empregado ausente', { ...holeriteBase(), empregado: undefined }],
    ['verbas nao e lista', { ...holeriteBase(), verbas: 'x' }],
    ['verba nula', { ...holeriteBase(), verbas: [null] }],
    [
      'resumo.proventos texto',
      {
        ...holeriteBase(),
        resumo: { ...holeriteBase().resumo, proventos: '1000' },
      },
    ],
    ['bases ausentes', { ...holeriteBase(), bases: undefined }],
    ['mensagem numero', { ...holeriteBase(), mensagem: 5 }],
  ])('recusa estrutura errada com erro estavel (%s)', (_nome, h) => {
    const erro = falhaDe(h);
    expect(erro).toBeInstanceOf(HoleriteInvalidoError);
    expect((erro as Error).message).toBe('holerite invalido');
  });

  it(`aceita ate ${LIMITE_VERBAS} verbas e recusa ${LIMITE_VERBAS + 1}`, () => {
    expect(() =>
      validarHolerite(holeriteComVerbas(verbasAlternadas(LIMITE_VERBAS))),
    ).not.toThrow();
    expect(
      mensagemDeFalha(holeriteComVerbas(verbasAlternadas(LIMITE_VERBAS + 1))),
    ).toBe('holerite invalido');
  });

  it('erro nao ecoa dado pessoal', () => {
    const h = holeriteBase();
    h.empregado = {
      ...h.empregado,
      nome: 'Maria Secreta',
      cpfMascarado: '12345678909',
    };
    const mensagem = mensagemDeFalha(h);
    expect(mensagem).toBe('holerite invalido');
    expect(mensagem).not.toContain('Maria');
    expect(mensagem).not.toContain('12345678909');
  });
});
