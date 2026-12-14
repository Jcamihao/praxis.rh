import { inject, Injectable } from '@angular/core';
import type { AsoDto, FiltroAsos, ListaAsos, NovoAso } from '../dominio/aso';
import type { AssinaturaDto, SituacaoAssinatura } from '../dominio/assinatura';
import { RepositorioAsos } from './repositorio-asos';

@Injectable({ providedIn: 'root' })
export class ListarAsosUseCase {
  private readonly repositorio = inject(RepositorioAsos);

  executar(filtro: FiltroAsos): Promise<ListaAsos> {
    return this.repositorio.listar(filtro);
  }
}

@Injectable({ providedIn: 'root' })
export class ObterAsoUseCase {
  private readonly repositorio = inject(RepositorioAsos);

  executar(id: string): Promise<AsoDto> {
    return this.repositorio.obter(id);
  }
}

/** Registrar ASO novo ou correção (com corrigindoId): mesma rota, o servidor decide. */
@Injectable({ providedIn: 'root' })
export class RegistrarAsoUseCase {
  private readonly repositorio = inject(RepositorioAsos);

  executar(novo: NovoAso): Promise<AsoDto> {
    return this.repositorio.registrar(novo);
  }
}

@Injectable({ providedIn: 'root' })
export class AnexarAsoUseCase {
  private readonly repositorio = inject(RepositorioAsos);

  executar(id: string, conteudoBase64: string): Promise<{ arquivoId: string }> {
    return this.repositorio.anexar(id, conteudoBase64);
  }
}

@Injectable({ providedIn: 'root' })
export class BaixarAnexoAsoUseCase {
  private readonly repositorio = inject(RepositorioAsos);

  executar(id: string): Promise<Blob> {
    return this.repositorio.baixarAnexo(id);
  }
}

@Injectable({ providedIn: 'root' })
export class ObterSituacaoAssinaturaAsoUseCase {
  private readonly repositorio = inject(RepositorioAsos);

  executar(id: string): Promise<SituacaoAssinatura> {
    return this.repositorio.situacaoAssinatura(id);
  }
}

@Injectable({ providedIn: 'root' })
export class AssinarAsoUseCase {
  private readonly repositorio = inject(RepositorioAsos);

  executar(id: string, hashConteudo: string): Promise<AssinaturaDto> {
    return this.repositorio.assinar(id, hashConteudo);
  }
}
