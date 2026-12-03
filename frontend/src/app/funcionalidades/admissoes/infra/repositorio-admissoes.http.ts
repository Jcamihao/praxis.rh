import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { Pagina } from '../../../compartilhado/pagina';
import type {
  AdmissaoCriada,
  AdmissaoPainel,
  NovaAdmissao,
} from '../dominio/admissao-painel';
import type {
  BuscaAdmissoes,
  FiltroLista,
} from '../aplicacao/repositorio-admissoes';
import { RepositorioAdmissoes } from '../aplicacao/repositorio-admissoes';

@Injectable()
export class RepositorioAdmissoesHttp extends RepositorioAdmissoes {
  private readonly http = inject(HttpClient);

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

  private parametros(filtro: FiltroLista) {
    const parametros: Record<string, string> = {
      pagina: String(filtro.pagina),
      limite: String(filtro.limite),
    };
    if (filtro.status) parametros['status'] = filtro.status;
    return parametros;
  }
}
