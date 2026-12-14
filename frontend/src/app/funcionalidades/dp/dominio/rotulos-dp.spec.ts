import { describe, expect, it } from 'vitest';
import {
  ESPECIES_AFASTAMENTO,
  ROTULOS_ESPECIE,
  ROTULOS_PRAZO,
  CODIGOS_PRAZO,
  ROTULOS_CALCULO_PRAZO,
  CALCULOS_PRAZO,
  rotuloEstadoAfastamento,
} from './afastamento';
import {
  RESULTADOS_ASO,
  ROTULOS_CAUSA_ADIAMENTO,
  ROTULOS_RESULTADO_ASO,
  ROTULOS_TIPO_ASO,
  TIPOS_ASO,
  CAUSAS_ADIAMENTO,
} from './aso';
import { ROTULOS_TIPO_CAT, TIPOS_CAT, rotuloEstadoCat } from './cat';
import { GRAUS_RISCO, ROTULOS_GRAU_RISCO, rotuloCargoPgr } from './pgr';
import { PAPEIS_DP, ROTULOS_PAPEL, ROTULOS_STATUS_PASSO } from './checklist';
import {
  CODIGOS_PERIODICIDADE,
  ROTULOS_PERIODICIDADE,
  rotuloValidade,
} from './periodicidade';
import { MOTIVOS_SEM_ASO, ROTULOS_MOTIVO_SEM_ASO } from './ativos-sem-aso';
import {
  ESTADOS_PENDENCIA,
  ORIGENS_PENDENCIA,
  ROTULOS_ESTADO_PENDENCIA,
  ROTULOS_ORIGEM,
} from './pendencia';
import { ROTULOS_SELO, type SituacaoSelo } from './assinatura';

function rotulosCobrem(
  chaves: readonly string[],
  rotulos: Record<string, string>,
): void {
  for (const chave of chaves) {
    expect(rotulos[chave], chave).toEqual(expect.any(String));
  }
}

describe('rótulos pt-BR', () => {
  it('cobrem todas as espécies, códigos e cálculos de prazo', () => {
    rotulosCobrem(ESPECIES_AFASTAMENTO, ROTULOS_ESPECIE);
    rotulosCobrem(CODIGOS_PRAZO, ROTULOS_PRAZO);
    rotulosCobrem(CALCULOS_PRAZO, ROTULOS_CALCULO_PRAZO);
  });

  it('cobrem tipo e resultado de ASO e causa de adiamento', () => {
    rotulosCobrem(TIPOS_ASO, ROTULOS_TIPO_ASO);
    rotulosCobrem(RESULTADOS_ASO, ROTULOS_RESULTADO_ASO);
    rotulosCobrem(CAUSAS_ADIAMENTO, ROTULOS_CAUSA_ADIAMENTO);
  });

  it('cobrem tipo de CAT, grau de risco, papel e passo', () => {
    rotulosCobrem(TIPOS_CAT, ROTULOS_TIPO_CAT);
    rotulosCobrem(GRAUS_RISCO, ROTULOS_GRAU_RISCO);
    rotulosCobrem(PAPEIS_DP, ROTULOS_PAPEL);
    rotulosCobrem(['feito', 'atrasado', 'pendente'], ROTULOS_STATUS_PASSO);
  });

  it('cobrem periodicidade, motivo de ativo sem ASO, origem e estado de pendência', () => {
    rotulosCobrem(CODIGOS_PERIODICIDADE, ROTULOS_PERIODICIDADE);
    rotulosCobrem(MOTIVOS_SEM_ASO, ROTULOS_MOTIVO_SEM_ASO);
    rotulosCobrem(ORIGENS_PENDENCIA, ROTULOS_ORIGEM);
    rotulosCobrem(ESTADOS_PENDENCIA, ROTULOS_ESTADO_PENDENCIA);
  });

  it('cobrem os estados do selo de assinatura', () => {
    const estados: SituacaoSelo[] = [
      'ok',
      'none',
      'alterado',
      'invalido',
      'corrigido',
    ];
    rotulosCobrem(estados, ROTULOS_SELO);
  });

  it('usam os textos do design em pontos de destaque', () => {
    expect(ROTULOS_ESPECIE.AUXILIO_DOENCA).toBe('Auxílio-doença');
    expect(ROTULOS_TIPO_CAT.TRAJE).toBe('Trajeto');
    expect(ROTULOS_PRAZO.FIM_AFASTAMENTO).toBe('Fim do afastamento');
    expect(ROTULOS_CALCULO_PRAZO.DIA_15_MES_SEGUINTE).toBe(
      'Dia 15 do mês seguinte',
    );
  });

  it('estado de afastamento e de CAT pelo fim e pelo envio', () => {
    expect(rotuloEstadoAfastamento(null)).toBe('Aberto');
    expect(rotuloEstadoAfastamento('2026-12-01')).toBe('Fechado');
    expect(rotuloEstadoCat({ enviadoEm: null })).toBe('Em aberto');
    expect(rotuloEstadoCat({ enviadoEm: '2026-12-02' })).toBe('Enviada');
  });

  it('cargo vazio no PGR vale para todos os cargos; validade no singular e plural', () => {
    expect(rotuloCargoPgr(null)).toBe('Todos os cargos');
    expect(rotuloCargoPgr('Confeiteiro')).toBe('Confeiteiro');
    expect(rotuloValidade(1)).toBe('1 mês');
    expect(rotuloValidade(12)).toBe('12 meses');
  });
});
