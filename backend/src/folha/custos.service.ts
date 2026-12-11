import { Injectable, NotFoundException } from '@nestjs/common';
import { EstadoCompetencia, Prisma } from '@prisma/client';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { type Ator } from '../comum/ator';
import { arredondarFracao } from './regras/valores';

type Tx = Prisma.TransactionClient;

// Custo da empresa num ano (task 13): o que as folhas FECHADAS custaram mais os encargos
// empresariais apurados sobre as próprias bases gravadas — FGTS 8%, CPP 20% e RAT
// (grau de risco × FAP, perfil contábil do item 17). Empresa no Simples não paga CPP nem RAT.
// Nada aqui é guia de recolhimento: é leitura de custo para decisão (o recolhimento é do eSocial).
const FGTS_BPS = 800n; // 8%
const CPP_BPS = 2000n; // 20%
const PERCENTUAL = 100n;
const BPS = 10_000n;
const GRAU_RISCO_PADRAO = 3;
const FAP_PADRAO = 1;

@Injectable()
export class CustosService {
  constructor(private readonly auditoria: AuditoriaService) {}

  async custos(
    tx: Tx,
    ator: Ator,
    empresaClienteId: string,
    ano: number,
  ): Promise<object> {
    const { escritorioId } = ator;
    const empresa = await tx.empresaCliente.findUnique({
      where: { id_escritorioId: { id: empresaClienteId, escritorioId } },
      select: { id: true, regimeTributario: true, grauRisco: true, fap: true },
    });
    if (!empresa) throw new NotFoundException('empresa nao encontrada');
    const competencias = await tx.competenciaFolha.findMany({
      where: {
        escritorioId,
        empresaClienteId,
        ano,
        estado: EstadoCompetencia.FECHADA,
      },
      select: { id: true },
    });
    const linhas = competencias.length
      ? await tx.folhaLinha.findMany({
          where: {
            escritorioId,
            empresaClienteId,
            competenciaId: { in: competencias.map((c) => c.id) },
          },
          select: {
            baseInss: true,
            baseIrrf: true,
            baseFgts: true,
            verbas: { select: { evento: true, valor: true } },
          },
        })
      : [];
    let proventos = 0n;
    let deducoes = 0n;
    let baseInss = 0n;
    let baseIrrf = 0n;
    let baseFgts = 0n;
    for (const linha of linhas) {
      baseInss += BigInt(linha.baseInss);
      baseIrrf += BigInt(linha.baseIrrf);
      baseFgts += BigInt(linha.baseFgts);
      for (const verba of linha.verbas) {
        if (verba.evento === 'PROVENTO') proventos += BigInt(verba.valor);
        else deducoes += BigInt(verba.valor);
      }
    }
    const fgts = arredondarFracao(baseFgts * FGTS_BPS, BPS);
    const simples = empresa.regimeTributario === 'SIMPLES';
    const cpp = simples ? 0 : Number(arredondarFracao(baseInss * CPP_BPS, BPS));
    const grauRisco = empresa.grauRisco ?? GRAU_RISCO_PADRAO;
    const fap = empresa.fap === null ? FAP_PADRAO : Number(empresa.fap);
    const ratBps =
      BigInt(grauRisco) * PERCENTUAL * BigInt(Math.round(fap * 100));
    const rat = simples
      ? 0
      : Number(arredondarFracao(baseInss * ratBps, BPS * PERCENTUAL));
    await this.auditoria.registrar(tx, ator, 'LEU', 'CompetenciaFolha');
    return {
      empresaClienteId,
      ano,
      competenciasFechadas: competencias.length,
      totais: {
        proventos: Number(proventos),
        deducoes: Number(deducoes),
        liquido: Number(proventos - deducoes),
        baseInss: Number(baseInss),
        baseIrrf: Number(baseIrrf),
        baseFgts: Number(baseFgts),
      },
      encargos: {
        simples,
        fgts8: Number(fgts),
        cpp20: cpp,
        rat,
        total: Number(fgts) + cpp + rat,
      },
    };
  }
}
