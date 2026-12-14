import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
  signal,
} from '@angular/core';
import { AvisoErro } from '../../../../../compartilhado/aviso-erro/aviso-erro';
import { DialogoModal } from '../../../../../compartilhado/dialogo-modal/dialogo-modal';
import {
  MENSAGENS_ANEXO_ASO,
  TIPOS_ANEXO_ASO,
  validarAnexoAso,
} from '../../../dominio/anexo-aso';
import type { AvisoModalDp } from '../../aviso-modal-dp';
import { CampoDp, idErroCampo } from '../../campo-dp/campo-dp';
import { lerArquivoEmBase64 } from '../../ler-arquivo-base64';

const ID_CAMPO = 'anexo-arquivo';
const FALHA_LEITURA = 'Não foi possível ler o arquivo.';

/** Modal "Anexar arquivo": confere o arquivo no cliente (tamanho, vazio, tipo) e entrega o base64 sem prefixo. */
@Component({
  selector: 'prax-dialogo-anexar-aso',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvisoErro, CampoDp, DialogoModal],
  templateUrl: './dialogo-anexar-aso.html',
  styleUrl: './dialogo-anexar-aso.scss',
})
export class DialogoAnexarAso {
  readonly trocando = input(false);
  readonly aviso = input<AvisoModalDp | null>(null);
  readonly salvando = input(false);
  readonly anexar = output<string>();
  readonly fechar = output<void>();

  protected readonly idCampo = ID_CAMPO;
  protected readonly idErro = idErroCampo(ID_CAMPO);
  protected readonly aceitos = TIPOS_ANEXO_ASO.join(',');
  protected readonly arquivo = signal<File | null>(null);
  protected readonly erro = signal<string | null>(null);
  protected readonly lendo = signal(false);
  protected readonly podeSalvar = computed(
    () =>
      !this.salvando() &&
      !this.lendo() &&
      !this.erro() &&
      !this.aviso()?.desconhecido,
  );

  protected escolher(evento: Event): void {
    const escolhido =
      (evento.target as HTMLInputElement).files?.item(0) ?? null;
    this.arquivo.set(escolhido);
    this.erro.set(escolhido ? this.conferir(escolhido) : null);
  }

  protected async confirmar(): Promise<void> {
    const escolhido = this.arquivo();
    if (!escolhido) {
      this.erro.set(MENSAGENS_ANEXO_ASO.escolhaArquivo);
      return;
    }
    const erro = this.conferir(escolhido);
    this.erro.set(erro);
    if (erro) return;
    this.lendo.set(true);
    try {
      this.anexar.emit(await lerArquivoEmBase64(escolhido));
    } catch {
      this.erro.set(FALHA_LEITURA);
    } finally {
      this.lendo.set(false);
    }
  }

  private conferir(escolhido: File): string | null {
    return validarAnexoAso({ tamanho: escolhido.size, tipo: escolhido.type });
  }
}
