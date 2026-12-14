import { Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { AuditoriaService } from '../auditoria/auditoria.service';
import {
  aadDe,
  CriptografiaService,
} from '../criptografia/criptografia.service';
import { diaCivil } from '../comum/datas';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { urlBaseApp } from './constantes-email';
import { interpretarCorpo } from './corpo-email';
import { renderizarEmail } from './layout-email';
import { mascaraEmail } from './mascara';
import {
  ErroEnvioFatal,
  ErroTransporteDesligado,
  TRANSPORTE_EMAIL,
  type TransporteEmail,
} from './transporte';

// Outbox de e-mail (design da mensageria). Regras deste service:
// - Conteudo cifrado por linha (AAD canonico). A API so expoe a mascara; nunca ha leitura de
//   corpo por rota.
// - A chamada de rede ao Resend acontece SEMPRE FORA de transacao (regra do TenantPrismaService:
//   rede segura conexao do pool e estoura o timeout). O fluxo e: tx curta cria/audita -> rede ->
//   tx curta grava o estado.
// - encaminhar tenta o envio subito (aguardar: true espera a tentativa; senao tenta no
//   setImmediate depois do commit — request nenhum espera HTTPS).
// - Sem chave no ar nada quebra: transporte desligado devolve a linha para FILA com erro legivel;
//   POST /mensagens/reenviar (drenar) recupera depois.
// - Fatal (400/401/403) encerra em tentativas=5; transiente incrementa ate la.
type EstadoMensagem = 'FILA' | 'ENVIADA' | 'FALHA';

export type OrigemMensageria =
  | 'ADMISSAO_LINK'
  | 'LEMBRETE_ADMISSAO'
  | 'LEMBRETE'
  | 'AVISO_INTERNO'
  | 'TESTE';

export type NovaMensagem = {
  origem: OrigemMensageria;
  destinatario: string;
  assunto: string;
  corpo: string;
  referenciaId?: string;
  diaChave?: string;
  aguardar?: boolean;
};

export type ResultadoEncaminhamento = {
  id: string;
  estado: EstadoMensagem;
};

export type MensagemPublica = {
  id: string;
  origem: string;
  destinatarioMascara: string;
  estado: string;
  tentativas: number;
  ultimoErro: string | null;
  criadoEm: string;
  enviadoEm: string | null;
};

const MAX_TENTATIVAS = 5;

const TESTE_CORPO = [
  '# Tudo certo com o envio',
  'Olá!',
  'Se você leu esta mensagem, o envio de e-mails do Praxis RH está funcionando.',
  '> Este é só um teste. Nenhuma ação é necessária.',
].join('\n\n');

@Injectable()
export class MensagensService {
  private readonly log = new Logger(MensagensService.name);

  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly auditoria: AuditoriaService,
    private readonly criptografia: CriptografiaService,
    @Inject(TRANSPORTE_EMAIL) private readonly transporte: TransporteEmail,
    @Inject('RELOGIO') private readonly relogio: () => Date,
  ) {}

  async encaminhar(
    escritorioId: string,
    usuarioId: string | null,
    msg: NovaMensagem,
  ): Promise<ResultadoEncaminhamento> {
    const criado = await this.tenant.run(
      escritorioId,
      async (tx) => {
        if (msg.referenciaId && msg.diaChave) {
          const existente = await tx.mensagemEmail.findFirst({
            where: {
              escritorioId,
              origem: msg.origem,
              referenciaId: msg.referenciaId,
              diaChave: msg.diaChave,
            },
          });
          if (existente) {
            const estado: EstadoMensagem =
              existente.estado === 'ENVIADA' || existente.estado === 'FALHA'
                ? existente.estado
                : 'FILA';
            return { reutilizada: true, id: existente.id, estado };
          }
        }
        const id = randomUUID();
        const cifrar = (coluna: string, texto: string) =>
          this.criptografia.cifrar(
            escritorioId,
            texto,
            aadDe('MensagemEmail', coluna, id, escritorioId),
          );
        await tx.mensagemEmail.create({
          data: {
            id,
            escritorioId,
            origem: msg.origem,
            referenciaId: msg.referenciaId ?? null,
            diaChave: msg.diaChave ?? null,
            destinatarioCifrado: cifrar(
              'destinatarioCifrado',
              msg.destinatario,
            ),
            destinatarioMascara: mascaraEmail(msg.destinatario),
            assuntoCifrado: cifrar('assuntoCifrado', msg.assunto),
            corpoCifrado: cifrar('corpoCifrado', msg.corpo),
          },
        });
        await this.auditoria.registrar(
          tx,
          { escritorioId, usuarioId },
          'CRIOU',
          'MensagemEmail',
          id,
        );
        return { reutilizada: false, id, estado: 'FILA' as EstadoMensagem };
      },
      usuarioId ? { usuarioId } : undefined,
    );
    if (criado.reutilizada) {
      return { id: criado.id, estado: criado.estado };
    }
    const conteudo = {
      destinatario: msg.destinatario,
      assunto: msg.assunto,
      texto: msg.corpo,
    };
    if (msg.aguardar) {
      const estado = await this.enviarEGravar(
        escritorioId,
        criado.id,
        conteudo,
      );
      return { id: criado.id, estado };
    }
    setImmediate(() => {
      void this.enviarEGravar(escritorioId, criado.id, conteudo).catch(
        () => undefined,
      );
    });
    return { id: criado.id, estado: 'FILA' };
  }

  // POST /mensagens/teste: e-mail para o proprio ADMIN (valida a chave do Resend sem expor nada).
  async testarEnvio(
    escritorioId: string,
    usuarioId: string,
  ): Promise<ResultadoEncaminhamento> {
    const destino = await this.tenant.run(
      escritorioId,
      async (tx) => {
        const usuario = await tx.usuario.findFirst({
          where: { id: usuarioId, escritorioId },
          select: { email: true },
        });
        if (!usuario) throw new NotFoundException('usuario nao encontrado');
        return usuario.email;
      },
      { usuarioId },
    );
    return this.encaminhar(escritorioId, usuarioId, {
      origem: 'TESTE',
      destinatario: destino,
      assunto: 'Teste de envio: Praxis RH',
      corpo: TESTE_CORPO,
      aguardar: true,
    });
  }

  async drenar(
    escritorioId: string,
    usuarioId: string,
  ): Promise<{ enviadas: number; falhas: number; puladas: number }> {
    const pendentes = await this.tenant.run(
      escritorioId,
      async (tx) =>
        tx.mensagemEmail.findMany({
          where: {
            escritorioId,
            estado: { in: ['FILA', 'FALHA'] },
            tentativas: { lt: MAX_TENTATIVAS },
          },
          orderBy: { criadoEm: 'asc' },
          take: 20,
        }),
      { usuarioId },
    );
    const saida = { enviadas: 0, falhas: 0, puladas: 0 };
    for (const linha of pendentes) {
      const decifrar = (coluna: string, valor: string) =>
        this.criptografia.decifrar(
          escritorioId,
          valor,
          aadDe('MensagemEmail', coluna, linha.id, escritorioId),
        );
      const estado = await this.enviarEGravar(escritorioId, linha.id, {
        destinatario: decifrar(
          'destinatarioCifrado',
          linha.destinatarioCifrado,
        ),
        assunto: decifrar('assuntoCifrado', linha.assuntoCifrado),
        texto: decifrar('corpoCifrado', linha.corpoCifrado),
      });
      if (estado === 'ENVIADA') saida.enviadas += 1;
      else if (estado === 'FILA') saida.puladas += 1;
      else saida.falhas += 1;
    }
    return saida;
  }

  async listar(
    escritorioId: string,
    usuarioId: string,
  ): Promise<MensagemPublica[]> {
    return this.tenant.run(
      escritorioId,
      async (tx) => {
        const linhas = await tx.mensagemEmail.findMany({
          where: { escritorioId },
          orderBy: { criadoEm: 'desc' },
          take: 200,
        });
        return linhas.map((l) => ({
          id: l.id,
          origem: l.origem,
          destinatarioMascara: l.destinatarioMascara,
          estado: l.estado,
          tentativas: l.tentativas,
          ultimoErro: l.ultimoErro,
          criadoEm: l.criadoEm.toISOString(),
          enviadoEm: l.enviadoEm ? l.enviadoEm.toISOString() : null,
        }));
      },
      { usuarioId },
    );
  }

  // Uma tentativa: HTTPS fora de transacao; uma tx curta grava o estado resultante.
  private async enviarEGravar(
    escritorioId: string,
    id: string,
    conteudo: { destinatario: string; assunto: string; texto: string },
  ): Promise<EstadoMensagem> {
    let falha: unknown = null;
    try {
      await this.transporte.enviar({
        para: conteudo.destinatario,
        assunto: conteudo.assunto,
        ...this.montarCorpo(conteudo.assunto, conteudo.texto),
      });
    } catch (e) {
      falha = e;
    }
    return this.tenant.run(escritorioId, async (tx) => {
      if (!falha) {
        await tx.mensagemEmail.update({
          where: { id },
          data: {
            estado: 'ENVIADA',
            enviadoEm: this.relogio(),
            ultimoErro: null,
          },
        });
        return 'ENVIADA';
      }
      if (falha instanceof ErroTransporteDesligado) {
        await tx.mensagemEmail.update({
          where: { id },
          data: { estado: 'FILA', ultimoErro: 'resend nao configurado' },
        });
        return 'FILA';
      }
      const linha = await tx.mensagemEmail.findUnique({
        where: { id },
        select: { tentativas: true },
      });
      const fatal = falha instanceof ErroEnvioFatal;
      const erro =
        falha instanceof Error
          ? falha.message.slice(0, 300)
          : 'erro no transporte';
      await tx.mensagemEmail.update({
        where: { id },
        data: {
          estado: 'FALHA',
          tentativas: fatal ? MAX_TENTATIVAS : (linha?.tentativas ?? 0) + 1,
          ultimoErro: erro,
        },
      });
      return 'FALHA';
    });
  }

  // Falha de renderizacao nunca derruba o envio: cai para o texto puro guardado.
  private montarCorpo(
    assunto: string,
    corpo: string,
  ): { texto: string; html?: string } {
    try {
      const { html, texto } = renderizarEmail(
        interpretarCorpo(corpo, assunto, urlBaseApp()),
      );
      return { html, texto };
    } catch (e) {
      this.log.warn(
        `render de e-mail falhou, enviando texto puro: ${e instanceof Error ? e.message : 'erro'}`,
      );
      return { texto: corpo };
    }
  }

  hoje(): string {
    return diaCivil(this.relogio());
  }
}
