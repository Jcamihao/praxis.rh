import type { Inicio } from '../dominio/inicio';

export abstract class RepositorioInicio {
  abstract obter(): Promise<Inicio>;
}
