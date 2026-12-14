import type { AtualizacaoPgr, ListaPgr, NovoPgr, PgrDto } from '../dominio/pgr';
import type { AssinaturaDto, SituacaoAssinatura } from '../dominio/assinatura';

/** Porta do PGR do DP (rotas /dp/pgr). Só administradores; o servidor é a barreira. */
export abstract class RepositorioPgr {
  abstract listar(empresaClienteId?: string): Promise<ListaPgr>;
  abstract registrar(novo: NovoPgr): Promise<PgrDto>;
  abstract atualizar(id: string, alteracao: AtualizacaoPgr): Promise<PgrDto>;
  abstract situacaoAssinatura(id: string): Promise<SituacaoAssinatura>;
  abstract assinar(id: string, hashConteudo: string): Promise<AssinaturaDto>;
}
