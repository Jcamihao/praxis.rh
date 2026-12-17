import { montarCorpo, type ResultadoEnvio } from '../convite/enviar-convite';
import {
  ErroTransporteDesligado,
  type TransporteEmail,
} from '../mensageria/transporte';
import { montarEmailTesteEncerrado } from './email-teste-encerrado';

export type DadosAvisoTeste = {
  destinatario: string;
  nome: string;
  urlPesquisa?: string;
  urlApp: string;
};

// Envio direto pelo transporte (sem fila, sem gravar conteudo). So devolve o estado, nunca a mensagem do erro.
export async function enviarAvisoTesteEncerrado(
  transporte: TransporteEmail,
  dados: DadosAvisoTeste,
): Promise<ResultadoEnvio> {
  const { assunto, corpo } = montarEmailTesteEncerrado({
    nome: dados.nome,
    urlPesquisa: dados.urlPesquisa,
  });
  const conteudo = montarCorpo(assunto, corpo, dados.urlApp);
  try {
    await transporte.enviar({ para: dados.destinatario, assunto, ...conteudo });
    return 'ENVIADO';
  } catch (erro) {
    return erro instanceof ErroTransporteDesligado ? 'DESLIGADO' : 'FALHA';
  }
}
