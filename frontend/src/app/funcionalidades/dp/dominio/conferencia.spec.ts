import { describe, expect, it } from 'vitest';
import {
  bloqueantes,
  desfechoDoRegistro,
  formatarRegistradoEm,
  indicadorDaCompetencia,
  rotuloCompetencia,
  scorecard,
  type Checagem,
  type IndicadorMes,
} from './conferencia';

const checagem = (
  codigo: string,
  severidade: Checagem['severidade'],
  objetoId = 'o1',
): Checagem => ({ codigo, severidade, objetoId, descricao: 'x' });

const indicador = (extra: Partial<IndicadorMes> = {}): IndicadorMes => ({
  competencia: '2027-01',
  fechadaNoPrazo: true,
  reprocessadas: 0,
  eventosForaPrazo: 0,
  pendenciasAbertas: 0,
  bloqueios: 0,
  avisos: 0,
  itens: [],
  registradoPorId: 'u1',
  registradoEm: '2027-01-20T12:00:00.000Z',
  ...extra,
});

describe('scorecard da conferência', () => {
  it('lista todos os itens na ordem fixa, mesmo sem checagens', () => {
    const itens = scorecard([]);
    expect(itens).toHaveLength(10);
    expect(itens[0]).toEqual({
      codigo: 'SEM_ASO_VALIDO',
      rotulo: 'Sem ASO válido',
      situacao: 'OK',
      qtd: 0,
    });
  });

  it('situação é BLOQUEIO se algum item bloqueia, AVISO se só há aviso', () => {
    const itens = scorecard([
      checagem('SEM_ASO_VALIDO', 'AVISO', 'a'),
      checagem('SEM_ASO_VALIDO', 'BLOQUEIO', 'b'),
      checagem('SEM_CONVENCAO', 'AVISO', 'c'),
    ]);
    const porCodigo = new Map(itens.map((i) => [i.codigo, i]));
    expect(porCodigo.get('SEM_ASO_VALIDO')).toMatchObject({
      situacao: 'BLOQUEIO',
      qtd: 2,
    });
    expect(porCodigo.get('SEM_CONVENCAO')).toMatchObject({
      situacao: 'AVISO',
      qtd: 1,
    });
  });

  it('código desconhecido entra no fim com rótulo genérico', () => {
    const itens = scorecard([checagem('NOVO_CODIGO', 'AVISO')]);
    expect(itens.at(-1)).toEqual({
      codigo: 'NOVO_CODIGO',
      rotulo: 'Outra pendência',
      situacao: 'AVISO',
      qtd: 1,
    });
  });

  it('bloqueantes devolve só os itens em BLOQUEIO', () => {
    const itens = scorecard([checagem('SEM_MESTRE_FOLHA', 'BLOQUEIO')]);
    expect(bloqueantes(itens).map((i) => i.codigo)).toEqual([
      'SEM_MESTRE_FOLHA',
    ]);
  });
});

describe('desfecho de gravação com resultado desconhecido', () => {
  it('sem linha antes e com linha depois: salvou', () => {
    expect(desfechoDoRegistro(null, indicador())).toBe('SALVOU');
  });

  it('sem linha antes e sem linha depois: não salvou', () => {
    expect(desfechoDoRegistro(null, null)).toBe('NAO_SALVOU');
  });

  it('linha igual à de antes: não dá para afirmar', () => {
    const antes = indicador({ bloqueios: 1 });
    expect(desfechoDoRegistro(antes, indicador({ bloqueios: 1 }))).toBe(
      'INCERTO',
    );
  });

  it('linha mudou em relação à de antes: salvou', () => {
    const antes = indicador({ bloqueios: 1 });
    expect(desfechoDoRegistro(antes, indicador({ bloqueios: 0 }))).toBe(
      'SALVOU',
    );
  });
});

describe('formatação e busca', () => {
  it('competência AAAA-MM vira MM/AAAA', () => {
    expect(rotuloCompetencia('2027-03')).toBe('03/2027');
  });

  it('instante ISO vira data e hora de São Paulo', () => {
    expect(formatarRegistradoEm('2027-01-20T12:00:00.000Z')).toBe(
      '20/01/2027, 09:00',
    );
  });

  it('instante inválido vira vazio', () => {
    expect(formatarRegistradoEm('não é data')).toBe('');
  });

  it('acha o indicador da competência pedida', () => {
    const itens = [indicador({ competencia: '2027-02' }), indicador()];
    expect(indicadorDaCompetencia(itens, '2027-01')?.competencia).toBe(
      '2027-01',
    );
    expect(indicadorDaCompetencia(itens, '2026-12')).toBeNull();
  });
});
