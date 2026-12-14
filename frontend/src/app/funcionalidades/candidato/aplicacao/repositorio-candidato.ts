import type {
  AdmissaoPublica,
  CorpoDadosFolha,
  DadosPessoais,
} from '../dominio/admissao-publica';

/** Porta do candidato. Erros chegam como ErroApi (nucleo/http). */
export abstract class RepositorioCandidato {
  abstract abrir(): Promise<AdmissaoPublica>;
  abstract salvarDados(dados: DadosPessoais): Promise<AdmissaoPublica>;
  abstract salvarDadosFolha(corpo: CorpoDadosFolha): Promise<AdmissaoPublica>;
  abstract enviarDocumento(
    tipo: string,
    arquivo: File,
  ): Promise<AdmissaoPublica>;
}
