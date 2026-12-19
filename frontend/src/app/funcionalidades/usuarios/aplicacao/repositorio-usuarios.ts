import type {
  AlteracaoUsuario,
  DadosNovoUsuario,
  EstadoUsuario,
  ResponsavelUsuario,
  Usuario,
} from '../dominio/usuario';

export type ReciboNovoUsuario = {
  id: string;
  estado: EstadoUsuario;
  email: string;
};
export type ReciboConvite = { estado: EstadoUsuario };

/** Porta dos usuários do escritório. O front fala com o backend só por aqui. */
export abstract class RepositorioUsuarios {
  abstract listar(): Promise<Usuario[]>;
  abstract criar(novo: DadosNovoUsuario): Promise<ReciboNovoUsuario>;
  abstract alterar(id: string, alteracao: AlteracaoUsuario): Promise<void>;
  abstract reenviarConvite(id: string): Promise<ReciboConvite>;
  abstract reativar(id: string): Promise<ReciboConvite>;
  abstract listarResponsaveis(): Promise<ResponsavelUsuario[]>;
}
