import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { diaCivil, hojeEmSaoPaulo } from '../comum/datas';
import { CriptografiaService } from '../criptografia/criptografia.service';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { diaCivilValido } from '../pessoas/regras';
import { aadDoMotivoAjuste } from './campos';
import { AjusteBancoDto } from './dto';
import { type Relogio, RELOGIO } from './relogio';
import { diaParaData } from './regras/datas-banco';
import {
  PontoLeitura,
  saldoBancoDo,
  visaoDoVinculo,
  vinculosAtivosEm,
} from './ponto-leitura';
import { travarVinculo } from './vinculo-trava';

export type AjusteDto = {
  id: string;
  dia: string;
  minutos: number;
  motivo: string;
  criadoEm: string;
};

const LIMITE_AJUSTES = 200;

// Banco de horas: saldo da equipe (so vinculos ativos), e ajustes que so entram e saem (sem editar).
@Injectable()
export class BancoHorasService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly auditoria: AuditoriaService,
    private readonly criptografia: CriptografiaService,
    private readonly leitura: PontoLeitura,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  equipe(
    escritorioId: string,
    empresaClienteId?: string,
  ): Promise<{
    equipeMin: number;
    itens: { vinculoId: string; saldoMin: number }[];
  }> {
    const hoje = hojeEmSaoPaulo(this.relogio());
    return this.tenant.run(escritorioId, async (tx) => {
      const l = await this.leitura.carregar(
        tx,
        escritorioId,
        vinculosAtivosEm(hoje, empresaClienteId),
        hoje,
      );
      const itens = l.vinculos
        .map((v) => ({
          vinculoId: v.id,
          saldoMin: saldoBancoDo(visaoDoVinculo(l, v), hoje),
        }))
        .sort(
          (a, b) =>
            b.saldoMin - a.saldoMin || a.vinculoId.localeCompare(b.vinculoId),
        );
      return {
        equipeMin: itens.reduce((soma, i) => soma + i.saldoMin, 0),
        itens,
      };
    });
  }

  listarAjustes(
    escritorioId: string,
    vinculoId: string,
  ): Promise<{ itens: AjusteDto[] }> {
    return this.tenant.run(escritorioId, async (tx) => {
      const vinculo = await tx.vinculo.findFirst({
        where: { id: vinculoId, escritorioId },
        select: { id: true },
      });
      if (!vinculo) throw new NotFoundException('nao encontrado');
      const linhas = await tx.ajusteBancoHoras.findMany({
        where: { escritorioId, vinculoId },
        orderBy: [{ dia: 'desc' }, { criadoEm: 'desc' }, { id: 'desc' }],
        take: LIMITE_AJUSTES,
        select: {
          id: true,
          dia: true,
          minutos: true,
          motivo: true,
          criadoEm: true,
        },
      });
      return {
        itens: linhas.map((l) => ({
          id: l.id,
          dia: diaCivil(l.dia),
          minutos: l.minutos,
          motivo: this.criptografia.decifrar(
            escritorioId,
            l.motivo,
            aadDoMotivoAjuste(l.id, escritorioId),
          ),
          criadoEm: l.criadoEm.toISOString(),
        })),
      };
    });
  }

  criarAjuste(
    escritorioId: string,
    usuarioId: string,
    vinculoId: string,
    dto: AjusteBancoDto,
  ): Promise<AjusteDto> {
    const dia = diaCivilValido(dto.dia, 'dia');
    const motivo = dto.motivo.trim();
    const id = randomUUID();
    return this.tenant.run(
      escritorioId,
      async (tx) => {
        await travarVinculo(tx, escritorioId, vinculoId);
        const criado = await tx.ajusteBancoHoras.create({
          data: {
            id,
            escritorioId,
            vinculoId,
            dia: diaParaData(dia),
            minutos: dto.minutos,
            motivo: this.criptografia.cifrar(
              escritorioId,
              motivo,
              aadDoMotivoAjuste(id, escritorioId),
            ),
            criadoPorId: usuarioId,
          },
          select: { criadoEm: true },
        });
        await this.auditoria.registrar(
          tx,
          { escritorioId, usuarioId },
          'CRIOU',
          'AjusteBancoHoras',
          id,
        );
        return {
          id,
          dia,
          minutos: dto.minutos,
          motivo,
          criadoEm: criado.criadoEm.toISOString(),
        };
      },
      { usuarioId },
    );
  }

  excluirAjuste(
    escritorioId: string,
    usuarioId: string,
    vinculoId: string,
    id: string,
  ): Promise<void> {
    return this.tenant.run(
      escritorioId,
      async (tx) => {
        await travarVinculo(tx, escritorioId, vinculoId);
        const { count } = await tx.ajusteBancoHoras.deleteMany({
          where: { id, vinculoId, escritorioId },
        });
        if (count !== 1) throw new NotFoundException('nao encontrado');
        await this.auditoria.registrar(
          tx,
          { escritorioId, usuarioId },
          'EXCLUIU',
          'AjusteBancoHoras',
          id,
        );
      },
      { usuarioId },
    );
  }
}
