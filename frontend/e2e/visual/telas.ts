// Mapa das telas do casco de referência (P no "praxis.rh Protótipo completo.dc.html").
// rotaApp: rota equivalente no app; null quando a rota ainda não existe (ex.: jornada, banco, feriados).
export type Tela = {
  id: string;
  titulo: string;
  arquivo: string;
  tela: string;
  rotaApp: string | null;
  perfil: 'admin' | 'analista';
};

export const TELAS: readonly Tela[] = [
  { id: 'inicio', titulo: 'Início', arquivo: 'praxis.rh Dashboard.dc.html', tela: 'home', rotaApp: '/inicio', perfil: 'admin' },
  { id: 'pessoas', titulo: 'Pessoas', arquivo: 'praxis.rh Dashboard.dc.html', tela: 'people', rotaApp: '/pessoas', perfil: 'admin' },
  { id: 'novaPessoa', titulo: 'Nova pessoa', arquivo: 'praxis.rh Rodada 3.dc.html', tela: 'nova', rotaApp: '/pessoas/nova', perfil: 'admin' },
  { id: 'pessoa', titulo: 'Detalhe da pessoa', arquivo: 'praxis.rh Rodada 3.dc.html', tela: 'pessoa', rotaApp: '/pessoas/:id', perfil: 'admin' },
  { id: 'inicioAdm', titulo: 'Visão geral', arquivo: 'praxis.rh Admissão · Rodada 2.dc.html', tela: 'inicio', rotaApp: '/admissoes/inicio', perfil: 'admin' },
  { id: 'admissoes', titulo: 'Todas as admissões', arquivo: 'praxis.rh Admissão · Painel.dc.html', tela: 'lista', rotaApp: '/admissoes', perfil: 'admin' },
  { id: 'novaAdm', titulo: 'Nova admissão', arquivo: 'praxis.rh Admissão · Painel.dc.html', tela: 'nova', rotaApp: '/admissoes/nova', perfil: 'admin' },
  { id: 'detAdm', titulo: 'Detalhe da admissão', arquivo: 'praxis.rh Admissão · Painel.dc.html', tela: 'detalhe', rotaApp: '/admissoes/:id', perfil: 'admin' },
  { id: 'empresas', titulo: 'Empresas', arquivo: 'praxis.rh Admissão · Painel.dc.html', tela: 'empresas', rotaApp: '/empresas', perfil: 'admin' },
  { id: 'ponto', titulo: 'Ponto', arquivo: 'praxis.rh Dashboard.dc.html', tela: 'ponto', rotaApp: '/ponto', perfil: 'admin' },
  { id: 'mes', titulo: 'Mês da pessoa no ponto', arquivo: 'praxis.rh Rodada 3.dc.html', tela: 'mes', rotaApp: '/ponto/:vinculoId', perfil: 'admin' },
  { id: 'jornada', titulo: 'Jornada', arquivo: 'praxis.rh Rodada 3.dc.html', tela: 'jornada', rotaApp: null, perfil: 'admin' },
  { id: 'banco', titulo: 'Banco de horas', arquivo: 'praxis.rh Rodada 3.dc.html', tela: 'banco', rotaApp: null, perfil: 'admin' },
  { id: 'feriados', titulo: 'Feriados', arquivo: 'praxis.rh Rodada 3.dc.html', tela: 'feriados', rotaApp: null, perfil: 'admin' },
  { id: 'ausencias', titulo: 'Ausências', arquivo: 'praxis.rh Dashboard.dc.html', tela: 'aus', rotaApp: '/ausencias', perfil: 'admin' },
  { id: 'novoPedido', titulo: 'Novo pedido de ausência', arquivo: 'praxis.rh Rodada 3.dc.html', tela: 'ausencia', rotaApp: null, perfil: 'admin' },
  { id: 'comp', titulo: 'Competências', arquivo: 'praxis.rh Folha.dc.html', tela: 'f1', rotaApp: '/folha', perfil: 'admin' },
  { id: 'fluxo', titulo: 'Competência do mês', arquivo: 'praxis.rh Folha.dc.html', tela: 'f2', rotaApp: '/folha', perfil: 'admin' },
  { id: 'linhas', titulo: 'Linhas e holerites', arquivo: 'praxis.rh Folha.dc.html', tela: 'f3', rotaApp: '/folha', perfil: 'admin' },
  { id: 'mestre', titulo: 'Folha da pessoa', arquivo: 'praxis.rh Folha.dc.html', tela: 'f5', rotaApp: '/folha', perfil: 'admin' },
  { id: 'treze', titulo: '13º salário', arquivo: 'praxis.rh Folha.dc.html', tela: 'f7', rotaApp: '/folha', perfil: 'admin' },
  { id: 'resc', titulo: 'Rescisão', arquivo: 'praxis.rh Folha.dc.html', tela: 'f8', rotaApp: '/folha', perfil: 'admin' },
  { id: 'custos', titulo: 'Custos', arquivo: 'praxis.rh Folha.dc.html', tela: 'f9', rotaApp: '/folha', perfil: 'admin' },
  { id: 'conv', titulo: 'Convenções', arquivo: 'praxis.rh Folha.dc.html', tela: 'f6', rotaApp: '/folha', perfil: 'admin' },
  { id: 'lembretes', titulo: 'Lembretes', arquivo: 'praxis.rh Rodada 3.dc.html', tela: 'lembretes', rotaApp: '/lembretes', perfil: 'admin' },
  { id: 'config', titulo: 'Configurações', arquivo: 'praxis.rh Admissão · Rodada 2.dc.html', tela: 'config', rotaApp: '/configuracoes', perfil: 'admin' },
  { id: 'modelo', titulo: 'Empresas e modelos', arquivo: 'praxis.rh Admissão · Painel.dc.html', tela: 'modelo', rotaApp: '/empresas/:id/modelo', perfil: 'admin' },
  { id: 'semAcesso', titulo: 'Sem acesso (403)', arquivo: 'praxis.rh Admissão · Rodada 2.dc.html', tela: 'bloq', rotaApp: '/sem-acesso', perfil: 'analista' },
  { id: 'candidato', titulo: 'Área do candidato', arquivo: 'praxis.rh Admissão · Candidato.dc.html', tela: '', rotaApp: '/admissao', perfil: 'admin' },
  { id: 'login', titulo: 'Sair', arquivo: 'praxis.rh Admissão · Painel.dc.html', tela: 'login', rotaApp: '/login', perfil: 'admin' },
];

export const TELA_INICIO = TELAS.find((t) => t.id === 'inicio') as Tela;
