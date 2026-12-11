export type TipoFormulario = 'aviso' | 'contratar';

export type EnderecosFormularios = Readonly<Record<TipoFormulario, string>>;
