import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { RepositorioFolha } from '../aplicacao/repositorio-folha';
import type { Holerite } from '../dominio/holerite';
import type { ResumoConsolidacao } from '../dominio/consolidacao';
import type {
  Competencia,
  DescontoFolha,
  NovoAdiantamento,
  NovoDesconto,
  LinhasDaCompetencia,
  ResultadoCalculo,
} from '../dominio/folha';

/** Adaptador HTTP do CONTRATO-FOLHA. Sem regra: só monta URL, corpo e query. */
@Injectable()
export class RepositorioFolhaHttp extends RepositorioFolha {
  private readonly http = inject(HttpClient);

  async listarCompetencias(
    empresaClienteId: string,
    ano: number,
  ): Promise<Competencia[]> {
    const params = new HttpParams()
      .set('empresaClienteId', empresaClienteId)
      .set('ano', String(ano));
    const r = await firstValueFrom(
      this.http.get<{ itens: Competencia[] }>('/folha/competencias', {
        params,
      }),
    );
    return r.itens;
  }

  abrirCompetencia(
    empresaClienteId: string,
    ano: number,
    mes: number,
  ): Promise<Competencia> {
    return firstValueFrom(
      this.http.post<Competencia>('/folha/competencias', {
        empresaClienteId,
        ano,
        mes,
      }),
    );
  }

  consolidar(competenciaId: string): Promise<ResumoConsolidacao> {
    return firstValueFrom(
      this.http.post<ResumoConsolidacao>(
        `/folha/competencias/${competenciaId}/consolidar`,
        null,
      ),
    );
  }

  calcular(competenciaId: string): Promise<ResultadoCalculo> {
    return firstValueFrom(
      this.http.post<ResultadoCalculo>(
        `/folha/competencias/${competenciaId}/calcular`,
        null,
      ),
    );
  }

  fechar(competenciaId: string): Promise<unknown> {
    return firstValueFrom(
      this.http.post(`/folha/competencias/${competenciaId}/fechar`, null),
    );
  }

  linhas(competenciaId: string): Promise<LinhasDaCompetencia> {
    return firstValueFrom(
      this.http.get<LinhasDaCompetencia>(
        `/folha/competencias/${competenciaId}/linhas`,
      ),
    );
  }

  reabrir(competenciaId: string, motivo: string): Promise<unknown> {
    return firstValueFrom(
      this.http.post(`/folha/competencias/${competenciaId}/reabrir`, {
        motivo,
      }),
    );
  }

  lancarAdiantamento(
    competenciaId: string,
    adiantamento: NovoAdiantamento,
  ): Promise<unknown> {
    return firstValueFrom(
      this.http.post(
        `/folha/competencias/${competenciaId}/adiantamentos`,
        adiantamento,
      ),
    );
  }

  listarDescontos(competenciaId: string): Promise<DescontoFolha[]> {
    const params = new HttpParams().set('competenciaId', competenciaId);
    return firstValueFrom(
      this.http.get<DescontoFolha[]>('/folha/descontos', { params }),
    );
  }

  proporDesconto(desconto: NovoDesconto): Promise<unknown> {
    return firstValueFrom(this.http.post('/folha/descontos', desconto));
  }

  aprovarDesconto(descontoId: string): Promise<unknown> {
    return firstValueFrom(
      this.http.post(`/folha/descontos/${descontoId}/aprovar`, {}),
    );
  }

  cancelarDesconto(descontoId: string): Promise<unknown> {
    return firstValueFrom(
      this.http.post(`/folha/descontos/${descontoId}/cancelar`, {}),
    );
  }

  holerite(linhaId: string): Promise<Holerite> {
    return firstValueFrom(
      this.http.get<Holerite>(`/folha/linhas/${linhaId}/holerite`),
    );
  }

  holeritePdf(linhaId: string): Promise<Blob> {
    const params = new HttpParams().set('formato', 'pdf');
    return firstValueFrom(
      this.http.get(`/folha/linhas/${linhaId}/holerite`, {
        params,
        responseType: 'blob',
      }),
    );
  }
}
