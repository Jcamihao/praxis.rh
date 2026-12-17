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

  it('mestre de folha incompleto abre a Pessoa; sem pessoa, sem destino', () => {
    expect(destinoDaPendencia(ids('FOLHA_MESTRE_INCOMPLETO'))).toEqual({
      rotulo: 'Abrir mestre',
      rota: '/pessoas/p1',
      consulta: null,
    });
    expect(
      destinoDaPendencia({ ...ids('FOLHA_MESTRE_INCOMPLETO'), pessoaId: null }),
    ).toBeNull();
  });

  it('folha atrasada leva à Folha, com ou sem ids', () => {
    expect(destinoDaPendencia(ids('FOLHA_ATRASADA'))).toEqual({
      rotulo: 'Ver competência',
      rota: '/folha',
      consulta: null,
    });
    expect(
      destinoDaPendencia({
        origem: 'FOLHA_ATRASADA',
        pessoaId: null,
        vinculoId: null,
      }),
    ).not.toBeNull();
  });

  it('obrigação vencendo: aviso de férias (com vínculo) vai à ausência; as demais, à Folha', () => {
    expect(destinoDaPendencia(ids('OBRIGACAO_VENCENDO'))).toEqual({
      rotulo: 'Ver ausência',
      rota: '/ausencias',
      consulta: null,
    });
    expect(
      destinoDaPendencia({ ...ids('OBRIGACAO_VENCENDO'), vinculoId: null }),
    ).toEqual({ rotulo: 'Ver folha', rota: '/folha', consulta: null });
  });

  it('horas extras acima do teto vão à Pessoa (aba Folha); sem pessoa, sem destino', () => {
    expect(destinoDaPendencia(ids('FOLHA_TETO_HE'))).toEqual({
      rotulo: 'Conferir na folha',
      rota: '/pessoas/p1',
      consulta: null,
    });
    expect(
      destinoDaPendencia({ ...ids('FOLHA_TETO_HE'), pessoaId: null }),
    ).toBeNull();
  });
});
