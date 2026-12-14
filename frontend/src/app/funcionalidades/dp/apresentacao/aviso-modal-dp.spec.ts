import { describe, expect, it } from 'vitest';
import {
  avisoDeFalhaAfastamento,
  avisoDeFalhaGravacao,
  DETALHE_CONFLITO_FERIAS,
  TITULO_RESULTADO_DESCONHECIDO,
} from './aviso-modal-dp';

const PADRAO = 'Não deu para registrar. Tente de novo.';

describe('avisoDeFalhaAfastamento', () => {
  it('conflito com férias cita a pessoa e manda ajustar em Ausências', () => {
    const aviso = avisoDeFalhaAfastamento(
      { status: 409, mensagem: 'vinculo tem ferias agendada ou em gozo' },
      PADRAO,
      'Diego Martins',
    );
    expect(aviso).toEqual({
      titulo: 'Este período cruza as férias de Diego Martins.',
      detalhe: DETALHE_CONFLITO_FERIAS,
      desconhecido: false,
    });
  });

  it('afastamento sobreposto traz a explicação com o nome', () => {
    const aviso = avisoDeFalhaAfastamento(
      { status: 409, mensagem: 'afastamento sobreposto' },
      PADRAO,
      'Bruno Carvalho',
    );
    expect(aviso.titulo).toBe('Afastamento sobreposto.');
    expect(aviso.detalhe).toBe(
      'Bruno Carvalho já tem um afastamento neste período.',
    );
  });

  it('erro de regra desconhecido cai no padrão da ação', () => {
    const aviso = avisoDeFalhaAfastamento(
      { status: 409, mensagem: 'novo' },
      PADRAO,
      'Ana',
    );
    expect(aviso).toEqual({ titulo: PADRAO, detalhe: '', desconhecido: false });
  });

  it('sem resposta ou 5xx é resultado desconhecido: não repetir, conferir a tela', () => {
    for (const status of [0, 500, 503]) {
      const aviso = avisoDeFalhaAfastamento(
        { status, mensagem: 'x' },
        PADRAO,
        'Ana',
      );
      expect(aviso.desconhecido).toBe(true);
      expect(aviso.titulo).toBe(TITULO_RESULTADO_DESCONHECIDO);
    }
  });
});

describe('avisoDeFalhaGravacao', () => {
  it('erro de regra conhecido vira o texto do design', () => {
    expect(
      avisoDeFalhaGravacao(
        { status: 400, mensagem: 'observacao com conteudo clinico' },
        PADRAO,
      ),
    ).toEqual({
      titulo: 'Observação com conteúdo clínico.',
      detalhe: '',
      desconhecido: false,
    });
  });

  it('desconhecido cai no padrão; rede e 5xx são resultado desconhecido', () => {
    expect(
      avisoDeFalhaGravacao({ status: 409, mensagem: 'novo' }, PADRAO).titulo,
    ).toBe(PADRAO);
    for (const status of [0, 500]) {
      const aviso = avisoDeFalhaGravacao({ status, mensagem: 'x' }, PADRAO);
      expect(aviso.desconhecido).toBe(true);
      expect(aviso.titulo).toBe(TITULO_RESULTADO_DESCONHECIDO);
    }
  });
});
