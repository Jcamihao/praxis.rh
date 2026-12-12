import { inject, Injectable } from '@angular/core';
import type {
  AlteracaoVinculo,
  DadosPessoais,
  EdicaoDadosPessoa,
  NovoVinculo,
  VinculoPessoa,
} from '../dominio/cadastro';
import { RepositorioCadastroPessoas } from './repositorio-cadastro-pessoas';

/** O que já foi gravado quando o cadastro parou no meio; a nova tentativa retoma daqui, sem duplicar nada. */
export type ProgressoCadastro = {
  pessoaId: string;
  vinculoId: string | null;
  dadosGravados: boolean;
};

/** Pessoa criada mas uma etapa seguinte falhou (dados, vínculo ou desligamento): a tela avisa e retoma. */
export class PessoaCriadaSemVinculo extends Error {
  constructor(
    readonly pessoaId: string,
    readonly falha: unknown,
    readonly vinculoId: string | null = null,
    readonly dadosGravados = false,
  ) {
    super('pessoa criada sem vinculo');
  }

  get progresso(): ProgressoCadastro {
    return {
      pessoaId: this.pessoaId,
      vinculoId: this.vinculoId,
      dadosGravados: this.dadosGravados,
    };
  }
}

export type EntradaCadastro = {
  nome: string;
  /** CPF e telefone só com dígitos; chave ausente = não mexe. */
  dados: Partial<Pick<DadosPessoais, 'cpf' | 'telefone'>>;
  vinculo: NovoVinculo;
  /** AAAA-MM-DD; a API só aceita no PATCH do vínculo, então vai depois de criá-lo. */
  dataDesligamento: string | null;
};

/** Cadastro novo = pessoa (nome) + dados (CPF, telefone) + vínculo (+ desligamento). A API faz cada passo numa chamada. */
@Injectable({ providedIn: 'root' })
export class CadastrarPessoaUseCase {
  private readonly repositorio = inject(RepositorioCadastroPessoas);

  /** `retomar`: quando um passo falhou antes, tenta de novo só o que faltou. */
  async executar(
    entrada: EntradaCadastro,
    retomar?: ProgressoCadastro,
  ): Promise<string> {
    const pessoaId =
      retomar?.pessoaId ??
      (await this.repositorio.criarPessoa(entrada.nome.trim())).id;
    let vinculoId = retomar?.vinculoId ?? null;
    let dadosGravados = retomar?.dadosGravados ?? false;
    try {
      if (!dadosGravados && Object.keys(entrada.dados).length) {
        await this.repositorio.atualizarPessoa(pessoaId, entrada.dados);
      }
      dadosGravados = true;
      vinculoId ??= (
        await this.repositorio.criarVinculo(pessoaId, entrada.vinculo)
      ).id;
      if (entrada.dataDesligamento) {
        await this.repositorio.atualizarVinculo(vinculoId, {
          dataDesligamento: entrada.dataDesligamento,
        });
      }
    } catch (falha) {
      throw new PessoaCriadaSemVinculo(
        pessoaId,
        falha,
        vinculoId,
        dadosGravados,
      );
    }
    return pessoaId;
  }
}

/** Vínculo novo numa pessoa que já existe; desligamento, se vier, vai no PATCH logo depois. */
@Injectable({ providedIn: 'root' })
export class CriarVinculoUseCase {
  private readonly repositorio = inject(RepositorioCadastroPessoas);

  async executar(
    pessoaId: string,
    vinculo: NovoVinculo,
    dataDesligamento: string | null,
  ): Promise<VinculoPessoa> {
    const criado = await this.repositorio.criarVinculo(pessoaId, vinculo);
    if (!dataDesligamento) return criado;
    return this.repositorio.atualizarVinculo(criado.id, { dataDesligamento });
  }
}

@Injectable({ providedIn: 'root' })
export class ObterPessoaUseCase {
  private readonly repositorio = inject(RepositorioCadastroPessoas);

  executar(id: string) {
    return this.repositorio.obter(id);
  }
}

@Injectable({ providedIn: 'root' })
export class AtualizarDadosPessoaUseCase {
  private readonly repositorio = inject(RepositorioCadastroPessoas);

  executar(id: string, campos: EdicaoDadosPessoa) {
    return this.repositorio.atualizarPessoa(id, campos);
  }
}

@Injectable({ providedIn: 'root' })
export class AtualizarVinculoUseCase {
  private readonly repositorio = inject(RepositorioCadastroPessoas);

  executar(id: string, alteracao: AlteracaoVinculo) {
    return this.repositorio.atualizarVinculo(id, alteracao);
  }
}
