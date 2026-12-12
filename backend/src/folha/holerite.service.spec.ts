import {
  ConflictException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  HoleriteService,
  MENSAGEM_CPF_AUSENTE,
  ultimoDiaDoMes,
} from './holerite.service';
import * as pdfModule from './pdf/holerite-pdf';
import { HoleriteInvalidoError } from './pdf/holerite-validacao';

const ator = { escritorioId: 'escritorio', usuarioId: 'usuario' };
const LINHA = '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b';
const VINCULO = '0b1c2d3e-4f50-4a6b-8c7d-9e0f1a2b3c4d';
const CPF = '12345678909';

type Estado = 'ABERTA' | 'CONSOLIDADA' | 'CALCULADA' | 'FECHADA';

function linhaBanco(estado: Estado = 'FECHADA') {
  return {
    id: LINHA,
    vinculoId: VINCULO,
    liquido: 485000,
    baseInss: 500000,
    baseIrrf: 435000,
    baseFgts: 500000,
    competencia: {
      ano: 2026,
      mes: 3,
      estado,
      empresa: { nome: 'Empresa Teste', cnpj: '11222333000183' },
    },
    vinculo: { pessoaId: 'pessoa' },
    verbas: [
      { codigo: 'SALARIO_BASE', evento: 'PROVENTO', valor: 500000 },
      { codigo: 'INSS', evento: 'DEDUCAO', valor: 15000 },
    ],
  };
}

function montar(linha: object | null = linhaBanco()) {
  const tx = {
    folhaLinha: { findFirst: jest.fn().mockResolvedValue(linha) },
  };
  const tenant = {
    run: jest.fn((_escritorio: string, fn: (t: unknown) => Promise<unknown>) =>
      fn(tx),
    ),
  };
  const auditoria = { registrar: jest.fn().mockResolvedValue(undefined) };
  const pessoas = {
    dadosParaHolerite: jest
      .fn()
      .mockResolvedValue({ nome: 'Trabalhador Teste', cpf: CPF }),
  };
  const vinculos = {
    valoresNaData: jest.fn().mockResolvedValue({
      data: '2026-03-31',
      cargo: 'Cargo na data',
      area: null,
      gestorVinculoId: null,
    }),
  };
  const service = new HoleriteService(
    tenant as never,
    auditoria,
    pessoas as never,
    vinculos as never,
  );
  return { service, tx, tenant, auditoria, pessoas, vinculos };
}

describe('HoleriteService.abrir', () => {
  it('monta o holerite JSON com cargo na data final da competencia e LEU', async () => {
    const m = montar();
    const h = await m.service.abrir(ator, LINHA);
    expect(m.vinculos.valoresNaData).toHaveBeenCalledWith(
      expect.anything(),
      'escritorio',
      VINCULO,
      '2026-03-31',
    );
    expect(h.empregado).toEqual({
      nome: 'Trabalhador Teste',
      cpfMascarado: '***.456.789-**',
      cargo: 'Cargo na data',
    });
    expect(h.empresa).toEqual({
      nome: 'Empresa Teste',
      cnpj: '11.222.333/0001-83',
    });
    expect(h.competencia).toBe('2026-03');
    expect(h.mensagem).toBe('Holerite da competência fechada.');
    expect(h.resumo).toEqual({
      proventos: 500000,
      deducoes: 15000,
      liquido: 485000,
    });
    expect(m.auditoria.registrar).toHaveBeenCalledWith(
      m.tx,
      ator,
      'LEU',
      'FolhaLinha',
      LINHA,
    );
  });

  it('busca a linha so no escritorio do token', async () => {
    const m = montar();
    await m.service.abrir(ator, LINHA);
    expect(m.tx.folhaLinha.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: LINHA, escritorioId: 'escritorio' },
      }),
    );
  });

  it('linha inexistente ou de outro escritorio: 404 e nenhuma LEU', async () => {
    const m = montar(null);
    await expect(m.service.abrir(ator, LINHA)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(m.auditoria.registrar).not.toHaveBeenCalled();
  });

  it.each<Estado>(['ABERTA', 'CONSOLIDADA'])(
    'competencia %s sem calculo: 409 e nenhuma LEU',
    async (estado) => {
      const m = montar(linhaBanco(estado));
      await expect(m.service.abrir(ator, LINHA)).rejects.toBeInstanceOf(
        ConflictException,
      );
      expect(m.auditoria.registrar).not.toHaveBeenCalled();
    },
  );

  it('competencia CALCULADA: previa com mensagem fixa', async () => {
    const m = montar(linhaBanco('CALCULADA'));
    const h = await m.service.abrir(ator, LINHA);
    expect(h.mensagem).toBe(
      'PRÉVIA: competência ainda não fechada; valores podem mudar.',
    );
  });

  it('CPF ausente recusa o holerite com 422 sem ler a LEU', async () => {
    const m = montar();
    m.pessoas.dadosParaHolerite.mockResolvedValue({
      nome: 'Sem Cpf',
      cpf: null,
    });
    const erro = await m.service.abrir(ator, LINHA).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(UnprocessableEntityException);
    expect((erro as Error).message).toBe(MENSAGEM_CPF_AUSENTE);
    expect(m.auditoria.registrar).not.toHaveBeenCalled();
  });

  it('resumo que nao bate com o liquido gravado: 422 holerite invalido, sem corpo', async () => {
    const linha = { ...linhaBanco(), liquido: 484000 };
    const m = montar(linha);
    const erro = await m.service.abrir(ator, LINHA).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(UnprocessableEntityException);
    expect(JSON.stringify((erro as Error).message)).toContain(
      'holerite invalido',
    );
    expect(m.auditoria.registrar).not.toHaveBeenCalled();
  });

  it('falha ao gravar a LEU derruba a leitura: nada e devolvido', async () => {
    const m = montar();
    m.auditoria.registrar.mockRejectedValue(new Error('falha na trilha'));
    await expect(m.service.abrir(ator, LINHA)).rejects.toThrow(
      'falha na trilha',
    );
  });
});

describe('HoleriteService.pdf', () => {
  it('devolve PDF 1.4 e nome de arquivo sem dado pessoal', async () => {
    const m = montar();
    const { bytes, nomeArquivo } = await m.service.pdf(ator, LINHA);
    expect(bytes.subarray(0, 8).toString('latin1')).toBe('%PDF-1.4');
    expect(nomeArquivo).toBe('holerite-2026-03-6f1c2a3b.pdf');
    expect(m.auditoria.registrar).toHaveBeenCalledWith(
      m.tx,
      ator,
      'LEU',
      'FolhaLinha',
      LINHA,
    );
  });

  it('PDF nao contem o CPF completo', async () => {
    const m = montar();
    const { bytes } = await m.service.pdf(ator, LINHA);
    expect(bytes.toString('latin1')).not.toContain(CPF);
    expect(bytes.toString('latin1')).toContain('***.456.789-**');
  });
});

describe('HoleriteService: recusas dentro da transacao', () => {
  afterEach(() => jest.restoreAllMocks());

  it('verba sem rotulo no catalogo: 422 holerite invalido, sem LEU', async () => {
    const m = montar({
      ...linhaBanco(),
      verbas: [{ codigo: 'NAO_EXISTE', evento: 'PROVENTO', valor: 1 }],
    });
    const erro = await m.service.abrir(ator, LINHA).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(UnprocessableEntityException);
    expect((erro as Error).message).toBe('holerite invalido');
    expect(m.auditoria.registrar).not.toHaveBeenCalled();
  });

  it('PDF que recusa (elemento que nao cabe): 422 e nenhuma LEU', async () => {
    jest.spyOn(pdfModule, 'pdfHolerite').mockImplementation(() => {
      throw new HoleriteInvalidoError();
    });
    const m = montar();
    const erro = await m.service.pdf(ator, LINHA).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(UnprocessableEntityException);
    expect((erro as Error).message).toBe('holerite invalido');
    expect(m.auditoria.registrar).not.toHaveBeenCalled();
  });

  it('PDF que falha por erro interno: propaga e nao grava LEU', async () => {
    jest.spyOn(pdfModule, 'pdfHolerite').mockImplementation(() => {
      throw new Error('falha interna');
    });
    const m = montar();
    await expect(m.service.pdf(ator, LINHA)).rejects.toThrow('falha interna');
    expect(m.auditoria.registrar).not.toHaveBeenCalled();
  });

  it('PDF com sucesso: LEU gravada depois da geracao', async () => {
    const m = montar();
    const ordem: string[] = [];
    const geraPdf = jest
      .spyOn(pdfModule, 'pdfHolerite')
      .mockImplementation(() => {
        ordem.push('pdf');
        return Buffer.from('%PDF-1.4');
      });
    m.auditoria.registrar.mockImplementation(() => {
      ordem.push('leu');
      return Promise.resolve(undefined);
    });
    await m.service.pdf(ator, LINHA);
    expect(geraPdf).toHaveBeenCalledTimes(1);
    expect(ordem).toEqual(['pdf', 'leu']);
  });

  it('pessoa inexistente: 404 propagado e nenhuma LEU', async () => {
    const m = montar();
    m.pessoas.dadosParaHolerite.mockRejectedValue(
      new NotFoundException('nao encontrado'),
    );
    await expect(m.service.abrir(ator, LINHA)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(m.auditoria.registrar).not.toHaveBeenCalled();
  });

  it('erro de decifragem do CPF: propaga e nenhuma LEU', async () => {
    const m = montar();
    m.pessoas.dadosParaHolerite.mockRejectedValue(
      new Error('falha ao decifrar'),
    );
    await expect(m.service.abrir(ator, LINHA)).rejects.toThrow(
      'falha ao decifrar',
    );
    expect(m.auditoria.registrar).not.toHaveBeenCalled();
  });

  it('verbas vem ordenadas por codigo e id no banco', async () => {
    const m = montar();
    await m.service.abrir(ator, LINHA);
    const findFirst = m.tx.folhaLinha.findFirst;
    const chamadas = findFirst.mock.calls as unknown[][];
    const args = chamadas[0][0] as {
      select: { verbas: { orderBy: unknown } };
    };
    expect(args.select.verbas.orderBy).toEqual([
      { codigo: 'asc' },
      { id: 'asc' },
    ]);
  });
});

describe('ultimoDiaDoMes', () => {
  it.each([
    [2026, 1, '2026-01-31'],
    [2026, 2, '2026-02-28'],
    [2028, 2, '2028-02-29'],
    [2026, 4, '2026-04-30'],
    [2026, 3, '2026-03-31'],
    [2026, 12, '2026-12-31'],
  ])('%i-%i termina em %s', (ano, mes, esperado) => {
    expect(ultimoDiaDoMes(ano, mes)).toBe(esperado);
  });
});
