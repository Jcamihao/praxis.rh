import { Injectable, Logger } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import {
  aadDe,
  CriptografiaService,
} from '../criptografia/criptografia.service';
import {
  type Banco,
  type CampoFolha,
  type DadosFolhaEntrada,
  type Dependente,
  type Escolaridade,
  validarDadosFolha,
} from './folha-candidato-regras';

type Tx = Prisma.TransactionClient;

export const TABELA_FOLHA_CANDIDATO = 'FolhaCandidato';

// Dados de folha em claro. Coluna vazia = null.
export type DadosFolha = {
  pis: string | null;
  banco: Banco | null;
  dependentes: Dependente[] | null;
  escolaridade: Escolaridade | null;
};

// Recibo do que foi gravado: nomes dos campos, nunca os valores.
export type ReciboFolha = { gravados: CampoFolha[] };

type CampoCifrado = Exclude<CampoFolha, 'escolaridade'>;

const COLUNA_CIFRADA: Record<CampoCifrado, string> = {
  pis: 'pisCifrado',
  banco: 'bancoCifrado',
  dependentes: 'dependentesCifrado',
};

const SELECAO = {
  id: true,
  pisCifrado: true,
  bancoCifrado: true,
  dependentesCifrado: true,
  escolaridade: true,
} as const;

const VAZIO: DadosFolha = {
  pis: null,
  banco: null,
  dependentes: null,
  escolaridade: null,
};

// Unico lugar que grava e le FolhaCandidato. Roda dentro da transacao do chamador.
@Injectable()
export class FolhaCandidatoRepositorio {
  private readonly logger = new Logger(FolhaCandidatoRepositorio.name);

  constructor(private readonly criptografia: CriptografiaService) {}

  // Valida tudo antes de gravar: um campo invalido nao grava nada. Chave ausente nao mexe; null limpa.
  async salvar(
    tx: Tx,
    escritorioId: string,
    pessoaId: string,
    dados: DadosFolhaEntrada,
  ): Promise<ReciboFolha> {
    const validados = validarDadosFolha(dados);
    const gravados = Object.keys(validados) as CampoFolha[];
    if (gravados.length === 0) return { gravados };
    const existente = await tx.folhaCandidato.findFirst({
      where: { escritorioId, pessoaId },
      select: { id: true },
    });
    // O id entra no AAD: na troca de linha ele e o mesmo de antes.
    const id = existente?.id ?? randomUUID();
    const colunas = this.colunasDe(escritorioId, id, validados);
    if (existente === null) {
      await tx.folhaCandidato.create({
        data: { id, escritorioId, pessoaId, ...colunas },
      });
    } else {
      await tx.folhaCandidato.update({ where: { id }, data: colunas });
    }
    return { gravados };
  }

  // Sem linha = todos os campos vazios.
  async ler(
    tx: Tx,
    escritorioId: string,
    pessoaId: string,
  ): Promise<DadosFolha> {
    const linha = await tx.folhaCandidato.findFirst({
      where: { escritorioId, pessoaId },
      select: SELECAO,
    });
    if (linha === null) return { ...VAZIO };
    return {
      pis: this.decifrar<string>(
        escritorioId,
        linha.id,
        'pis',
        linha.pisCifrado,
      ),
      banco: this.decifrar<Banco>(
        escritorioId,
        linha.id,
        'banco',
        linha.bancoCifrado,
      ),
      dependentes: this.decifrar<Dependente[]>(
        escritorioId,
        linha.id,
        'dependentes',
        linha.dependentesCifrado,
      ),
      escolaridade: linha.escolaridade as Escolaridade | null,
    };
  }

  private colunasDe(
    escritorioId: string,
    id: string,
    validados: Record<string, unknown>,
  ): Record<string, string | null> {
    const colunas: Record<string, string | null> = {};
    if ('escolaridade' in validados) {
      colunas.escolaridade = (validados.escolaridade as string | null) ?? null;
    }
    for (const campo of Object.keys(COLUNA_CIFRADA) as CampoCifrado[]) {
      if (!(campo in validados)) continue;
      colunas[COLUNA_CIFRADA[campo]] = this.cifrarOuNulo(
        escritorioId,
        id,
        campo,
        validados[campo],
      );
    }
    return colunas;
  }

  private cifrarOuNulo(
    escritorioId: string,
    id: string,
    campo: CampoCifrado,
    valor: unknown,
  ): string | null {
    if (valor === null) return null;
    const texto = typeof valor === 'string' ? valor : JSON.stringify(valor);
    return this.criptografia.cifrar(
      escritorioId,
      texto,
      this.aad(campo, id, escritorioId),
    );
  }

  private decifrar<T>(
    escritorioId: string,
    id: string,
    campo: CampoCifrado,
    cifrado: string | null,
  ): T | null {
    if (cifrado === null) return null;
    try {
      const texto = this.criptografia.decifrar(
        escritorioId,
        cifrado,
        this.aad(campo, id, escritorioId),
      );
      return (campo === 'pis' ? texto : JSON.parse(texto)) as T;
    } catch {
      // So coluna e linha: nunca o valor nem a mensagem do erro. Uma coluna ruim nao derruba o GET.
      this.logger.warn(
        `coluna ${COLUNA_CIFRADA[campo]} ilegivel na linha ${id}`,
      );
      return null;
    }
  }

  private aad(campo: CampoCifrado, id: string, escritorioId: string): string {
    return aadDe(
      TABELA_FOLHA_CANDIDATO,
      COLUNA_CIFRADA[campo],
      id,
      escritorioId,
    );
  }
}
