import type { AsoDto, FiltroAsos, ListaAsos, NovoAso } from '../dominio/aso';
import type { AssinaturaDto, SituacaoAssinatura } from '../dominio/assinatura';

/** Porta dos ASOs do DP (rotas /dp/asos). */
export abstract class RepositorioAsos {
  abstract listar(filtro: FiltroAsos): Promise<ListaAsos>;
  abstract obter(id: string): Promise<AsoDto>;
  abstract registrar(novo: NovoAso): Promise<AsoDto>;
  abstract anexar(
    id: string,
    conteudoBase64: string,
  ): Promise<{ arquivoId: string }>;
  abstract baixarAnexo(id: string): Promise<Blob>;
  abstract situacaoAssinatura(id: string): Promise<SituacaoAssinatura>;
  abstract assinar(id: string, hashConteudo: string): Promise<AssinaturaDto>;
}
