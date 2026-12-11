import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { RepositorioDecimoFolha } from '../aplicacao/repositorio-decimo-folha';
import type {
  ParcelaDecimo,
  ParcelasDecimo,
  ProgressaoDecimo,
  ReciboParcelaDecimo,
} from '../dominio/decimo-terceiro';

/** Adaptador HTTP do 13º (CONTRATO-FOLHA 10-F). Sem regra: só URL, query e corpo. */
@Injectable()
export class RepositorioDecimoFolhaHttp extends RepositorioDecimoFolha {
  private readonly http = inject(HttpClient);

  progressao(empresaClienteId: string, ano: number): Promise<ProgressaoDecimo> {
    return firstValueFrom(
      this.http.get<ProgressaoDecimo>('/folha/decimo-terceiro/progressao', {
        params: { empresaClienteId, ano: String(ano) },
      }),
    );
  }

  parcelas(empresaClienteId: string, ano: number): Promise<ParcelasDecimo> {
    return firstValueFrom(
      this.http.get<ParcelasDecimo>('/folha/decimo-terceiro/parcelas', {
        params: { empresaClienteId, ano: String(ano) },
      }),
    );
  }

  lancarParcela(
    vinculoId: string,
    ano: number,
    parcela: ParcelaDecimo,
  ): Promise<ReciboParcelaDecimo> {
    return firstValueFrom(
      this.http.post<ReciboParcelaDecimo>('/folha/decimo-terceiro/parcelas', {
        vinculoId,
        ano,
        parcela,
      }),
    );
  }
}
