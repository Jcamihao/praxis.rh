// Porta de objetos binarios (bytes cifrados). Quem usa fala so com esta interface; o adaptador
// concreto (MinIO) fica atras dela.
export const REPOSITORIO_OBJETOS = 'REPOSITORIO_OBJETOS';

export interface ObjetoListado {
  chave: string;
  modificadoEm: Date;
}

export interface RepositorioObjetos {
  colocar(chave: string, dados: Buffer): Promise<void>;
  // Devolve os bytes, ou null se a chave nao existe.
  obter(chave: string): Promise<Buffer | null>;
  remover(chave: string): Promise<void>;
  listar(prefixo?: string): AsyncIterable<ObjetoListado>;
}
