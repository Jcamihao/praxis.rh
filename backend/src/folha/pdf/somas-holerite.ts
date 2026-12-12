import { VerbaHolerite } from './holerite-tipos';

export function somarEvento(
  verbas: VerbaHolerite[],
  evento: VerbaHolerite['evento'],
): number {
  return verbas
    .filter((verba) => verba.evento === evento)
    .reduce((total, verba) => total + verba.valor, 0);
}
