import { Injectable } from '@nestjs/common';
import type { FatosDeCobranca } from './situacao-acesso.repositorio';

// Guarda os FATOS lidos (nao a decisao) por no maximo 60 s depois da consulta.
// Nunca estende acesso: a decisao e refeita a cada requisicao com o relogio atual.
export const VALIDADE_CACHE_FATOS_MS = 60 * 1000;

type Registro = { fatos: FatosDeCobranca | null; expiraEm: number };

@Injectable()
export class CacheFatosCobranca {
  private readonly registros = new Map<string, Registro>();

  // undefined = sem registro valido (consultar de novo).
  obter(escritorioId: string, agora: Date): FatosDeCobranca | null | undefined {
    const registro = this.registros.get(escritorioId);
    if (registro === undefined) return undefined;
    if (agora.getTime() >= registro.expiraEm) {
      this.registros.delete(escritorioId);
      return undefined;
    }
    return registro.fatos;
  }

  guardar(
    escritorioId: string,
    fatos: FatosDeCobranca | null,
    agora: Date,
  ): void {
    this.registros.set(escritorioId, {
      fatos,
      expiraEm: agora.getTime() + VALIDADE_CACHE_FATOS_MS,
    });
  }

  invalidar(escritorioId: string): void {
    this.registros.delete(escritorioId);
  }
}
