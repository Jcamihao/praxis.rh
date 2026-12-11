// Dados da tela Configurações espelhando a referência "praxis.rh Admissão · Rodada 2" (tela=config).
// O nome do escritório usa a grafia do hero da referência ("Contabil Base", com espaço).
export const PERFIL_CONTABIL_BASE = {
  id: 'ref-admin',
  nome: 'Marina Santos',
  email: 'marina@contabilbase.com.br',
  papel: 'ADMIN',
  escritorio: { id: 'ref', nome: 'Contabil Base' },
  modulos: ['PESSOAS', 'ADMISSAO', 'PONTO', 'FERIAS', 'FOLHA'],
};

// Estado inicial da referência: cfgOn=true, canal=email, dias=[7,3,1], rep=2, hora=09:00.
export const CONFIGURACAO_LEMBRETES = {
  ativo: true,
  canal: 'EMAIL',
  dias: [7, 3, 1],
  repetirACadaDias: 2,
  hora: '09:00',
};

// Aba Histórico: as 8 linhas de REM_GERAL da referência, com enviadoEm formatável.
const linha = (
  id: number,
  enviadoEm: string,
  pessoaNome: string,
  descricao: string,
  resultado: string,
  motivo: string | null,
) => ({
  id: `ref-${id}`,
  admissaoId: `adm-${id}`,
  pessoaNome,
  empresaNome: '—',
  descricao,
  canal: 'EMAIL',
  resultado,
  motivo,
  enviadoEm,
});
export const LEMBRETES_ENVIADOS = {
  itens: [
    linha(
      1,
      '2026-12-03T09:00:00-03:00',
      'Lucas Ferreira',
      '3 documentos',
      'ENVIADO',
      '',
    ),
    linha(
      2,
      '2026-12-03T09:00:00-03:00',
      'Thiago Nascimento',
      'Dados pessoais e 5 documentos',
      'ENTREGUE',
      '',
    ),
    linha(
      3,
      '2026-12-03T09:00:00-03:00',
      'Juliana Prado',
      '7 documentos',
      'FALHOU',
      'Endereço não existe.',
    ),
    linha(
      4,
      '2026-12-02T09:00:00-03:00',
      'Carolina Mendes',
      '1 documento',
      'PULADO',
      'Candidata já concluiu.',
    ),
    linha(
      5,
      '2026-12-02T09:00:00-03:00',
      'Lucas Ferreira',
      '3 documentos',
      'FALHOU',
      'Caixa de entrada cheia.',
    ),
    linha(
      6,
      '2026-12-01T09:00:00-03:00',
      'André Pacheco',
      '6 documentos',
      'PULADO',
      'Admissão fechada.',
    ),
    linha(
      7,
      '2026-11-30T09:00:00-03:00',
      'Lucas Ferreira',
      'Dados pessoais e 5 documentos',
      'ENTREGUE',
      '',
    ),
    linha(
      8,
      '2026-11-29T09:00:00-03:00',
      'Rodrigo Siqueira',
      'RG ou CNH (enviar de novo)',
      'ENTREGUE',
      '',
    ),
  ],
  total: 8,
};
