import { BadRequestException } from '@nestjs/common';

export type FormatoHolerite = 'json' | 'pdf';

// Sem parametro ou vazio = JSON. Qualquer outro valor fora da lista e 400 (sem eco do valor).
export function escolherFormato(formato: string | undefined): FormatoHolerite {
  if (formato === undefined || formato === '' || formato === 'json')
    return 'json';
  if (formato === 'pdf') return 'pdf';
  throw new BadRequestException('formato invalido');
}
