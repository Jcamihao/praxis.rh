import { Prisma, EstadoCompetencia } from '@prisma/client';
import { diaCivil } from '../comum/datas';
import { diasDoIntervalo, faixaDoMes } from '../ponto/regras/dias';
import type { MesDoAno } from './regras/decimo';

type Tx = Prisma.TransactionClient;

// Variáveis que entram na média mensal do 13º: horas extras, adicionais e o DSR sobre eles.
// Fixa (salário-base, férias, afastamentos) não entra: o salário vigente único já vale por todos
// os avos. Verba de natureza indenizatória não compõe média (a validar com contador).
export const CODIGOS_VARIAVEIS_DECIMO = [
  'HE50',
  'HE100',
  'ADICIONAL_NOTURNO',
  'INSALUBRIDADE',
  'PERICULOSIDADE',
  'DSR_HE',
] as const;

// Dias de vínculo dentro do mês: interseção do mês civil com [admissão, desligamento].
// Desligamento nulo = ainda aberto. Datas civis ISO, comparação lexicográfica.
export function diasDeVinculoNoMes(
  admissao: string,
  desligamento: string | null,
  ano: number,
  mes: number,
): number {
  const { de, ate } = faixaDoMes(`${ano}-${String(mes).padStart(2, '0')}`);
  let total = 0;
  for (const dia of diasDoIntervalo(de, ate)) {
    if (dia < admissao) continue;
    if (desligamento !== null && dia > desligamento) continue;
    total += 1;
  }
  return total;
}

// Anos completos entre duas datas civis (aniversários já passados em `ate`).
export function anosCompletosDe(desde: string, ate: string): number {
  const [aNo, mM, dD] = desde.split('-').map(Number);
  let anos = 0;
  for (;;) {
    const ano = aNo + anos + 1;
    const ultimoDiaDoMes = new Date(Date.UTC(ano, mM, 0)).getUTCDate();
    const aniversario = new Date(
      Date.UTC(ano, mM - 1, Math.min(dD, ultimoDiaDoMes)),
    );
    if (diaCivil(aniversario) > ate) break;
    anos += 1;
  }
  return anos;
}

type ParametrosMeses = {
  escritorioId: string;
  empresaClienteId: string;
  vinculoId: string;
  admissao: string;
  desligamento: string | null;
  ano: number;
  estados: EstadoCompetencia[];
  // Mês do desligamento (rescisão): meses até ele sem linha entram com variáveis nulas — a
  // regra transforma mês com avo sem dado em bloqueio, obrigando a calcular o mês antes.
  ateMes?: number;
};

// Meses do ano para accruedDecimo: o que cada competência processada do vínculo fala.
// Com linha: dias de vínculo no mês e soma das variáveis do catálogo. Sem linha (só quando
// `ateMes` manda varrer, na rescisão): variáveis nulas = a regra decide pendência ou bloqueio.
export async function mesesDoVinculo(
  tx: Tx,
  p: ParametrosMeses,
): Promise<MesDoAno[]> {
  const linhas = await tx.folhaLinha.findMany({
    where: {
      escritorioId: p.escritorioId,
      empresaClienteId: p.empresaClienteId,
      vinculoId: p.vinculoId,
      competencia: { ano: p.ano, estado: { in: p.estados } },
    },
    select: {
      competencia: { select: { mes: true } },
      verbas: {
        where: { codigo: { in: [...CODIGOS_VARIAVEIS_DECIMO] } },
        select: { valor: true },
      },
    },
  });
  const porMes = new Map<number, MesDoAno>();
  for (const linha of linhas) {
    const mes = linha.competencia.mes;
    porMes.set(mes, {
      mes,
      diasDeVinculo: diasDeVinculoNoMes(p.admissao, p.desligamento, p.ano, mes),
      variaveisCentavos: linha.verbas.reduce(
        (total, verba) => total + verba.valor,
        0,
      ),
    });
  }
  if (p.ateMes !== undefined) {
    for (let mes = 1; mes <= p.ateMes; mes += 1) {
      if (porMes.has(mes)) continue;
      const dias = diasDeVinculoNoMes(p.admissao, p.desligamento, p.ano, mes);
      if (dias > 0)
        porMes.set(mes, { mes, diasDeVinculo: dias, variaveisCentavos: null });
    }
  }
  return [...porMes.values()]
    .filter((m) => m.diasDeVinculo > 0)
    .sort((a, b) => a.mes - b.mes);
}
