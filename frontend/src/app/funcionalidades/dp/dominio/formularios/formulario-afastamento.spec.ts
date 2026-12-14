import { describe, expect, it } from 'vitest';
import {
  LIMITE_OBSERVACAO_AFASTAMENTO,
  validarAfastamento,
  validarEncerramento,
  validarProrrogacao,
  type FormularioAfastamento,
} from './formulario-afastamento';

const VALIDO: FormularioAfastamento = {
  vinculoId: 'v1',
  especie: 'AUXILIO_DOENCA',
  inicio: '01/12/2026',
  fim: '',
  observacao: '',
};

describe('validarAfastamento', () => {
  it('aceita afastamento aberto sem fim e sem observação', () => {
    expect(validarAfastamento(VALIDO)).toEqual({});
  });

  it('pede pessoa, espécie e início', () => {
    const erros = validarAfastamento({
      ...VALIDO,
      vinculoId: '',
      especie: '',
      inicio: '',
    });
    expect(erros).toEqual({
      vinculoId: 'Escolha a pessoa.',
      especie: 'Escolha a espécie.',
      inicio: 'Informe a data de início.',
    });
  });

  it('recusa data que não existe no início e no fim', () => {
    expect(validarAfastamento({ ...VALIDO, inicio: '31/02/2026' }).inicio).toBe(
      'Data inválida. Use dd/mm/aaaa.',
    );
    expect(validarAfastamento({ ...VALIDO, fim: '99/99/2026' }).fim).toBe(
      'Data inválida. Use dd/mm/aaaa.',
    );
  });

  it('fim anterior ao início é erro; fim igual ao início vale', () => {
    expect(validarAfastamento({ ...VALIDO, fim: '30/11/2026' }).fim).toBe(
      'Fim anterior ao início.',
    );
    expect(validarAfastamento({ ...VALIDO, fim: '01/12/2026' })).toEqual({});
  });

  it('observação clínica é recusada sem repetir o texto digitado', () => {
    const erros = validarAfastamento({ ...VALIDO, observacao: 'CID J45' });
    expect(erros.observacao).toBe('Observação com conteúdo clínico.');
    expect(JSON.stringify(erros)).not.toContain('J45');
  });

  it('observação acima do limite do design (300) é erro', () => {
    const texto = 'a'.repeat(LIMITE_OBSERVACAO_AFASTAMENTO + 1);
    expect(
      validarAfastamento({ ...VALIDO, observacao: texto }).observacao,
    ).toBe('Use até 300 caracteres.');
  });
});

describe('validarProrrogacao', () => {
  it('aceita período com fim igual ao início', () => {
    expect(
      validarProrrogacao({ inicio: '02/12/2026', fim: '02/12/2026' }),
    ).toEqual({});
  });

  it('recusa datas inválidas e fim antes do início', () => {
    expect(validarProrrogacao({ inicio: '', fim: '10/12/2026' }).inicio).toBe(
      'Data inválida. Use dd/mm/aaaa.',
    );
    expect(
      validarProrrogacao({ inicio: '10/12/2026', fim: '01/02/2026' }).fim,
    ).toBe('Fim anterior ao início.');
    expect(
      validarProrrogacao({ inicio: '10/12/2026', fim: '31/04/2027' }).fim,
    ).toBe('Data inválida. Use dd/mm/aaaa.');
  });
});

describe('validarEncerramento', () => {
  it('fim antes do início gravado é erro', () => {
    expect(validarEncerramento({ fim: '30/11/2026' }, '2026-12-01')).toEqual({
      fim: 'Fim anterior ao início.',
    });
  });

  it('fim inválido ou ausente pede data', () => {
    expect(validarEncerramento({ fim: '' }, '2026-12-01')).toEqual({
      fim: 'Data inválida. Use dd/mm/aaaa.',
    });
  });

  it('fim no próprio dia do início vale', () => {
    expect(validarEncerramento({ fim: '01/12/2026' }, '2026-12-01')).toEqual(
      {},
    );
  });
});
