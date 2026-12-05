import { inject, Injectable } from '@angular/core';
import type { Lembrete } from '../dominio/lembrete';
import {
  type EdicaoLembrete,
  type NovoLembrete,
  RepositorioLembretes,
} from './repositorio-lembretes';

/** Abertos e concluídos em paralelo; a tela agrupa. */
@Injectable({ providedIn: 'root' })
export class CarregarLembretesUseCase {
  private readonly repositorio = inject(RepositorioLembretes);

  async executar(): Promise<{ abertos: Lembrete[]; concluidos: Lembrete[] }> {
    const [abertos, concluidos] = await Promise.all([
      this.repositorio.listar('ABERTOS'),
      this.repositorio.listar('CONCLUIDOS'),
    ]);
    return { abertos, concluidos };
  }
}

@Injectable({ providedIn: 'root' })
export class CriarLembreteUseCase {
  private readonly repositorio = inject(RepositorioLembretes);

  executar(novo: NovoLembrete): Promise<Lembrete> {
    return this.repositorio.criar({
      titulo: novo.titulo.trim(),
      venceEm: novo.venceEm,
    });
  }
}

@Injectable({ providedIn: 'root' })
export class EditarLembreteUseCase {
  private readonly repositorio = inject(RepositorioLembretes);

  executar(id: string, dados: EdicaoLembrete): Promise<Lembrete> {
    return this.repositorio.editar(id, {
      ...(dados.titulo !== undefined && { titulo: dados.titulo.trim() }),
      ...(dados.venceEm !== undefined && { venceEm: dados.venceEm }),
    });
  }
}

@Injectable({ providedIn: 'root' })
export class ConcluirLembreteUseCase {
  private readonly repositorio = inject(RepositorioLembretes);

  executar(id: string): Promise<Lembrete> {
    return this.repositorio.concluir(id);
  }
}

@Injectable({ providedIn: 'root' })
export class ReabrirLembreteUseCase {
  private readonly repositorio = inject(RepositorioLembretes);

  executar(id: string): Promise<Lembrete> {
    return this.repositorio.reabrir(id);
  }
}

@Injectable({ providedIn: 'root' })
export class ApagarLembreteUseCase {
  private readonly repositorio = inject(RepositorioLembretes);

  executar(id: string): Promise<void> {
    return this.repositorio.apagar(id);
  }
}
