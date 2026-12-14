import { HttpClient, HttpHeaders } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom, throwError, type Observable } from 'rxjs';
import type { ErroApi } from '../../../nucleo/http/erro-api';
import type {
  AdmissaoPublica,
  CorpoDadosFolha,
  DadosPessoais,
  DadosPublicos,
  PerfilCandidato,
} from '../dominio/admissao-publica';
import { RepositorioCandidato } from '../aplicacao/repositorio-candidato';
import {
  normalizarDocumentos,
  type DocumentoBruto,
} from '../dominio/documentos-publicos';
import { TokenDoLink } from '../aplicacao/token-do-link';

const CAMINHO = '/publico/admissao';

type DadosBrutos = { nome: string } & {
  [campo in keyof DadosPessoais]: string | null;
};

type AdmissaoBruta = Omit<
  AdmissaoPublica,
  'documentos' | 'dados' | 'perfil'
> & {
  perfil?: PerfilCandidato;
  dados: DadosBrutos;
  documentos: DocumentoBruto[];
};

/** A API manda null em dado ainda não preenchido; a tela trabalha só com texto. */
function normalizarDados(dados: DadosBrutos): DadosPublicos {
  return {
    nome: dados.nome,
    cpf: dados.cpf ?? '',
    rg: dados.rg ?? '',
    nascimento: dados.nascimento ?? '',
    endereco: dados.endereco ?? '',
    telefone: dados.telefone ?? '',
  };
}

/** Resposta sem perfil vem do candidato de antes da folha: vale PESSOA. */
function normalizarAdmissao(admissao: AdmissaoBruta): AdmissaoPublica {
  return {
    ...admissao,
    perfil: admissao.perfil ?? 'PESSOA',
    dados: normalizarDados(admissao.dados),
    documentos: normalizarDocumentos(admissao.documentos),
  };
}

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
      this.http.get<AdmissaoBruta>(CAMINHO, { headers }),
    ).then(normalizarAdmissao);
  }

  salvarDados(dados: DadosPessoais): Promise<AdmissaoPublica> {
    return this.comCabecalho((headers) =>
      this.http.put<AdmissaoBruta>(`${CAMINHO}/dados`, dados, { headers }),
    ).then(normalizarAdmissao);
  }

  salvarDadosFolha(corpo: CorpoDadosFolha): Promise<AdmissaoPublica> {
    return this.comCabecalho((headers) =>
      this.http.put<AdmissaoBruta>(`${CAMINHO}/dados-folha`, corpo, {
        headers,
      }),
    ).then(normalizarAdmissao);
  }

  enviarDocumento(tipo: string, arquivo: File): Promise<AdmissaoPublica> {
    const corpo = new FormData();
    corpo.append('arquivo', arquivo);
    return this.comCabecalho((headers) =>
      this.http.put<AdmissaoBruta>(
        `${CAMINHO}/documentos/${encodeURIComponent(tipo)}`,
        corpo,
        { headers },
      ),
    ).then(normalizarAdmissao);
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
