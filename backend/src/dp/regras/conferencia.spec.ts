import {
  montarChecagens,
  resumirChecagens,
  PRAZO_PAGAMENTO_RESCISAO_DIAS,
  ALERTA_RESCISAO_DIAS,
  type InsumosConferencia,
} from './conferencia';

const VAZIO: InsumosConferencia = {
  semAso: [],
  documentosVencendo: [],
  afastadosSemFim: [],
  semMestre: [],
  semConvencao: [],
  checklistVencido: [],
  semConsolidacao: [],
  desligamentos: [],
};

describe('montarChecagens', () => {
  it('insumo vazio devolve nada', () => {
    expect(montarChecagens(VAZIO)).toEqual([]);
  });

  it('pouca comida nao gera checagem nenhuma', () => {
    expect(
      montarChecagens({
        ...VAZIO,
        desligamentos: [
          { vinculoId: 'v1', diasDesde: ALERTA_RESCISAO_DIAS - 1 },
        ],
      }),
    ).toEqual([]);
  });

  it('rescisao: 7 a 9 dias e AVISO; 10 ou mais e BLOQUEIO (fronteira do art. 477)', () => {
    const aviso = montarChecagens({
      ...VAZIO,
      desligamentos: [{ vinculoId: 'v1', diasDesde: ALERTA_RESCISAO_DIAS }],
    });
    expect(aviso).toHaveLength(1);
    expect(aviso[0]).toMatchObject({
      codigo: 'DESLIGAMENTO_PAGAMENTO_PROXIMO',
      severidade: 'AVISO',
      objetoId: 'v1',
    });
    const bloqueio = montarChecagens({
      ...VAZIO,
      desligamentos: [
        { vinculoId: 'v1', diasDesde: PRAZO_PAGAMENTO_RESCISAO_DIAS },
      ],
    });
    expect(bloqueio[0]).toMatchObject({
      codigo: 'DESLIGAMENTO_PAGAMENTO_ATRASADO',
      severidade: 'BLOQUEIO',
    });
  });

  it('afastamento sem fim: AVISO; com prazo da tabela vencido: BLOQUEIO', () => {
    const r = montarChecagens({
      ...VAZIO,
      afastadosSemFim: [
        { afastamentoId: 'a1', prazoVencido: false },
        { afastamentoId: 'a2', prazoVencido: true },
      ],
    });
    expect(r.find((c) => c.objetoId === 'a1')).toMatchObject({
      codigo: 'AFASTADO_SEM_FIM',
      severidade: 'AVISO',
    });
    expect(r.find((c) => c.objetoId === 'a2')).toMatchObject({
      codigo: 'AFASTADO_PRAZO_VENCIDO',
      severidade: 'BLOQUEIO',
    });
  });

  it('ordem: bloqueios primeiro, depois codigo e objeto', () => {
    const r = montarChecagens({
      ...VAZIO,
      semAso: ['v-aso'],
      semMestre: ['v-mestre'],
      semConvencao: ['v-conv-a', 'v-conv-b'],
      checklistVencido: [{ checklistId: 'c1', templateCodigo: 'ADM' }],
    });
    expect(r.map((c) => [c.severidade, c.codigo, c.objetoId])).toEqual([
      ['BLOQUEIO', 'SEM_MESTRE_FOLHA', 'v-mestre'],
      ['AVISO', 'CHECKLIST_VENCIDO', 'c1'],
      ['AVISO', 'SEM_ASO_VALIDO', 'v-aso'],
      ['AVISO', 'SEM_CONVENCAO', 'v-conv-a'],
      ['AVISO', 'SEM_CONVENCAO', 'v-conv-b'],
    ]);
  });

  it('cada checagem traz a descricao do caminho do conserto', () => {
    const r = montarChecagens({ ...VAZIO, semAso: ['v1'] });
    expect(r[0].descricao.length).toBeGreaterThan(10);
  });
});

describe('resumirChecagens', () => {
  it('conta por severidade', () => {
    const r = montarChecagens({
      ...VAZIO,
      semAso: ['v1', 'v2'],
      semMestre: ['v3'],
    });
    expect(resumirChecagens(r)).toEqual({ total: 3, bloqueios: 1, avisos: 2 });
  });
});
