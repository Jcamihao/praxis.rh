import { describe, expect, it } from 'vitest';
import {
  corpoDoFormulario,
  fapValido,
  formularioDoPerfil,
  MENSAGEM_FAP,
  validarPerfilFiscal,
} from './perfil-fiscal';

describe('perfil fiscal', () => {
  it('fapValido aceita vazio e a faixa de 0,5 a 2,0 com até 4 casas', () => {
    expect(fapValido('')).toBe(true);
    expect(fapValido('1.2345')).toBe(true);
    expect(fapValido('0.5')).toBe(true);
    expect(fapValido('2')).toBe(true);
    expect(fapValido('0.4999')).toBe(false);
    expect(fapValido('2.0001')).toBe(false);
    expect(fapValido('1,2')).toBe(false);
    expect(fapValido('1.23456')).toBe(false);
  });

  it('validarPerfilFiscal devolve a mensagem só quando o FAP falha', () => {
    expect(
      validarPerfilFiscal({
        regimeTributario: '',
        grauRisco: '',
        fap: '3',
        convencaoPadraoId: '',
      }),
    ).toBe(MENSAGEM_FAP);
    expect(
      validarPerfilFiscal({
        regimeTributario: '',
        grauRisco: '',
        fap: '',
        convencaoPadraoId: '',
      }),
    ).toBeNull();
  });

  it('corpoDoFormulario manda null para campos vazios e número para o grau', () => {
    expect(
      corpoDoFormulario({
        regimeTributario: 'SIMPLES',
        grauRisco: '2',
        fap: ' 1.2345 ',
        convencaoPadraoId: '',
      }),
    ).toEqual({
      regimeTributario: 'SIMPLES',
      grauRisco: 2,
      fap: '1.2345',
      convencaoPadraoId: null,
    });
    expect(
      corpoDoFormulario({
        regimeTributario: '',
        grauRisco: '',
        fap: '',
        convencaoPadraoId: '',
      }),
    ).toEqual({
      regimeTributario: null,
      grauRisco: null,
      fap: null,
      convencaoPadraoId: null,
    });
  });

  it('corpoDoFormulario nunca envia grau fora de 1 a 3', () => {
    expect(
      corpoDoFormulario({
        regimeTributario: '',
        grauRisco: '4',
        fap: '',
        convencaoPadraoId: '',
      }).grauRisco,
    ).toBeNull();
  });

  it('formularioDoPerfil converte o perfil lido em texto de formulário', () => {
    expect(
      formularioDoPerfil({
        regimeTributario: 'OUTRO',
        grauRisco: 3,
        fap: '1.0000',
        convencaoPadraoId: 'c1',
      }),
    ).toEqual({
      regimeTributario: 'OUTRO',
      grauRisco: '3',
      fap: '1.0000',
      convencaoPadraoId: 'c1',
    });
    expect(formularioDoPerfil(null).grauRisco).toBe('');
  });
});
