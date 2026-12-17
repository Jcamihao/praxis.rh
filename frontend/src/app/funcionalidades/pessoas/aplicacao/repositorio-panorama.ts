import type { DetalhePessoa } from '../dominio/cadastro';
import type { Panorama } from '../dominio/panorama';

/** Detalhe da pessoa com o panorama por vínculo (GET /pessoas/:id/panorama). */
export type DetalheComPanorama = DetalhePessoa & { panorama: Panorama };

export abstract class RepositorioPanorama {
  abstract obter(pessoaId: string): Promise<DetalheComPanorama>;
}
