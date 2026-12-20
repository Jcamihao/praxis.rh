import { computed, Injectable, signal } from '@angular/core';
import { acessoDo } from '../dominio/assinatura';
import type { Perfil } from '../dominio/perfil';

@Injectable({ providedIn: 'root' })
export class SessaoStore {
  private readonly perfilAtual = signal<Perfil | null>(null);

  readonly perfil = this.perfilAtual.asReadonly();
  readonly autenticado = computed(() => this.perfilAtual() !== null);
  readonly ehAdmin = computed(() => this.perfilAtual()?.papel === 'ADMIN');
  readonly acesso = computed(() => acessoDo(this.perfilAtual()));

  temModulo(nome: string): boolean {
    return this.perfilAtual()?.modulos.includes(nome) ?? false;
  }

  definir(perfil: Perfil): void {
    this.perfilAtual.set(perfil);
  }

  limpar(): void {
    this.perfilAtual.set(null);
  }
}
