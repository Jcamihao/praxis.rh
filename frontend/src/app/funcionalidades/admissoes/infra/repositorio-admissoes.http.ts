import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { Pagina } from '../../../compartilhado/pagina';
import type {
  AdmissaoCriada,
  AdmissaoPainel,
  NovaAdmissao,
} from '../dominio/admissao-painel';
import type { AdmissaoDetalhe } from '../dominio/admissao-detalhe';
import type { IndicadoresAdmissao } from '../dominio/indicadores-admissao';
import type {
  ArquivoExportado,
  BuscaAdmissoes,
  FiltroLista,
  LinkGerado,
} from '../aplicacao/repositorio-admissoes';
import { RepositorioAdmissoes } from '../aplicacao/repositorio-admissoes';

@Injectable()
export class RepositorioAdmissoesHttp extends RepositorioAdmissoes {
  private readonly http = inject(HttpClient);

  indicadores(): Promise<IndicadoresAdmissao> {
    return firstValueFrom(
      this.http.get<IndicadoresAdmissao>('/admissoes/indicadores'),
    );
  }

  listar(filtro: FiltroLista): Promise<Pagina<AdmissaoPainel>> {
    return firstValueFrom(
      this.http.get<Pagina<AdmissaoPainel>>('/admissoes', {
        params: this.parametros(filtro),
      }),
    );
  }

  buscar(
    filtro: BuscaAdmissoes,
  ): Promise<Pagina<AdmissaoPainel> & { limitado: boolean }> {
    // O termo vai no corpo: nunca na URL (CONTRATO-R3-BUSCA §1).
    return firstValueFrom(
      this.http.post<Pagina<AdmissaoPainel> & { limitado: boolean }>(
        '/admissoes/buscar',
        filtro,
      ),
    );
  }

  criar(dados: NovaAdmissao): Promise<AdmissaoCriada> {
    return firstValueFrom(this.http.post<AdmissaoCriada>('/admissoes', dados));
  }

  detalhe(id: string): Promise<AdmissaoDetalhe> {
    return firstValueFrom(this.http.get<AdmissaoDetalhe>(`/admissoes/${id}`));
  }

  aprovarDocumento(id: string, documentoId: string): Promise<AdmissaoDetalhe> {
    return this.acaoDocumento(id, documentoId, 'aprovar');
  }

  marcarDocumentoIlegivel(
    id: string,
    documentoId: string,
  ): Promise<AdmissaoDetalhe> {
    return this.acaoDocumento(id, documentoId, 'ilegivel');
  }

  baixarDocumento(id: string, documentoId: string): Promise<Blob> {
    return firstValueFrom(
      this.http.get(`/admissoes/${id}/documentos/${documentoId}/arquivo`, {
        responseType: 'blob',
      }),
    );
  }

  gerarNovoLink(id: string): Promise<LinkGerado> {
    return firstValueFrom(
      this.http.post<LinkGerado>(`/admissoes/${id}/link`, null),
    );
  }

  cancelar(id: string): Promise<AdmissaoDetalhe> {
    return firstValueFrom(
      this.http.post<AdmissaoDetalhe>(`/admissoes/${id}/cancelar`, null),
    );
  }

  async exportar(id: string): Promise<ArquivoExportado> {
    const resposta = await firstValueFrom(
      this.http.post(`/admissoes/${id}/exportar`, null, {
        observe: 'response',
        responseType: 'blob',
      }),
    );
    if (!resposta.body) throw new Error('Exportação sem conteúdo.');
    return {
      conteudo: resposta.body,
      nomeArquivo: nomeDoCabecalho(
        resposta.headers.get('Content-Disposition'),
        id,
      ),
    };
  }

  private acaoDocumento(
    id: string,
    documentoId: string,
    acao: 'aprovar' | 'ilegivel',
  ): Promise<AdmissaoDetalhe> {
    return firstValueFrom(
      this.http.post<AdmissaoDetalhe>(
        `/admissoes/${id}/documentos/${documentoId}/${acao}`,
        null,
      ),
    );
  }

  private parametros(filtro: FiltroLista) {
    const parametros: Record<string, string> = {
      pagina: String(filtro.pagina),
      limite: String(filtro.limite),
    };
    if (filtro.status) parametros['status'] = filtro.status;
    if (filtro.filtro) parametros['filtro'] = filtro.filtro;
    return parametros;
  }
}

/** Nome do CSV vem do cabeçalho da API; sem ele, usa o padrão do contrato R2. */
function nomeDoCabecalho(cabecalho: string | null, id: string): string {
  const nome = cabecalho?.match(/filename="([^"]+)"/)?.[1];
  return nome ?? `admissao-${id}.csv`;
}
