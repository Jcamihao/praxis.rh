import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { diaCivil, hojeEmSaoPaulo } from '../comum/datas';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { ExcecaoConfigDto } from './dto';
import {
  PontoLeitura,
  visaoDoVinculo,
  vinculosNaJanela,
} from './ponto-leitura';
import { type Relogio, RELOGIO } from './relogio';
import { diaParaData } from './regras/datas-banco';
import { faixaDoMes } from './regras/dias';
import {
  DIA_EXCECAO,
  LIMITE_EMPREGADOS_EXCECAO,
  dentroDoLimiteDeExcecao,
  diasDeExcecao,
  type DiaExcecao,
  type Ocorrencia,
} from './regras/excecao';

type Tx = Prisma.TransactionClient;

// teto pratico do espelho de excecao: o regime e de empresa pequena; leitura maior ja nao e uso legitimo.
const LIMITE_VINCULOS_ESPELHO = 200;

export type ConfigExcecaoDto = {
  empresaClienteId: string;
  ativo: boolean;
  declaracao: string | null;
  atualizadoEm: string | null;
  vinculosAtivos: number;
  limite: number;
  // Vigente = config ativa E empresa ainda <= 20. Falso: o ponto ignora o regime (a lei manda marcar).
  vigente: boolean;
};

export type EspelhoExcecaoDto = {
  empresaClienteId: string;
  mes: string;
  config: ConfigExcecaoDto;
  vinculos: { vinculoId: string; dias: DiaExcecao[] }[];
};

// Registro por excecao (CLT art. 74 par. 4o, caminho C da pesquisa 671): configuracao por empresa
// (ADMIN) e o espelho dos dias. A regra de classificacao mora em regras/excecao.ts (pura).
@Injectable()
export class ExcecaoService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly auditoria: AuditoriaService,
    private readonly leitura: PontoLeitura,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  config(escritorioId: string, empresaId: string): Promise<ConfigExcecaoDto> {
    const hoje = hojeEmSaoPaulo(this.relogio());
    return this.tenant.run(escritorioId, async (tx) => {
      const config = await this.configInterno(
        tx,
        escritorioId,
        empresaId,
        hoje,
      );
      return config;
    });
  }

  // ADMIN ativa/desativa. Ativar com > 20 vinculos ativos = 409 (o regime nao existe nesse tamanho).
  // Desativar sem config = idempotente (sem gravacao, sem auditoria). A declaracao (acordo/CCT que
  // autoriza, forma do par. 4o) e obrigatoria para ativar e fica guardada para auditoria.
  async definir(
    escritorioId: string,
    usuarioId: string,
    empresaId: string,
    dto: ExcecaoConfigDto,
  ): Promise<ConfigExcecaoDto> {
    const hoje = hojeEmSaoPaulo(this.relogio());
    const declaracao = dto.declaracao?.trim();
    if (dto.ativo && !declaracao) {
      throw new BadRequestException('declaracao obrigatoria para ativar');
    }
    return this.tenant.run(
      escritorioId,
      async (tx) => {
        // A empresa precisa existir NESTE escritorio antes de qualquer escrita: sem isso o create
        // estouraria a FK composta como 500 (e o gate nem deveria rodar para empresa alheia).
        const empresa = await tx.empresaCliente.findFirst({
          where: { id: empresaId, escritorioId },
          select: { id: true },
        });
        if (!empresa) throw new NotFoundException('nao encontrado');
        const existente = await tx.configPontoExcecao.findUnique({
          where: {
            empresaClienteId_escritorioId: {
              empresaClienteId: empresaId,
              escritorioId,
            },
          },
          select: { ativo: true },
        });
        if (!dto.ativo && !existente) {
          return this.configInterno(tx, escritorioId, empresaId, hoje);
        }
        if (dto.ativo) {
          const ativos = await this.vinculosAtivos(
            tx,
            escritorioId,
            empresaId,
            hoje,
          );
          if (!dentroDoLimiteDeExcecao(ativos)) {
            throw new ConflictException(
              `registro por excecao exige no maximo ${LIMITE_EMPREGADOS_EXCECAO} empregados ativos; a empresa tem ${ativos} (CLT art. 74, par. 4o)`,
            );
          }
        }
        // Separado (sem upsert): o INSERT do upsert ate no conflito avaliaria uma declaracao vazia
        // e esbarraria no CHECK da coluna; create so acontece com ativo=true (declaracao exigida).
        if (existente) {
          await tx.configPontoExcecao.update({
            where: {
              empresaClienteId_escritorioId: {
                empresaClienteId: empresaId,
                escritorioId,
              },
            },
            data: {
              ativo: dto.ativo,
              // Desligar sem declaracao nova mantem a declaracao antiga (historico da auditoria).
              ...(declaracao !== undefined ? { declaracao } : {}),
              atualizadoPorId: usuarioId,
            },
          });
        } else {
          try {
            await tx.configPontoExcecao.create({
              data: {
                empresaClienteId: empresaId,
                escritorioId,
                ativo: dto.ativo,
                declaracao: declaracao as string,
                atualizadoPorId: usuarioId,
              },
            });
          } catch (e) {
            // Corrida no primeiro ligar de outra requisicao: a linha apareceu entre a leitura e o
            // create. Vira UPDATE na mesma transacao? Nao pode (tx abortada) -- entao sobe 409
            // generico e o ADMIN repete; a regravacao e idempotente.
            if ((e as { code?: string }).code === 'P2002') {
              throw new ConflictException(
                'config ja existe; repita a operacao',
              );
            }
            throw e;
          }
        }
        await this.auditoria.registrar(
          tx,
          { escritorioId, usuarioId },
          existente ? 'ALTEROU' : 'CRIOU',
          'ConfigPontoExcecao',
          empresaId,
        );
        return this.configInterno(tx, escritorioId, empresaId, hoje);
      },
      { usuarioId },
    );
  }

  // Espelho do mes: cada dia do vinculo com seu rotulo (presumido/ferias/afastamento/feriado/
  // descanso/marcado). Ate hoje; dias futuros nao sao registrados. Empresa grande: 422 (leia o ponto normal).
  espelho(
    escritorioId: string,
    empresaId: string,
    mes?: string,
  ): Promise<EspelhoExcecaoDto> {
    const hoje = hojeEmSaoPaulo(this.relogio());
    const mesTexto = mes ?? hoje.slice(0, 7);
    const faixa = faixaDoMes(mesTexto);
    const de = faixa.de;
    const ate = faixa.ate < hoje ? faixa.ate : hoje;
    return this.tenant.run(escritorioId, async (tx) => {
      const config = await this.configInterno(
        tx,
        escritorioId,
        empresaId,
        hoje,
      );
      const leitura = await this.leitura.carregar(
        tx,
        escritorioId,
        vinculosNaJanela(de, ate, empresaId),
        hoje,
        de,
      );
      if (leitura.vinculos.length > LIMITE_VINCULOS_ESPELHO) {
        throw new UnprocessableEntityException(
          'muitos vinculos: registro por excecao e para empresas pequenas',
        );
      }
      const afastamentos = await this.afastamentosOcorrencia(
        tx,
        escritorioId,
        empresaId,
        de,
        ate,
      );
      const vinculos: EspelhoExcecaoDto['vinculos'] = [];
      for (const v of leitura.vinculos) {
        const vis = visaoDoVinculo(leitura, v);
        const ausencias = leitura.ausencias.get(v.id) ?? [];
        const ocorrencias: Ocorrencia[] = [
          ...ausencias.map((a) => ({
            id: a.id,
            tipo: a.tipo,
            inicio: a.inicio,
            fim: a.fim,
          })),
          ...(afastamentos.get(v.id) ?? []),
        ];
        const dias = diasDeExcecao({
          de,
          ate,
          admissao: v.dataAdmissao,
          desligamento: v.dataDesligamento,
          jornada: vis.jornada,
          diasNaoUteis: vis.ctx.diasNaoUteis,
          ocorrencias,
          marcacoes: vis.marcacoes,
          presume: vis.presume,
        });
        vinculos.push({ vinculoId: v.id, dias });
      }
      return { empresaClienteId: empresaId, mes: mesTexto, config, vinculos };
    });
  }

  // ---- interno ----

  private async configInterno(
    tx: Tx,
    escritorioId: string,
    empresaId: string,
    hoje: string,
  ): Promise<ConfigExcecaoDto> {
    const empresa = await tx.empresaCliente.findFirst({
      where: { id: empresaId, escritorioId },
      select: { id: true },
    });
    if (!empresa) throw new NotFoundException('nao encontrado');
    const linha = await tx.configPontoExcecao.findUnique({
      where: {
        empresaClienteId_escritorioId: {
          empresaClienteId: empresaId,
          escritorioId,
        },
      },
      select: { ativo: true, declaracao: true, atualizadoEm: true },
    });
    const vinculosAtivos = await this.vinculosAtivos(
      tx,
      escritorioId,
      empresaId,
      hoje,
    );
    return {
      empresaClienteId: empresaId,
      ativo: linha?.ativo ?? false,
      declaracao: linha?.declaracao ?? null,
      atualizadoEm: linha ? linha.atualizadoEm.toISOString() : null,
      vinculosAtivos,
      limite: LIMITE_EMPREGADOS_EXCECAO,
      vigente: linha?.ativo === true && dentroDoLimiteDeExcecao(vinculosAtivos),
    };
  }

  private async vinculosAtivos(
    tx: Tx,
    escritorioId: string,
    empresaId: string,
    hoje: string,
  ): Promise<number> {
    return tx.vinculo.count({
      where: {
        escritorioId,
        empresaClienteId: empresaId,
        dataAdmissao: { lte: diaParaData(hoje) },
        OR: [
          { dataDesligamento: null },
          { dataDesligamento: { gte: diaParaData(hoje) } },
        ],
      },
    });
  }

  // Afastamentos do DP viram ocorrencias AFASTAMENTO (periodo so; a especie e cifrada e nunca sai daqui).
  // fim null = em aberto. Prorrogacao atualiza o fim no proprio afastamento (dp/afastamentos.service).
  private async afastamentosOcorrencia(
    tx: Tx,
    escritorioId: string,
    empresaId: string,
    de: string,
    ate: string,
  ): Promise<Map<string, Ocorrencia[]>> {
    const linhas = await tx.afastamento.findMany({
      where: {
        escritorioId,
        empresaClienteId: empresaId,
        inicio: { lte: diaParaData(ate) },
        OR: [{ fim: null }, { fim: { gte: diaParaData(de) } }],
      },
      select: { id: true, vinculoId: true, inicio: true, fim: true },
      orderBy: [{ inicio: 'asc' }, { id: 'asc' }],
    });
    const porVinculo = new Map<string, Ocorrencia[]>();
    for (const a of linhas) {
      const lista = porVinculo.get(a.vinculoId) ?? [];
      lista.push({
        id: a.id,
        tipo: DIA_EXCECAO.AFASTAMENTO,
        inicio: diaCivil(a.inicio),
        fim: a.fim ? diaCivil(a.fim) : null,
      });
      porVinculo.set(a.vinculoId, lista);
    }
    return porVinculo;
  }
}
