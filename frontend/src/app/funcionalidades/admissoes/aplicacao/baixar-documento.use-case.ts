import { inject, Injectable } from '@angular/core';
import { nomeArquivoDocumento } from '../dominio/documento';
import type { DocumentoAdmissao } from '../dominio/admissao-detalhe';
import type { ArquivoExportado } from './repositorio-admissoes';
import { RepositorioAdmissoes } from './repositorio-admissoes';

/** Baixa o arquivo pela API (nunca por URL externa) e nomeia pelo tipo do documento. */
@Injectable({ providedIn: 'root' })
export class BaixarDocumentoUseCase {
  private readonly repositorio = inject(RepositorioAdmissoes);

  async executar(
    id: string,
    documento: DocumentoAdmissao,
  ): Promise<ArquivoExportado> {
    const conteudo = await this.repositorio.baixarDocumento(id, documento.id);
    return { conteudo, nomeArquivo: nomeArquivoDocumento(documento) };
  }
}
