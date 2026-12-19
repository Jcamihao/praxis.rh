import {
  ChangeDetectionStrategy,
  Component,
  inject,
  OnInit,
} from '@angular/core';
import { Icone } from '../../../../compartilhado/icone/icone';
import { AvisoErro } from '../../../../compartilhado/aviso-erro/aviso-erro';
import { EsqueletoLista } from '../../../../compartilhado/esqueleto-lista/esqueleto-lista';
import { PilulaDp } from '../../../../compartilhado/pilula-status/pilula-status';
import {
  rotuloEstado,
  rotuloModulos,
  rotuloPapel,
  podeDesativar,
  podeReativar,
  podeReenviarConvite,
  type Usuario,
} from '../../dominio/usuario';
import { formatarExpiracao, tomDoEstado } from '../rotulos-usuarios';
import { DialogoNovoUsuario } from './dialogo-novo-usuario/dialogo-novo-usuario';
import { DialogoEditarUsuario } from './dialogo-editar-usuario/dialogo-editar-usuario';
import { DialogoDesativarUsuario } from './dialogo-desativar-usuario/dialogo-desativar-usuario';
import { DialogoReativarUsuario } from './dialogo-reativar-usuario/dialogo-reativar-usuario';
import { TelaUsuariosService } from './tela-usuarios.service';

/** Usuários do escritório (só ADMIN; a guarda de rota e o servidor seguram o resto). */
@Component({
  selector: 'prax-tela-usuarios',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    Icone,
    AvisoErro,
    EsqueletoLista,
    PilulaDp,
    DialogoNovoUsuario,
    DialogoEditarUsuario,
    DialogoDesativarUsuario,
    DialogoReativarUsuario,
  ],
  providers: [TelaUsuariosService],
  templateUrl: './tela-usuarios.html',
  styleUrl: './tela-usuarios.scss',
})
export class TelaUsuarios implements OnInit {
  protected readonly servico = inject(TelaUsuariosService);

  protected readonly rotuloEstado = rotuloEstado;
  protected readonly rotuloPapel = rotuloPapel;
  protected readonly rotuloModulos = rotuloModulos;
  protected readonly tomDoEstado = tomDoEstado;
  protected readonly formatarExpiracao = formatarExpiracao;
  protected readonly podeDesativar = podeDesativar;
  protected readonly podeReenviarConvite = podeReenviarConvite;
  protected readonly podeReativar = podeReativar;

  ngOnInit(): void {
    void this.servico.atualizar();
  }

  protected reenviar(usuario: Usuario): void {
    void this.servico.reenviarConvite(usuario);
  }
}
