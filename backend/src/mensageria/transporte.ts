// Transporte de saida (design, decisao "Transporte = Resend via fetch"). A porta e estreita: o
// service nao sabe HTTP. Erros discriminam o retry: transiente (429/5xx/rede/timeout) incrementa
// tentativas; fatal (400/401/403) encerra a linha sem esquentar o rate limit.

export type EnvioRequest = {
  para: string;
  assunto: string;
  texto: string;
  html?: string;
};

export interface TransporteEmail {
  enviar(p: EnvioRequest): Promise<void>;
}

export const TRANSPORTE_EMAIL = Symbol('TRANSPORTE_EMAIL');

export class ErroEnvioTransiente extends Error {}

export class ErroEnvioFatal extends Error {}

// Sem PRAXIS_RH_RESEND_API_KEY: nada e enviado e nada se perde (a mensagem continua FILA).
export class ErroTransporteDesligado extends Error {
  constructor() {
    super('resend nao configurado');
  }
}

export type ConfigResend = { url: string; apiKey: string; de: string };

// Usuario-Agent proprio: a API do Resend devolve 403 (codigo 1010) para fetch cru sem UA.
export class ResendTransporte implements TransporteEmail {
  constructor(private readonly cfg: ConfigResend) {}

  async enviar(p: EnvioRequest): Promise<void> {
    let resposta: Response;
    try {
      resposta = await fetch(this.cfg.url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.cfg.apiKey}`,
          'Content-Type': 'application/json',
          'User-Agent': 'praxis-rh/1.0 (https://praxishq.com.br)',
        },
        body: JSON.stringify({
          from: this.cfg.de,
          to: [p.para],
          subject: p.assunto,
          text: p.texto,
          ...(p.html ? { html: p.html } : {}),
        }),
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      throw new ErroEnvioTransiente('resend sem resposta');
    }
    if (resposta.ok) return;
    const corpo: unknown = await resposta.json().catch(() => null);
    let mensagem = '';
    if (typeof corpo === 'object' && corpo !== null) {
      const campos = corpo as { message?: unknown; name?: unknown };
      const candidato =
        typeof campos.message === 'string'
          ? campos.message
          : typeof campos.name === 'string'
            ? campos.name
            : '';
      mensagem = candidato.slice(0, 200);
    }
    const detalhe =
      `resend ${resposta.status}${mensagem ? `: ${mensagem}` : ''}`.slice(
        0,
        300,
      );
    if (
      resposta.status === 400 ||
      resposta.status === 401 ||
      resposta.status === 403
    ) {
      throw new ErroEnvioFatal(detalhe);
    }
    throw new ErroEnvioTransiente(detalhe);
  }
}

export class TransporteDesligado implements TransporteEmail {
  enviar(): Promise<void> {
    return Promise.reject(new ErroTransporteDesligado());
  }
}
