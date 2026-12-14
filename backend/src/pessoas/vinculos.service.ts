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
import { diaCivil, hojeEmSaoPaulo } from '../comum/datas';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { AtualizarVinculoDto, CriarVinculoDto } from './dto';
import {
  estabilidadeAteDaData,
  motivoJustaCausaValido,
} from './estabilidade-maternidade';
import {
  EstabilidadeRepositorio,
  type ExcecaoGravada,
  type PedidoExcecao,
} from './estabilidade.repositorio';
import {
  AvisoPrevioRepositorio,
  type AvisoPrevioDto,
} from './aviso-previo.repositorio';
import { exigirAvisoCoerente } from './aviso-previo-regras';
import { exigirGestorValido } from './gestor-regras';
import {
  alteracoesPrevistas,
  exigirVigenciaDaAlteracao,
  type AlteracaoPrevista,
} from './vinculo-alteracao-regras';
import {
  areaValida,
  cargoValido,
  desligamentoAposAdmissao,
  diaCivilValido,
  diaComoData,
} from './regras';
import {
  alteracaoParaDto,
  SELECAO_ALTERACAO,
  SELECAO_VINCULO,
  vinculoParaDto,
  type LinhaAlteracao,
  type VinculoAtualizadoDto,
  type VinculoDto,
} from './vinculo-dto';

type Tx = Prisma.TransactionClient;

const CODIGO_UNICO_VIOLADO = 'P2002';
const MSG_ATIVO_REPETIDO = 'ja existe vinculo ativo nesta empresa';
const MSG_ESTABILIDADE = 'vinculo em estabilidade de maternidade';
const MSG_MOTIVO_JUSTA_CAUSA = 'motivo da justa causa obrigatorio';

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
    private readonly estabilidade: EstabilidadeRepositorio,
    private readonly avisos: AvisoPrevioRepositorio,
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

  // cargo, dataDesligamento, area, gestorVinculoId e/ou vigenteDesde. Corpo sem nenhum dos quatro = 400.
  // Cargo, area e gestor alterados viram VinculoAlteracao na MESMA transacao do UPDATE.
  async atualizar(
    escritorioId: string,
    usuarioId: string,
    vinculoId: string,
    dto: AtualizarVinculoDto,
  ): Promise<VinculoAtualizadoDto> {
    if (
      dto.cargo === undefined &&
      dto.dataDesligamento === undefined &&
      dto.area === undefined &&
      dto.gestorVinculoId === undefined
    ) {
      throw new BadRequestException('nada para alterar');
    }
    if (dto.motivoJustaCausa !== undefined && dto.justaCausa !== true) {
      throw new BadRequestException('motivo sem justa causa');
    }
    if (
      dto.avisoPrevio !== undefined &&
      (dto.dataDesligamento === undefined || dto.dataDesligamento === null)
    ) {
      throw new BadRequestException('aviso previo exige desligamento');
    }
    const cargo = dto.cargo === undefined ? undefined : cargoValido(dto.cargo);
    const area = dto.area === undefined ? undefined : areaValida(dto.area);
    const desligamento =
      dto.dataDesligamento === undefined || dto.dataDesligamento === null
        ? dto.dataDesligamento
        : diaCivilValido(dto.dataDesligamento, 'dataDesligamento');
    const vigenteDesde =
      dto.vigenteDesde === undefined
        ? undefined
        : diaCivilValido(dto.vigenteDesde, 'vigenteDesde');
    const agora = new Date();
    const hoje = hojeEmSaoPaulo(agora);
    try {
      return await this.tenant.run(
        escritorioId,
        async (tx) => {
          await this.travarVinculo(tx, escritorioId, vinculoId);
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
          if (
            dto.avisoPrevio !== undefined &&
            typeof desligamento === 'string'
          ) {
            exigirAvisoCoerente(
              {
                tipo: dto.avisoPrevio.tipo,
                inicio: diaCivilValido(
                  dto.avisoPrevio.inicio,
                  'inicio do aviso',
                ),
                fim: diaCivilValido(dto.avisoPrevio.fim, 'fim do aviso'),
                reducao: dto.avisoPrevio.reducao ?? 'NENHUMA',
              },
              {
                dataAdmissao: diaCivil(atual.dataAdmissao),
                dataDesligamento: desligamento,
              },
            );
          }
          const excecaoPedida = await this.exigirEstabilidade(
            tx,
            escritorioId,
            vinculoId,
            dto,
            desligamento,
            atual.dataDesligamento,
          );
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
          const previstas = alteracoesPrevistas(
            {
              cargo: atual.cargo,
              area: atual.area,
              gestorVinculoId: atual.gestorVinculoId,
            },
            { cargo, area, gestorVinculoId: dto.gestorVinculoId },
          );
          const vigencia = vigenteDesde ?? hoje;
          await this.exigirVigencias(
            tx,
            { escritorioId, vinculoId },
            previstas,
            {
              vigencia,
              hoje,
              dataAdmissao: diaCivil(atual.dataAdmissao),
              dataDesligamento:
                desligamento === undefined
                  ? atual.dataDesligamento === null
                    ? null
                    : diaCivil(atual.dataDesligamento)
                  : desligamento,
            },
          );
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
          const gravadas = await this.gravarAlteracoes(
            tx,
            { escritorioId, usuarioId, vinculoId },
            previstas,
            vigencia,
          );
          await this.auditoria.registrar(
            tx,
            { escritorioId, usuarioId },
            'ALTEROU',
            'Vinculo',
            vinculoId,
          );
          const aviso = await this.tratarAvisoPrevio(
            tx,
            { escritorioId, usuarioId, vinculoId },
            dto,
            { desligamento, desligadoAntes: atual.dataDesligamento !== null },
          );
          const excecao =
            excecaoPedida === null
              ? null
              : await this.gravarExcecao(
                  tx,
                  { escritorioId, usuarioId, vinculoId },
                  excecaoPedida,
                );
          const depois = await tx.vinculo.findFirstOrThrow({
            where: { id: vinculoId, escritorioId },
            select: SELECAO_VINCULO,
          });
          return {
            ...vinculoParaDto(depois, agora),
            alteracoes: gravadas.map(alteracaoParaDto),
            ...(excecao === null ? {} : { excecao }),
            ...(aviso === null ? {} : { avisoPrevio: aviso }),
          };
        },
        { usuarioId },
      );
    } catch (erro) {
      if (codigoUnico(erro)) throw new ConflictException(MSG_ATIVO_REPETIDO);
      throw erro;
    }
  }

  // Aviso previo na mesma transacao do desligamento: o do corpo substitui o que havia; reabrir
  // o vinculo (dataDesligamento null) remove o aviso. Sem aviso no corpo, o gravado fica como esta.
  private async tratarAvisoPrevio(
    tx: Tx,
    ator: { escritorioId: string; usuarioId: string; vinculoId: string },
    dto: AtualizarVinculoDto,
    situacao: {
      desligamento: string | null | undefined;
      desligadoAntes: boolean;
    },
  ): Promise<AvisoPrevioDto | null> {
    const { escritorioId, usuarioId, vinculoId } = ator;
    const alvo = { escritorioId, usuarioId };
    if (situacao.desligamento === null && situacao.desligadoAntes) {
      if (await this.avisos.remover(tx, escritorioId, vinculoId)) {
        await this.auditoria.registrar(
          tx,
          alvo,
          'EXCLUIU',
          'AvisoPrevio',
          vinculoId,
        );
      }
      return null;
    }
    if (dto.avisoPrevio === undefined) return null;
    const { aviso, substituiu } = await this.avisos.substituir(tx, {
      escritorioId,
      vinculoId,
      criadoPorId: usuarioId,
      aviso: {
        tipo: dto.avisoPrevio.tipo,
        inicio: dto.avisoPrevio.inicio,
        fim: dto.avisoPrevio.fim,
        reducao: dto.avisoPrevio.reducao ?? 'NENHUMA',
      },
    });
    await this.auditoria.registrar(
      tx,
      alvo,
      substituiu ? 'ALTEROU' : 'CRIOU',
      'AvisoPrevio',
      aviso.id,
    );
    return aviso;
  }

  // Desligar (ou mudar a data ja gravada) dentro da janela de estabilidade = 422. Bypass so com justa causa e motivo valido.
  private async exigirEstabilidade(
    tx: Tx,
    escritorioId: string,
    vinculoId: string,
    dto: AtualizarVinculoDto,
    desligamento: string | null | undefined,
    dataAtual: Date | null,
  ): Promise<PedidoExcecao | null> {
    if (typeof desligamento !== 'string') return null;
    if (dataAtual !== null && diaCivil(dataAtual) === desligamento) return null;
    const janelas = await this.estabilidade.janelas(
      tx,
      escritorioId,
      vinculoId,
    );
    const estabilidadeAte = estabilidadeAteDaData(desligamento, janelas);
    if (estabilidadeAte === null) return null;
    if (dto.justaCausa !== true) {
      throw new UnprocessableEntityException({
        statusCode: 422,
        message: MSG_ESTABILIDADE,
        estabilidadeAte,
      });
    }
    const motivo = motivoJustaCausaValido(dto.motivoJustaCausa);
    if (motivo === null) {
      throw new UnprocessableEntityException(MSG_MOTIVO_JUSTA_CAUSA);
    }
    return {
      dataDesligamento: desligamento,
      janelaFim: estabilidadeAte,
      motivo,
    };
  }

  // Excecao gravada na mesma transacao do desligamento. A auditoria nunca leva o motivo.
  private async gravarExcecao(
    tx: Tx,
    ator: { escritorioId: string; usuarioId: string; vinculoId: string },
    pedido: PedidoExcecao,
  ): Promise<ExcecaoGravada> {
    const gravada = await this.estabilidade.gravarExcecao(tx, {
      ...pedido,
      escritorioId: ator.escritorioId,
      vinculoId: ator.vinculoId,
      criadoPorId: ator.usuarioId,
    });
    await this.auditoria.registrar(
      tx,
      { escritorioId: ator.escritorioId, usuarioId: ator.usuarioId },
      'EXCECAO',
      'Vinculo',
      ator.vinculoId,
    );
    return gravada;
  }

  // Serializa escritas no mesmo vinculo: a segunda espera a primeira e le o valor ja gravado.
  private async travarVinculo(
    tx: Tx,
    escritorioId: string,
    vinculoId: string,
  ): Promise<void> {
    await tx.$queryRaw`SELECT "id" FROM "Vinculo" WHERE "id" = ${vinculoId} AND "escritorioId" = ${escritorioId} FOR NO KEY UPDATE`;
  }

  // Vigencia de cada campo alterado, antes de qualquer escrita (a transacao desfaz se falhar).
  private async exigirVigencias(
    tx: Tx,
    ancora: { escritorioId: string; vinculoId: string },
    previstas: AlteracaoPrevista[],
    datas: {
      vigencia: string;
      hoje: string;
      dataAdmissao: string;
      dataDesligamento: string | null;
    },
  ): Promise<void> {
    for (const previsao of previstas) {
      const ultima = await tx.vinculoAlteracao.findFirst({
        where: { ...ancora, campo: previsao.campo },
        orderBy: [{ vigenteDesde: 'desc' }, { sequencia: 'desc' }],
        select: { vigenteDesde: true },
      });
      exigirVigenciaDaAlteracao({
        vigenteDesde: datas.vigencia,
        hoje: datas.hoje,
        dataAdmissao: datas.dataAdmissao,
        ultimaVigencia: ultima ? diaCivil(ultima.vigenteDesde) : null,
        dataDesligamento: datas.dataDesligamento,
      });
    }
  }

  // Um evento por campo alterado. A ordem (sequencia) e atribuida pelo banco, dentro do lock.
  private async gravarAlteracoes(
    tx: Tx,
    ancora: { escritorioId: string; usuarioId: string; vinculoId: string },
    previstas: AlteracaoPrevista[],
    vigencia: string,
  ): Promise<LinhaAlteracao[]> {
    const gravadas: LinhaAlteracao[] = [];
    for (const previsao of previstas) {
      gravadas.push(
        await tx.vinculoAlteracao.create({
          data: {
            escritorioId: ancora.escritorioId,
            vinculoId: ancora.vinculoId,
            campo: previsao.campo,
            valorAnterior: previsao.valorAnterior,
            valorNovo: previsao.valorNovo,
            vigenteDesde: diaComoData(vigencia),
            criadoPorId: ancora.usuarioId,
          },
          select: SELECAO_ALTERACAO,
        }),
      );
    }
    return gravadas;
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
