import { parseObrigacoes } from './obrigacoes-parse';

const FGTS_OK = {
  codigo: 'FGTS',
  rotulo: 'FGTS',
  regra: { tipo: 'DIA_DO_MES_SEGUINTE', dia: 20 },
};

describe('parseObrigacoes', () => {
  it('devolve as obrigacoes validas sem aviso', () => {
    expect(parseObrigacoes({ obrigacoes: [FGTS_OK] })).toEqual({
      obrigacoes: [
        {
          codigo: 'FGTS',
          rotulo: 'FGTS',
          regra: { tipo: 'DIA_DO_MES_SEGUINTE', dia: 20 },
        },
      ],
      avisos: [],
    });
  });

  it('descarta entrada malformada com aviso', () => {
    const r = parseObrigacoes({
      obrigacoes: [
        {
          ...FGTS_OK,
          codigo: 'RUIM',
          regra: { tipo: 'DIA_DO_MES_SEGUINTE', dia: 31 },
        },
        { codigo: 'SEM_REGRA', rotulo: 'Sem regra' },
      ],
    });
    expect(r.obrigacoes).toEqual([]);
    expect(r.avisos).toHaveLength(2);
  });

  it('codigo repetido: mantem a primeira e avisa', () => {
    const r = parseObrigacoes({
      obrigacoes: [FGTS_OK, { ...FGTS_OK, rotulo: 'Outro' }],
    });
    expect(r.obrigacoes).toHaveLength(1);
    expect(r.obrigacoes[0].rotulo).toBe('FGTS');
    expect(r.avisos).toEqual(['codigo repetido: FGTS']);
  });

  it('codigo com dois-pontos ou minusculas nao entra (quebraria a chave)', () => {
    const r = parseObrigacoes({
      obrigacoes: [
        { ...FGTS_OK, codigo: 'FGTS:X' },
        { ...FGTS_OK, codigo: 'fgts' },
      ],
    });
    expect(r.obrigacoes).toEqual([]);
    expect(r.avisos).toHaveLength(2);
  });

  it('sem lista ou com parametros nulos devolve vazio com aviso', () => {
    expect(parseObrigacoes(null)).toEqual({
      obrigacoes: [],
      avisos: ['lista de obrigacoes ausente ou invalida'],
    });
    expect(parseObrigacoes({ obrigacoes: 'x' }).obrigacoes).toEqual([]);
  });
});
