import { Location } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import type { ErroApi } from '../../../nucleo/http/erro-api';
import { AbrirAdmissaoUseCase } from '../aplicacao/abrir-admissao.use-case';
import { desfechoDoErro, type Desfecho } from '../aplicacao/desfecho-erro';
import { TokenDoLink } from '../aplicacao/token-do-link';
import type { AdmissaoPublica } from '../dominio/admissao-publica';
import { textoDiasAteInicio } from '../dominio/dias-ate-inicio';
import { etapaDaAdmissao, type EtapaAdmissao } from '../dominio/etapa';
import { ListaDocumentos } from './lista-documentos';
import { TelaDadosPessoais } from './tela-dados-pessoais';
import { TelaEstado } from './tela-estado';

/** O que fica na barra depois de abrir o link: a mesma rota, sem o token. */
const CAMINHO_SEM_TOKEN = '/admissao';

type EstadoTela =
  | 'carregando'
  | 'erro'
  | 'invalido'
  | 'fechada'
  | 'confirmacao'
  | 'dados'
  | 'documentos';

const ESTADO_POR_ETAPA: Record<EtapaAdmissao, EstadoTela> = {
  FECHADA: 'fechada',
  CONFIRMACAO: 'confirmacao',
  DOCUMENTOS: 'documentos',
  DADOS: 'dados',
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

const TEXTO_CONFIRMACAO = 'Tudo certo. Seu RH vai conferir os documentos.';

/** Página do candidato: lê o token da rota, tira da barra e escolhe a tela. */
@Component({
  selector: 'prax-candidato',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TelaDadosPessoais, ListaDocumentos, TelaEstado],
  templateUrl: './tela-candidato.html',
  styleUrl: './tela-candidato.scss',
})
export class TelaCandidato implements OnInit {
  private readonly rota = inject(ActivatedRoute);
  private readonly location = inject(Location);
  private readonly token = inject(TokenDoLink);
  private readonly abrirAdmissao = inject(AbrirAdmissaoUseCase);

  protected readonly textoLinkInvalido = TEXTO_LINK_INVALIDO;
  protected readonly textoFechada = TEXTO_FECHADA;
  protected readonly textoConfirmacao = TEXTO_CONFIRMACAO;
  protected readonly admissao = signal<AdmissaoPublica | null>(null);
  protected readonly estado = signal<EstadoTela>('carregando');
  protected readonly mensagemAbertura = signal<string | null>(null);
  protected readonly prazo = computed(() => {
    const adm = this.admissao();
    return adm ? textoDiasAteInicio(adm.diasAteInicio) : '';
  });

  ngOnInit(): void {
    this.guardarTokenDaRota();
    if (this.token.obter() === null) {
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
    this.estado.set(ESTADO_POR_ETAPA[etapaDaAdmissao(admissao)]);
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

  private guardarTokenDaRota(): void {
    const tokenDaUrl = this.rota.snapshot.paramMap.get('token');
    if (!tokenDaUrl) return;
    this.token.definir(tokenDaUrl);
    this.location.replaceState(CAMINHO_SEM_TOKEN);
  }
}
