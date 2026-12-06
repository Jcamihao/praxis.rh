import { Injectable } from '@nestjs/common';
import { LimiteExcedidoException } from '../comum/limite-excedido';
import { LimiteTentativasService } from '../limite-tentativas/limite-tentativas.guard';

// 30 exportacoes por usuario por hora (baixar de novo tambem conta). Reaproveita o contador do login.
const MAX_EXPORTACOES_POR_HORA = 30;
const JANELA_EXPORTACOES_MS = 60 * 60 * 1000;

const chaveExportacoes = (usuarioId: string) => `exp:${usuarioId}`;

@Injectable()
export class LimiteExportacao {
  constructor(private readonly limite: LimiteTentativasService) {}

  // Conta antes de qualquer leitura do banco. A recusa lanca 429 com Retry-After.
  contar(usuarioId: string): void {
    const chave = chaveExportacoes(usuarioId);
    const espera = this.limite.restante(chave, MAX_EXPORTACOES_POR_HORA);
    if (espera > 0) throw new LimiteExcedidoException(espera);
    this.limite.registrarFalha([chave], JANELA_EXPORTACOES_MS);
  }
}
