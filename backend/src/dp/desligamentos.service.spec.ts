import { DesligamentosService } from './desligamentos.service';

// O dossie so pode ler colunas de referencia e cada consulta tem teto de 501 linhas (500 + 1 que
// marca TRUNCADO). Os e2e nao enxergam o teto da consulta (a saida e a mesma): confere aqui.
const ESCRITORIO = 'esc1';
const VINCULO = 'v1';
const DIA = new Date('2026-12-10T00:00:00Z');

type Chamada = { select?: Record<string, unknown>; take?: number };

function montar() {
  const chamadas: Record<string, Chamada> = {};
  const lista = (nome: string) => (args: Chamada) => {
    chamadas[nome] = args;
    return Promise.resolve([]);
  };
  const tx = {
    $queryRaw: () => Promise.resolve([{ id: VINCULO }]),
    vinculo: {
      findFirst: () =>
        Promise.resolve({
          id: VINCULO,
          cargo: 'Operador',
          dataDesligamento: DIA,
          dataAdmissao: DIA,
          empresaClienteId: 'emp1',
          empresa: { nome: 'Empresa' },
          admissaoId: null,
          avisoPrevio: null,
        }),
    },
    desligamentoProcesso: {
      findUnique: () =>
        Promise.resolve({
          vinculoId: VINCULO,
          dataFato: DIA,
          estado: 'ABERTO',
          motivo: null,
          concluidoEm: null,
          concluidoPorId: null,
        }),
    },
    aso: { findMany: lista('aso') },
    afastamento: { findMany: lista('afastamento') },
    ausencia: { findMany: lista('ausencia') },
    checklist: { findMany: lista('checklist') },
    consolidacaoVinculo: { findMany: lista('consolidacao') },
    documentoEnviado: { findMany: lista('documento') },
  };
  const auditoria = { registrar: jest.fn() };
  const checklists = { garantirDesligamento: () => Promise.resolve('ck1') };
  const limite = { contar: jest.fn() };
  const servico = new DesligamentosService(
    auditoria,
    checklists as never,
    {} as never,
    limite,
    () => new Date('2026-12-18T12:00:00Z'),
  );
  return { servico, tx, chamadas, limite };
}

const ator = {
  escritorioId: ESCRITORIO,
  usuarioId: 'u1',
  papel: 'ADMIN' as const,
};

describe('DesligamentosService.dossie', () => {
  it('cada consulta de secao tem teto de 501 linhas', async () => {
    const { servico, tx, chamadas } = montar();
    await servico.dossie(tx as never, ator as never, VINCULO);
    for (const nome of [
      'aso',
      'afastamento',
      'ausencia',
      'checklist',
      'consolidacao',
    ]) {
      expect([nome, chamadas[nome].take]).toEqual([nome, 501]);
    }
    const passos = (chamadas.checklist.select as { passos: Chamada }).passos;
    expect(passos.take).toBe(501);
  });

  it('nenhum select pede coluna de conteudo (especie, resultado, observacao, dados)', async () => {
    const { servico, tx, chamadas } = montar();
    await servico.dossie(tx as never, ator as never, VINCULO);
    const proibidas =
      /especie|resultado|observacao|emissor|dados|nomeArquivo|storage/i;
    for (const [nome, chamada] of Object.entries(chamadas)) {
      const colunas = Object.keys(chamada.select ?? {});
      expect([nome, colunas.filter((c) => proibidas.test(c))]).toEqual([
        nome,
        [],
      ]);
    }
  });

  it('conta o rate limit antes de ler qualquer coisa', async () => {
    const { servico, tx, limite } = montar();
    limite.contar.mockImplementation(() => {
      throw new Error('limite');
    });
    const leitura = jest.spyOn(tx, '$queryRaw');
    await expect(
      servico.dossie(tx as never, ator as never, VINCULO),
    ).rejects.toThrow('limite');
    expect(leitura).not.toHaveBeenCalled();
    expect(limite.contar).toHaveBeenCalledWith('u1', 'DOSSIE_DESLIGAMENTO');
  });
});
