import { diaCivil } from '../comum/datas';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { hojeEmSaoPaulo } from '../comum/datas';
import { validarCpf } from '../comum/documentos-br';
import { normalizarParaBusca } from '../comum/normalizar-busca';
import { CriptografiaService } from '../criptografia/criptografia.service';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import {
  aadDaPessoa,
  CAMPOS_CANDIDATO,
  type CampoCandidato,
  type CampoCifrado,
} from './campos';

type Tx = Prisma.TransactionClient;

export type DadosCandidato = Record<CampoCandidato, string>;
export type DadosPessoa = {
  id: string;
  nome: string;
} & Partial<DadosCandidato>;
export type PessoaResumo = { id: string; nome: string };

const LIMITE_LIDAS = 500;
const LIMITE_RESULTADOS = 50;
const TAMANHO_TEXTO = 200;
const TELEFONE_RE = /^\d{8,15}$/;
const DATA_RE = /^\d{4}-\d{2}-\d{2}$/;
const SELECAO_LEITURA = {
  id: true,
  nome: true,
  cpf: true,
  rg: true,
  nascimento: true,
  endereco: true,
  telefone: true,
} as const;

// As mensagens nunca trazem o valor digitado.
function textoValido(valor: string, campo: string): string {
  const limpo = valor.trim();
  if (limpo === '' || limpo.length > TAMANHO_TEXTO) {
    throw new BadRequestException(`${campo} invalido`);
  }
  return limpo;
}

function telefoneValido(valor: string): string {
  const digitos = valor.replace(/[\s().-]/g, '');
  if (!TELEFONE_RE.test(digitos)) {
    throw new BadRequestException('telefone invalido');
  }
  return digitos;
}

// Formato AAAA-MM-DD (400); data inexistente, como 2026-02-30, ou que nao e passada (422).
function nascimentoValido(valor: string): string {
  if (!DATA_RE.test(valor))
    throw new BadRequestException('nascimento invalido');
  const data = new Date(`${valor}T00:00:00Z`);
  if (Number.isNaN(data.getTime()) || diaCivil(data) !== valor) {
    throw new UnprocessableEntityException('nascimento invalido');
  }
  if (valor >= hojeEmSaoPaulo()) {
    throw new UnprocessableEntityException('nascimento deve ser data passada');
  }
  return valor;
}

function validarDados(dados: DadosCandidato): DadosCandidato {
  return {
    cpf: validarCpf(dados.cpf),
    rg: textoValido(dados.rg, 'rg'),
    nascimento: nascimentoValido(dados.nascimento),
    endereco: textoValido(dados.endereco, 'endereco'),
    telefone: telefoneValido(dados.telefone),
  };
}

@Injectable()
export class PessoasService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly auditoria: AuditoriaService,
    private readonly criptografia: CriptografiaService,
  ) {}

  // O id e gerado antes de cifrar: ele entra no AAD do nome.
  criar(
    escritorioId: string,
    usuarioId: string,
    nome: string,
  ): Promise<PessoaResumo> {
    const id = randomUUID();
    return this.tenant.run(
      escritorioId,
      async (tx) => {
        await tx.pessoa.create({
          data: {
            id,
            escritorioId,
            nome: this.cifrar(escritorioId, id, 'nome', nome),
          },
        });
        await this.auditoria.registrar(
          tx,
          { escritorioId, usuarioId },
          'CRIOU',
          'Pessoa',
          id,
        );
        return { id, nome };
      },
      { usuarioId },
    );
  }

  // Valida, cifra e grava so os campos do candidato, na transacao de quem chama.
  async salvarDados(
    tx: Tx,
    escritorioId: string,
    pessoaId: string,
    dados: DadosCandidato,
  ): Promise<void> {
    const validos = validarDados(dados);
    const cifrados = {} as DadosCandidato;
    for (const campo of CAMPOS_CANDIDATO) {
      cifrados[campo] = this.cifrar(
        escritorioId,
        pessoaId,
        campo,
        validos[campo],
      );
    }
    const { count } = await tx.pessoa.updateMany({
      where: { id: pessoaId, escritorioId },
      data: cifrados,
    });
    if (count !== 1) throw new NotFoundException('nao encontrado');
  }

  async ler(
    tx: Tx,
    escritorioId: string,
    pessoaId: string,
  ): Promise<DadosPessoa> {
    const linha = await tx.pessoa.findFirst({
      where: { id: pessoaId, escritorioId },
      select: SELECAO_LEITURA,
    });
    if (!linha) throw new NotFoundException('nao encontrado');
    const dados: DadosPessoa = {
      id: linha.id,
      nome: this.decifrar(escritorioId, linha.id, 'nome', linha.nome),
    };
    for (const campo of CAMPOS_CANDIDATO) {
      const valor = linha[campo];
      if (valor !== null) {
        dados[campo] = this.decifrar(escritorioId, linha.id, campo, valor);
      }
    }
    return dados;
  }

  // So o nome, de varias pessoas, numa consulta. A busca usa este caminho: nao decifra os outros campos.
  async lerNomes(
    tx: Tx,
    escritorioId: string,
    pessoaIds: string[],
  ): Promise<Map<string, string>> {
    const linhas = await tx.pessoa.findMany({
      where: { escritorioId, id: { in: pessoaIds } },
      select: { id: true, nome: true },
    });
    return new Map(
      linhas.map((l) => [
        l.id,
        this.decifrar(escritorioId, l.id, 'nome', l.nome),
      ]),
    );
  }

  // Le as mais recentes (teto de LIMITE_LIDAS), decifra o nome e filtra. Termo vazio acha todas.
  buscar(escritorioId: string, termo: string): Promise<PessoaResumo[]> {
    const alvo = normalizarParaBusca(termo);
    return this.tenant.run(escritorioId, async (tx) => {
      const linhas = await tx.pessoa.findMany({
        where: { escritorioId },
        orderBy: [{ criadoEm: 'desc' }, { id: 'desc' }],
        take: LIMITE_LIDAS,
        select: { id: true, nome: true },
      });
      const achados: PessoaResumo[] = [];
      for (const linha of linhas) {
        if (achados.length === LIMITE_RESULTADOS) break;
        const nome = this.decifrar(escritorioId, linha.id, 'nome', linha.nome);
        if (normalizarParaBusca(nome).includes(alvo)) {
          achados.push({ id: linha.id, nome });
        }
      }
      return achados;
    });
  }

  private cifrar(
    escritorioId: string,
    pessoaId: string,
    campo: CampoCifrado,
    valor: string,
  ): string {
    return this.criptografia.cifrar(
      escritorioId,
      valor,
      aadDaPessoa(campo, pessoaId, escritorioId),
    );
  }

  private decifrar(
    escritorioId: string,
    pessoaId: string,
    campo: CampoCifrado,
    valor: string,
  ): string {
    return this.criptografia.decifrar(
      escritorioId,
      valor,
      aadDaPessoa(campo, pessoaId, escritorioId),
    );
  }
}

// Dados do candidato completos: os cinco campos preenchidos (o nome e sempre gravado).
export function dadosPreenchidos(dados: DadosPessoa): boolean {
  return CAMPOS_CANDIDATO.every((campo) => (dados[campo] ?? '') !== '');
}
