import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import {
  Icone,
  type NomeIcone,
} from '../../../../../compartilhado/icone/icone';
import type { ErroApi } from '../../../../../nucleo/http/erro-api';
import { rotuloTipo } from '../../../../../compartilhado/rotulos-documento';
import {
  desfechoDoErro,
  type Desfecho,
} from '../../../aplicacao/desfecho-erro';
import { EnviarDocumentoUseCase } from '../../../aplicacao/enviar-documento.use-case';
import type {
  AdmissaoPublica,
  DocumentoPublico,
} from '../../../dominio/admissao-publica';
import {
  acaoDoDocumento,
  rotuloSituacaoDocumento,
  TEXTO_AVISO_ILEGIVEL,
} from '../../../dominio/documentos-publicos';
import {
  ACEITOS_NO_SELETOR,
  mensagemErroArquivo,
  validarArquivo,
} from '../../../dominio/regras-arquivo';
import { AvisoErro } from '../../../../../compartilhado/aviso-erro/aviso-erro';

interface FonteDeEnvio {
  readonly id: string;
  readonly rotulo: string;
  readonly icone: NomeIcone;
  readonly aceite: string;
  readonly captura?: string;
}

/** Passo 2 do candidato: envio e reenvio, um arquivo por vez. */
@Component({
  selector: 'prax-lista-documentos',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvisoErro, Icone],
  templateUrl: './lista-documentos.html',
  styleUrl: './lista-documentos.scss',
})
export class ListaDocumentos implements AfterViewInit {
  readonly admissao = input.required<AdmissaoPublica>();
  private readonly titulo =
    viewChild.required<ElementRef<HTMLElement>>('titulo');
  readonly totalEtapas = input(2);
  readonly atualizada = output<AdmissaoPublica>();
  readonly falhou = output<Desfecho>();

  private readonly enviarDocumento = inject(EnviarDocumentoUseCase);

  ngAfterViewInit(): void {
    this.titulo().nativeElement.focus();
  }

  /* Lidas na hora de desenhar, não na criação do componente: as constantes vêm de
   * módulos carregados de forma preguiçosa, e o campo podia pegá-las ainda não definidas. */
  protected fontes(): FonteDeEnvio[] {
    return [
      {
        id: 'camera',
        rotulo: 'Câmera',
        icone: 'camera',
        aceite: 'image/*',
        captura: 'environment',
      },
      { id: 'galeria', rotulo: 'Galeria', icone: 'imagem', aceite: 'image/*' },
      {
        id: 'arquivos',
        rotulo: 'Arquivos',
        icone: 'arquivo',
        aceite: ACEITOS_NO_SELETOR,
      },
    ];
  }

  protected idDaFonte(tipo: string, fonte: FonteDeEnvio): string {
    return `arquivo-${tipo}-${fonte.id}`;
  }

  protected rotuloBotao(documento: DocumentoPublico): string {
    if (this.enviandoTipo() === documento.tipo) return 'Enviando…';
    if (this.escolhendo() === documento.tipo) return 'Fechar';
    return acaoDoDocumento(documento.situacao);
  }

  protected alternarEscolha(tipo: string): void {
    this.escolhendo.update((atual) => (atual === tipo ? null : tipo));
  }

  protected textoAvisoIlegivel(): string {
    return TEXTO_AVISO_ILEGIVEL;
  }

  protected readonly rotuloTipo = rotuloTipo;
  protected readonly rotuloSituacao = rotuloSituacaoDocumento;
  protected readonly acaoDoDocumento = acaoDoDocumento;
  protected readonly enviandoTipo = signal<string | null>(null);
  protected readonly escolhendo = signal<string | null>(null);
  protected readonly erros = signal<Record<string, string>>({});

  protected async aoEscolher(
    documento: DocumentoPublico,
    evento: Event,
  ): Promise<void> {
    const campo = evento.target as HTMLInputElement;
    const arquivo = campo.files?.[0] ?? null;
    campo.value = '';
    this.escolhendo.set(null);
    if (!arquivo || this.enviandoTipo() !== null) return;

    const erroArquivo = validarArquivo(arquivo);
    if (erroArquivo) {
      this.definirErro(documento.tipo, mensagemErroArquivo(erroArquivo));
      return;
    }

    this.definirErro(documento.tipo, null);
    this.enviandoTipo.set(documento.tipo);
    try {
      this.atualizada.emit(
        await this.enviarDocumento.executar(documento.tipo, arquivo),
      );
    } catch (erro) {
      this.tratarFalha(documento.tipo, erro as ErroApi);
    } finally {
      this.enviandoTipo.set(null);
    }
  }

  private tratarFalha(tipo: string, erro: ErroApi): void {
    const desfecho = desfechoDoErro(erro, 'enviar');
    if (desfecho.tipo === 'MENSAGEM') this.definirErro(tipo, desfecho.mensagem);
    else this.falhou.emit(desfecho);
  }

  private definirErro(tipo: string, mensagem: string | null): void {
    this.erros.update((atuais) => {
      const proximos = { ...atuais };
      if (mensagem) proximos[tipo] = mensagem;
      else delete proximos[tipo];
      return proximos;
    });
  }
}
