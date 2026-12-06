import { Injectable } from '@angular/core';

/** Salva um blob com o nome pedido (download autenticado decide o nome na tela). */
@Injectable({ providedIn: 'root' })
export class ServicoDownload {
  salvar(blob: Blob, nomeArquivo: string): void {
    const url = URL.createObjectURL(blob);
    const ancora = document.createElement('a');
    ancora.href = url;
    ancora.download = nomeArquivo;
    ancora.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
