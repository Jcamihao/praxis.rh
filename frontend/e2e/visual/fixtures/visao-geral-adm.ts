import type { InicioAdmissoes } from '../../../src/app/funcionalidades/admissoes/apresentacao/tela-inicio-admissoes/tela-inicio-admissoes';

// Dados do protótipo "Admissão · Rodada 2" (?tela=inicio), vertidos para o
// contrato de GET /admissoes/inicio. Os totais saem dos 12 candidatos do
// protótipo; a fila são as 8 mais urgentes ainda abertas, por proximidade.
export const INICIO_ADMISSOES: InicioAdmissoes = {
  total: 9,
  exportadasSemana: 2,
  indicadores: {
    abertas: 9,
    comecamEm7Dias: 3,
    comDocumentoParaConferir: 3,
    atrasadas: 2,
  },
  fila: [
    {
      id: '1',
      pessoaNome: 'Juliana Prado',
      empresaNome: 'Clínica Vida Plena',
      cargo: 'Recepcionista',
      diasAteInicio: -2,
      pendentes: 7,
      paraConferir: 0,
    },
    {
      id: '2',
      pessoaNome: 'Rodrigo Siqueira',
      empresaNome: 'Construtora Base Forte',
      cargo: 'Mestre de obras',
      diasAteInicio: -1,
      pendentes: 1,
      paraConferir: 0,
    },
    {
      id: '3',
      pessoaNome: 'Lucas Ferreira',
      empresaNome: 'Padaria Trigo Bom Ltda.',
      cargo: 'Auxiliar de padeiro',
      diasAteInicio: 4,
      pendentes: 0,
      paraConferir: 3,
    },
    {
      id: '4',
      pessoaNome: 'Carolina Mendes',
      empresaNome: 'Clínica Vida Plena',
      cargo: 'Técnica de enfermagem',
      diasAteInicio: 5,
      pendentes: 0,
      paraConferir: 1,
    },
    {
      id: '5',
      pessoaNome: 'Thiago Nascimento',
      empresaNome: 'Mercado Bom Preço',
      cargo: 'Operador de caixa',
      diasAteInicio: 7,
      pendentes: 6,
      paraConferir: 0,
    },
    {
      id: '7',
      pessoaNome: 'Beatriz Lopes',
      empresaNome: 'Ótica Visão Clara',
      cargo: 'Vendedora',
      diasAteInicio: 12,
      pendentes: 0,
      paraConferir: 0,
    },
    {
      id: '6',
      pessoaNome: 'Sofia Almeida',
      empresaNome: 'Mercado Bom Preço',
      cargo: 'Fiscal de caixa',
      diasAteInicio: 13,
      pendentes: 0,
      paraConferir: 2,
    },
    {
      id: '9',
      pessoaNome: 'Letícia Barbosa',
      empresaNome: 'Construtora Base Forte',
      cargo: 'Assistente administrativa',
      diasAteInicio: 32,
      pendentes: 5,
      paraConferir: 0,
    },
  ],
  // Contagem por etapa sobre todas as 12 admissões do protótipo.
  estados: [
    { status: 'AGUARDANDO_CANDIDATO', total: 3 },
    { status: 'EM_CONFERENCIA', total: 5 },
    { status: 'COMPLETA', total: 1 },
    { status: 'EXPORTADA', total: 2 },
  ],
  // Só empresas com admissão aberta, atrasadas primeiro (a ordem do protótipo).
  empresas: [
    { id: 'e1', nome: 'Clínica Vida Plena', abertas: 2, atrasadas: 1 },
    { id: 'e2', nome: 'Construtora Base Forte', abertas: 2, atrasadas: 1 },
    { id: 'e3', nome: 'Mercado Bom Preço', abertas: 2, atrasadas: 0 },
    { id: 'e4', nome: 'Padaria Trigo Bom Ltda.', abertas: 1, atrasadas: 0 },
    { id: 'e5', nome: 'Ótica Visão Clara', abertas: 1, atrasadas: 0 },
    { id: 'e6', nome: 'Studio Pilates Equilíbrio', abertas: 1, atrasadas: 0 },
  ],
};
