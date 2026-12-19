import { ConflictException, Injectable } from '@nestjs/common';
import type { Papel, Prisma } from '@prisma/client';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { modulosEfetivos } from './modulos-do-usuario';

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
// Quem enxerga: o usuario do token, com o papel lido do banco na requisicao.
export type AtorDoUsuario = {
  escritorioId: string;
  usuarioId: string;
  papel: Papel;
};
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

  // Modulos efetivos do usuario: contratados do escritorio, restritos pelas linhas de UsuarioModulo.
  // ADMIN nao consulta as linhas. Duas consultas no total, nao uma por modulo.
  async ativosDoUsuario(tx: Tx, ator: AtorDoUsuario): Promise<Modulo[]> {
    const contratados = await this.ativos(tx, ator.escritorioId);
    const restritos =
      ator.papel === 'ADMIN'
        ? []
        : ((
            await this.restritosPorUsuario(
              tx,
              ator.escritorioId,
              ator.usuarioId,
            )
          ).get(ator.usuarioId) ?? []);
    return modulosEfetivos({ papel: ator.papel, contratados, restritos });
  }

  // Modulos que a restricao do usuario libera, SEM olhar a contratacao do escritorio: sem restricao
  // (ou ADMIN) = todos. Serve para filtrar dado ja gravado (ex.: historico de pendencias).
  async liberadosAoUsuario(tx: Tx, ator: AtorDoUsuario): Promise<Modulo[]> {
    const restritos =
      ator.papel === 'ADMIN'
        ? []
        : ((
            await this.restritosPorUsuario(
              tx,
              ator.escritorioId,
              ator.usuarioId,
            )
          ).get(ator.usuarioId) ?? []);
    return modulosEfetivos({
      papel: ator.papel,
      contratados: MODULOS,
      restritos,
    });
  }

  async estaAtivoParaUsuario(
    tx: Tx,
    ator: AtorDoUsuario,
    modulo: Modulo,
  ): Promise<boolean> {
    return (await this.ativosDoUsuario(tx, ator)).includes(modulo);
  }

  // Linhas de restricao do escritorio (ou de um usuario), agrupadas por usuario, na ordem de MODULOS.
  async restritosPorUsuario(
    tx: Tx,
    escritorioId: string,
    usuarioId?: string,
  ): Promise<Map<string, Modulo[]>> {
    const linhas = await tx.usuarioModulo.findMany({
      where: { escritorioId, ...(usuarioId ? { usuarioId } : {}) },
      select: { usuarioId: true, modulo: true },
    });
    const mapa = new Map<string, Modulo[]>();
    for (const linha of linhas) {
      const lista = mapa.get(linha.usuarioId) ?? [];
      lista.push(linha.modulo as Modulo);
      mapa.set(
        linha.usuarioId,
        MODULOS.filter((m) => lista.includes(m)),
      );
    }
    return mapa;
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

  // Substitui o conjunto de modulos do usuario (ANALISTA). [] remove a restricao. Duplicata colapsa.
  // Valida antes de apagar: modulo nao ativo no escritorio = 409 e nada e gravado. Chamar sob a trava de usuarios.
  async definirDoUsuario(
    tx: Tx,
    ator: AtorDoModulo,
    alvoUsuarioId: string,
    pedidos: readonly Modulo[],
  ): Promise<void> {
    const escolhidos = MODULOS.filter((m) => pedidos.includes(m));
    const { escritorioId } = ator;
    if (escolhidos.length > 0) {
      const contratados = await this.ativos(tx, escritorioId);
      if (escolhidos.some((m) => !contratados.includes(m))) {
        throw new ConflictException('modulo nao contratado');
      }
    }
    await tx.usuarioModulo.deleteMany({
      where: { escritorioId, usuarioId: alvoUsuarioId },
    });
    if (escolhidos.length > 0) {
      await tx.usuarioModulo.createMany({
        data: escolhidos.map((modulo) => ({
          escritorioId,
          usuarioId: alvoUsuarioId,
          modulo,
        })),
      });
    }
    await this.auditoria.registrar(
      tx,
      ator,
      'ALTEROU_MODULOS_USUARIO',
      'Usuario',
      alvoUsuarioId,
    );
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
