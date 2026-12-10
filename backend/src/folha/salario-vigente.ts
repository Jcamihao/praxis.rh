import { UnprocessableEntityException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { MestresService } from './mestres.service';

type Tx = Prisma.TransactionClient;

// Salário vigente numa data civil: das vigências que tocam o mês da data, a última que já
// começou. O resto é a porta do mestre (404 mestre / 422 sem salário no mês), que subiu da task 10.
// 13º usa hoje; rescisão usa a data de desligamento.
export async function salarioNaData(
  mestres: MestresService,
  tx: Tx,
  escritorioId: string,
  vinculoId: string,
  dataCivil: string,
): Promise<number> {
  const competencia = {
    ano: Number(dataCivil.slice(0, 4)),
    mes: Number(dataCivil.slice(5, 7)),
  };
  const vigencias = await mestres.salariosDaCompetencia(
    tx,
    escritorioId,
    vinculoId,
    competencia,
  );
  const aplicavel = vigencias
    .filter(
      (v) => v.desde <= dataCivil && (v.ate === null || v.ate >= dataCivil),
    )
    .at(-1);
  if (!aplicavel) {
    throw new UnprocessableEntityException(
      'vinculo sem salario na competencia',
    );
  }
  return aplicavel.valorCentavos;
}
