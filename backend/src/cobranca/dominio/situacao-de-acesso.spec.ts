import {
  DIAS_ATE_BLOQUEIO,
  DIAS_DE_AVISO,
  EntradaSituacaoDeAcesso,
  situacaoDeAcesso,
} from './situacao-de-acesso';

const UM_DIA_MS = 24 * 60 * 60 * 1000;
const VENCIMENTO = new Date('2026-03-10T12:00:00-03:00');

const SEM_PENDENCIAS: EntradaSituacaoDeAcesso = {
  testeAte: null,
  faturaVencidaMaisAntigaEm: null,
  assinaturaCanceladaAte: null,
};

function diasDepois(dias: number): Date {
  return new Date(VENCIMENTO.getTime() + dias * UM_DIA_MS);
}

function comFaturaVencida(): EntradaSituacaoDeAcesso {
  return { ...SEM_PENDENCIAS, faturaVencidaMaisAntigaEm: VENCIMENTO };
}

describe('constantes de prazo', () => {
  it('aviso termina em 2 dias e bloqueio começa em 5 dias', () => {
    expect(DIAS_DE_AVISO).toBe(2);
    expect(DIAS_ATE_BLOQUEIO).toBe(5);
  });
});

describe('situacaoDeAcesso: liberado', () => {
  it('sem nenhuma pendencia (entradas null) fica liberado', () => {
    expect(situacaoDeAcesso(SEM_PENDENCIAS, diasDepois(3))).toEqual({
      acesso: 'LIBERADO',
      diasDeAtraso: 0,
      motivo: null,
    });
  });

  it('fatura que vence amanha nao gera atraso', () => {
    expect(situacaoDeAcesso(comFaturaVencida(), diasDepois(-1))).toEqual({
      acesso: 'LIBERADO',
      diasDeAtraso: 0,
      motivo: null,
    });
  });
});

describe('situacaoDeAcesso: fronteiras de atraso da fatura', () => {
  it.each([
    [0, 'AVISO'],
    [1, 'AVISO'],
    [2, 'SOMENTE_LEITURA'],
    [3, 'SOMENTE_LEITURA'],
    [4, 'SOMENTE_LEITURA'],
    [5, 'BLOQUEADO'],
    [6, 'BLOQUEADO'],
  ])('%i dia(s) de atraso => %s', (dias, acesso) => {
    expect(situacaoDeAcesso(comFaturaVencida(), diasDepois(dias))).toEqual({
      acesso,
      diasDeAtraso: dias,
      motivo: 'ASSINATURA_ATRASADA',
    });
  });
});

describe('situacaoDeAcesso: dia civil de America/Sao_Paulo', () => {
  it('2h59 UTC ainda e o dia 11 em SP: 1 dia de atraso', () => {
    const agora = new Date('2026-03-12T02:59:59Z');
    expect(situacaoDeAcesso(comFaturaVencida(), agora)).toEqual({
      acesso: 'AVISO',
      diasDeAtraso: 1,
      motivo: 'ASSINATURA_ATRASADA',
    });
  });

  it('3h00 UTC ja e o dia 12 em SP: 2 dias de atraso', () => {
    const agora = new Date('2026-03-12T03:00:00Z');
    expect(situacaoDeAcesso(comFaturaVencida(), agora)).toEqual({
      acesso: 'SOMENTE_LEITURA',
      diasDeAtraso: 2,
      motivo: 'ASSINATURA_ATRASADA',
    });
  });
});

describe('situacaoDeAcesso: teste encerrado', () => {
  it('teste encerrado bloqueia e vence a fatura vencida', () => {
    const entrada = {
      ...comFaturaVencida(),
      testeAte: diasDepois(-1),
    };
    expect(situacaoDeAcesso(entrada, diasDepois(3))).toEqual({
      acesso: 'BLOQUEADO',
      diasDeAtraso: 0,
      motivo: 'TESTE_ENCERRADO',
    });
  });

  it('teste encerrado no instante exato ja bloqueia', () => {
    const agora = diasDepois(1);
    const entrada = { ...SEM_PENDENCIAS, testeAte: agora };
    expect(situacaoDeAcesso(entrada, agora)).toEqual({
      acesso: 'BLOQUEADO',
      diasDeAtraso: 0,
      motivo: 'TESTE_ENCERRADO',
    });
  });
});

describe('situacaoDeAcesso: teste ainda ativo', () => {
  it('com fatura vencida aplica a regra da fatura', () => {
    const entrada = { ...comFaturaVencida(), testeAte: diasDepois(30) };
    expect(situacaoDeAcesso(entrada, diasDepois(2))).toEqual({
      acesso: 'SOMENTE_LEITURA',
      diasDeAtraso: 2,
      motivo: 'ASSINATURA_ATRASADA',
    });
  });
});

describe('situacaoDeAcesso: assinatura cancelada', () => {
  it('cancelada e ja passada bloqueia', () => {
    const entrada = {
      ...SEM_PENDENCIAS,
      assinaturaCanceladaAte: diasDepois(-1),
    };
    expect(situacaoDeAcesso(entrada, diasDepois(0))).toEqual({
      acesso: 'BLOQUEADO',
      diasDeAtraso: 0,
      motivo: 'ASSINATURA_CANCELADA',
    });
  });

  it('cancelada depois de atraso resolvido continua bloqueada', () => {
    const entrada = {
      ...SEM_PENDENCIAS,
      assinaturaCanceladaAte: diasDepois(1),
    };
    expect(situacaoDeAcesso(entrada, diasDepois(4))).toEqual({
      acesso: 'BLOQUEADO',
      diasDeAtraso: 0,
      motivo: 'ASSINATURA_CANCELADA',
    });
  });

  it('cancelada ainda no futuro nao bloqueia', () => {
    const entrada = {
      ...SEM_PENDENCIAS,
      assinaturaCanceladaAte: diasDepois(10),
    };
    expect(situacaoDeAcesso(entrada, diasDepois(0))).toEqual({
      acesso: 'LIBERADO',
      diasDeAtraso: 0,
      motivo: null,
    });
  });
});
