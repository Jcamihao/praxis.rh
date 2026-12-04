import { Injectable } from '@nestjs/common';
import { LimiteExcedidoException } from '../comum/limite-excedido';
import { LimiteTentativasService } from '../limite-tentativas/limite-tentativas.guard';

// 60 buscas por usuario por minuto. Reaproveita o contador em memoria do login e da exportacao.
export const MAX_BUSCAS_POR_MINUTO = 60;
export const JANELA_BUSCAS_MS = 60 * 1000;

const chaveBuscas = (usuarioId: string) => `bus:${usuarioId}`;

@Injectable()
export class LimiteBusca {
  constructor(private readonly limite: LimiteTentativasService) {}

  // Conta antes de qualquer leitura do banco. A recusa lanca 429 com Retry-After.
  contar(usuarioId: string): void {
    const chave = chaveBuscas(usuarioId);
    const espera = this.limite.restante(chave, MAX_BUSCAS_POR_MINUTO);
    if (espera > 0) throw new LimiteExcedidoException(espera);
    this.limite.registrarFalha([chave], JANELA_BUSCAS_MS);
  }
}
