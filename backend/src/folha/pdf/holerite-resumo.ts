import { formatarReais } from './formatar-dinheiro';
import {
  ALTURA_LINHA,
  LARGURA_CONTEUDO,
  MARGEM_DIREITA,
  MARGEM_ESQUERDA,
  TAMANHO_MENSAGEM,
} from './holerite-constantes';
import { HoleriteJson } from './holerite-tipos';
import { ElementoPagina, PaginaPdf } from './pagina-pdf';
import { quebrarLinhas } from './metricas-helvetica';
import { truncarTexto } from './texto-pdf';

const PASSO = {
  regra: 4,
  totais: 14,
  liquido: 22,
  aviso: 14,
  bases: 16,
  fim: 8,
};
const COLUNA_ROTULO = 455;
const COLUNA_VALOR = 555;
const CAIXA_LIQUIDO_X = 355;

export function elementoResumo(h: HoleriteJson): ElementoPagina {
  const mensagem = quebrarLinhas(
    truncarTexto(h.mensagem),
    LARGURA_CONTEUDO,
    TAMANHO_MENSAGEM,
  );
  const negativo = h.resumo.liquido < 0;
  const altura =
    PASSO.regra +
    PASSO.totais * 2 +
    PASSO.liquido +
    (negativo ? PASSO.aviso : 0) +
    PASSO.bases +
    mensagem.length * ALTURA_LINHA +
    PASSO.fim;
  return {
    altura,
    desenhar(pagina: PaginaPdf, y: number): void {
      pagina.linha(
        MARGEM_ESQUERDA,
        y - PASSO.regra,
        MARGEM_DIREITA,
        y - PASSO.regra,
      );
      let cursor = y - PASSO.regra - PASSO.totais;
      rotulo(
        pagina,
        cursor,
        'Total de proventos',
        formatarReais(h.resumo.proventos),
      );
      cursor -= PASSO.totais;
      rotulo(
        pagina,
        cursor,
        'Total de descontos',
        formatarReais(h.resumo.deducoes),
      );
      cursor -= PASSO.liquido;
      destacarLiquido(pagina, cursor, formatarReais(h.resumo.liquido));
      if (negativo) {
        cursor -= PASSO.aviso;
        pagina.texto(
          MARGEM_ESQUERDA,
          cursor,
          'Atenção: líquido negativo. Verifique as verbas.',
          { tamanho: TAMANHO_MENSAGEM, negrito: true },
        );
      }
      cursor -= PASSO.bases;
      pagina.texto(MARGEM_ESQUERDA, cursor, textoDasBases(h), {
        tamanho: TAMANHO_MENSAGEM,
      });
      mensagem.forEach((linha, indice) => {
        pagina.texto(
          MARGEM_ESQUERDA,
          cursor - ALTURA_LINHA - indice * ALTURA_LINHA,
          linha,
          { tamanho: TAMANHO_MENSAGEM },
        );
      });
    },
  };
}

function rotulo(
  pagina: PaginaPdf,
  y: number,
  texto: string,
  valor: string,
): void {
  pagina.texto(COLUNA_ROTULO, y, texto, { tamanho: 9, alinhamento: 'direita' });
  pagina.texto(COLUNA_VALOR, y, valor, { tamanho: 9, alinhamento: 'direita' });
}

function destacarLiquido(pagina: PaginaPdf, y: number, valor: string): void {
  pagina.retanguloPreenchido(
    CAIXA_LIQUIDO_X,
    y - 6,
    COLUNA_VALOR - CAIXA_LIQUIDO_X,
    20,
    0.9,
  );
  pagina.texto(COLUNA_ROTULO, y, 'Líquido', {
    tamanho: 11,
    negrito: true,
    alinhamento: 'direita',
  });
  pagina.texto(COLUNA_VALOR, y, valor, {
    tamanho: 11,
    negrito: true,
    alinhamento: 'direita',
  });
}

function textoDasBases(h: HoleriteJson): string {
  return `Bases de cálculo: INSS ${formatarReais(h.bases.inss)} | IRRF ${formatarReais(h.bases.irrf)} | FGTS ${formatarReais(h.bases.fgts)}`;
}
