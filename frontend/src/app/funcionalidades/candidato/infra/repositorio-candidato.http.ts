import { HttpClient, HttpHeaders } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom, throwError, type Observable } from 'rxjs';
import type { ErroApi } from '../../../nucleo/http/erro-api';
import type {
  AdmissaoPublica,
  DadosPessoais,
} from '../dominio/admissao-publica';
import { RepositorioCandidato } from '../aplicacao/repositorio-candidato';
import { TokenDoLink } from '../aplicacao/token-do-link';

const CAMINHO = '/publico/admissao';

/** Sem token o link não existe para o candidato: nada sai na rede. */
const LINK_INDISPONIVEL: ErroApi = {
  status: 404,
  mensagem: 'Este link não está mais disponível.',
};

@Injectable()
export class RepositorioCandidatoHttp extends RepositorioCandidato {
  private readonly http = inject(HttpClient);
  private readonly token = inject(TokenDoLink);

  abrir(): Promise<AdmissaoPublica> {
    return this.comCabecalho((headers) =>
      this.http.get<AdmissaoPublica>(CAMINHO, { headers }),
    );
  }

  salvarDados(dados: DadosPessoais): Promise<AdmissaoPublica> {
    return this.comCabecalho((headers) =>
      this.http.put<AdmissaoPublica>(`${CAMINHO}/dados`, dados, { headers }),
    );
  }

  enviarDocumento(tipo: string, arquivo: File): Promise<AdmissaoPublica> {
    const corpo = new FormData();
    corpo.append('arquivo', arquivo);
    return this.comCabecalho((headers) =>
      this.http.put<AdmissaoPublica>(
        `${CAMINHO}/documentos/${encodeURIComponent(tipo)}`,
        corpo,
        { headers },
      ),
    );
  }

  private comCabecalho<T>(
    chamada: (headers: HttpHeaders) => Observable<T>,
  ): Promise<T> {
    const token = this.token.obter();
    const resposta = token
      ? chamada(new HttpHeaders({ 'x-link-token': token }))
      : throwError(() => LINK_INDISPONIVEL);
    return firstValueFrom(resposta);
  }
}
