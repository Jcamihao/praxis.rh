import { Inject, Injectable } from '@angular/core';
import { EM_PRODUCAO } from './modo-producao';

export type ResultadoEnvio = 'enviado' | 'falhou' | 'simulado';
export type CorpoFormulario = Readonly<Record<string, string>>;

const ATRASO_SIMULADO_MS = 700;
const TEMPO_LIMITE_ENVIO_MS = 15000;

function ehEnderecoNaoConfigurado(endereco: string): boolean {
  return !endereco || /SEU_ID/.test(endereco);
}

function esperar(milissegundos: number): Promise<void> {
  return new Promise((resolver) => setTimeout(resolver, milissegundos));
}

@Injectable({ providedIn: 'root' })
export class EnviadorDeFormulario {
  constructor(@Inject(EM_PRODUCAO) private readonly emProducao: boolean) {}

  async enviar(
    endereco: string,
    corpo: CorpoFormulario,
  ): Promise<ResultadoEnvio> {
    if (ehEnderecoNaoConfigurado(endereco)) {
      return this.tratarEnderecoNaoConfigurado();
    }
    return this.enviarPorPost(endereco, corpo);
  }

  private async tratarEnderecoNaoConfigurado(): Promise<ResultadoEnvio> {
    if (this.emProducao) return 'falhou';
    console.info(
      '[Praxis] Modo de demonstração: configure os endereços em src/environments para enviar de verdade.',
    );
    await esperar(ATRASO_SIMULADO_MS);
    return 'simulado';
  }

  private async enviarPorPost(
    endereco: string,
    corpo: CorpoFormulario,
  ): Promise<ResultadoEnvio> {
    try {
      const resposta = await fetch(endereco, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(corpo),
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        signal: AbortSignal.timeout(TEMPO_LIMITE_ENVIO_MS),
      });
      return resposta.ok ? 'enviado' : 'falhou';
    } catch {
      return 'falhou';
    }
  }
}
