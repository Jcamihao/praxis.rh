import { Injectable } from '@angular/core';

/** Token do link guardado só em memória: nunca em storage, URL ou log. */
@Injectable({ providedIn: 'root' })
export class TokenDoLink {
  private token: string | null = null;

  definir(token: string): void {
    this.token = token;
  }

  obter(): string | null {
    return this.token;
  }

  limpar(): void {
    this.token = null;
  }
}
