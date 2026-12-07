import {
  confrontar,
  validarParametros,
  type ParametrosConvencao,
} from './convencao';
import type { SnapshotConsolidado } from './entrada';
import { arredondarFracao, inteiroNaFaixa, type Centavos } from './valores';
import type { VerbaCalculada } from './verbas';

type ParametrosHorasExtras = {
  minutosMensais: number;
  adicionalHe50Bps: number;
  adicionalHe100Bps: number;
};

export function calcularHorasExtras(
  minutos: Pick<SnapshotConsolidado, 'minutosHe50' | 'minutosHe100'>,
  salario: Centavos,
  mestre: ParametrosHorasExtras,
  convencao: ParametrosConvencao,
): VerbaCalculada[] {
  const minutosNoMaiorMes = 31 * 24 * 60;
  if (
    !inteiroNaFaixa(minutos.minutosHe50, 0, minutosNoMaiorMes) ||
    !inteiroNaFaixa(minutos.minutosHe100, 0, minutosNoMaiorMes) ||
    minutos.minutosHe50 + minutos.minutosHe100 > minutosNoMaiorMes
  ) {
    throw new Error('minutos de horas extras invalidos');
  }
  if (!inteiroNaFaixa(salario, 1, Number.MAX_SAFE_INTEGER)) {
    throw new Error('salario da vigencia invalido');
  }
  if (
    !inteiroNaFaixa(mestre.minutosMensais, 60, 20_000) ||
    !inteiroNaFaixa(mestre.adicionalHe50Bps, 0, 20_000) ||
    !inteiroNaFaixa(mestre.adicionalHe100Bps, 0, 20_000)
  ) {
    throw new Error('parametros do mestre invalidos');
  }
  const parametros = validarParametros(convencao);
  const faixas = [
    {
      codigo: 'HE50',
      minutos: minutos.minutosHe50,
      adicional: confrontar(
        mestre.adicionalHe50Bps,
        parametros.adicionalHe50Bps,
      ),
    },
    {
      codigo: 'HE100',
      minutos: minutos.minutosHe100,
      adicional: confrontar(
        mestre.adicionalHe100Bps,
        parametros.adicionalHe100Bps,
      ),
    },
  ] as const;

  return faixas
    .filter((faixa) => faixa.minutos > 0)
    .map(({ codigo, minutos, adicional }) => ({
      codigo,
      evento: 'PROVENTO',
      valor: arredondarFracao(
        BigInt(salario) * BigInt(minutos) * (10_000n + BigInt(adicional)),
        BigInt(mestre.minutosMensais) * 10_000n,
      ),
    }));
}
