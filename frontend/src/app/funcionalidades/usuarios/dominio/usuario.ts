import type { Papel } from '../../auth/dominio/perfil';

export type { Papel };

export type EstadoUsuario = 'ATIVO' | 'PENDENTE' | 'DESATIVADO';

export const MODULOS = [
  'PESSOAS',
  'ADMISSAO',
  'FERIAS',
  'PONTO',
  'FOLHA',
  'DP',
] as const;
export type Modulo = (typeof MODULOS)[number];

export type Usuario = {
  id: string;
  nome: string;
  email: string;
  papel: Papel;
  estado: EstadoUsuario;
  criadoEm: string;
  conviteExpiraEm: string | null;
  /** null ou vazio = todos os módulos contratados. ADMIN nunca é restrito. */
  modulos: Modulo[] | null;
};

export type DadosNovoUsuario = {
  nome: string;
  email: string;
  papel: Papel;
  modulos?: Modulo[];
};

export type DadosEdicaoUsuario = { papel: Papel; modulos: Modulo[] };

/** Usuário ativo do escritório para o seletor de responsável (só id e nome). */
export type ResponsavelUsuario = { id: string; nome: string };

/** Só o que muda vai no PATCH. ativo:false é a única forma de desativar. */
export type AlteracaoUsuario = {
  papel?: Papel;
  ativo?: false;
  modulos?: Modulo[];
};

const ROTULOS_MODULO: Record<Modulo, string> = {
  PESSOAS: 'Pessoas',
  ADMISSAO: 'Admissões',
  FERIAS: 'Ausências',
  PONTO: 'Ponto',
  FOLHA: 'Folha',
  DP: 'DP',
};

const ROTULOS_ESTADO: Record<EstadoUsuario, string> = {
  ATIVO: 'Ativo',
  PENDENTE: 'Convite pendente',
  DESATIVADO: 'Desativado',
};

export const TAMANHO_NOME_MAX = 120;
export const TAMANHO_EMAIL_MAX = 254;

const REGEX_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type ErrosNovoUsuario = { nome?: string; email?: string };

export function rotuloModulo(modulo: Modulo): string {
  return ROTULOS_MODULO[modulo];
}

export function rotuloEstado(estado: EstadoUsuario): string {
  return ROTULOS_ESTADO[estado];
}

export function rotuloPapel(papel: Papel): string {
  return papel === 'ADMIN' ? 'Administrador' : 'Analista';
}

export function rotuloModulos(modulos: Modulo[] | null): string {
  if (!modulos?.length) return 'Todos';
  return modulos.map(rotuloModulo).join(', ');
}

/** Módulos do escritório que o usuário pode receber, na ordem do catálogo. */
export function modulosContratados(contratados: string[]): Modulo[] {
  return MODULOS.filter((modulo) => contratados.includes(modulo));
}

export function podeDesativar(usuario: Usuario, idLogado: string): boolean {
  return usuario.estado !== 'DESATIVADO' && usuario.id !== idLogado;
}

/** Só desativado volta: o servidor responde 409 para qualquer outro estado. */
export function podeReativar(usuario: Usuario): boolean {
  return usuario.estado === 'DESATIVADO';
}

export function podeReenviarConvite(usuario: Usuario): boolean {
  return usuario.estado === 'PENDENTE';
}

/** Ninguém muda os próprios módulos: o servidor recusa com 403. */
export function podeEditarModulos(usuario: Usuario, idLogado: string): boolean {
  return usuario.id !== idLogado;
}

/** Nenhum módulo marcado = sem restrição (o campo some do envio). ADMIN nunca leva módulos. */
export function modulosParaCriar(
  papel: Papel,
  marcados: Modulo[],
): Modulo[] | undefined {
  return papel === 'ANALISTA' && marcados.length > 0 ? marcados : undefined;
}

/**
 * Monta só o que mudou. Módulos entram quando o campo foi editado e o papel é ANALISTA;
 * promover a ADMIN apaga as restrições no servidor, então não precisa enviá-las.
 */
export function montarAlteracao(
  atual: Usuario,
  edicao: DadosEdicaoUsuario,
  editaModulos: boolean,
): AlteracaoUsuario {
  const alteracao: AlteracaoUsuario = {};
  if (edicao.papel !== atual.papel) alteracao.papel = edicao.papel;
  const modulosMudaram = !mesmosModulos(atual.modulos, edicao.modulos);
  if (editaModulos && edicao.papel === 'ANALISTA' && modulosMudaram) {
    alteracao.modulos = edicao.modulos;
  }
  return alteracao;
}

function mesmosModulos(atuais: Modulo[] | null, novos: Modulo[]): boolean {
  const ordenar = (lista: Modulo[]) => [...lista].sort().join(',');
  return ordenar(atuais ?? []) === ordenar(novos);
}

export function validarNovoUsuario(
  nome: string,
  email: string,
): ErrosNovoUsuario {
  const erros: ErrosNovoUsuario = {};
  const nomeLimpo = nome.trim();
  const emailLimpo = email.trim();
  if (!nomeLimpo) erros.nome = 'Informe o nome.';
  else if (nomeLimpo.length > TAMANHO_NOME_MAX) {
    erros.nome = `Use até ${TAMANHO_NOME_MAX} caracteres.`;
  }
  if (!emailLimpo) erros.email = 'Informe o e-mail.';
  else if (
    emailLimpo.length > TAMANHO_EMAIL_MAX ||
    !REGEX_EMAIL.test(emailLimpo)
  ) {
    erros.email = 'E-mail inválido.';
  }
  return erros;
}

export function temErro(erros: ErrosNovoUsuario): boolean {
  return Object.keys(erros).length > 0;
}
