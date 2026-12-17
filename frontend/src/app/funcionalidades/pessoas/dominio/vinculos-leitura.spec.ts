import { describe, expect, it } from 'vitest';
import {
  dataConsultaIso,
  diaSaoPaulo,
  estabilidadeAteHoje,
  eventosDoHistorico,
  linhasDasExcecoes,
  type AlteracaoHistorico,
  type ExcecaoVinculo,
} from './vinculos-leitura';

const nomes: Record<string, string> = {
  g1: 'Camila Duarte',
  g2: 'Henrique Alves',
};
const nomeGestor = (id: string) => nomes[id] ?? 'Gestor definido';

const alteracoes: AlteracaoHistorico[] = [
  {
    id: 'a1',
    campo: 'AREA',
    valorAnterior: 'Marketing',
    valorNovo: 'Comercial',
    vigenteDesde: '2025-04-01',
    criadoEm: '2025-03-25T12:00:00.000Z',
  },
  {
    id: 'a2',
    campo: 'GESTOR',
    valorAnterior: 'g1',
    valorNovo: 'g2',
    vigenteDesde: '2026-08-01',
    criadoEm: '2026-07-28T12:00:00.000Z',
  },
];

describe('eventosDoHistorico', () => {
  it('ordena do mais novo ao mais antigo e marca só o mais novo como atual', () => {
    const eventos = eventosDoHistorico(alteracoes, nomeGestor);
    expect(eventos.map((e) => e.id)).toEqual(['a2', 'a1']);
    expect(eventos.map((e) => e.atual)).toEqual([true, false]);
  });

  it('monta título e subtítulo com a vigência e a data de criação', () => {
    const [primeiro] = eventosDoHistorico(alteracoes, nomeGestor);
    expect(primeiro.titulo).toBe('Gestor: Camila Duarte → Henrique Alves');
    expect(primeiro.subtitulo).toBe(
      'Vigente desde 01/08/2026 · criado em 28/07/2026',
    );
  });

  it('gestor sem id mostra "Sem gestor" e cargo ou área vazios mostram travessão', () => {
    const eventos = eventosDoHistorico(
      [
        {
          id: 'x',
          campo: 'GESTOR',
          valorAnterior: null,
          valorNovo: 'g2',
          vigenteDesde: '2026-01-10',
          criadoEm: '2026-01-10T10:00:00.000Z',
        },
        {
          id: 'y',
          campo: 'AREA',
          valorAnterior: null,
          valorNovo: null,
          vigenteDesde: '2026-01-10',
          criadoEm: '2026-01-10T10:00:00.000Z',
        },
      ],
      nomeGestor,
    );
    expect(eventos[0].titulo).toBe('Área: — → —');
    expect(eventos[1].titulo).toBe('Gestor: Sem gestor → Henrique Alves');
  });

  it('sem alterações devolve lista vazia', () => {
    expect(eventosDoHistorico([], nomeGestor)).toEqual([]);
  });

  it('a data de criação é o dia de São Paulo, não o do fuso do aparelho', () => {
    // 02:30 UTC do dia 1 ainda é dia 31 em São Paulo (UTC-3).
    const [evento] = eventosDoHistorico(
      [
        {
          ...alteracoes[0],
          criadoEm: '2026-08-01T02:30:00.000Z',
        },
      ],
      nomeGestor,
    );
    expect(evento.subtitulo).toContain('criado em 31/07/2026');
  });
});

describe('diaSaoPaulo', () => {
  it('converte o instante para o dia civil de São Paulo nos 3 fusos de teste', () => {
    expect(diaSaoPaulo('2026-08-01T02:30:00.000Z')).toBe('2026-07-31');
    expect(diaSaoPaulo('2026-08-01T15:00:00.000Z')).toBe('2026-08-01');
  });
});

describe('estabilidadeAteHoje', () => {
  const janelas = [
    { inicio: '2026-01-01', fim: '2026-03-01', estabilidadeAte: '2026-07-07' },
    { inicio: '2026-06-01', fim: '2026-06-30', estabilidadeAte: '2027-03-07' },
  ];

  it('devolve o maior fim entre as janelas que cobrem hoje', () => {
    expect(estabilidadeAteHoje(janelas, '2026-06-15')).toBe('2027-03-07');
  });

  it('o último dia da janela ainda conta; o dia seguinte já não', () => {
    const unica = [
      {
        inicio: '2026-01-01',
        fim: '2026-02-01',
        estabilidadeAte: '2026-07-07',
      },
    ];
    expect(estabilidadeAteHoje(unica, '2026-07-07')).toBe('2026-07-07');
    expect(estabilidadeAteHoje(unica, '2026-07-08')).toBeNull();
  });

  it('sem janela que cubra hoje não há faixa', () => {
    expect(estabilidadeAteHoje(janelas, '2025-12-31')).toBeNull();
    expect(estabilidadeAteHoje([], '2026-07-08')).toBeNull();
  });
});

describe('linhasDasExcecoes', () => {
  const excecao: ExcecaoVinculo = {
    id: 'e1',
    tipo: 'ESTABILIDADE_MATERNIDADE',
    motivo: 'Texto do motivo',
    ilegivel: false,
    dataDesligamento: '2026-02-01',
    janelaFim: '2026-07-07',
    criadoPorId: 'u1',
    criadoEm: '2026-02-02T13:00:00.000Z',
  };

  it('título fixo, data de registro e o motivo guardado para o clique', () => {
    expect(linhasDasExcecoes([excecao])).toEqual([
      {
        id: 'e1',
        titulo: 'Justa causa em estabilidade',
        registrada: 'Registrada em 02/02/2026',
        motivo: 'Texto do motivo',
        ilegivel: false,
      },
    ]);
  });

  it('lista vazia continua vazia', () => {
    expect(linhasDasExcecoes([])).toEqual([]);
  });
});

describe('dataConsultaIso', () => {
  it('converte dd/mm/aaaa e recusa data que não existe', () => {
    expect(dataConsultaIso('07/03/2027')).toBe('2027-03-07');
    expect(dataConsultaIso('31/02/2027')).toBeNull();
    expect(dataConsultaIso('07/03/27')).toBeNull();
  });
});
