export const PAPEIS_DP = ['ADMIN', 'ANALISTA'] as const;
export type PapelDp = (typeof PAPEIS_DP)[number];

export type PassoChecklistDto = {
  codigo: string;
  titulo: string;
  alvoEm: string;
  papel: PapelDp;
  feitoEm: string | null;
  feitoPorId: string | null;
  vencido: boolean;
};

export type ChecklistDto = {
  id: string;
  evento: string;
  eventoId: string;
  empresaClienteId: string;
  passos: PassoChecklistDto[];
};

export type ListaChecklists = {
  itens: ChecklistDto[];
  ilegiveis: number;
};

export type StatusPasso = 'feito' | 'atrasado' | 'pendente';

export const ROTULOS_PAPEL: Record<PapelDp, string> = {
  ADMIN: 'Administrador',
  ANALISTA: 'Analista',
};

export const ROTULOS_PASSO: Record<string, string> = {
  ASO_ADMISSIONAL: 'ASO admissional',
  CONTRATO_ASSINADO: 'Contrato assinado',
  CADASTRO_CBO_SINDICATO: 'Cadastro CBO/sindicato',
  BENEFICIOS: 'Benefícios',
  COMUNICACAO_GESTOR: 'Comunicação ao gestor',
};

export const ROTULOS_STATUS_PASSO: Record<StatusPasso, string> = {
  feito: 'Feito',
  atrasado: 'Atrasado',
  pendente: 'Pendente',
};

/** Nome do passo pelo código do template; código desconhecido segue o título do servidor. */
export function rotuloDoPasso(
  passo: Pick<PassoChecklistDto, 'codigo' | 'titulo'>,
): string {
  return ROTULOS_PASSO[passo.codigo] ?? passo.titulo;
}

/** Feito se tem data de conclusão; atrasado se o alvo já passou sem conclusão; senão pendente. */
export function statusDoPasso(
  passo: Pick<PassoChecklistDto, 'alvoEm' | 'feitoEm'>,
  hoje: string,
): StatusPasso {
  if (passo.feitoEm !== null) return 'feito';
  return passo.alvoEm < hoje ? 'atrasado' : 'pendente';
}

export function progressoDoChecklist(
  passos: Pick<PassoChecklistDto, 'feitoEm'>[],
): string {
  const feitos = passos.filter((passo) => passo.feitoEm !== null).length;
  return `${feitos} de ${passos.length} passos`;
}

export function contarPassosAtrasados(
  passos: Pick<PassoChecklistDto, 'alvoEm' | 'feitoEm'>[],
  hoje: string,
): number {
  return passos.filter((passo) => statusDoPasso(passo, hoje) === 'atrasado')
    .length;
}

export const SO_ADMINISTRADORES_MARCAM =
  'Só administradores marcam este passo.';

/** Texto de por que o passo não pode ser marcado por este usuário; null quando pode. */
export function motivoDoPasso(papel: PapelDp, ehAdmin: boolean): string | null {
  return podeMarcarPasso(papel, ehAdmin) ? null : SO_ADMINISTRADORES_MARCAM;
}

/** Passo de administrador só o administrador marca; o servidor é a barreira real, a tela só explica. */
export function podeMarcarPasso(papel: PapelDp, ehAdmin: boolean): boolean {
  return papel !== 'ADMIN' || ehAdmin;
}

/** Entra o recibo do servidor no passo certo, sem recarregar a lista. */
export function substituirPasso(
  checklists: ChecklistDto[],
  checklistId: string,
  recibo: PassoChecklistDto,
): ChecklistDto[] {
  return checklists.map((checklist) =>
    checklist.id === checklistId
      ? {
          ...checklist,
          passos: checklist.passos.map((passo) =>
            passo.codigo === recibo.codigo ? recibo : passo,
          ),
        }
      : checklist,
  );
}

export function checklistDaAdmissao(
  checklists: ChecklistDto[],
  admissaoId: string,
): ChecklistDto | undefined {
  return checklists.find(
    (checklist) =>
      checklist.evento === 'ADMISSAO' && checklist.eventoId === admissaoId,
  );
}

export function percentualConcluido(
  passos: Pick<PassoChecklistDto, 'feitoEm'>[],
): number {
  if (passos.length === 0) return 0;
  const feitos = passos.filter((passo) => passo.feitoEm !== null).length;
  return Math.round((feitos / passos.length) * 100);
}

/** Chave do passo (checklist:código), para saber qual passo está gravando. */
export function chaveDoPasso(checklistId: string, codigo: string): string {
  return checklistId + ':' + codigo;
}
