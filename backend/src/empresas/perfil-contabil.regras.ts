// Regras puras do perfil contabil da empresa: sem Nest, sem Prisma, sem data. Faixas e FAP em
// dez-milesimos inteiros (0,5000 = 5000): nenhuma conta com float.
export const REGIMES_TRIBUTARIOS = ['SIMPLES', 'OUTRO'] as const;
export type RegimeTributario = (typeof REGIMES_TRIBUTARIOS)[number];

export const GRAU_RISCO_MINIMO = 1;
export const GRAU_RISCO_MAXIMO = 3;

const FAP_MINIMO = 5000;
const FAP_MAXIMO = 20000;
const FAP_FORMATO = /^(\d{1,2})(?:\.(\d{1,4}))?$/;

export type PerfilContabil = {
  regimeTributario: RegimeTributario | null;
  grauRisco: number | null;
  fap: string | null;
  convencaoPadraoId: string | null;
};

// undefined = campo ausente (mantem); null = limpa; valor = grava.
export type AlteracaoPerfil = {
  regimeTributario?: RegimeTributario | null;
  grauRisco?: number | null;
  fap?: string | null;
  convencaoPadraoId?: string | null;
};

export type EntradaPerfil = {
  regimeTributario?: RegimeTributario | null;
  grauRisco?: number | null;
  fap?: number | string | null;
  convencaoPadraoId?: string | null;
};

export function grauRiscoValido(valor: unknown): valor is number {
  return (
    Number.isInteger(valor) &&
    (valor as number) >= GRAU_RISCO_MINIMO &&
    (valor as number) <= GRAU_RISCO_MAXIMO
  );
}

// Aceita numero ou texto numerico com no maximo 4 casas. Devolve o texto canonico (4 casas) ou null.
export function normalizarFap(valor: unknown): string | null {
  const texto = textoDoFap(valor);
  const achado = FAP_FORMATO.exec(texto);
  if (!achado) return null;
  const inteiro = Number(achado[1]);
  const decimal = (achado[2] ?? '').padEnd(4, '0');
  const unidades = inteiro * 10000 + Number(decimal);
  if (unidades < FAP_MINIMO || unidades > FAP_MAXIMO) return null;
  return `${inteiro}.${decimal}`;
}

function textoDoFap(valor: unknown): string {
  if (typeof valor === 'string') return valor.trim();
  if (typeof valor === 'number' && Number.isFinite(valor)) return String(valor);
  return '';
}

export function alteracaoVazia(alteracao: AlteracaoPerfil): boolean {
  return (
    alteracao.regimeTributario === undefined &&
    alteracao.grauRisco === undefined &&
    alteracao.fap === undefined &&
    alteracao.convencaoPadraoId === undefined
  );
}

export function normalizarAlteracao(entrada: EntradaPerfil): AlteracaoPerfil {
  return {
    regimeTributario: entrada.regimeTributario,
    grauRisco: entrada.grauRisco,
    fap: normalizarFapOpcional(entrada.fap),
    convencaoPadraoId: entrada.convencaoPadraoId,
  };
}

function normalizarFapOpcional(valor: number | string | null | undefined) {
  if (valor === undefined || valor === null) return valor;
  const normalizado = normalizarFap(valor);
  if (normalizado === null) throw new Error('fap invalido');
  return normalizado;
}

const escolher = <T>(novo: T | undefined, atual: T): T =>
  novo === undefined ? atual : novo;

export function aplicarAlteracao(
  atual: PerfilContabil,
  alteracao: AlteracaoPerfil,
): PerfilContabil {
  return {
    regimeTributario: escolher(
      alteracao.regimeTributario,
      atual.regimeTributario,
    ),
    grauRisco: escolher(alteracao.grauRisco, atual.grauRisco),
    fap: escolher(alteracao.fap, atual.fap),
    convencaoPadraoId: escolher(
      alteracao.convencaoPadraoId,
      atual.convencaoPadraoId,
    ),
  };
}

// So os campos que mudam: o UPDATE grava apenas esse diff, nunca o perfil inteiro.
export function camposAlterados(
  atual: PerfilContabil,
  proximo: PerfilContabil,
): Partial<PerfilContabil> {
  const diferenca: Partial<PerfilContabil> = {};
  if (atual.regimeTributario !== proximo.regimeTributario)
    diferenca.regimeTributario = proximo.regimeTributario;
  if (atual.grauRisco !== proximo.grauRisco)
    diferenca.grauRisco = proximo.grauRisco;
  if (atual.fap !== proximo.fap) diferenca.fap = proximo.fap;
  if (atual.convencaoPadraoId !== proximo.convencaoPadraoId)
    diferenca.convencaoPadraoId = proximo.convencaoPadraoId;
  return diferenca;
}

export function houveMudanca(
  atual: PerfilContabil,
  proximo: PerfilContabil,
): boolean {
  return Object.keys(camposAlterados(atual, proximo)).length > 0;
}
