import type { ListaChecklists, PassoChecklistDto } from '../dominio/checklist';

/** Porta dos checklists de admissão do DP (rotas /dp/checklists). */
export abstract class RepositorioChecklists {
  abstract listar(evento?: 'ADMISSAO'): Promise<ListaChecklists>;
  abstract marcarPasso(
    checklistId: string,
    codigo: string,
    feito: boolean,
  ): Promise<PassoChecklistDto>;
}
