import type { Lembrete } from '../../../src/app/funcionalidades/lembretes/dominio/lembrete';

// Dados de "praxis.rh Rodada 3.dc.html" (tela "1 · Lembretes"), hoje = 03/12/2026.
// O DTO traz `atrasado` e `diasAteVencer` prontos do backend: aqui eles são fixados na data da referência.
type Linha = [
  id: string,
  titulo: string,
  venceEm: string,
  atrasado: boolean,
  diasAteVencer: number,
  criadoEm: string,
  concluidoEm: string | null,
];

const linha = ([
  id,
  titulo,
  venceEm,
  atrasado,
  diasAteVencer,
  criadoEm,
  concluidoEm,
]: Linha): Lembrete => ({
  id,
  titulo,
  venceEm,
  admissaoId: null,
  situacao: concluidoEm ? 'CONCLUIDO' : 'ABERTO',
  atrasado,
  diasAteVencer,
  criadoEm,
  concluidoEm,
});

// Quem criou e a pessoa da admissão: o backend ainda não devolve; o protótipo mostra nas linhas.
const AUTORIA: Record<string, { admissaoPessoaNome?: string; criadoPorNome: string }> = {
  l1: { admissaoPessoaNome: 'Rodrigo Siqueira', criadoPorNome: 'Você' },
  l2: { admissaoPessoaNome: 'Juliana Prado', criadoPorNome: 'Rafael Costa' },
  l3: { admissaoPessoaNome: 'Lucas Ferreira', criadoPorNome: 'Você' },
  l4: { criadoPorNome: 'Rafael Costa' },
  l5: { admissaoPessoaNome: 'Beatriz Lopes', criadoPorNome: 'Você' },
  l6: { criadoPorNome: 'Você' },
  l7: { admissaoPessoaNome: 'Thiago Nascimento', criadoPorNome: 'Rafael Costa' },
};

// Ordem da API: venceEm asc e criadoEm asc.
export const LEMBRETES_ABERTOS: Lembrete[] = (
  [
    [
      'l1',
      'Cobrar o RG legível do Rodrigo Siqueira',
      '2026-12-01',
      true,
      -2,
      '2026-11-28T12:00:00.000Z',
      null,
    ],
    [
      'l2',
      'Conferir o comprovante de residência da Juliana Prado',
      '2026-12-02',
      true,
      -1,
      '2026-11-29T12:00:00.000Z',
      null,
    ],
    [
      'l3',
      'Ligar para a Padaria Trigo Bom sobre o início do Lucas',
      '2026-12-03',
      false,
      0,
      '2026-12-01T12:00:00.000Z',
      null,
    ],
    [
      'l4',
      'Revisar o modelo de documentos da Clínica Vida Plena',
      '2026-12-03',
      false,
      0,
      '2026-12-02T09:00:00.000Z',
      null,
    ],
    [
      'l5',
      'Exportar o CSV da Beatriz Lopes',
      '2026-12-08',
      false,
      5,
      '2026-12-02T10:00:00.000Z',
      null,
    ],
    [
      'l6',
      'Fechar o banco de horas de novembro',
      '2026-12-10',
      false,
      7,
      '2026-12-02T11:00:00.000Z',
      null,
    ],
    [
      'l7',
      'Gerar link novo para o Thiago Nascimento',
      '2026-12-15',
      false,
      12,
      '2026-12-02T12:00:00.000Z',
      null,
    ],
  ] satisfies Linha[]
)
  .map(linha)
  .map((l) => ({
    ...l,
    ...AUTORIA[l.id],
    admissaoId: AUTORIA[l.id]?.admissaoPessoaNome ? 'a-' + l.id : null,
  }));

// Ordem da API para concluídos: concluidoEm desc.
export const LEMBRETES_CONCLUIDOS: Lembrete[] = (
  [
    [
      'l10',
      'Conferir a carteira de trabalho do Gustavo Ramos',
      '2026-12-01',
      false,
      -2,
      '2026-11-25T12:00:00.000Z',
      '2026-12-02T15:00:00.000Z',
    ],
    [
      'l9',
      'Atualizar o CNPJ da Ótica Visão Clara',
      '2026-11-30',
      false,
      -3,
      '2026-11-24T12:00:00.000Z',
      '2026-12-01T15:00:00.000Z',
    ],
    [
      'l8',
      'Pedir a certidão de casamento da Carolina Mendes',
      '2026-11-27',
      false,
      -6,
      '2026-11-20T12:00:00.000Z',
      '2026-11-30T15:00:00.000Z',
    ],
  ] satisfies Linha[]
).map(linha);
