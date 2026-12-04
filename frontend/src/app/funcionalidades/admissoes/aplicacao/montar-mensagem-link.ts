import { Injectable } from '@angular/core';

/**
 * Mensagem copiável do link do candidato (plano, Task 5; CONTRATO-R1 §5.8:
 * o endereço é <origem>/app/admissao/<token>, sob /app/ como o SPA). O app só copia; nunca envia.
 * Nada além do link e da validade entra no texto — nunca nome ou CPF.
 */
@Injectable({ providedIn: 'root' })
export class MontarMensagemLink {
  montar(origem: string, token: string, linkExpiraEm: string): string {
    const link = `${origem.replace(/\/$/, '')}/app/admissao/${token}`;
    const validade = new Intl.DateTimeFormat('pt-BR', {
      dateStyle: 'short',
      timeStyle: 'short',
      timeZone: 'America/Sao_Paulo',
    }).format(new Date(linkExpiraEm));
    return [
      'Link para preencher a admissão:',
      link,
      `O link vale até ${validade} (horário de Brasília).`,
      'Depois de fechar esta tela, o link não aparece mais aqui.',
    ].join('\n');
  }
}
