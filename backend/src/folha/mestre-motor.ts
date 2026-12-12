import type { Prisma } from '@prisma/client';
import {
  aadDe,
  type CriptografiaService,
} from '../criptografia/criptografia.service';
import type { MestreDeducoes, MestreParametros, Pencao } from './regras/motor';

type Tx = Prisma.TransactionClient;

const LEITURA_MESTRE = {
  id: true,
  minutosMensais: true,
  adicionalHe50Bps: true,
  adicionalHe100Bps: true,
  adicionalNoturnoBps: true,
  horaNoturnaMinutos: true,
  insalubridadeBps: true,
  periculosidadeBps: true,
  pencao: true,
  vtValorCentavos: true,
  beneficioValorCentavos: true,
  dependentes: {
    where: { ate: null },
    select: { paraIrrf: true, paraSalarioFamilia: true },
  },
} as const;

type LinhaMestre = Prisma.MestreFolhaGetPayload<{
  select: typeof LEITURA_MESTRE;
}>;

export type MestreParaMotor = {
  id: string;
  mestre: MestreParametros & MestreDeducoes;
  dependentes: { tipo: 'IRRF' | 'SALARIO_FAMILIA' }[];
};

// O que a coluna pencao guarda (mesmo formato do gravador do mestre): decifrado vira Pencao.
function pencaoDe(
  criptografia: CriptografiaService,
  escritorioId: string,
  mestre: LinhaMestre,
): Pencao | null {
  if (mestre.pencao === null) return null;
  const decifrada = JSON.parse(
    criptografia.decifrar(
      escritorioId,
      mestre.pencao,
      aadDe('MestreFolha', 'pencao', mestre.id, escritorioId),
    ),
  ) as Pencao;
  if (decifrada.tipo === 'PERCENTUAL') {
    return { tipo: 'PERCENTUAL', percentualBps: decifrada.percentualBps };
  }
  return { tipo: 'FIXO', valorCentavos: decifrada.valorCentavos };
}

function deducaoDe(
  criptografia: CriptografiaService,
  escritorioId: string,
  mestre: LinhaMestre,
  coluna: 'vtValorCentavos' | 'beneficioValorCentavos',
): number | null {
  const valor = mestre[coluna];
  if (valor === null) return null;
  return Number(
    criptografia.decifrar(
      escritorioId,
      valor,
      aadDe('MestreFolha', coluna, mestre.id, escritorioId),
    ),
  );
}

// Leitura única do mestre para as regras fora do calculo mensal (13o e rescisao, task 13):
// mesmos campos e mesmas AADs que o CalculoService usa, sem depender dos privados dele.
export async function lerMestreParaMotor(
  tx: Tx,
  criptografia: CriptografiaService,
  escritorioId: string,
  vinculoId: string,
): Promise<MestreParaMotor | null> {
  const mestre = await tx.mestreFolha.findFirst({
    where: { vinculoId, escritorioId },
    select: LEITURA_MESTRE,
  });
  if (!mestre) return null;
  return {
    id: mestre.id,
    mestre: {
      minutosMensais: mestre.minutosMensais,
      adicionalHe50Bps: mestre.adicionalHe50Bps,
      adicionalHe100Bps: mestre.adicionalHe100Bps,
      adicionalNoturnoBps: mestre.adicionalNoturnoBps,
      horaNoturnaMinutos: mestre.horaNoturnaMinutos,
      insalubridadeBps: mestre.insalubridadeBps,
      periculosidadeBps: mestre.periculosidadeBps,
      pencao: pencaoDe(criptografia, escritorioId, mestre),
      vtValorCentavos: deducaoDe(
        criptografia,
        escritorioId,
        mestre,
        'vtValorCentavos',
      ),
      beneficioValorCentavos: deducaoDe(
        criptografia,
        escritorioId,
        mestre,
        'beneficioValorCentavos',
      ),
    },
    dependentes: mestre.dependentes.flatMap((dependente) => [
      ...(dependente.paraIrrf ? [{ tipo: 'IRRF' as const }] : []),
      ...(dependente.paraSalarioFamilia
        ? [{ tipo: 'SALARIO_FAMILIA' as const }]
        : []),
    ]),
  };
}
