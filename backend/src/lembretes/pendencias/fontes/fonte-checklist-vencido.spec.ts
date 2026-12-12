import { FonteChecklistVencido } from './fonte-checklist-vencido';

// A fonte filtra no banco (feitoEm nulo + alvo antes de hoje); o que ela recebe do findMany
// ela mapeia. Os testes abaixo controlam o findMany e conferem filtro, mapeamento e limites.
function fonteCom(
  opcoes: {
    passos?: Record<string, unknown>[];
    dpAtivo?: boolean;
    onWhere?: (where: Record<string, unknown>) => void;
  } = {},
) {
  const passos = opcoes.passos ?? [];
  const tenant = {
    run: (_id: string, fn: (tx: Record<string, unknown>) => unknown) =>
      Promise.resolve(
        fn({
          checklistPasso: {
            findMany: (args: { where: Record<string, unknown> }) => {
              opcoes.onWhere?.(args.where);
              return Promise.resolve(passos);
            },
          },
        }),
      ),
  };
  const modulos = { estaAtivo: () => Promise.resolve(opcoes.dpAtivo ?? true) };
  return new FonteChecklistVencido(tenant as never, modulos as never);
}

const PASSO = {
  id: 'p1',
  codigo: 'ASO_ADMISSIONAL',
  titulo: 'ASO admissional',
  alvoEm: new Date('2026-03-06T00:00:00Z'),
  checklist: { empresaClienteId: 'emp1' },
};

describe('FonteChecklistVencido', () => {
  it('mapeia o passo vencido com chave do passo, empresa e data-alvo', async () => {
    const coleta = await fonteCom({ passos: [PASSO] }).coletar('esc1');
    expect(coleta.completa).toBe(true);
    expect(coleta.candidatos).toHaveLength(1);
    const [candidato] = coleta.candidatos;
    expect(candidato).toMatchObject({
      chave: 'CHECKLISTPASSO:p1',
      empresaClienteId: 'emp1',
      venceEm: '2026-03-06',
    });
    expect(candidato.titulo).toContain('ASO admissional');
    expect(candidato.titulo).toContain('06/03/2026');
  });

  it('busca só o que pode estar pendente: alvo em dia anterior, sem conclusão', async () => {
    let where: Record<string, unknown> = {};
    await fonteCom({
      onWhere: (w) => {
        where = w;
      },
    }).coletar('esc1');
    expect(where).toMatchObject({
      escritorioId: 'esc1',
      feitoEm: null,
    });
    // alvoEm < meia-noite de hoje: o dia-alvo inteiro é prazo, vence de madrugada
    const alvo = where.alvoEm as { lt: Date };
    expect(alvo.lt.toISOString().endsWith('T00:00:00.000Z')).toBe(true);
  });

  it('com o DP desligado não consulta nada', async () => {
    let consultou = false;
    const coleta = await fonteCom({
      dpAtivo: false,
      onWhere: () => {
        consultou = true;
      },
    }).coletar('esc1');
    expect(coleta).toEqual({ candidatos: [], completa: true });
    expect(consultou).toBe(false);
  });

  it('passos além do limite tornam a coleta incompleta', async () => {
    const duzentosUm = Array.from({ length: 201 }, (_, i) => ({
      ...PASSO,
      id: `p${i}`,
    }));
    const coleta = await fonteCom({ passos: duzentosUm }).coletar('esc1');
    expect(coleta.completa).toBe(false);
    expect(coleta.candidatos).toHaveLength(200);
  });
});
