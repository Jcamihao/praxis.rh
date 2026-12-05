import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { diaCivil, hojeEmSaoPaulo } from '../comum/datas';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { diaCivilValido } from '../pessoas/regras';
import { FeriadoDto } from './dto';
import { type Relogio, RELOGIO } from './relogio';
import { diaParaData } from './regras/datas-banco';

export type FeriadoDtoResposta = { id: string; dia: string; nome: string };

const CODIGO_UNICO_VIOLADO = 'P2002';

// Feriados e pontes do escritorio (cadastro manual, sem tabela oficial).
@Injectable()
export class FeriadosService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly auditoria: AuditoriaService,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  listar(
    escritorioId: string,
    ano?: number,
  ): Promise<{ itens: FeriadoDtoResposta[] }> {
    const alvo = ano ?? Number(hojeEmSaoPaulo(this.relogio()).slice(0, 4));
    return this.tenant.run(escritorioId, async (tx) => {
      const linhas = await tx.diaNaoUtil.findMany({
        where: {
          escritorioId,
          dia: {
            gte: diaParaData(`${alvo}-01-01`),
            lte: diaParaData(`${alvo}-12-31`),
          },
        },
        orderBy: { dia: 'asc' },
        select: { id: true, dia: true, nome: true },
      });
      return {
        itens: linhas.map((l) => ({
          id: l.id,
          dia: diaCivil(l.dia),
          nome: l.nome,
        })),
      };
    });
  }

  criar(
    escritorioId: string,
    usuarioId: string,
    dto: FeriadoDto,
  ): Promise<FeriadoDtoResposta> {
    const dia = diaCivilValido(dto.dia, 'dia');
    const id = randomUUID();
    return this.tenant
      .run(
        escritorioId,
        async (tx) => {
          await tx.diaNaoUtil.create({
            data: { id, escritorioId, dia: diaParaData(dia), nome: dto.nome },
          });
          await this.auditoria.registrar(
            tx,
            { escritorioId, usuarioId },
            'CRIOU',
            'DiaNaoUtil',
            id,
          );
          return { id, dia, nome: dto.nome };
        },
        { usuarioId },
      )
      .catch((erro: unknown) => {
        if ((erro as { code?: string })?.code === CODIGO_UNICO_VIOLADO) {
          throw new ConflictException('dia ja cadastrado');
        }
        throw erro;
      });
  }

  excluir(escritorioId: string, usuarioId: string, id: string): Promise<void> {
    return this.tenant.run(
      escritorioId,
      async (tx) => {
        const { count } = await tx.diaNaoUtil.deleteMany({
          where: { id, escritorioId },
        });
        if (count !== 1) throw new NotFoundException('nao encontrado');
        await this.auditoria.registrar(
          tx,
          { escritorioId, usuarioId },
          'EXCLUIU',
          'DiaNaoUtil',
          id,
        );
      },
      { usuarioId },
    );
  }
}
