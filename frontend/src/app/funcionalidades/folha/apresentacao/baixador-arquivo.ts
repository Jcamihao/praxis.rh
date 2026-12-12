import { Injectable } from '@angular/core';

/** Entrega um arquivo ao navegador como download. Separado para o serviço não tocar o DOM. */
@Injectable({ providedIn: 'root' })
export class BaixadorArquivo {
  baixar(conteudo: string, nome: string, tipo: string): void {
    const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
    const link = document.createElement('a');
    link.href = url;
    link.download = nome;
    link.click();
    URL.revokeObjectURL(url);
  }
}
