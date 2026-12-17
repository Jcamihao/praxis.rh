import { ConflictException, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { AuditoriaService } from '../auditoria/auditoria.service';

// Lista fechada de modulos contratados. Espelha o CHECK de ModuloEscritorio.modulo na migration:
// modulo novo = entrada aqui + CHECK na migration nova + teste.
export const MODULOS = [
  'PESSOAS',
  'ADMISSAO',
  'FERIAS',
  'PONTO',
  'FOLHA',
  'DP',
] as const;
export type Modulo = (typeof MODULOS)[number];

// Starter Pack: ligado na criacao do escritorio, sempre junto (decisao do dono, 2026-12-11).
export const MODULOS_NA_CRIACAO: readonly Modulo[] = [
  'PESSOAS',
  'ADMISSAO',
  'FERIAS',
  'PONTO',
];
// Extras: assinaturas separadas. So ligam com o Starter Pack ativo (regra no comando de modulo).
export const EXTRAS = ['FOLHA', 'DP'] as const;
export type Extra = (typeof EXTRAS)[number];

// Dependencia: ADMISSAO e FERIAS so existem com PESSOAS. Para ligar ou desligar, a checagem vale nos dois sentidos.
const DEPENDE_DE: Partial<Record<Modulo, Modulo>> = {
  ADMISSAO: 'PESSOAS',
  FERIAS: 'PESSOAS',
  PONTO: 'PESSOAS',
  FOLHA: 'PESSOAS',
  DP: 'PESSOAS',
};

// Quem muda o modulo. usuarioId null = operacao de linha de comando (sem usuario logado).
export type AtorDoModulo = { escritorioId: string; usuarioId: string | null };
type Tx = Prisma.TransactionClient;

// Trava por escritorio: liga e desliga do mesmo escritorio rodam em serie (senao, duas
// transacoes podem checar a dependencia antes de qualquer uma gravar). Lock de transacao, sem
// privilegio extra: some no COMMIT/ROLLBACK.
export async function travarEscritorio(
  tx: Tx,
  escritorioId: string,
): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${escritorioId}, 0))`;
}

function validarModulo(modulo: string): asserts modulo is Modulo {
  if (!(MODULOS as readonly string[]).includes(modulo)) {
    throw new Error('modulo invalido');
  }
}

@Injectable()
export class ModulosService {
  constructor(private readonly auditoria: AuditoriaService) {}

  // Modulos ligados do escritorio, na ordem de MODULOS. Roda sob o contexto do escritorio (tx).
  async ativos(tx: Tx, escritorioId: string): Promise<Modulo[]> {
    const linhas = await tx.moduloEscritorio.findMany({
      where: { escritorioId, ativo: true },
      select: { modulo: true },
    });
    const ligados = new Set(linhas.map((l) => l.modulo));
    return MODULOS.filter((m) => ligados.has(m));
  }

  // Ausente ou inativo = false. A chave inclui escritorioId de proposito (alem do RLS).
  async estaAtivo(
    tx: Tx,
    escritorioId: string,
    modulo: Modulo,
  ): Promise<boolean> {
    const linha = await tx.moduloEscritorio.findUnique({
      where: { escritorioId_modulo: { escritorioId, modulo } },
      select: { ativo: true },
    });
    return linha?.ativo === true;
  }

  async ligar(tx: Tx, ator: AtorDoModulo, modulo: Modulo): Promise<void> {
    validarModulo(modulo);
    await travarEscritorio(tx, ator.escritorioId);
    const dependencia = DEPENDE_DE[modulo];
    if (
      dependencia &&
      !(await this.estaAtivo(tx, ator.escritorioId, dependencia))
    ) {
      throw new ConflictException(`${modulo} exige ${dependencia} ligado`);
    }
    await this.gravar(tx, ator, modulo, true);
  }

  async desligar(tx: Tx, ator: AtorDoModulo, modulo: Modulo): Promise<void> {
    validarModulo(modulo);
    await travarEscritorio(tx, ator.escritorioId);
    // Quem depende deste modulo nao pode estar ligado: checa o sentido inverso da ligacao, para todos.
    const dependentes = (Object.keys(DEPENDE_DE) as Modulo[]).filter(
      (m) => DEPENDE_DE[m] === modulo,
    );
    for (const dependente of dependentes) {
      if (await this.estaAtivo(tx, ator.escritorioId, dependente)) {
        throw new ConflictException(
          `${modulo} nao pode ser desligado com ${dependente} ligado`,
        );
      }
    }
    await this.gravar(tx, ator, modulo, false);
  }

  // Nunca apaga a linha: desligar so muda ativo, o dado do escritorio continua. Upsert = idempotente.
  private async gravar(
    tx: Tx,
    ator: AtorDoModulo,
    modulo: Modulo,
    ativo: boolean,
  ) {
    await tx.moduloEscritorio.upsert({
      where: {
        escritorioId_modulo: { escritorioId: ator.escritorioId, modulo },
      },
      create: { escritorioId: ator.escritorioId, modulo, ativo },
      update: { ativo },
    });
    await this.auditoria.registrar(
      tx,
      ator,
      'CRIOU',
      'ModuloEscritorio',
      modulo,
    );
  }
}
