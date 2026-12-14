import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import { isoParaBr } from '../../../../compartilhado/data-br';
import { Icone } from '../../../../compartilhado/icone/icone';
import {
  chaveDoPasso,
  contarPassosAtrasados,
  percentualConcluido,
  motivoDoPasso,
  progressoDoChecklist,
  ROTULOS_PAPEL,
  ROTULOS_STATUS_PASSO,
  rotuloDoPasso,
  statusDoPasso,
  type ChecklistDto,
  type StatusPasso,
} from '../../dominio/checklist';
import {
  PilulaDp,
  type FormaPilulaDp,
  type TomPilulaDp,
} from '../pilula-dp/pilula-dp';

export type MarcacaoPasso = {
  checklistId: string;
  codigo: string;
  feito: boolean;
};

const ESTILO_POR_STATUS: Record<
  StatusPasso,
  { tom: TomPilulaDp; forma: FormaPilulaDp }
> = {
  feito: { tom: 'azul', forma: 'cheio' },
  atrasado: { tom: 'rosa', forma: 'vazado' },
  pendente: { tom: 'amarelo', forma: 'anel' },
};

/** Progresso e passos de um checklist: responsável, prazo, estado escrito e marcar/desfazer conforme o papel. */
@Component({
  selector: 'prax-bloco-checklist',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icone, PilulaDp],
  templateUrl: './bloco-checklist.html',
  styleUrl: './bloco-checklist.scss',
})
export class BlocoChecklist {
  readonly checklist = input.required<ChecklistDto>();
  readonly ehAdmin = input(false);
  /** Chave do passo que está gravando (de chaveDoPasso), ou null. */
  readonly ocupado = input<string | null>(null);
  readonly hoje = input.required<string>();
  readonly marcar = output<MarcacaoPasso>();

  protected readonly progresso = computed(() =>
    progressoDoChecklist(this.checklist().passos),
  );
  protected readonly percentual = computed(() =>
    percentualConcluido(this.checklist().passos),
  );
  protected readonly atrasados = computed(() => {
    const total = contarPassosAtrasados(this.checklist().passos, this.hoje());
    if (total === 0) return 'Nenhum atrasado';
    return total === 1 ? '1 passo atrasado' : total + ' passos atrasados';
  });
  protected readonly passos = computed(() =>
    this.checklist().passos.map((passo) => {
      const status = statusDoPasso(passo, this.hoje());
      return {
        codigo: passo.codigo,
        titulo: rotuloDoPasso(passo),
        responsavel: ROTULOS_PAPEL[passo.papel],
        prazo: 'até ' + isoParaBr(passo.alvoEm),
        feito: status === 'feito',
        rotuloStatus: ROTULOS_STATUS_PASSO[status],
        estilo: ESTILO_POR_STATUS[status],
        motivo: motivoDoPasso(passo.papel, this.ehAdmin()),
        gravando:
          this.ocupado() === chaveDoPasso(this.checklist().id, passo.codigo),
      };
    }),
  );

  protected pedir(codigo: string, feito: boolean): void {
    this.marcar.emit({ checklistId: this.checklist().id, codigo, feito });
  }
}
