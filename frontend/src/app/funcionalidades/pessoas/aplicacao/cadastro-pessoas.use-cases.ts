import { inject, Injectable } from '@angular/core';
import type {
  AlteracaoVinculo,
  DadosPessoais,
  NovoVinculo,
} from '../dominio/cadastro';
import { RepositorioCadastroPessoas } from './repositorio-cadastro-pessoas';

/** Pessoa criada mas vínculo falhou: a tela leva para o cadastro e avisa o que falta. */
export class PessoaCriadaSemVinculo extends Error {
  constructor(
    readonly pessoaId: string,
    readonly falha: unknown,
  ) {
    super('pessoa criada sem vinculo');
  }
}

/** Cadastro novo = pessoa (nome) + vínculo. A API cria os dois em chamadas separadas. */
@Injectable({ providedIn: 'root' })
export class CadastrarPessoaUseCase {
  private readonly repositorio = inject(RepositorioCadastroPessoas);

  /** `pessoaJaCriada`: quando o vínculo falhou antes, tenta de novo sem criar outra pessoa. */
  async executar(
    nome: string,
    vinculo: NovoVinculo,
    pessoaJaCriada?: string,
  ): Promise<string> {
    const pessoaId =
      pessoaJaCriada ?? (await this.repositorio.criarPessoa(nome.trim())).id;
    try {
      await this.repositorio.criarVinculo(pessoaId, vinculo);
    } catch (falha) {
      throw new PessoaCriadaSemVinculo(pessoaId, falha);
    }
    return pessoaId;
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

  executar(id: string, campos: Partial<DadosPessoais>) {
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
