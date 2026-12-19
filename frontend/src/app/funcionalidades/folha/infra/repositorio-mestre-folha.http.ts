import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { ErroApi } from '../../../nucleo/http/erro-api';
import { RepositorioMestreFolha } from '../aplicacao/repositorio-mestre-folha';
import type {
  CorpoGravarMestre,
  MestreFolha,
  MestreGerado,
} from '../dominio/mestre-folha';

/** Adaptador HTTP do mestre (CONTRATO-FOLHA §6). Sem regra: só URL e corpo. */
@Injectable()
export class RepositorioMestreFolhaHttp extends RepositorioMestreFolha {
  private readonly http = inject(HttpClient);

  async obter(vinculoId: string): Promise<MestreFolha | null> {
    try {
      return await firstValueFrom(
        this.http.get<MestreFolha>(`/folha/mestres/${vinculoId}`),
      );
    } catch (falha) {
      if ((falha as Partial<ErroApi>).status === 404) return null;
      throw falha;
    }
  }

  gravar(vinculoId: string, corpo: CorpoGravarMestre): Promise<MestreFolha> {
    return firstValueFrom(
      this.http.put<MestreFolha>(`/folha/mestres/${vinculoId}`, corpo),
    );
  }

  gerar(vinculoId: string, cbo: string): Promise<MestreGerado> {
    return firstValueFrom(
      this.http.post<MestreGerado>('/folha/mestres', { vinculoId, cbo }),
    );
  }
}
