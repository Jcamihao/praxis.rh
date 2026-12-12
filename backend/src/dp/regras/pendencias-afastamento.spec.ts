import {
  primeiraSomaQualificada,
  prazoPendente,
  type PeriodoAusencia,
} from './pendencias-afastamento';

// Golden do somatorio de 60 dias (art. 60 c/c 29-A da Lei 8.213) e da janela de prazo da
// pendencia. As datas sao dias civis ISO; nada aqui depende de relogio do sistema.

function periodo(inicio: string, dias: number): PeriodoAusencia {
  const fim = new Date(
    Date.UTC(
      Number(inicio.slice(0, 4)),
      Number(inicio.slice(5, 7)) - 1,
      Number(inicio.slice(8, 10)) + dias - 1,
    ),
  );
  return {
    inicio,
    fim: fim.toISOString().slice(0, 10),
  };
}

describe('primeiraSomaQualificada', () => {
  it('soma exata de 15 dias nao gera pendencia', () => {
    const ausencias = [periodo('2026-11-02', 7), periodo('2026-11-12', 8)];
    expect(primeiraSomaQualificada(ausencias, [])).toBeNull();
  });

  it('16 dias somados na janela geram candidato com vencimento no 16o dia', () => {
    const ausencias = [periodo('2026-11-02', 7), periodo('2026-11-12', 9)];
    const candidato = primeiraSomaQualificada(ausencias, []);
    expect(candidato).not.toBeNull();
    expect(candidato?.somaDias).toBe(16);
    expect(candidato?.inicioJanela).toBe('2026-11-02');
    expect(candidato?.venceEm).toBe('2026-11-17');
  });

  it('dias fora da janela de 60 dias nao somam', () => {
    const ausencias = [periodo('2026-11-02', 10), periodo('2027-02-01', 10)];
    const candidato = primeiraSomaQualificada(ausencias, []);
    // ancora de 2026-11-02 soma so 10; a de 2027-02-01 soma so 10.
    expect(candidato).toBeNull();
  });

  it('afastamento aberto cobrindo a janela silencia', () => {
    const ausencias = [periodo('2026-11-02', 20)];
    const afastamentos = [{ inicio: '2026-11-05', fim: null }];
    expect(primeiraSomaQualificada(ausencias, afastamentos)).toBeNull();
  });

  it('afastamento fechado depois da janela nao silencia', () => {
    const ausencias = [periodo('2026-11-02', 20)];
    const afastamentos = [{ inicio: '2026-08-01', fim: '2026-08-30' }];
    expect(primeiraSomaQualificada(ausencias, afastamentos)?.somaDias).toBe(20);
  });

  it('o primeiro anchor que passa e o candidato (ancoras seguintes nao repetem)', () => {
    const ausencias = [periodo('2026-11-02', 3), periodo('2026-11-20', 20)];
    const candidato = primeiraSomaQualificada(ausencias, []);
    // ancora 02-11: 3 + 20 (clipped) passa; e o primeiro.
    expect(candidato?.inicioJanela).toBe('2026-11-02');
  });

  it('ausencias sobrepostas contam cada dia uma vez na janela', () => {
    const ausencias = [periodo('2026-11-02', 10), periodo('2026-11-05', 10)];
    const candidato = primeiraSomaQualificada(ausencias, []);
    // clipado na janela [02-11, 31-12]: uniao 02-11 a 14-11 = 13 dias.
    expect(candidato).toBeNull();
  });
});

describe('prazoPendente', () => {
  const prazo = (venceEm: string) => ({
    codigo: 'CONCESSAO_MAIOR_15' as const,
    descricao: 'Auxilio-doenca: requisicao ate o 16o dia',
    venceEm,
  });

  it('prazo a 15 dias gera; a 16 dias silencia', () => {
    expect(prazoPendente(prazo('2026-12-25'), '2026-12-10')).toBe(true);
    expect(prazoPendente(prazo('2026-12-26'), '2026-12-10')).toBe(false);
  });

  it('prazo ja vencido continua pendente', () => {
    expect(prazoPendente(prazo('2026-12-01'), '2026-12-10')).toBe(true);
  });

  it('afastamento sem regra na tabela (prazo nulo) nao gera', () => {
    expect(prazoPendente(null, '2026-12-10')).toBe(false);
  });
});
