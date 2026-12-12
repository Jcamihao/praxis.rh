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

  it('comparacao de cargo e sensivel a maiusculas: analista gera evento', () => {
    expect(alteracoesPrevistas(atual, { cargo: 'analista' })).toEqual([
      { campo: 'CARGO', valorAnterior: 'Analista', valorNovo: 'analista' },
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
  type Entrada = Parameters<typeof exigirVigenciaDaAlteracao>[0];
  const base: Entrada = {
    vigenteDesde: '2026-12-09',
    hoje: '2026-12-09',
    dataAdmissao: '2026-01-05',
    ultimaVigencia: null,
    dataDesligamento: null,
  };
  const com = (extra: Partial<Entrada>) => () =>
    exigirVigenciaDaAlteracao({ ...base, ...extra });

  it('vigencia igual a hoje passa', () => {
    expect(com({})).not.toThrow();
  });

  it('vigencia igual a admissao passa', () => {
    expect(com({ vigenteDesde: '2026-01-05' })).not.toThrow();
  });

  it('vigencia no futuro = 400', () => {
    expect(com({ vigenteDesde: '2026-12-10' })).toThrow(BadRequestException);
  });

  it('vigencia anterior a admissao = 400', () => {
    expect(com({ vigenteDesde: '2026-01-04' })).toThrow(BadRequestException);
  });

  it('vigencia anterior a ultima do mesmo campo = 422', () => {
    expect(
      com({ vigenteDesde: '2026-05-31', ultimaVigencia: '2026-06-01' }),
    ).toThrow(UnprocessableEntityException);
  });

  it('vigencia igual a ultima do mesmo campo passa', () => {
    expect(
      com({ vigenteDesde: '2026-06-01', ultimaVigencia: '2026-06-01' }),
    ).not.toThrow();
  });

  it('vigencia posterior ao desligamento = 400', () => {
    expect(
      com({ vigenteDesde: '2026-07-02', dataDesligamento: '2026-07-01' }),
    ).toThrow(new BadRequestException('vigencia posterior ao desligamento'));
  });

  it('vigencia igual ao desligamento passa', () => {
    expect(
      com({ vigenteDesde: '2026-07-01', dataDesligamento: '2026-07-01' }),
    ).not.toThrow();
  });
});
