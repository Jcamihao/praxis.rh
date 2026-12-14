import { inject, Injectable } from '@angular/core';
import type { AtualizacaoPgr, ListaPgr, NovoPgr, PgrDto } from '../dominio/pgr';
import type { AssinaturaDto, SituacaoAssinatura } from '../dominio/assinatura';
import { RepositorioPgr } from './repositorio-pgr';

@Injectable({ providedIn: 'root' })
export class ListarPgrUseCase {
  private readonly repositorio = inject(RepositorioPgr);

  executar(empresaClienteId?: string): Promise<ListaPgr> {
    return this.repositorio.listar(empresaClienteId);
  }
}

@Injectable({ providedIn: 'root' })
export class RegistrarPgrUseCase {
  private readonly repositorio = inject(RepositorioPgr);

  executar(novo: NovoPgr): Promise<PgrDto> {
    return this.repositorio.registrar(novo);
  }
}

@Injectable({ providedIn: 'root' })
export class AtualizarPgrUseCase {
  private readonly repositorio = inject(RepositorioPgr);

  executar(id: string, alteracao: AtualizacaoPgr): Promise<PgrDto> {
    return this.repositorio.atualizar(id, alteracao);
  }
}

@Injectable({ providedIn: 'root' })
export class ObterSituacaoAssinaturaPgrUseCase {
  private readonly repositorio = inject(RepositorioPgr);

  executar(id: string): Promise<SituacaoAssinatura> {
    return this.repositorio.situacaoAssinatura(id);
  }
}

@Injectable({ providedIn: 'root' })
export class AssinarPgrUseCase {
  private readonly repositorio = inject(RepositorioPgr);

  executar(id: string, hashConteudo: string): Promise<AssinaturaDto> {
    return this.repositorio.assinar(id, hashConteudo);
  }
}
