import {
  atrasoMin,
  batidasDe,
  exigirBatidasValidas,
  observacaoPontoValida,
  trabalhadoMin,
} from './marcacao';

const base = {
  entrada: 540,
  saidaIntervalo: 720,
  retornoIntervalo: 780,
  saida: 1080,
};

describe('marcacao', () => {
  it('trabalhado = saida - entrada - intervalo (intervalo so entra com as duas pontas)', () => {
    expect(trabalhadoMin(base)).toBe(480);
    expect(
      trabalhadoMin({ ...base, saidaIntervalo: null, retornoIntervalo: null }),
    ).toBe(540);
  });

  it('dia em aberto: sem agora nao tem trabalhado; com agora (so hoje) conta ate agora', () => {
    const aberto = { ...base, saida: null };
    expect(trabalhadoMin(aberto)).toBeNull();
    // 15:00 = 900 min: 900 - 540 - 60 de intervalo = 300.
    expect(trabalhadoMin(aberto, 900)).toBe(300);
  });

  it('atraso so quando a entrada passa da prevista (sem tolerancia)', () => {
    expect(atrasoMin(600, 540)).toBe(60);
    expect(atrasoMin(540, 540)).toBe(0);
    expect(atrasoMin(500, 540)).toBe(0);
  });

  it('intervalo com uma ponta so = 400', () => {
    expect(() =>
      exigirBatidasValidas({ ...base, retornoIntervalo: null }),
    ).toThrow('intervalo incompleto');
  });

  it('ordem: entrada < saida do intervalo < retorno < saida, estritamente', () => {
    expect(() => exigirBatidasValidas({ ...base, saida: 540 })).toThrow(
      'ordem das batidas invalida',
    );
    expect(() =>
      exigirBatidasValidas({ ...base, retornoIntervalo: 700 }),
    ).toThrow('ordem das batidas invalida');
    expect(() => exigirBatidasValidas(base)).not.toThrow();
    // Horas iguais tambem sao recusadas (estritamente crescente).
    expect(() => exigirBatidasValidas({ ...base, saida: 780 })).toThrow(
      'ordem das batidas invalida',
    );
    expect(() =>
      exigirBatidasValidas({ ...base, retornoIntervalo: 720 }),
    ).toThrow('ordem das batidas invalida');
    // Saida nula (dia em aberto) nao precisa de ordem com a saida.
    expect(() => exigirBatidasValidas({ ...base, saida: null })).not.toThrow();
  });

  it('batidas de texto viram minutos; ausente vira nulo', () => {
    expect(
      batidasDe({
        entrada: '09:00',
        saidaIntervalo: '12:00',
        retornoIntervalo: '13:00',
      }),
    ).toEqual({
      entrada: 540,
      saidaIntervalo: 720,
      retornoIntervalo: 780,
      saida: null,
    });
  });

  it('observacao: vazia vira nulo, acima de 300 e recusada sem ecoar', () => {
    expect(observacaoPontoValida('   ')).toBeNull();
    expect(observacaoPontoValida(undefined)).toBeNull();
    expect(observacaoPontoValida('  ok ')).toBe('ok');
    expect(() => observacaoPontoValida('x'.repeat(301))).toThrow(
      'observacao deve ter ate 300 caracteres',
    );
  });
});

describe('atraso com reducao do aviso (efeito do dia)', () => {
  const SEM_EFEITO = { reducaoJornadaMin: 0, diaAbonado: false };
  const DUAS_HORAS = { reducaoJornadaMin: 120, diaAbonado: false };
  const ABONADO = { reducaoJornadaMin: 0, diaAbonado: true };

  it('2 h de reducao: atraso de exatamente 120 min vira 0', () => {
    expect(atrasoMin(660, 540, DUAS_HORAS)).toBe(0);
  });

  it('2 h de reducao: atraso de 121 min vira 1', () => {
    expect(atrasoMin(661, 540, DUAS_HORAS)).toBe(1);
  });

  it('2 h de reducao: atraso menor que a reducao continua 0', () => {
    expect(atrasoMin(600, 540, DUAS_HORAS)).toBe(0);
  });

  it('sem reducao (dia fora do aviso ou SETE_DIAS nao abonado) o atraso segue igual', () => {
    expect(atrasoMin(600, 540, SEM_EFEITO)).toBe(60);
    expect(atrasoMin(600, 540)).toBe(60);
  });

  it('dia abonado tem atraso 0 mesmo com atraso grande', () => {
    expect(atrasoMin(700, 540, ABONADO)).toBe(0);
  });
});
