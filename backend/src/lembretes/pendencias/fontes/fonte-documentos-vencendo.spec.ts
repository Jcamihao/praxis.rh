import { ModulosService } from '../../../modulos/modulos.service';
import type { DocumentoVencendo } from '../../../pessoas/documentos-vencendo.service';
import { DocumentosVencendoService } from '../../../pessoas/documentos-vencendo.service';
import { TenantPrismaService } from '../../../prisma/tenant-prisma.service';
import {
  FonteDocumentosVencendo,
  PENDENCIA_DOCUMENTO_DIAS,
  tituloDocumento,
} from './fonte-documentos-vencendo';

const ESC = '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b';
const ID_DOC = '11111111-1111-4111-8111-111111111111';

function item(extra: Partial<DocumentoVencendo> = {}): DocumentoVencendo {
  return {
    vinculoId: 'v1',
    pessoaId: 'p1',
    pessoaNome: 'Ana Souza',
    empresaClienteId: 'e1',
    empresaNome: 'Empresa',
    documentoId: ID_DOC,
    tipo: 'RG_CNH',
    validade: '2027-01-15',
    diasRestantes: 20,
    situacao: 'A_VENCER',
    ...extra,
  };
}

function montar(
  modulo: boolean,
  lista: { itens: DocumentoVencendo[]; truncado: boolean },
) {
  const tenant = {
    run: jest.fn((_e: string, fn: (tx: unknown) => unknown) => fn({})),
  };
  const modulos = { estaAtivo: jest.fn().mockResolvedValue(modulo) };
  const documentos = {
    listar: jest
      .fn()
      .mockResolvedValue({ dias: 30, total: lista.itens.length, ...lista }),
  };
  const fonte = new FonteDocumentosVencendo(
    tenant as unknown as TenantPrismaService,
    modulos as unknown as ModulosService,
    documentos as unknown as DocumentosVencendoService,
  );
  return { fonte, modulos, documentos };
}

describe('FonteDocumentosVencendo', () => {
  it('sem o modulo PESSOAS ligado: nenhuma sugestao e a coleta e completa', async () => {
    const { fonte, documentos } = montar(false, {
      itens: [item()],
      truncado: false,
    });
    expect(await fonte.coletar(ESC)).toEqual({
      candidatos: [],
      completa: true,
    });
    expect(documentos.listar).not.toHaveBeenCalled();
  });

  it('lista pelos 30 dias do padrao e do escritorio', async () => {
    const { fonte, documentos } = montar(true, { itens: [], truncado: false });
    await fonte.coletar(ESC);
    expect(documentos.listar).toHaveBeenCalledWith(
      ESC,
      PENDENCIA_DOCUMENTO_DIAS,
    );
    expect(PENDENCIA_DOCUMENTO_DIAS).toBe(30);
  });

  it('chave, vinculo, pessoa, empresa, titulo e vencimento vem do documento', async () => {
    const { fonte } = montar(true, { itens: [item()], truncado: false });
    const r = await fonte.coletar(ESC);
    expect(r.completa).toBe(true);
    expect(r.candidatos).toEqual([
      {
        chave: 'DOC:' + ID_DOC + ':2027-01-15',
        empresaClienteId: 'e1',
        pessoaId: 'p1',
        vinculoId: 'v1',
        titulo: 'Documento RG_CNH de Ana Souza vence em 15/01/2027',
        venceEm: '2027-01-15',
      },
    ]);
  });

  it('documento ja vencido usa o verbo no passado', async () => {
    const { fonte } = montar(true, {
      itens: [
        item({
          validade: '2026-12-01',
          situacao: 'VENCIDO',
          diasRestantes: -9,
        }),
      ],
      truncado: false,
    });
    const [c] = (await fonte.coletar(ESC)).candidatos;
    expect(c.titulo).toBe('Documento RG_CNH de Ana Souza venceu em 01/12/2026');
  });

  it('a chave muda quando a validade muda (renovacao = chave nova)', async () => {
    const a = montar(true, {
      itens: [item({ validade: '2027-01-15' })],
      truncado: false,
    });
    const b = montar(true, {
      itens: [item({ validade: '2028-01-15' })],
      truncado: false,
    });
    const [ca] = (await a.fonte.coletar(ESC)).candidatos;
    const [cb] = (await b.fonte.coletar(ESC)).candidatos;
    expect(ca.chave).not.toBe(cb.chave);
  });

  it('teto da listagem atingido: coleta marcada como incompleta', async () => {
    const { fonte } = montar(true, { itens: [item()], truncado: true });
    expect((await fonte.coletar(ESC)).completa).toBe(false);
  });

  it('titulo com nome longo e cortado em 120', async () => {
    const nome = 'N'.repeat(200);
    const { fonte } = montar(true, {
      itens: [item({ pessoaNome: nome })],
      truncado: false,
    });
    const [c] = (await fonte.coletar(ESC)).candidatos;
    expect(c.titulo).toHaveLength(120);
    expect(c.titulo.endsWith('...')).toBe(true);
  });

  it('candidato so leva ids, titulo e data (sem CPF, e-mail nem telefone)', async () => {
    const { fonte } = montar(true, { itens: [item()], truncado: false });
    const [c] = (await fonte.coletar(ESC)).candidatos;
    expect(Object.keys(c).sort()).toEqual([
      'chave',
      'empresaClienteId',
      'pessoaId',
      'titulo',
      'venceEm',
      'vinculoId',
    ]);
  });

  it('sem nome de pessoa o titulo nao tem espaco duplo', () => {
    expect(tituloDocumento(item({ pessoaNome: '   ' }))).toBe(
      'Documento RG_CNH vence em 15/01/2027',
    );
    expect(tituloDocumento(item({ pessoaNome: '' }))).not.toContain('  ');
  });

  it('tituloDocumento monta o texto com o verbo certo', () => {
    expect(tituloDocumento(item())).toBe(
      'Documento RG_CNH de Ana Souza vence em 15/01/2027',
    );
  });
});
