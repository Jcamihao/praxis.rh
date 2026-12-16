import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { AuditoriaService } from '../auditoria/auditoria.service';
import type { Ator } from '../comum/ator';
import { PessoasService } from '../pessoas/pessoas.service';
import { VinculosLeituraService } from '../pessoas/vinculos-leitura.service';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { formatarCnpj, mascararCpf } from './holerite-documentos';
import { montarHolerite } from './holerite-mapa';
import {
  HoleriteInvalidoError,
  MENSAGEM_HOLERITE_INVALIDO,
  validarHolerite,
} from './pdf/holerite-validacao';
import type { HoleriteJson } from './pdf/holerite-tipos';
import { pdfHolerite } from './pdf/holerite-pdf';

type Tx = Prisma.TransactionClient;

export const MENSAGEM_CPF_AUSENTE = 'cpf ausente';
const ESTADOS_COM_CALCULO = ['CALCULADA', 'FECHADA'] as const;

// Holerite de uma linha da folha. Monta, valida e gera a entrega DENTRO da transacao; so depois
// grava a LEU. Se a montagem, a validacao ou o PDF falhar, nada e auditado nem devolvido.
@Injectable()
export class HoleriteService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly auditoria: AuditoriaService,
    private readonly pessoas: PessoasService,
    private readonly vinculos: VinculosLeituraService,
  ) {}

  abrir(ator: Ator, linhaId: string): Promise<HoleriteJson> {
    return this.lerEAuditar(ator, linhaId, (holerite) => holerite);
  }

  pdf(
    ator: Ator,
    linhaId: string,
  ): Promise<{ bytes: Buffer; nomeArquivo: string }> {
    return this.lerEAuditar(ator, linhaId, (holerite) => ({
      bytes: pdfHolerite(holerite),
      nomeArquivo: `holerite-${holerite.competencia}-${linhaId.slice(0, 8)}.pdf`,
    }));
  }

  private lerEAuditar<T>(
    ator: Ator,
    linhaId: string,
    entregar: (holerite: HoleriteJson) => T,
  ): Promise<T> {
    return this.tenant.run(
      ator.escritorioId,
      async (tx) => {
        const holerite = await this.montar(tx, ator.escritorioId, linhaId);
        const entrega = recusandoSeInvalido(() => entregar(holerite));
        await this.auditoria.registrar(tx, ator, 'LEU', 'FolhaLinha', linhaId);
        return entrega;
      },
      { usuarioId: ator.usuarioId },
    );
  }

  private async montar(
    tx: Tx,
    escritorioId: string,
    linhaId: string,
  ): Promise<HoleriteJson> {
    const linha = await tx.folhaLinha.findFirst({
      where: { id: linhaId, escritorioId },
      select: {
        vinculoId: true,
        liquido: true,
        baseInss: true,
        baseIrrf: true,
        baseFgts: true,
        competencia: {
          select: {
            ano: true,
            mes: true,
            estado: true,
            empresa: { select: { nome: true, cnpj: true } },
          },
        },
        vinculo: { select: { pessoaId: true } },
        verbas: {
          select: { codigo: true, evento: true, valor: true, origens: true },
          orderBy: [{ codigo: 'asc' }, { id: 'asc' }],
        },
      },
    });
    if (!linha) throw new NotFoundException('linha nao encontrada');
    const { competencia } = linha;
    if (
      !(ESTADOS_COM_CALCULO as readonly string[]).includes(competencia.estado)
    ) {
      throw new ConflictException('competencia sem calculo');
    }
    const pessoa = await this.pessoas.dadosParaHolerite(
      tx,
      escritorioId,
      linha.vinculo.pessoaId,
    );
    const cpfMascarado = mascararCpf(pessoa.cpf);
    if (cpfMascarado === null) {
      throw new UnprocessableEntityException(MENSAGEM_CPF_AUSENTE);
    }
    const cnpj = formatarCnpj(competencia.empresa.cnpj);
    if (cnpj === null) {
      throw new UnprocessableEntityException(MENSAGEM_HOLERITE_INVALIDO);
    }
    const naData = await this.vinculos.valoresNaData(
      tx,
      escritorioId,
      linha.vinculoId,
      ultimoDiaDoMes(competencia.ano, competencia.mes),
    );
    return recusandoSeInvalido(() => {
      const holerite = montarHolerite({
        competencia: { ano: competencia.ano, mes: competencia.mes },
        estado: competencia.estado === 'FECHADA' ? 'FECHADA' : 'CALCULADA',
        empresa: { nome: competencia.empresa.nome, cnpj },
        empregado: { nome: pessoa.nome, cpfMascarado, cargo: naData.cargo },
        liquido: linha.liquido,
        bases: {
          inss: linha.baseInss,
          irrf: linha.baseIrrf,
          fgts: linha.baseFgts,
        },
        verbas: linha.verbas,
      });
      validarHolerite(holerite);
      return holerite;
    });
  }
}

// Qualquer recusa de conteudo (verba sem rotulo, resumo, limite, elemento que nao cabe) vira 422
// com a mesma mensagem fixa, sem eco de dado.
function recusandoSeInvalido<T>(montar: () => T): T {
  try {
    return montar();
  } catch (erro) {
    if (erro instanceof HoleriteInvalidoError) {
      throw new UnprocessableEntityException(MENSAGEM_HOLERITE_INVALIDO);
    }
    throw erro;
  }
}

// Ultimo dia civil do mes da competencia (fev bissexto, meses de 30 e 31 dias). Formato AAAA-MM-DD.
export function ultimoDiaDoMes(ano: number, mes: number): string {
  const dia = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  return `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}
