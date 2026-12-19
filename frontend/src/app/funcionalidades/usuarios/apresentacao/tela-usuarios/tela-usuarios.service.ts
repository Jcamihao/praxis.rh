import { computed, inject, Injectable, signal } from '@angular/core';
import { SessaoStore } from '../../../auth/aplicacao/sessao.store';
import {
  AlterarUsuarioUseCase,
  CriarUsuarioUseCase,
  DesativarUsuarioUseCase,
  ListarUsuariosUseCase,
  ReativarUsuarioUseCase,
  ReenviarConviteUseCase,
} from '../../aplicacao/usuarios.use-cases';
import type {
  DadosNovoUsuario,
  Usuario,
  DadosEdicaoUsuario,
} from '../../dominio/usuario';
import {
  modulosContratados,
  montarAlteracao,
  podeDesativar,
  podeEditarModulos,
} from '../../dominio/usuario';
import {
  mensagemDeCarga,
  mensagemDeEscrita,
  mensagemDeReativacao,
} from '../mensagens-usuarios';

/** Estado da tela de usuários. Só um diálogo aberto por vez; a lista é recarregada após cada escrita. */
@Injectable()
export class TelaUsuariosService {
  private readonly listar = inject(ListarUsuariosUseCase);
  private readonly criar = inject(CriarUsuarioUseCase);
  private readonly alterar = inject(AlterarUsuarioUseCase);
  private readonly desativar = inject(DesativarUsuarioUseCase);
  private readonly reenviar = inject(ReenviarConviteUseCase);
  private readonly reativar = inject(ReativarUsuarioUseCase);
  private readonly sessao = inject(SessaoStore);

  readonly usuarios = signal<Usuario[]>([]);
  readonly carregando = signal(true);
  readonly erro = signal<string | null>(null);
  readonly aviso = signal<string | null>(null);
  readonly erroAcao = signal<string | null>(null);
  readonly reenviandoId = signal<string | null>(null);

  readonly novoAberto = signal(false);
  readonly editando = signal<Usuario | null>(null);
  readonly desativando = signal<Usuario | null>(null);
  readonly reativando = signal<Usuario | null>(null);
  readonly ocupado = signal(false);
  readonly erroDialogo = signal<string | null>(null);

  readonly idLogado = computed(() => this.sessao.perfil()?.id ?? '');
  readonly modulosDoEscritorio = computed(() =>
    modulosContratados(this.sessao.perfil()?.modulos ?? []),
  );
  readonly vazio = computed(
    () => !this.carregando() && !this.erro() && this.usuarios().length === 0,
  );

  async atualizar(): Promise<void> {
    if (this.usuarios().length === 0) this.carregando.set(true);
    this.erro.set(null);
    try {
      this.usuarios.set(await this.listar.executar());
    } catch (falha) {
      this.erro.set(mensagemDeCarga(falha));
    } finally {
      this.carregando.set(false);
    }
  }

  podeEditarModulosDe(usuario: Usuario): boolean {
    return podeEditarModulos(usuario, this.idLogado());
  }

  abrirNovo(): void {
    this.abrirDialogo(() => this.novoAberto.set(true));
  }

  abrirEdicao(usuario: Usuario): void {
    this.abrirDialogo(() => this.editando.set(usuario));
  }

  abrirDesativacao(usuario: Usuario): void {
    this.abrirDialogo(() => this.desativando.set(usuario));
  }

  abrirReativacao(usuario: Usuario): void {
    this.abrirDialogo(() => this.reativando.set(usuario));
  }

  fecharDialogo(): void {
    if (this.ocupado()) return;
    this.novoAberto.set(false);
    this.editando.set(null);
    this.desativando.set(null);
    this.reativando.set(null);
    this.erroDialogo.set(null);
  }

  salvarNovo(dados: DadosNovoUsuario): Promise<void> {
    return this.enviarDialogo(
      () => this.criar.executar(dados),
      'Convite enviado.',
      () => this.novoAberto.set(false),
    );
  }

  salvarEdicao(usuario: Usuario, edicao: DadosEdicaoUsuario): Promise<void> {
    const alteracao = montarAlteracao(
      usuario,
      edicao,
      this.podeEditarModulosDe(usuario),
    );
    if (Object.keys(alteracao).length === 0) {
      this.editando.set(null);
      return Promise.resolve();
    }
    return this.enviarDialogo(
      () => this.alterar.executar(usuario.id, alteracao),
      'Acesso atualizado.',
      () => this.editando.set(null),
    );
  }

  confirmarDesativacao(usuario: Usuario): Promise<void> {
    if (!podeDesativar(usuario, this.idLogado())) return Promise.resolve();
    return this.enviarDialogo(
      () => this.desativar.executar(usuario.id),
      'Usuário desativado.',
      () => this.desativando.set(null),
    );
  }

  confirmarReativacao(usuario: Usuario): Promise<void> {
    return this.enviarDialogo(
      () => this.reativar.executar(usuario.id),
      'Convite enviado.',
      () => this.reativando.set(null),
      mensagemDeReativacao,
    );
  }

  async reenviarConvite(usuario: Usuario): Promise<void> {
    if (this.reenviandoId()) return;
    this.reenviandoId.set(usuario.id);
    this.aviso.set(null);
    this.erroAcao.set(null);
    try {
      await this.reenviar.executar(usuario.id);
      this.aviso.set(`Convite reenviado para ${usuario.email}.`);
      await this.atualizar();
    } catch (falha) {
      this.erroAcao.set(
        mensagemDeEscrita(
          falha,
          'Não deu para reenviar o convite. Tente de novo.',
        ),
      );
    } finally {
      this.reenviandoId.set(null);
    }
  }

  private abrirDialogo(abrir: () => void): void {
    this.erroDialogo.set(null);
    this.aviso.set(null);
    abrir();
  }

  private async enviarDialogo(
    acao: () => Promise<unknown>,
    sucesso: string,
    fechar: () => void,
    mensagemDeFalhaDaAcao: (falha: unknown) => string = (falha) =>
      mensagemDeEscrita(falha, 'Não deu para salvar. Tente de novo.'),
  ): Promise<void> {
    if (this.ocupado()) return;
    this.ocupado.set(true);
    this.erroDialogo.set(null);
    let gravou = false;
    try {
      await acao();
      gravou = true;
    } catch (falha) {
      this.erroDialogo.set(mensagemDeFalhaDaAcao(falha));
    } finally {
      this.ocupado.set(false);
    }
    if (!gravou) return;
    fechar();
    this.aviso.set(sucesso);
    await this.atualizar();
  }
}
