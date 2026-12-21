import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';

// Valores fixos (a coluna e text, a validacao e aqui). Recurso ou acao nova = entrada nova + teste.
export const ACOES = [
  'LOGIN',
  'SAIU',
  'SAIU_DE_TODOS',
  'REFRESH_REUSADO',
  'CRIOU',
  'ALTEROU',
  'GEROU_LINK',
  'REVOGOU_LINK',
  'SALVOU_DADOS',
  'ENVIOU_DOCUMENTO',
  'APROVOU',
  'MARCOU_ILEGIVEL',
  'LEU_DOCUMENTO',
  'CANCELOU',
  'EXPOROU',
  'CONCLUIU',
  'REABRIU',
  'EXCLUIU',
  'LEU',
  'REGISTROU',
  'EXCECAO',
  'ASSINOU',
  'EMITIU_CONVITE',
  'ACEITOU_CONVITE',
  'ENVIOU_CONVITE',
  'DESATIVOU_USUARIO',
  'ALTEROU_PAPEL',
  'ALTEROU_MODULOS_USUARIO',
  'REATIVOU_USUARIO',
  'PROPOS_DESCONTO_FOLHA',
  'APROVOU_DESCONTO_FOLHA',
  'CANCELOU_DESCONTO_FOLHA',
] as const;
export const RECURSOS = [
  'Escritorio',
  'Usuario',
  'Sessao',
  'ModuloEscritorio',
  'EmpresaCliente',
  'ModeloDocumentos',
  'Pessoa',
  'Admissao',
  'LinkCandidato',
  'Lembrete',
  'Vinculo',
  'Ausencia',
  'FeriasColetivas',
  'JornadaVinculo',
  'MarcacaoPonto',
  'AjusteBancoHoras',
  'DiaNaoUtil',
  'LembretePonto',
  'PendenciaRegra',
  'ConfigLembreteAdmissao',
  'MestreFolha',
  'CompetenciaFolha',
  'ConsolidacaoVinculo',
  'ConvencaoFolha',
  'MensagemEmail',
  'FolhaLinha',
  'AdiantamentoFolha',
  'EventoDecimoTerceiro',
  'RescisaoCalculo',
  'Afastamento',
  'AfastamentoProrrogacao',
  'Checklist',
  'ChecklistPasso',
  'Aso',
  'Cat',
  'PgrResumo',
  'PeriodicidadeOverride',
  'AvisoPrevio',
  'FolhaCandidato',
  'ConfigPontoExcecao',
  'ObrigacaoCalendario',
  'IndicadorMes',
  'ConviteUsuario',
  'DesligamentoProcesso',
  'DescontoFolha',
  'Assinatura',
  'Fatura',
] as const;
export type AcaoAuditoria = (typeof ACOES)[number];
export type RecursoAuditado = (typeof RECURSOS)[number];

// Trilha: QUEM (escritorio e usuario do contexto) fez O QUE em QUE recurso. NUNCA recebe nem grava
// valor de campo, nome, e-mail nem IP: so ids e constantes.
@Injectable()
export class AuditoriaService {
  // Grava DENTRO da transacao `tx` da acao auditada (falha fechada: se a trilha falhar, a acao
  // inteira desfaz). Sem fila, sem fire-and-forget. usuarioId null = ator de sistema ou candidato.
  async registrar(
    tx: Prisma.TransactionClient,
    ator: { escritorioId: string; usuarioId: string | null },
    acao: AcaoAuditoria,
    recurso: RecursoAuditado,
    recursoId?: string,
  ): Promise<void> {
    if (!ACOES.includes(acao) || !RECURSOS.includes(recurso)) {
      throw new Error('auditoria: acao ou recurso invalido');
    }
    await tx.auditoria.create({
      data: {
        escritorioId: ator.escritorioId,
        usuarioId: ator.usuarioId,
        acao,
        alvo: recursoId === undefined ? recurso : `${recurso}:${recursoId}`,
      },
    });
  }
}
