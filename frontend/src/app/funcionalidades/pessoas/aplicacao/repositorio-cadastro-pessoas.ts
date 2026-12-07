import type {
  AlteracaoVinculo,
  EdicaoDadosPessoa,
  DetalhePessoa,
  NovoVinculo,
  VinculoPessoa,
} from '../dominio/cadastro';

/** Porta do cadastro de pessoa e vínculo (CONTRATO-PESSOAS). O front fala com a API só por aqui. */
export abstract class RepositorioCadastroPessoas {
  abstract criarPessoa(nome: string): Promise<{ id: string }>;
  abstract obter(id: string): Promise<DetalhePessoa>;
  abstract atualizarPessoa(
    id: string,
    campos: EdicaoDadosPessoa,
  ): Promise<DetalhePessoa>;
  abstract criarVinculo(
    pessoaId: string,
    novo: NovoVinculo,
  ): Promise<VinculoPessoa>;
  abstract atualizarVinculo(
    id: string,
    alteracao: AlteracaoVinculo,
  ): Promise<VinculoPessoa>;
}
