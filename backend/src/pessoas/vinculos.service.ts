import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { diaCivil } from '../comum/datas';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { AtualizarVinculoDto, CriarVinculoDto } from './dto';
import { exigirGestorValido } from './gestor-regras';
import {
  areaValida,
  cargoValido,
  desligamentoAposAdmissao,
  diaCivilValido,
  diaComoData,
} from './regras';
import {
  SELECAO_VINCULO,
  vinculoParaDto,
  type VinculoDto,
} from './vinculo-dto';

type Tx = Prisma.TransactionClient;

const CODIGO_UNICO_VIOLADO = 'P2002';
const MSG_ATIVO_REPETIDO = 'ja existe vinculo ativo nesta empresa';

// Mensagens fixas: nunca ecoam id, nome ou data digitada.
function codigoUnico(erro: unknown): boolean {
  return (
    typeof erro === 'object' &&
    erro !== null &&
    (erro as { code?: unknown }).code === CODIGO_UNICO_VIOLADO
  );
}

async function exigirPessoa(tx: Tx, escritorioId: string, pessoaId: string) {
  const achada = await tx.pessoa.findFirst({
    where: { id: pessoaId, escritorioId },
    select: { id: true },
  });
  if (!achada) throw new NotFoundException('nao encontrado');
}

async function exigirEmpresa(tx: Tx, escritorioId: string, empresaId: string) {
  const achada = await tx.empresaCliente.findFirst({
    where: { id: empresaId, escritorioId },
    select: { id: true },
  });
  if (!achada) throw new NotFoundException('nao encontrado');
}

// Vinculo manual de trabalho: pessoa, empresa e (se houver) admissao, todos do mesmo escritorio.
// Um ATIVO por pessoa e empresa; uma admissao gera no maximo um vinculo.
@Injectable()
export class VinculosService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly auditoria: AuditoriaService,
  ) {}

  async criar(
    escritorioId: string,
    usuarioId: string,
    pessoaId: string,
    dto: CriarVinculoDto,
  ): Promise<VinculoDto> {
    const cargo = cargoValido(dto.cargo);
    const dataAdmissao = diaCivilValido(dto.dataAdmissao, 'dataAdmissao');
    const id = randomUUID();
    const agora = new Date();
    try {
      return await this.tenant.run(
        escritorioId,
        async (tx) => {
          await exigirPessoa(tx, escritorioId, pessoaId);
          await exigirEmpresa(tx, escritorioId, dto.empresaClienteId);
          if (dto.admissaoId !== undefined) {
            await this.exigirAdmissaoDoVinculo(
              tx,
              escritorioId,
              dto.admissaoId,
              pessoaId,
              dto.empresaClienteId,
            );
          }
          const ativo = await tx.vinculo.findFirst({
            where: {
              escritorioId,
              pessoaId,
              empresaClienteId: dto.empresaClienteId,
              dataDesligamento: null,
            },
            select: { id: true },
          });
          if (ativo) throw new ConflictException(MSG_ATIVO_REPETIDO);
          const gestorVinculoId = dto.gestorVinculoId ?? null;
          if (gestorVinculoId !== null) {
            await this.exigirGestor(
              tx,
              escritorioId,
              { id, empresaClienteId: dto.empresaClienteId },
              gestorVinculoId,
            );
          }
          const criado = await tx.vinculo.create({
            data: {
              id,
              escritorioId,
              pessoaId,
              empresaClienteId: dto.empresaClienteId,
              cargo,
              dataAdmissao: diaComoData(dataAdmissao),
              admissaoId: dto.admissaoId ?? null,
              area: dto.area === undefined ? null : areaValida(dto.area),
              gestorVinculoId,
              criadoPorId: usuarioId,
            },
            select: SELECAO_VINCULO,
          });
          await this.auditoria.registrar(
            tx,
            { escritorioId, usuarioId },
            'CRIOU',
            'Vinculo',
            id,
          );
          return vinculoParaDto(criado, agora);
        },
        { usuarioId },
      );
    } catch (erro) {
      if (codigoUnico(erro)) throw new ConflictException('vinculo ja existe');
      throw erro;
    }
  }

  // cargo, dataDesligamento, area e/ou gestorVinculoId. Corpo sem nenhum deles = 400.
  async atualizar(
    escritorioId: string,
    usuarioId: string,
    vinculoId: string,
    dto: AtualizarVinculoDto,
  ): Promise<VinculoDto> {
    if (
      dto.cargo === undefined &&
      dto.dataDesligamento === undefined &&
      dto.area === undefined &&
      dto.gestorVinculoId === undefined
    ) {
      throw new BadRequestException('nada para alterar');
    }
    const cargo = dto.cargo === undefined ? undefined : cargoValido(dto.cargo);
    const area = dto.area === undefined ? undefined : areaValida(dto.area);
    const desligamento =
      dto.dataDesligamento === undefined || dto.dataDesligamento === null
        ? dto.dataDesligamento
        : diaCivilValido(dto.dataDesligamento, 'dataDesligamento');
    const agora = new Date();
    try {
      return await this.tenant.run(
        escritorioId,
        async (tx) => {
          const atual = await tx.vinculo.findFirst({
            where: { id: vinculoId, escritorioId },
            select: SELECAO_VINCULO,
          });
          if (!atual) throw new NotFoundException('nao encontrado');
          if (typeof desligamento === 'string') {
            desligamentoAposAdmissao(
              diaCivil(atual.dataAdmissao),
              desligamento,
            );
          }
          if (desligamento === null && atual.dataDesligamento !== null) {
            await this.exigirSemOutroAtivo(tx, escritorioId, atual, vinculoId);
          }
          if (typeof dto.gestorVinculoId === 'string') {
            await this.exigirGestor(
              tx,
              escritorioId,
              { id: vinculoId, empresaClienteId: atual.empresaClienteId },
              dto.gestorVinculoId,
            );
          }
          const dados: Prisma.VinculoUncheckedUpdateManyInput = {};
          if (cargo !== undefined) dados.cargo = cargo;
          if (area !== undefined) dados.area = area;
          if (dto.gestorVinculoId !== undefined) {
            dados.gestorVinculoId = dto.gestorVinculoId;
          }
          if (desligamento !== undefined) {
            dados.dataDesligamento =
              desligamento === null ? null : diaComoData(desligamento);
          }
          const { count } = await tx.vinculo.updateMany({
            where: { id: vinculoId, escritorioId },
            data: dados,
          });
          if (count !== 1) throw new NotFoundException('nao encontrado');
          await this.auditoria.registrar(
            tx,
            { escritorioId, usuarioId },
            'ALTEROU',
            'Vinculo',
            vinculoId,
          );
          const depois = await tx.vinculo.findFirstOrThrow({
            where: { id: vinculoId, escritorioId },
            select: SELECAO_VINCULO,
          });
          return vinculoParaDto(depois, agora);
        },
        { usuarioId },
      );
    } catch (erro) {
      if (codigoUnico(erro)) throw new ConflictException(MSG_ATIVO_REPETIDO);
      throw erro;
    }
  }

  // Gestor: mesmo escritorio (404 se nao existe), mesma empresa e sem ciclo (422).
  private async exigirGestor(
    tx: Tx,
    escritorioId: string,
    vinculo: { id: string; empresaClienteId: string },
    gestorId: string,
  ): Promise<void> {
    const gestor = await tx.vinculo.findFirst({
      where: { id: gestorId, escritorioId },
      select: { empresaClienteId: true, gestorVinculoId: true },
    });
    exigirGestorValido(vinculo, gestorId, gestor);
  }

  // Admissao de outro escritorio = 404 generico. Admissao de outra pessoa ou empresa = 422.
  private async exigirAdmissaoDoVinculo(
    tx: Tx,
    escritorioId: string,
    admissaoId: string,
    pessoaId: string,
    empresaClienteId: string,
  ): Promise<void> {
    const admissao = await tx.admissao.findFirst({
      where: { id: admissaoId, escritorioId },
      select: { pessoaId: true, empresaClienteId: true },
    });
    if (!admissao) throw new NotFoundException('nao encontrado');
    if (
      admissao.pessoaId !== pessoaId ||
      admissao.empresaClienteId !== empresaClienteId
    ) {
      throw new UnprocessableEntityException(
        'admissao nao corresponde a pessoa e a empresa',
      );
    }
    const ja = await tx.vinculo.findFirst({
      where: { escritorioId, admissaoId },
      select: { id: true },
    });
    if (ja) throw new ConflictException('admissao ja tem vinculo');
  }

  // Reativar: nao pode haver outro ATIVO da mesma pessoa na mesma empresa.
  private async exigirSemOutroAtivo(
    tx: Tx,
    escritorioId: string,
    atual: { pessoaId: string; empresaClienteId: string },
    vinculoId: string,
  ): Promise<void> {
    const outro = await tx.vinculo.findFirst({
      where: {
        escritorioId,
        pessoaId: atual.pessoaId,
        empresaClienteId: atual.empresaClienteId,
        dataDesligamento: null,
        NOT: { id: vinculoId },
      },
      select: { id: true },
    });
    if (outro) throw new ConflictException(MSG_ATIVO_REPETIDO);
  }
}
