import { describe, expect, it } from 'vitest';
import {
  ORIGENS_PENDENCIA,
  ROTULOS_ORIGEM,
  type OrigemPendencia,
} from './pendencia';

describe('origens de pendência', () => {
  it('tem rótulo para cada origem do backend, inclusive as da folha', () => {
    for (const origem of ORIGENS_PENDENCIA)
      expect(ROTULOS_ORIGEM[origem]).toBeTruthy();
    expect(ORIGENS_PENDENCIA).toHaveLength(12);
  });

  it('rótulos das origens novas da folha seguem o design', () => {
    const rotulo = (o: OrigemPendencia) => ROTULOS_ORIGEM[o];
    expect(rotulo('FOLHA_ATRASADA')).toBe('Folha atrasada');
    expect(rotulo('OBRIGACAO_VENCENDO')).toBe('Obrigação vencendo');
    expect(rotulo('FOLHA_TETO_HE')).toBe('Horas extras acima do teto');
    expect(rotulo('FOLHA_MESTRE_INCOMPLETO')).toBe(
      'Mestre de folha incompleto',
    );
  });

  it('as origens antigas mantêm o rótulo', () => {
    expect(ROTULOS_ORIGEM.ASO_RETORNO).toBe('ASO de retorno pendente');
    expect(ROTULOS_ORIGEM.DOCUMENTO_VENCENDO).toBe('Documento vencendo');
  });
});
