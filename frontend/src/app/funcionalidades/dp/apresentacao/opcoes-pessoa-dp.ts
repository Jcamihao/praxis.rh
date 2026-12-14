import type { MapaPessoasDoDp } from '../aplicacao/pessoas-do-dp';

export type OpcaoPessoaDp = { vinculoId: string; rotulo: string };

/** Opções "Nome · Cargo · Empresa" do seletor de pessoa e vínculo, em ordem alfabética. */
export function opcoesDePessoas(mapa: MapaPessoasDoDp | null): OpcaoPessoaDp[] {
  if (!mapa) return [];
  return [...mapa.porVinculo]
    .map(([vinculoId, pessoa]) => ({
      vinculoId,
      rotulo: [
        pessoa.nome,
        pessoa.cargo,
        mapa.nomeDaEmpresa.get(pessoa.empresaClienteId) ?? '',
      ]
        .filter(Boolean)
        .join(' · '),
    }))
    .sort((a, b) => a.rotulo.localeCompare(b.rotulo));
}
