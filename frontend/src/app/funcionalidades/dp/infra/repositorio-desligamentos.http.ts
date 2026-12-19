import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  RepositorioDesligamentos,
  type ArquivoDossie,
} from '../aplicacao/repositorio-desligamentos';
import {
  nomeDoDossie,
  type DetalheDesligamento,
  type EstadoDesligamento,
  type MotivoDesligamento,
  type PainelDesligamentos,
  type ProcessoDesligamento,
} from '../dominio/desligamento';

const BASE = '/dp/desligamentos';

/** Adaptador HTTP dos desligamentos. Sem regra: monta URL e corpo. */
@Injectable()
export class RepositorioDesligamentosHttp extends RepositorioDesligamentos {
  private readonly http = inject(HttpClient);

  listarPainel(empresaClienteId: string): Promise<PainelDesligamentos> {
    return firstValueFrom(
      this.http.get<PainelDesligamentos>(BASE, {
        params: { empresaId: empresaClienteId },
      }),
    );
  }

  obterDetalhe(vinculoId: string): Promise<DetalheDesligamento> {
    return firstValueFrom(
      this.http.get<DetalheDesligamento>(`${BASE}/${vinculoId}`),
    );
  }

  definirMotivo(
    vinculoId: string,
    motivo: MotivoDesligamento | null,
  ): Promise<ProcessoDesligamento> {
    return firstValueFrom(
      this.http.put<ProcessoDesligamento>(`${BASE}/${vinculoId}/motivo`, {
        motivo,
      }),
    );
  }

  definirPagamento(
    vinculoId: string,
    pagoEm: string | null,
  ): Promise<ProcessoDesligamento> {
    return firstValueFrom(
      this.http.put<ProcessoDesligamento>(`${BASE}/${vinculoId}/pagamento`, {
        pagoEm,
      }),
    );
  }

  definirEstado(
    vinculoId: string,
    estado: EstadoDesligamento,
  ): Promise<ProcessoDesligamento> {
    return firstValueFrom(
      this.http.put<ProcessoDesligamento>(`${BASE}/${vinculoId}/estado`, {
        estado,
      }),
    );
  }

  async baixarDossie(vinculoId: string): Promise<ArquivoDossie> {
    const resposta = await firstValueFrom(
      this.http.get(`${BASE}/${vinculoId}/dossie`, {
        observe: 'response',
        responseType: 'blob',
      }),
    );
    if (!resposta.body) throw new Error('Dossiê sem conteúdo.');
    return {
      conteudo: resposta.body,
      nomeArquivo: nomeDoDossie(
        resposta.headers.get('Content-Disposition'),
        vinculoId,
      ),
    };
  }
}
