import {
  BadRequestException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  alteracoesPrevistas,
  exigirVigenciaDaAlteracao,
} from './vinculo-alteracao-regras';

const atual = { cargo: 'Analista', area: 'Fiscal', gestorVinculoId: 'g-1' };

describe('alteracoesPrevistas', () => {
  it('campo igual ao atual nao gera evento', () => {
    expect(
      alteracoesPrevistas(atual, {
        cargo: 'Analista',
        area: 'Fiscal',
        gestorVinculoId: 'g-1',
      }),
    ).toEqual([]);
  });

  it('campo ausente no pedido nao gera evento', () => {
    expect(alteracoesPrevistas(atual, {})).toEqual([]);
  });

  it('so o campo realmente alterado gera evento, com valor anterior e novo', () => {
    expect(
      alteracoesPrevistas(atual, { cargo: 'Pleno', area: 'Fiscal' }),
    ).toEqual([
      { campo: 'CARGO', valorAnterior: 'Analista', valorNovo: 'Pleno' },
    ]);
  });

  it('area e gestor limpos (null) geram evento com valor novo null', () => {
    expect(
      alteracoesPrevistas(atual, { area: null, gestorVinculoId: null }),
    ).toEqual([
      { campo: 'AREA', valorAnterior: 'Fiscal', valorNovo: null },
      { campo: 'GESTOR', valorAnterior: 'g-1', valorNovo: null },
    ]);
  });

  it('area nula e pedida nula: sem evento', () => {
    const semArea = { cargo: 'Analista', area: null, gestorVinculoId: null };
    expect(alteracoesPrevistas(semArea, { area: null })).toEqual([]);
  });

  it('tres campos alterados de uma vez: tres eventos, na ordem CARGO, AREA, GESTOR', () => {
    expect(
      alteracoesPrevistas(atual, {
        gestorVinculoId: 'g-2',
        area: 'Contabil',
        cargo: 'Pleno',
      }).map((p) => p.campo),
    ).toEqual(['CARGO', 'AREA', 'GESTOR']);
  });
});

describe('exigirVigenciaDaAlteracao', () => {
  const hoje = '2026-12-09';
  const admissao = '2026-01-05';

  it('vigencia igual a hoje passa', () => {
    expect(() =>
      exigirVigenciaDaAlteracao(hoje, hoje, admissao, null),
    ).not.toThrow();
  });

  it('vigencia igual a admissao passa', () => {
    expect(() =>
      exigirVigenciaDaAlteracao(admissao, hoje, admissao, null),
    ).not.toThrow();
  });

  it('vigencia no futuro = 400', () => {
    expect(() =>
      exigirVigenciaDaAlteracao('2026-12-10', hoje, admissao, null),
    ).toThrow(BadRequestException);
  });

  it('vigencia anterior a admissao = 400', () => {
    expect(() =>
      exigirVigenciaDaAlteracao('2026-01-04', hoje, admissao, null),
    ).toThrow(BadRequestException);
  });

  it('vigencia anterior a ultima do mesmo campo = 422', () => {
    expect(() =>
      exigirVigenciaDaAlteracao('2026-05-31', hoje, admissao, '2026-06-01'),
    ).toThrow(UnprocessableEntityException);
  });

  it('vigencia igual a ultima do mesmo campo passa', () => {
    expect(() =>
      exigirVigenciaDaAlteracao('2026-06-01', hoje, admissao, '2026-06-01'),
    ).not.toThrow();
  });
});
