import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import type { ErroApi } from '../../../../nucleo/http/erro-api';
import { AbrirAdmissaoUseCase } from '../../aplicacao/abrir-admissao.use-case';
import { desfechoDoErro, type Desfecho } from '../../aplicacao/desfecho-erro';
import { TokenDoLink } from '../../aplicacao/token-do-link';
import type { AdmissaoPublica } from '../../dominio/admissao-publica';
import { textoDiasAteInicio } from '../../dominio/dias-ate-inicio';
import { etapaDaAdmissao, type EtapaAdmissao } from '../../dominio/etapa';
import { Icone } from '../../../../compartilhado/icone/icone';
import { ListaDocumentos } from './lista-documentos/lista-documentos';
import { PontosCarregando } from './pontos-carregando/pontos-carregando';
import { TelaDadosFolha } from './tela-dados-folha/tela-dados-folha';
import { TelaDadosPessoais } from './tela-dados-pessoais/tela-dados-pessoais';
import { TelaEstado } from './tela-estado/tela-estado';
import { rotuloTipo } from '../../../../compartilhado/rotulos-documento';
import { rotuloSituacaoDocumento } from '../../dominio/documentos-publicos';

type EstadoTela =
  | 'carregando'
  | 'erro'
  | 'invalido'
  | 'fechada'
  | 'confirmacao'
  | 'dados'
  | 'folha'
  | 'documentos';

const ESTADO_POR_ETAPA: Record<EtapaAdmissao, EstadoTela> = {
  FECHADA: 'fechada',
  CONFIRMACAO: 'confirmacao',
  DOCUMENTOS: 'documentos',
  DADOS: 'dados',
  FOLHA: 'folha',
};

const TEXTO_LINK_INVALIDO = {
  titulo: 'Este link não está mais disponível.',
  texto: 'Fale com o RH da empresa para receber um novo.',
};

const TEXTO_FECHADA = {
  titulo: 'Recebemos seus dados.',
  texto:
    'Não é mais preciso enviar nada por aqui. Fale com o RH se tiver dúvida.',
};

const TEXTO_CONFIRMACAO = {
  titulo: 'Tudo certo. Seu RH vai conferir os documentos.',
  texto:
    'Se o RH pedir, você pode reenviar qualquer documento por este mesmo link.',
};

const ESTADOS_COM_TOPO: readonly EstadoTela[] = [
  'dados',
  'folha',
  'documentos',
  'confirmacao',
];

/** Página do candidato: lê o token da rota, tira da barra e escolhe a tela. */
@Component({
  selector: 'prax-candidato',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TelaDadosPessoais,
    TelaDadosFolha,
    ListaDocumentos,
    TelaEstado,
    Icone,
    PontosCarregando,
  ],
  templateUrl: './tela-candidato.html',
  styleUrl: './tela-candidato.scss',
})
export class TelaCandidato implements OnInit {
  private readonly token = inject(TokenDoLink);
  private readonly abrirAdmissao = inject(AbrirAdmissaoUseCase);

  protected readonly textoLinkInvalido = TEXTO_LINK_INVALIDO;
  protected readonly textoFechada = TEXTO_FECHADA;
  protected readonly textoConfirmacao = TEXTO_CONFIRMACAO;
  protected readonly admissao = signal<AdmissaoPublica | null>(null);
  protected readonly estado = signal<EstadoTela>('carregando');
  protected readonly mensagemAbertura = signal<string | null>(null);
  /** Já passou pela etapa de folha (pulou ou salvou): não volta sozinha a ela. */
  private readonly folhaPulada = signal(false);
  protected readonly comFolha = computed(
    () => this.admissao()?.perfil === 'PESSOA_FOLHA',
  );
  protected readonly totalEtapas = computed(() => (this.comFolha() ? 3 : 2));
  /** Faixa preta só nas telas de passo e confirmação, como na referência. */
  protected readonly mostraTopo = computed(() =>
    ESTADOS_COM_TOPO.includes(this.estado()),
  );
  /** Sem a faixa (carregando, erro, link inválido, fechada), o conteúdo fica no meio. */
  protected readonly centrado = computed(
    () =>
      this.estado() === 'invalido' ||
      this.estado() === 'erro' ||
      this.estado() === 'fechada' ||
      this.admissao() === null,
  );
  protected readonly rotuloTipo = rotuloTipo;
  protected readonly rotuloSituacao = rotuloSituacaoDocumento;
  protected readonly documentosObrigatorios = computed(
    () =>
      this.admissao()?.documentos.filter(
        (documento) => documento.obrigatorio,
      ) ?? [],
  );
  protected readonly prazo = computed(() => {
    const adm = this.admissao();
    return adm ? textoDiasAteInicio(adm.diasAteInicio) : '';
  });

  ngOnInit(): void {
    if (!this.token.obter()) {
      this.estado.set('invalido');
      return;
    }
    void this.abrir();
  }

  protected async abrir(): Promise<void> {
    this.estado.set('carregando');
    this.mensagemAbertura.set(null);
    try {
      this.aplicarAdmissao(await this.abrirAdmissao.executar());
    } catch (erro) {
      this.aoFalhar(desfechoDoErro(erro as ErroApi, 'abrir'));
    }
  }

  protected aplicarAdmissao(admissao: AdmissaoPublica): void {
    this.admissao.set(admissao);
    this.estado.set(
      ESTADO_POR_ETAPA[etapaDaAdmissao(admissao, this.folhaPulada())],
    );
  }

  protected aoSalvarFolha(admissao: AdmissaoPublica): void {
    this.folhaPulada.set(true);
    this.aplicarAdmissao(admissao);
  }

  protected aoPularFolha(): void {
    const atual = this.admissao();
    if (!atual) return;
    this.aoSalvarFolha(atual);
  }

  protected reabrirFolha(): void {
    this.estado.set('folha');
  }

  protected aoFalhar(desfecho: Desfecho): void {
    switch (desfecho.tipo) {
      case 'LINK_INVALIDO':
        this.estado.set('invalido');
        return;
      case 'FECHADA':
        this.estado.set('fechada');
        return;
      case 'MENSAGEM':
        this.mensagemAbertura.set(desfecho.mensagem);
        this.estado.set('erro');
        return;
    }
  }
}
