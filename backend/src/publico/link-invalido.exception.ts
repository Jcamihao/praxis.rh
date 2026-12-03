import { NotFoundException } from '@nestjs/common';

// Mesma resposta para todo link que nao vale: ausente, malformado, inexistente, vencido, revogado,
// admissao cancelada ou modulo desligado. O corpo nunca diz o motivo.
export class LinkInvalidoException extends NotFoundException {
  constructor() {
    super('link invalido');
  }
}
