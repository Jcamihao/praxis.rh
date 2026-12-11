// Dados do protótipo da Folha ("praxis.rh Folha.dc.html") no formato das respostas reais do backend (CONTRATO-FOLHA).
// Dinheiro em centavos. Competência de novembro de 2026 calculada, como o protótipo abre (et = 2).
import type {
  Competencia,
  LinhaFolha,
  TratamentoVerba,
  VerbaFolha,
} from '../../../src/app/funcionalidades/folha/dominio/folha';
import type {
  PainelPessoas,
  PessoaPainel,
} from '../../../src/app/funcionalidades/pessoas/dominio/painel';

export const EMPRESA = {
  id: 'EMP-TRIGO',
  nome: 'Padaria Trigo Bom Ltda.',
  cnpj: '12345678000190',
  criadoEm: '2024-01-10T12:00:00.000Z',
};
export const COMPETENCIA_ID = 'COMP-2026-11';

const REMUNERATORIA: TratamentoVerba = {
  tributavelInss: true,
  tributavelIrrf: true,
  baseFgts: true,
  indenizavel: false,
  compensavel: false,
};
const SEM_INCIDENCIA: TratamentoVerba = {
  tributavelInss: false,
  tributavelIrrf: false,
  baseFgts: false,
  indenizavel: false,
  compensavel: false,
};

const provento = (codigo: string, valor: number): VerbaFolha => ({
  codigo,
  evento: 'PROVENTO',
  valor,
  base: null,
  tratamento: REMUNERATORIA,
});
const deducao = (codigo: string, valor: number): VerbaFolha => ({
  codigo,
  evento: 'DEDUCAO',
  valor,
  base: null,
  tratamento: SEM_INCIDENCIA,
});

const competencia = (
  mes: number,
  estado: Competencia['estado'],
): Competencia => ({
  id: mes === 11 ? COMPETENCIA_ID : `COMP-2026-${String(mes).padStart(2, '0')}`,
  empresaClienteId: EMPRESA.id,
  ano: 2026,
  mes,
  estado,
  consolidadaEm: '2026-12-01T12:02:00.000Z',
  fechadaEm: estado === 'FECHADA' ? '2026-12-02T12:00:00.000Z' : null,
  motivoReabertura: null,
});

/** Jan a out fechadas, novembro calculada, dezembro sem competência (como o protótipo em 2026). */
export const COMPETENCIAS_2026: Competencia[] = Array.from(
  { length: 11 },
  (_, i) => competencia(i + 1, i < 10 ? 'FECHADA' : 'CALCULADA'),
);
export const COMPETENCIAS_2025: Competencia[] = Array.from(
  { length: 12 },
  (_, i) => ({
    ...competencia(i + 1, 'FECHADA'),
    ano: 2025,
    id: `COMP-2025-${i + 1}`,
  }),
);

type Pessoa = [
  vinculoId: string,
  nome: string,
  cargo: string,
  liquido: number,
  baseInss: number,
  baseIrrf: number,
  baseFgts: number,
  avisos: string[],
  verbas: VerbaFolha[],
];

const PESSOAS: Pessoa[] = [
  [
    'VIN-LF',
    'Lucas Ferreira',
    'Auxiliar de padeiro',
    198740,
    229659,
    211640,
    229659,
    [],
    [
      provento('SALARIO_BASE', 215000),
      provento('HE50', 8795),
      provento('DSR_HE', 3519),
      provento('ADICIONAL_NOTURNO', 2345),
      deducao('INSS', 18019),
      deducao('VT', 12900),
    ],
  ],
  [
    'VIN-CD',
    'Camila Duarte',
    'Atendente',
    221485,
    254000,
    236725,
    254000,
    ['Férias no mês: confira o abono.'],
    [
      provento('SALARIO_BASE', 254000),
      deducao('INSS', 17275),
      deducao('VT', 15240),
    ],
  ],
  [
    'VIN-RM',
    'Rafael Moura',
    'Gerente de loja',
    481233,
    590000,
    524900,
    590000,
    [],
    [
      provento('SALARIO_BASE', 590000),
      deducao('INSS', 65100),
      deducao('IRRF', 43667),
    ],
  ],
  [
    'VIN-JL',
    'Joana Lima',
    'Confeiteira',
    -13250,
    101200,
    93510,
    101200,
    [
      'Líquido negativo: o adiantamento passou do valor do mês.',
      'Afastamento de 03/11 a 05/11 reduziu a base.',
    ],
    [
      provento('SALARIO_BASE', 101200),
      deducao('INSS', 7690),
      deducao('VT', 6072),
      deducao('PENSAO', 14688),
      deducao('ADIANTAMENTO', 86000),
    ],
  ],
  [
    'VIN-PA',
    'Pedro Alves',
    'Entregador',
    170210,
    198000,
    182090,
    198000,
    ['2 dias com marcação incompleta no Ponto.'],
    [
      provento('SALARIO_BASE', 198000),
      deducao('INSS', 15910),
      deducao('VT', 11880),
    ],
  ],
];

export const LINHAS_NOVEMBRO = {
  competenciaId: COMPETENCIA_ID,
  estado: 'CALCULADA' as const,
  linhas: PESSOAS.map(
    (
      [vinculoId, , , liquido, baseInss, baseIrrf, baseFgts, avisos, verbas],
      i,
    ): LinhaFolha => ({
      id: `LIN-${i + 1}`,
      vinculoId,
      empresaClienteId: EMPRESA.id,
      liquido,
      baseInss,
      baseIrrf,
      baseFgts,
      avisos,
      calculadaEm: '2026-12-02T13:14:00.000Z',
      verbas,
    }),
  ),
};

const pessoaPainel = (
  [vinculoId, nome, cargo]: Pessoa,
  i: number,
): PessoaPainel => ({
  pessoaId: `PES-${i + 1}`,
  vinculoId,
  nome,
  cargo,
  situacaoDia: 'PRESENTE',
  entrada: '08:00',
  atrasoMin: 0,
  dataAdmissao: '2024-02-14',
  gestor: { vinculoId: 'VIN-0', nome: 'Marina Santos' },
  saldoFeriasDias: 10,
  bancoHorasMin: 0,
});

export const PAINEL_FOLHA: PainelPessoas = {
  contadores: {
    todos: PESSOAS.length,
    naEmpresa: PESSOAS.length,
    atrasados: 0,
    ausentes: 0,
    emFerias: 0,
  },
  areas: [
    {
      area: 'Operação',
      total: PESSOAS.length,
      naEmpresa: PESSOAS.length,
      itens: PESSOAS.map(pessoaPainel),
    },
  ],
};
