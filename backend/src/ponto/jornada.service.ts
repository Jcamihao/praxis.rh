import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { JornadaDto } from './dto';
import { type Relogio, RELOGIO } from './relogio';
import { travarVinculo } from './vinculo-trava';
import {
  diasDaMascara,
  Jornada,
  jornadaDaLinha,
  jornadaDoDto,
  JORNADA_PADRAO,
} from './regras/jornada';
import { minutosParaHora } from './regras/hora';

export type JornadaResposta = {
  entradaPrevista: string;
  jornadaDiariaMin: number;
  diasUteis: number[];
};

const paraResposta = (j: Jornada): JornadaResposta => ({
  entradaPrevista: minutosParaHora(j.entradaPrevistaMin),
  jornadaDiariaMin: j.jornadaDiariaMin,
  diasUteis: diasDaMascara(j.diasUteis),
});

// Jornada do vinculo. Sem linha = padrao (nao cria nada ao ler).
@Injectable()
export class JornadaService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly auditoria: AuditoriaService,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  obter(escritorioId: string, vinculoId: string): Promise<JornadaResposta> {
    return this.tenant.run(escritorioId, async (tx) => {
      const vinculo = await tx.vinculo.findFirst({
        where: { id: vinculoId, escritorioId },
        select: { id: true },
      });
      if (!vinculo) throw new NotFoundException('nao encontrado');
      const linha = await tx.jornadaVinculo.findUnique({
        where: { vinculoId_escritorioId: { vinculoId, escritorioId } },
        select: {
          entradaPrevistaMin: true,
          jornadaDiariaMin: true,
          diasUteis: true,
        },
      });
      return paraResposta(jornadaDaLinha(linha ?? JORNADA_PADRAO));
    });
  }

  gravar(
    escritorioId: string,
    usuarioId: string,
    vinculoId: string,
    dto: JornadaDto,
  ): Promise<JornadaResposta> {
    const jornada = jornadaDoDto(dto);
    return this.tenant.run(
      escritorioId,
      async (tx) => {
        await travarVinculo(tx, escritorioId, vinculoId);
        const chave = { vinculoId_escritorioId: { vinculoId, escritorioId } };
        const existente = await tx.jornadaVinculo.findUnique({
          where: chave,
          select: { vinculoId: true },
        });
        const linha = existente
          ? await tx.jornadaVinculo.update({
              where: chave,
              data: { ...jornada, atualizadoEm: this.relogio() },
              select: {
                entradaPrevistaMin: true,
                jornadaDiariaMin: true,
                diasUteis: true,
              },
            })
          : await tx.jornadaVinculo.create({
              data: { vinculoId, escritorioId, ...jornada },
              select: {
                entradaPrevistaMin: true,
                jornadaDiariaMin: true,
                diasUteis: true,
              },
            });
        await this.auditoria.registrar(
          tx,
          { escritorioId, usuarioId },
          existente ? 'ALTEROU' : 'CRIOU',
          'JornadaVinculo',
          vinculoId,
        );
        return paraResposta(linha);
      },
      { usuarioId },
    );
  }
}
