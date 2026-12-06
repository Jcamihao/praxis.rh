// Transacao falsa da tabela Arquivo, em memoria, para os unitarios. findFirst e deleteMany HONRAM o
// where recebido: se o codigo deixar escritorioId de fora, a linha de outro escritorio aparece e o
// teste cai. Os padroes do banco (conteudoCifrado NULL, local POSTGRES) valem quando o create omite.
export interface LinhaArquivo {
  id: string;
  escritorioId: string;
  conteudoCifrado: Buffer | null;
  local: string;
  criadoEm: Date;
}

interface DadosCriacao {
  id: string;
  escritorioId: string;
  conteudoCifrado?: Buffer;
  local?: string;
}

interface Where {
  id: string;
  escritorioId: string;
}

export function montarTxArquivo() {
  const linhas: LinhaArquivo[] = [];
  const create = jest.fn(({ data }: { data: DadosCriacao }) => {
    const linha: LinhaArquivo = {
      conteudoCifrado: null,
      local: 'POSTGRES',
      ...data,
      criadoEm: new Date(),
    };
    linhas.push(linha);
    return Promise.resolve(linha);
  });
  const findFirst = jest.fn(({ where }: { where: Where }) =>
    Promise.resolve(
      linhas.find(
        (l) => l.id === where.id && l.escritorioId === where.escritorioId,
      ) ?? null,
    ),
  );
  const deleteMany = jest.fn(({ where }: { where: Where }) => {
    const antes = linhas.length;
    for (let i = linhas.length - 1; i >= 0; i--) {
      const l = linhas[i];
      if (l.id === where.id && l.escritorioId === where.escritorioId) {
        linhas.splice(i, 1);
      }
    }
    return Promise.resolve({ count: antes - linhas.length });
  });
  const tx = { arquivo: { create, findFirst, deleteMany } };
  return { tx: tx as never, linhas, create, findFirst, deleteMany };
}
