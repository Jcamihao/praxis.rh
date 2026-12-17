import {
  ErroTransporteDesligado,
  type TransporteEmail,
} from '../mensageria/transporte';
import { interpretarCorpo } from '../mensageria/corpo-email';
import { renderizarEmail } from '../mensageria/layout-email';
import { linkDoConvite } from './link-convite';
import { montarEmailConvite } from './email-convite';

export type ResultadoEnvio = 'ENVIADO' | 'FALHA' | 'DESLIGADO';
export type DadosEnvioConvite = {
  destinatario: string;
  nome: string;
  token: string;
  urlApp: string;
};

// Falha de renderizacao cai para o texto puro (o envio nunca some por causa do layout).
export function montarCorpo(
  assunto: string,
  corpo: string,
  urlApp: string,
): { texto: string; html?: string } {
  try {
    const { html, texto } = renderizarEmail(
      interpretarCorpo(corpo, assunto, urlApp),
    );
    return { texto, html };
  } catch {
    return { texto: corpo };
  }
}

// Envia direto pelo transporte: nada e gravado (sem fila, sem log do conteudo). Nunca repassa a
// mensagem do erro, so o estado.
export async function enviarConvite(
  transporte: TransporteEmail,
  dados: DadosEnvioConvite,
): Promise<ResultadoEnvio> {
  const link = linkDoConvite(dados.token, dados.urlApp);
  const { assunto, corpo } = montarEmailConvite({ nome: dados.nome, link });
  const conteudo = montarCorpo(assunto, corpo, dados.urlApp);
  try {
    await transporte.enviar({
      para: dados.destinatario,
      assunto,
      ...conteudo,
    });
    return 'ENVIADO';
  } catch (erro) {
    return erro instanceof ErroTransporteDesligado ? 'DESLIGADO' : 'FALHA';
  }
}
