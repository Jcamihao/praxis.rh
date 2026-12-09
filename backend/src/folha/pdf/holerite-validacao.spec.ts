import { HoleriteJson } from './holerite-tipos';
import { validarHolerite } from './holerite-validacao';
import { holeriteBase, holeriteComVerbas } from './holerite-fixtura-teste';

function mensagemDeFalha(h: HoleriteJson): string {
  try {
    validarHolerite(h);
  } catch (erro) {
    return (erro as Error).message;
  }
  throw new Error('esperava falha');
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
    'rejeita resumo.%s que nao bate com as verbas',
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

  it('rejeita valor fracionario no resumo e nas bases', () => {
    const resumo = holeriteBase();
    resumo.resumo = { ...resumo.resumo, proventos: 100000.5 };
    const bases = holeriteBase();
    bases.bases = { ...bases.bases, inss: 1.5 };
    expect(mensagemDeFalha(resumo)).toBe('holerite invalido');
    expect(mensagemDeFalha(bases)).toBe('holerite invalido');
  });

  it.each(['2026-13', '2026-00', '2026-5', '26-05', '2026/05', ''])(
    'rejeita competencia %j',
    (competencia) => {
      const h = { ...holeriteBase(), competencia };
      expect(mensagemDeFalha(h)).toBe('holerite invalido');
    },
  );

  it.each(['12345678909', '123.456.789-09'])(
    'rejeita CPF com 11 digitos: %s',
    (cpfMascarado) => {
      const h = holeriteBase();
      h.empregado = { ...h.empregado, cpfMascarado };
      expect(mensagemDeFalha(h)).toBe('holerite invalido');
    },
  );

  it('aceita CPF mascarado com dois digitos', () => {
    expect(() => validarHolerite(holeriteBase())).not.toThrow();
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

  it('rejeita matricula vazia e aceita matricula ausente', () => {
    const vazia = holeriteBase();
    vazia.empregado = { ...vazia.empregado, matricula: '  ' };
    const ausente = holeriteBase();
    delete ausente.empregado.matricula;
    expect(mensagemDeFalha(vazia)).toBe('holerite invalido');
    expect(() => validarHolerite(ausente)).not.toThrow();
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
