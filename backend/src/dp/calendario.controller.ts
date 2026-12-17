import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  Injectable,
  Param,
  ParseUUIDPipe,
  PipeTransform,
  Put,
} from '@nestjs/common';
import { UsuarioAtual, type UsuarioAutenticado } from '../auth/jwt-auth.guard';
import { Papeis } from '../auth/papeis';
import { RequerModulo } from '../modulos/requer-modulo';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { CalendarioService } from './calendario.service';
import { EstadoObrigacaoDto, ResponsavelObrigacaoDto } from './dto-calendario';

const CODIGO_RE = /^[A-Z0-9][A-Z0-9_-]{0,31}$/;

// Codigo de obrigacao vem da tabela (nunca do usuario): aceita a forma da carga e nada alem.
@Injectable()
class ParseCodigoPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (!CODIGO_RE.test(value)) {
      throw new BadRequestException('codigo invalido');
    }
    return value;
  }
}

// Calendario de obrigacoes por empresa e competencia (DP fase 3, bloco E). Leitura como o
// resto do modulo; escrita de estado com maquina pura e auditoria. Rotas:
//   GET  dp/calendario/:empresaId/:competencia
//   PUT  dp/calendario/:empresaId/:competencia/:codigo            (estado)
//   PUT  dp/calendario/:empresaId/:competencia/:codigo/responsavel (responsavel/substituto)
@RequerModulo('DP')
@Papeis('ADMIN', 'ANALISTA')
@Controller('dp/calendario')
export class CalendarioController {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly calendario: CalendarioService,
  ) {}

  @Get(':empresaId/:competencia')
  @Header('Cache-Control', 'no-store')
  painel(
    @UsuarioAtual() ator: UsuarioAutenticado,
    @Param('empresaId', ParseUUIDPipe) empresaId: string,
    @Param('competencia') competencia: string,
  ) {
    return this.tenant.run(
      ator.escritorioId,
      (tx) => this.calendario.painel(tx, ator, empresaId, competencia),
      { usuarioId: ator.usuarioId },
    );
  }

  @Put(':empresaId/:competencia/:codigo')
  @Header('Cache-Control', 'no-store')
  estado(
    @UsuarioAtual() ator: UsuarioAutenticado,
    @Param('empresaId', ParseUUIDPipe) empresaId: string,
    @Param('competencia') competencia: string,
    @Param('codigo', new ParseCodigoPipe()) codigo: string,
    @Body() dto: EstadoObrigacaoDto,
  ) {
    return this.tenant.run(
      ator.escritorioId,
      (tx) =>
        this.calendario.definirEstado(
          tx,
          ator,
          empresaId,
          competencia,
          codigo,
          dto.estado,
        ),
      { usuarioId: ator.usuarioId },
    );
  }

  @Put(':empresaId/:competencia/:codigo/responsavel')
  @Header('Cache-Control', 'no-store')
  responsavel(
    @UsuarioAtual() ator: UsuarioAutenticado,
    @Param('empresaId', ParseUUIDPipe) empresaId: string,
    @Param('competencia') competencia: string,
    @Param('codigo', new ParseCodigoPipe()) codigo: string,
    @Body() dto: ResponsavelObrigacaoDto,
  ) {
    return this.tenant.run(
      ator.escritorioId,
      (tx) =>
        this.calendario.definirResponsavel(
          tx,
          ator,
          empresaId,
          competencia,
          codigo,
          dto,
        ),
      { usuarioId: ator.usuarioId },
    );
  }
}
