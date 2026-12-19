import {
  ALERTA_RESCISAO_DIAS,
  PRAZO_PAGAMENTO_RESCISAO_DIAS,
} from './conferencia';
import {
  MOTIVOS_DESLIGAMENTO,
  inicioMesSeguinte,
  offsetEsocialMesSeguinte,
  orientacoesDoMotivo,
  prazoPagamento,
  parametroComEsocial,
  setimoDiaUtilMesSeguinte,
  transicaoDesligamento,
  type DadosProcesso,
} from './desligamento';
import { PARAMETRO_NEUTRO } from './checklist';
import { somarDias } from '../../comum/datas';

// Regras puras do desligamento assistido (DP fase 4, bloco H). O prazo de pagamento he o do
// G (mesma constante, CLT art. 477 par. 6o): dia CORRIDO, nao pula feriado nem fim de semana
// -- o artigo fala em dias, e o golden abaixo ancora essa leitura (se algum dia a empresa
// quiser empurrar, isso e decisao nova, nao aqui).

describe('prazoPagamento', () => {
  it('conta 10 dias corridos do fato', () => {
    expect(prazoPagamento('2026-12-01')).toBe('2026-12-11');
  });

  it('nao pula feriado nem domingo: o decimo dia pode cair em domingo', () => {
    // 2026-12-14 e domingo: o prazo continua sendo o domingo.
    expect(prazoPagamento('2026-12-04')).toBe('2026-12-14');
  });

  it('ancora no mesmo numero do G (fonte unica da constante)', () => {
    expect(prazoPagamento('2026-01-01')).toBe(
      somarDias('2026-01-01', PRAZO_PAGAMENTO_RESCISAO_DIAS),
    );
    expect(PRAZO_PAGAMENTO_RESCISAO_DIAS).toBe(10);
    expect(ALERTA_RESCISAO_DIAS).toBe(7);
  });
});

describe('inicioMesSeguinte', () => {
  it('virada de mes e de ano', () => {
    expect(inicioMesSeguinte('2026-12-15')).toBe('2027-01-01');
    expect(inicioMesSeguinte('2026-01-31')).toBe('2026-02-01');
    expect(inicioMesSeguinte('2026-12-31')).toBe('2027-01-01');
  });
});

describe('setimoDiaUtilMesSeguinte', () => {
  // O S-2299 vence no 7o dia UTIL do mes seguinte ao do fato. A contagem comeca no dia 1 do
  // mes seguinte, que he candidato (se for dia util, e o primeiro). Seg-sex menos feriados.
  it('jan/2027 sem feriado na lista: dia 1 e sexta e conta', () => {
    // uteis: 1(sex),4,5,6,7,8,11 -> 7o = 11
    expect(setimoDiaUtilMesSeguinte('2026-12-15', [])).toBe('2027-01-11');
  });

  it('feriado na lista empurra o alvo um dia', () => {
    expect(setimoDiaUtilMesSeguinte('2026-12-15', ['2027-01-04'])).toBe(
      '2027-01-12',
    );
  });

  it('dez/2026 sem feriado na lista: dia 1 e terca e conta', () => {
    // uteis: 1(ter),2,3,4,7,8,9 -> 7o = 9
    expect(setimoDiaUtilMesSeguinte('2026-11-30', [])).toBe('2026-12-09');
  });
});

describe('offsetEsocialMesSeguinte', () => {
  it('he a distancia em dias do alvo a partir do fato', () => {
    expect(offsetEsocialMesSeguinte('2026-12-15', [])).toBe(27);
  });

  it('sempre positivo (o alvo mora no mes seguinte)', () => {
    expect(offsetEsocialMesSeguinte('2026-12-31', [])).toBeGreaterThan(0);
  });
});

describe('parametroComEsocial', () => {
  it('injeta o offset calculado quando a empresa nao tem override', () => {
    const saida = parametroComEsocial(PARAMETRO_NEUTRO, '2026-12-15', []);
    expect(saida.offsetsDias.ESOCIAL_S2299).toBe(27);
    expect(saida.desativados).toEqual([]);
  });

  it('override explicito da empresa vence o calculado', () => {
    const entrada = {
      desativados: ['FGTS_LIBERACAO'],
      offsetsDias: { ESOCIAL_S2299: 3 },
    };
    const saida = parametroComEsocial(entrada, '2026-12-15', []);
    expect(saida.offsetsDias.ESOCIAL_S2299).toBe(3);
    expect(saida.desativados).toEqual(['FGTS_LIBERACAO']);
  });
});

const aberto = (pagoEm: string | null): DadosProcesso => ({
  estado: 'ABERTO',
  pagoEm,
  concluidoEm: null,
  concluidoPorId: null,
});
const concluido: DadosProcesso = {
  estado: 'CONCLUIDO',
  pagoEm: '2026-12-15',
  concluidoEm: '2026-12-16T12:00:00.000Z',
  concluidoPorId: 'u1',
};

describe('transicaoDesligamento', () => {
  it('mesmo estado he idempotencia (ABERTO e CONCLUIDO)', () => {
    expect(
      transicaoDesligamento(aberto(null), 'ABERTO', 'ADMIN', 'u2', 'agora')
        .tipo,
    ).toBe('mesmo');
    expect(
      transicaoDesligamento(concluido, 'CONCLUIDO', 'ADMIN', 'u2', 'agora')
        .tipo,
    ).toBe('mesmo');
  });

  it('concluir sem pagamento registrado he proibido', () => {
    const r = transicaoDesligamento(
      aberto(null),
      'CONCLUIDO',
      'ADMIN',
      'u2',
      'agora',
    );
    expect(r.tipo).toBe('proibida');
    if (r.tipo === 'proibida')
      expect(r.motivo).toBe('pagamento nao registrado');
  });

  it('concluir com pagamento carimba data e usuario', () => {
    const r = transicaoDesligamento(
      aberto('2026-12-15'),
      'CONCLUIDO',
      'ANALISTA',
      'u2',
      '2026-12-16T12:00:00.000Z',
    );
    expect(r.tipo).toBe('aplica');
    if (r.tipo === 'aplica')
      expect(r.dados).toEqual({
        estado: 'CONCLUIDO',
        pagoEm: '2026-12-15',
        concluidoEm: '2026-12-16T12:00:00.000Z',
        concluidoPorId: 'u2',
      });
  });

  it('reabrir he exclusividade do ADMIN', () => {
    const r = transicaoDesligamento(
      concluido,
      'ABERTO',
      'ANALISTA',
      'u3',
      'agora',
    );
    expect(r.tipo).toBe('proibida');
    if (r.tipo === 'proibida') expect(r.motivo).toBe('apenas ADMIN reabre');
  });

  it('reabrir como ADMIN limpa os carimbos e mantem o pagoEm', () => {
    const r = transicaoDesligamento(
      concluido,
      'ABERTO',
      'ADMIN',
      'u3',
      'agora',
    );
    expect(r.tipo).toBe('aplica');
    if (r.tipo === 'aplica')
      expect(r.dados).toEqual({
        estado: 'ABERTO',
        pagoEm: '2026-12-15',
        concluidoEm: null,
        concluidoPorId: null,
      });
  });
});

describe('orientacoesDoMotivo', () => {
  it('tem conteudo para os sete motivos', () => {
    for (const motivo of MOTIVOS_DESLIGAMENTO) {
      const o = orientacoesDoMotivo(motivo);
      expect(o.fgts.length).toBeGreaterThan(0);
      expect(o.seguroDesemprego.length).toBeGreaterThan(0);
      expect(o.aviso.length).toBeGreaterThan(0);
      for (const linha of [...o.fgts, ...o.seguroDesemprego, ...o.aviso]) {
        expect(linha).not.toContain('R$');
      }
    }
  });

  it('as variantes que importam estao certas', () => {
    expect(
      orientacoesDoMotivo('SEM_JUSTA_CAUSA').fgts.some((l) => l.includes('40')),
    ).toBe(true);
    const acordo = orientacoesDoMotivo('RESCISAO_ACORDO').fgts.join(' ');
    expect(acordo).toContain('484-A');
    expect(acordo).toContain('20');
    expect(orientacoesDoMotivo('JUSTA_CAUSA').fgts).toContain(
      'sem saque do FGTS',
    );
    expect(orientacoesDoMotivo('PEDIDO_DEMISSAO').fgts).toContain(
      'saque-deposito apos 1 ano (regra do programa vigente)',
    );
    expect(
      orientacoesDoMotivo('SEM_JUSTA_CAUSA').seguroDesemprego.some((l) =>
        l.includes('devido nesta variante'),
      ),
    ).toBe(true);
    expect(
      orientacoesDoMotivo('JUSTA_CAUSA').seguroDesemprego.some((l) =>
        l.includes('nao devido nesta variante'),
      ),
    ).toBe(true);
  });

  it('sem motivo: genericas com o aviso de preencher', () => {
    const o = orientacoesDoMotivo(null);
    expect(o.fgts).toContain(
      'informe o motivo para as orientacoes especificas',
    );
  });
});
