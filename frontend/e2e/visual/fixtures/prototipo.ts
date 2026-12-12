// Dados do protótipo (ui_kits/painel e "praxis.rh Dashboard.dc.html") no formato das respostas reais do backend.
// Usado pelo harness visual: referência e app recebem os mesmos dados. Data fixada em 2026-12-03 (manhã).
import type { Inicio } from '../../../src/app/funcionalidades/inicio/dominio/inicio';
import type {
  AreaPainel,
  PainelPessoas,
  PessoaPainel,
  SituacaoDia,
} from '../../../src/app/funcionalidades/pessoas/dominio/painel';

type Linha = [
  id: string,
  nome: string,
  area: string,
  cargo: string,
  situacao: string,
  entrada: string,
  admissao: string,
  gestor: string,
  ferias: string,
  banco: string,
];

const PESSOAS: Linha[] = [
  [
    'PX-0001',
    'Ana Ribeiro',
    'Produto',
    'Product designer',
    'presente',
    '08:41',
    'mar 2022',
    'Henrique Alves',
    '18 dias',
    '+6h',
  ],
  [
    'PX-0002',
    'Bruno Carvalho',
    'Engenharia',
    'Dev back-end',
    'atrasado',
    '09:27',
    'ago 2023',
    'Henrique Alves',
    '12 dias',
    '+14h',
  ],
  [
    'PX-0003',
    'Camila Duarte',
    'Comercial',
    'Executiva de contas',
    'presente',
    '08:12',
    'jan 2021',
    'Larissa Costa',
    '30 dias',
    '+2h',
  ],
  [
    'PX-0004',
    'Diego Martins',
    'Engenharia',
    'Dev front-end',
    'ferias',
    '—',
    'jun 2022',
    'Henrique Alves',
    '8 dias',
    '0h',
  ],
  [
    'PX-0005',
    'Eduarda Lima',
    'Operações',
    'Analista de operações',
    'presente',
    '07:58',
    'out 2023',
    'Isabela Rocha',
    '14 dias',
    '+9h',
  ],
  [
    'PX-0006',
    'Felipe Souza',
    'Comercial',
    'SDR',
    'atrasado',
    '09:14',
    'fev 2024',
    'Larissa Costa',
    '6 dias',
    '−3h',
  ],
  [
    'PX-0007',
    'Gabriela Nunes',
    'Pessoas',
    'Analista de RH',
    'presente',
    '08:30',
    'abr 2022',
    'Natália Freitas',
    '20 dias',
    '+1h',
  ],
  [
    'PX-0008',
    'Henrique Alves',
    'Engenharia',
    'Tech lead',
    'presente',
    '08:05',
    'set 2020',
    'Marina Santos',
    '24 dias',
    '+11h',
  ],
  [
    'PX-0009',
    'Isabela Rocha',
    'Operações',
    'Coordenadora de operações',
    'ausente',
    '—',
    'mai 2021',
    'Marina Santos',
    '16 dias',
    '+4h',
  ],
  [
    'PX-0010',
    'João Pedro Melo',
    'Produto',
    'Product manager',
    'atrasado',
    '09:48',
    'nov 2022',
    'Marina Santos',
    '10 dias',
    '−6h',
  ],
  [
    'PX-0011',
    'Larissa Costa',
    'Comercial',
    'Gerente comercial',
    'presente',
    '08:20',
    'jul 2020',
    'Marina Santos',
    '28 dias',
    '+3h',
  ],
  [
    'PX-0012',
    'Marcos Teixeira',
    'Engenharia',
    'Analista de QA',
    'ausente',
    '—',
    'mar 2024',
    'Henrique Alves',
    '4 dias',
    '−2h',
  ],
  [
    'PX-0013',
    'Natália Freitas',
    'Pessoas',
    'Business partner',
    'presente',
    '07:52',
    'jan 2022',
    'Marina Santos',
    '22 dias',
    '+5h',
  ],
  [
    'PX-0014',
    'Otávio Barros',
    'Operações',
    'Assistente de operações',
    'presente',
    '08:47',
    'set 2024',
    'Isabela Rocha',
    '2 dias',
    '+1h',
  ],
  [
    'PX-0015',
    'Paula Azevedo',
    'Produto',
    'UX writer',
    'ferias',
    '—',
    'fev 2023',
    'João Pedro Melo',
    '5 dias',
    '0h',
  ],
  [
    'PX-0016',
    'Rafael Moura',
    'Engenharia',
    'Dev mobile',
    'presente',
    '08:58',
    'mai 2023',
    'Henrique Alves',
    '15 dias',
    '+7h',
  ],
];

const MESES: Record<string, string> = {
  jan: '01',
  fev: '02',
  mar: '03',
  abr: '04',
  mai: '05',
  jun: '06',
  jul: '07',
  ago: '08',
  set: '09',
  out: '10',
  nov: '11',
  dez: '12',
};
const SITUACAO: Record<string, SituacaoDia | null> = {
  presente: 'PRESENTE',
  atrasado: 'ATRASADO',
  ausente: 'AUSENTE',
  ferias: 'EM_FERIAS',
};

const vinculo = (pid: string): string => `VIN-${pid.slice(3)}`;
const minutos = (texto: string): number => {
  if (texto === '0h') return 0;
  const sinal = texto.startsWith('−') || texto.startsWith('-') ? -1 : 1;
  const horas = Number(texto.replace(/[^0-9]/g, ''));
  return sinal * horas * 60;
};
const iniciais = (nome: string): string =>
  nome
    .split(' ')
    .filter((_, i, arr) => i === 0 || i === arr.length - 1)
    .map((p) => p[0])
    .join('');
const admissao = (mes: string): string =>
  `${mes.split(' ')[1]}-${MESES[mes.split(' ')[0]]}-01`;
const atrasoMin = (situacao: string, entrada: string): number =>
  situacao === 'atrasado'
    ? Number(entrada.slice(0, 2)) * 60 + Number(entrada.slice(3)) - 540
    : 0;
const naEmpresa = (s: SituacaoDia | null): boolean =>
  s === 'PRESENTE' || s === 'ATRASADO';

const gestores = new Map(PESSOAS.map((p) => [p[1], vinculo(p[0])]));
gestores.set('Marina Santos', 'VIN-0000');

function pessoaPainel(l: Linha): PessoaPainel {
  const [
    pid,
    nome,
    ,
    cargo,
    situacao,
    entrada,
    admitido,
    gestor,
    ferias,
    banco,
  ] = l;
  return {
    pessoaId: pid,
    vinculoId: vinculo(pid),
    nome,
    cargo,
    situacaoDia: SITUACAO[situacao],
    entrada: entrada === '—' ? null : entrada,
    atrasoMin: atrasoMin(situacao, entrada),
    dataAdmissao: admissao(admitido),
    gestor: { vinculoId: gestores.get(gestor) as string, nome: gestor },
    saldoFeriasDias: Number(ferias.split(' ')[0]),
    bancoHorasMin: minutos(banco),
  };
}

function areas(): AreaPainel[] {
  const porArea = new Map<string, PessoaPainel[]>();
  for (const l of PESSOAS)
    porArea.set(l[2], [...(porArea.get(l[2]) ?? []), pessoaPainel(l)]);
  // O app mostra as áreas na ordem do backend; o protótipo as lista em ordem alfabética.
  return [...porArea]
    .sort(([a], [b]) => a.localeCompare(b, 'pt-BR'))
    .map(([area, itens]) => ({
      area,
      total: itens.length,
      naEmpresa: itens.filter((p) => naEmpresa(p.situacaoDia)).length,
      itens,
    }));
}

const dentro = PESSOAS.filter((p) => naEmpresa(SITUACAO[p[4]]));

export const PAINEL_PESSOAS: PainelPessoas = {
  contadores: {
    todos: PESSOAS.length,
    naEmpresa: dentro.length,
    atrasados: PESSOAS.filter((p) => p[4] === 'atrasado').length,
    ausentes: PESSOAS.filter((p) => p[4] === 'ausente').length,
    emFerias: PESSOAS.filter((p) => p[4] === 'ferias').length,
  },
  areas: areas(),
};

const chegadas = PESSOAS.filter((p) => p[5] !== '—')
  .sort((a, b) => a[5].localeCompare(b[5]))
  .map((p) => ({
    vinculoId: vinculo(p[0]),
    nome: p[1],
    iniciais: iniciais(p[1]),
    entrada: p[5],
    atrasado: p[4] === 'atrasado',
  }));

// O tipo vem como código da API (FERIAS, ATESTADO); o backend não tem "Folga", que fica como texto.
// Pedidos do protótipo (REQUESTS): períodos em dd/mm. O de Ana (22/12 a 02/01 no protótipo) termina em 31/12 aqui:
// o app mostra o ano dos dois lados quando o período cruza o ano (dado real), e isso quebraria a linha. O protótipo lista Camila (05/01) primeiro: o app ordena por início, então a fixture usa janeiro de 2026 para ela abrir a lista.
// Ordem que a API devolve: inicio asc, depois id (backend pedidos-ausencia.service: orderBy inicio, id).
const PEDIDOS: [
  pid: string,
  tipo: string,
  inicio: string,
  fim: string,
  dias: number,
  motivo: string,
][] = [
  ['PX-0003', 'FERIAS', '2026-01-05', '2026-01-16', 12, 'Viagem em família'],
  ['PX-0009', 'ATESTADO', '2026-12-03', '2026-12-05', 3, 'Consulta e repouso'],
  [
    'PX-0002',
    'Folga',
    '2026-12-12',
    '2026-12-12',
    1,
    'Compensação de banco de horas',
  ],
  ['PX-0001', 'FERIAS', '2026-12-22', '2026-12-31', 12, 'Fim de ano'],
];

export const INICIO: Inicio = {
  data: '2026-12-03',
  naEmpresa: { presentes: dentro.length, total: PESSOAS.length },
  atrasos: PESSOAS.filter((p) => p[4] === 'atrasado').length,
  ausentes: PESSOAS.filter((p) => p[4] === 'ausente').length,
  pedidos: PEDIDOS.length,
  chegadas,
  pedidosPendentes: PEDIDOS.map(
    ([pid, tipo, inicio, fim, dias, motivo], i) => ({
      id: `REQ-${i + 1}`,
      vinculoId: vinculo(pid),
      nome: PESSOAS.find((p) => p[0] === pid)?.[1] as string,
      tipo,
      inicio,
      fim,
      dias,
      motivo,
    }),
  ),
  pendenciasPonto: [
    {
      vinculoId: vinculo('PX-0014'),
      nome: 'Otávio Barros',
      dia: '2026-12-02',
      descricao: 'Sem registro de saída ontem',
    },
    {
      vinculoId: vinculo('PX-0012'),
      nome: 'Marcos Teixeira',
      dia: '2026-12-03',
      descricao: 'Sem entrada hoje, sem pedido',
    },
    {
      vinculoId: vinculo('PX-0016'),
      nome: 'Rafael Moura',
      dia: '2026-12-02',
      descricao: 'Intervalo sem retorno ontem',
    },
  ],
  // O protótipo não mostra lembretes: zeros para não inventar contagem.
  lembretes: { atrasados: 0, hoje: 0, proximos7Dias: 0 },
};

// Empresas-cliente do protótipo da Rodada 3 (EMPS), na forma de GET /empresas.
const EMPRESAS_R3: [id: string, nome: string, cnpj: string][] = [
  ['trigo', 'Padaria Trigo Bom Ltda.', '11222333000181'],
  ['vida', 'Clínica Vida Plena', '22333444000172'],
  ['base', 'Construtora Base Forte', '33444555000163'],
  ['mercado', 'Mercado Bom Preço', '44555666000154'],
];

export const EMPRESAS = {
  itens: EMPRESAS_R3.map(([id, nome, cnpj]) => ({
    id,
    nome,
    cnpj,
    criadoEm: '2026-01-02T12:00:00.000Z',
  })),
  total: EMPRESAS_R3.length,
  pagina: 1,
  limite: 50,
};

// Gestores do protótipo da Rodada 3 (GEST): o app os lê do painel de pessoas filtrado pela empresa do vínculo.
const GESTORES_R3: [id: string, nome: string, empresa: string][] = [
  ['g1', 'Henrique Alves', 'trigo'],
  ['g2', 'Rafael Moura', 'trigo'],
  ['g3', 'Isabela Rocha', 'vida'],
  ['g4', 'Natália Freitas', 'base'],
  ['g5', 'Paulo Viana', 'mercado'],
];

export const PAINEL_GESTORES: PainelPessoas = {
  contadores: {
    todos: GESTORES_R3.length,
    naEmpresa: null,
    atrasados: null,
    ausentes: null,
    emFerias: null,
  },
  areas: [
    {
      area: null,
      total: GESTORES_R3.length,
      naEmpresa: 0,
      itens: GESTORES_R3.map(([id, nome]) => ({
        pessoaId: `PES-${id}`,
        vinculoId: `VIN-${id}`,
        nome,
        cargo: 'Gestor',
        situacaoDia: null,
        entrada: null,
        atrasoMin: 0,
        dataAdmissao: '2020-01-01',
        gestor: null,
        saldoFeriasDias: null,
        bancoHorasMin: null,
      })),
    },
  ],
};

// Pessoa do protótipo da Rodada 3 (pd, V0): Lucas Ferreira com dois vínculos e duas admissões.
export const PESSOA_ID = 'PES-LUCAS';
export const DETALHE_PESSOA = {
  id: PESSOA_ID,
  nome: 'Lucas Ferreira',
  cpf: '52998224725',
  rg: null,
  nascimento: null,
  endereco: null,
  telefone: '11984123307',
  vinculos: [
    {
      id: 'VIN-L1',
      pessoaId: PESSOA_ID,
      empresaClienteId: 'trigo',
      cargo: 'Auxiliar de padeiro',
      dataAdmissao: '2026-12-07',
      dataDesligamento: null,
      situacao: 'ATIVO',
      admissaoId: 'ADM-L1',
      area: 'Produção',
      gestorVinculoId: 'VIN-g1',
    },
    {
      id: 'VIN-L2',
      pessoaId: PESSOA_ID,
      empresaClienteId: 'mercado',
      cargo: 'Repositor',
      dataAdmissao: '2023-03-06',
      dataDesligamento: '2025-05-30',
      situacao: 'DESLIGADO',
      admissaoId: 'ADM-L2',
      area: 'Loja',
      gestorVinculoId: 'VIN-g5',
    },
  ],
  admissoes: [
    {
      id: 'ADM-L1',
      cargo: 'Auxiliar de padeiro',
      status: 'EM_CONFERENCIA',
      dataInicio: '2026-12-07',
    },
    {
      id: 'ADM-L2',
      cargo: 'Repositor',
      status: 'EXPORTADA',
      dataInicio: '2023-03-06',
    },
  ],
};

// Ponto de hoje do protótipo (Dashboard, tela ponto): agora são 15:20; intervalo e retorno seguem a mesma fórmula do protótipo.
const AGORA_MIN = 15 * 60 + 20;
const hhmm = (m: number): string =>
  `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const minDe = (t: string): number =>
  Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
const DENTRO = PESSOAS.filter((p) => p[5] !== '—').sort(
  (a, b) => minDe(a[5]) - minDe(b[5]),
);

export const PONTO_HOJE = {
  data: '2026-12-03',
  entradas: DENTRO.length,
  atrasos: PESSOAS.filter((p) => p[4] === 'atrasado').length,
  ausentes: PESSOAS.filter((p) => p[4] === 'ausente').length,
  emFerias: PESSOAS.filter((p) => p[4] === 'ferias').length,
  pendencias: 3,
  bancoEquipeMin: PESSOAS.reduce((t, p) => t + minutos(p[9]), 0),
  itens: DENTRO.map((p, i) => {
    const saidaIntervalo = 720 + ((i * 7) % 40);
    const retorno = saidaIntervalo + 60 + (i % 3) * 3;
    return {
      vinculoId: vinculo(p[0]),
      situacao: SITUACAO[p[4]] as string,
      entrada: p[5],
      saidaIntervalo: hhmm(saidaIntervalo),
      retornoIntervalo: hhmm(retorno),
      saida: null,
      atrasoMin: atrasoMin(p[4], p[5]),
      trabalhadoHojeMin: AGORA_MIN - minDe(p[5]) - (retorno - saidaIntervalo),
    };
  }),
};

export const PONTO_PENDENCIAS = {
  itens: [
    { vinculoId: vinculo('PX-0014'), dia: '2026-12-02', lembrado: false },
    { vinculoId: vinculo('PX-0012'), dia: '2026-12-03', lembrado: false },
    { vinculoId: vinculo('PX-0016'), dia: '2026-12-02', lembrado: false },
  ],
};

export const PONTO_BANCO = {
  equipeMin: PONTO_HOJE.bancoEquipeMin,
  itens: [...PESSOAS]
    .sort((a, b) => minutos(b[9]) - minutos(a[9]))
    .map((p) => ({ vinculoId: vinculo(p[0]), saldoMin: minutos(p[9]) })),
};

// Mês de novembro de Camila Duarte (Rodada 3, tela mes): mesma fórmula do protótipo (PUN0, AUS_NOV, PEND0, PREV).
export const VINCULO_MES = vinculo('PX-0003');
const FERIADOS_NOV = [2, 15, 20];
const AUSENCIAS_NOV = [23, 24];
const PENDENTES_NOV = [11, 26];
const SALDO_ANTERIOR_MIN = 130;
const AJUSTES_MIN = 120 - 90;
const JORNADA_MIN = 480;
const diaNov = (d: number): string => `2026-11-${String(d).padStart(2, '0')}`;

function batidasDoDia(d: number): [number, number, number, number] | null {
  const dow = new Date(2026, 10, d).getDay();
  if (
    dow === 0 ||
    dow === 6 ||
    FERIADOS_NOV.includes(d) ||
    AUSENCIAS_NOV.includes(d) ||
    PENDENTES_NOV.includes(d)
  )
    return null;
  const entrada = 530 + ((d * 7) % 15);
  const saidaIntervalo = 720 + (d % 5);
  const retorno = saidaIntervalo + 60 + (d % 3);
  const saida =
    retorno + (JORNADA_MIN - (saidaIntervalo - entrada)) + ((d * 5) % 25);
  return [entrada, saidaIntervalo, retorno, saida];
}

const marcacoesNov = Array.from({ length: 30 }, (_, i) => i + 1).flatMap(
  (d) => {
    const b = batidasDoDia(d);
    if (!b) return [];
    const trabalhado = b[1] - b[0] + (b[3] - b[2]);
    return [
      {
        vinculoId: VINCULO_MES,
        dia: diaNov(d),
        entrada: hhmm(b[0]),
        saidaIntervalo: hhmm(b[1]),
        retornoIntervalo: hhmm(b[2]),
        saida: hhmm(b[3]),
        atrasoMin: 0,
        trabalhadoMin: trabalhado,
        origem: 'MANUAL',
        observacao: null,
        atualizadoEm: '2026-11-30T12:00:00.000Z',
      },
    ];
  },
);
const trabalhadoNov = marcacoesNov.reduce((t, m) => t + m.trabalhadoMin, 0);
const excedenteNov = marcacoesNov.reduce(
  (t, m) => t + m.trabalhadoMin - JORNADA_MIN,
  0,
);

export const MES_NOVEMBRO = {
  dias: marcacoesNov,
  trabalhadoMin: trabalhadoNov,
  saldoMesMin: excedenteNov,
  saldoBancoMin: SALDO_ANTERIOR_MIN + excedenteNov + AJUSTES_MIN,
  pendencias: PENDENTES_NOV.map(diaNov),
};

export const JORNADA_PADRAO = {
  entradaPrevista: '09:00',
  jornadaDiariaMin: JORNADA_MIN,
  diasUteis: [1, 2, 3, 4, 5],
};

export const AJUSTES_BANCO = {
  itens: [
    {
      id: 'AJ-1',
      dia: '2026-11-14',
      minutos: 120,
      motivo: 'Plantão no fechamento do mês',
      criadoEm: '2026-11-14T12:00:00.000Z',
      criadoPorNome: 'Marina Santos',
    },
    {
      id: 'AJ-2',
      dia: '2026-11-21',
      minutos: -90,
      motivo: 'Compensação de saída antecipada',
      criadoEm: '2026-11-21T12:00:00.000Z',
      criadoPorNome: 'Rafael Costa',
    },
  ],
};

const FERIADOS_2026: [string, string][] = [
  ['01/01', 'Confraternização Universal'],
  ['16/02', 'Carnaval'],
  ['17/02', 'Carnaval'],
  ['03/04', 'Sexta-feira Santa'],
  ['21/04', 'Tiradentes'],
  ['01/05', 'Dia do Trabalho'],
  ['04/06', 'Corpus Christi'],
  ['07/09', 'Independência'],
  ['12/10', 'Nossa Senhora Aparecida'],
  ['02/11', 'Finados'],
  ['15/11', 'Proclamação'],
  ['20/11', 'Consciência Negra'],
  ['24/12', 'Véspera de Natal (sem expediente)'],
  ['25/12', 'Natal'],
  ['31/12', 'Véspera de Ano-Novo (sem expediente)'],
];
export const FERIADOS_ANO_2026 = {
  itens: FERIADOS_2026.map(([dm, nome], i) => ({
    id: `F26-${i}`,
    dia: `2026-${dm.slice(3)}-${dm.slice(0, 2)}`,
    nome,
  })),
};

// Ausências (Dashboard, tela aus): REQUESTS e ABS do protótipo. "Folga" do protótipo vai como OUTRO (o backend só tem cinco tipos).
const TIPO_AUSENCIA: Record<string, string> = {
  Férias: 'FERIAS',
  'Atestado médico': 'ATESTADO',
  Folga: 'OUTRO',
};
type Pedido = [
  id: string,
  pid: string,
  tipo: string,
  inicio: string,
  fim: string,
  dias: number,
  motivo: string,
];
const PEDIDOS_PROTOTIPO: Pedido[] = [
  [
    'r1',
    'PX-0003',
    'Férias',
    '2027-01-05',
    '2027-01-16',
    12,
    'Viagem em família',
  ],
  [
    'r2',
    'PX-0009',
    'Atestado médico',
    '2026-12-03',
    '2026-12-05',
    3,
    'Consulta e repouso',
  ],
  [
    'r3',
    'PX-0002',
    'Folga',
    '2026-12-12',
    '2026-12-12',
    1,
    'Compensação de banco de horas',
  ],
  ['r4', 'PX-0001', 'Férias', '2026-12-22', '2027-01-02', 12, 'Fim de ano'],
];
export const PEDIDOS_AUSENCIA = {
  itens: PEDIDOS_PROTOTIPO.map(
    ([id, pid, tipo, inicio, fim, dias, motivo]) => ({
      id: `AUS-${id}`,
      vinculoId: vinculo(pid),
      tipo: TIPO_AUSENCIA[tipo],
      inicio,
      fim,
      dias,
      situacao: 'PEDIDA',
      origem: 'PEDIDO',
      observacao: motivo,
      criadoEm: '2026-12-01T12:00:00.000Z',
      decididoEm: null,
      motivoRecusa: null,
    }),
  ),
};
const APROVADAS: [string, string, string, string][] = [
  ['PX-0004', 'Férias', '2026-11-24', '2026-12-12'],
  ['PX-0015', 'Férias', '2026-12-01', '2026-12-19'],
];
export const CALENDARIO_AUSENCIA = {
  itens: [
    ...APROVADAS.map(([pid, tipo, inicio, fim], i) => ({
      id: `AUS-A${i}`,
      vinculoId: vinculo(pid),
      tipo: TIPO_AUSENCIA[tipo],
      inicio,
      fim,
      situacao: 'REGISTRADA',
    })),
    ...PEDIDOS_PROTOTIPO.map(([id, pid, tipo, inicio, fim]) => ({
      id: `AUS-${id}`,
      vinculoId: vinculo(pid),
      tipo: TIPO_AUSENCIA[tipo],
      inicio,
      fim,
      situacao: 'PEDIDA',
    })),
  ],
};
export const RESUMO_AUSENCIA = {
  pedidos: PEDIDOS_PROTOTIPO.length,
  emFeriasAgora: PESSOAS.filter((p) => p[4] === 'ferias').length,
  comAtestadoAgora: PEDIDOS_PROTOTIPO.filter((p) => p[2] === 'Atestado médico')
    .length,
};
export const SALDOS_AUSENCIA = {
  itens: [...PESSOAS]
    .sort((a, b) => parseInt(b[8]) - parseInt(a[8]))
    .slice(0, 4)
    .map((p) => ({ vinculoId: vinculo(p[0]), saldoDias: parseInt(p[8]) })),
};
