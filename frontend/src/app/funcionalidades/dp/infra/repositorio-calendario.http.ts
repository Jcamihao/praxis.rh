import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { RepositorioCalendario } from '../aplicacao/repositorio-calendario';
import type {
  EstadoObrigacao,
  LinhaCalendario,
  PainelCalendario,
} from '../dominio/calendario';

/** Adaptador HTTP do calendário. Sem regra: monta URL e corpo. */
@Injectable()
export class RepositorioCalendarioHttp extends RepositorioCalendario {
  private readonly http = inject(HttpClient);

  obterPainel(
    empresaClienteId: string,
    competencia: string,
  ): Promise<PainelCalendario> {
    return firstValueFrom(
      this.http.get<PainelCalendario>(
        '/dp/calendario/' + empresaClienteId + '/' + competencia,
      ),
    );
  }

  definirEstado(
    empresaClienteId: string,
    competencia: string,
    codigo: string,
    estado: EstadoObrigacao,
  ): Promise<LinhaCalendario> {
    return firstValueFrom(
      this.http.put<LinhaCalendario>(
        '/dp/calendario/' + empresaClienteId + '/' + competencia + '/' + codigo,
        { estado },
      ),
    );
  }

  definirResponsavel(
    empresaClienteId: string,
    competencia: string,
    codigo: string,
    responsavelId: string | null,
  ): Promise<LinhaCalendario> {
    return firstValueFrom(
      this.http.put<LinhaCalendario>(
        '/dp/calendario/' +
          empresaClienteId +
          '/' +
          competencia +
          '/' +
          codigo +
          '/responsavel',
        { responsavelId },
      ),
    );
  }
}
