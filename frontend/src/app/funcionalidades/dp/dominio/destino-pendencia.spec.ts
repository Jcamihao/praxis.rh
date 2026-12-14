import { describe, expect, it } from 'vitest';
import { destinoDaPendencia } from './destino-pendencia';
import { ORIGENS_PENDENCIA, type OrigemPendencia } from './pendencia';

const ids = (origem: OrigemPendencia) => ({
  origem,
  pessoaId: 'p1',
  vinculoId: 'v1',
});

describe('destinoDaPendencia', () => {
  it('toda origem tem destino quando há ids', () => {
    for (const origem of ORIGENS_PENDENCIA)
      expect(destinoDaPendencia(ids(origem))).not.toBeNull();
  });

  it('documento vencendo leva à pessoa; sem pessoa, sem destino', () => {
    expect(destinoDaPendencia(ids('DOCUMENTO_VENCENDO'))).toEqual({
      rotulo: 'Ver pessoa',
      rota: '/pessoas/p1',
      consulta: null,
    });
    expect(
      destinoDaPendencia({ ...ids('DOCUMENTO_VENCENDO'), pessoaId: null }),
    ).toBeNull();
  });

  it('ASO de retorno abre o registro com o vínculo; sem vínculo, só a lista', () => {
    expect(destinoDaPendencia(ids('ASO_RETORNO'))).toEqual({
      rotulo: 'Registrar ASO',
      rota: '/dp/aso',
      consulta: { novo: 'v1' },
    });
    expect(
      destinoDaPendencia({ ...ids('ASO_RETORNO'), vinculoId: null })?.consulta,
    ).toBeNull();
  });

  it('as demais origens vão para a tela do DP ou de ausências', () => {
    const rota = (o: OrigemPendencia) => destinoDaPendencia(ids(o))?.rota;
    expect(rota('ATESTADO_SOMA')).toBe('/dp/afastamentos');
    expect(rota('AFASTAMENTO_PRAZO')).toBe('/dp/afastamentos');
    expect(rota('CHECKLIST_PASSO_VENCIDO')).toBe('/dp/checklists');
    expect(rota('ASO_VENCENDO')).toBe('/dp/aso');
    expect(rota('CAT_PRAZO')).toBe('/dp/cat');
    expect(rota('AUSENCIA_EM_FERIAS')).toBe('/ausencias');
  });
});
