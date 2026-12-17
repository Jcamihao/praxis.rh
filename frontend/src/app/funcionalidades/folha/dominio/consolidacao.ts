/** Campos por pessoa que a consolidação devolve (minutos, exceto ajustesTardios que é contagem de dias). */
export type DadosConsolidacao = {
  vinculoId: string;
  horasCompensadasMinutos: number;
  horasExcedentesMinutos: number;
  minutosHeAcimaDoTeto: number;
  ajustesTardios: number;
};

export type ConsolidacaoPessoa = {
  vinculoId: string;
  dados: DadosConsolidacao;
};

/** Resposta de POST /folha/competencias/:id/consolidar: avisos da competência e um lançamento por pessoa. */
export type ResumoConsolidacao = {
  avisos: string[];
  consolidacoes: ConsolidacaoPessoa[];
};

export type CartaoConferencia = {
  vinculoId: string;
  nome: string;
  funcao: string;
  compensadas: string;
  excedentes: string;
  acimaDoTeto: string;
  temAcimaDoTeto: boolean;
  ajustesTardios: string;
};

const INICIO_AJUSTE_TARDIO = 'ajuste tardio';

/** Os avisos de ajuste tardio são o texto do servidor; a comparação ignora maiúsculas e espaços nas pontas. */
export function temAvisoAjusteTardio(avisos: readonly string[]): boolean {
  return avisos.some((aviso) =>
    aviso.trim().toLowerCase().startsWith(INICIO_AJUSTE_TARDIO),
  );
}

/** Minutos em h:mm (ex.: 130 vira "2:10"). */
export function horaMinutoDeMinutos(minutos: number): string {
  const horas = Math.floor(minutos / 60);
  return `${horas}:${String(minutos % 60).padStart(2, '0')}`;
}

/** "N dia" para 0 e 1; "N dias" a partir de 2 (texto do design: "0 dia"). */
export function diasDeAjusteTardio(dias: number): string {
  return `${dias} ${dias <= 1 ? 'dia' : 'dias'}`;
}

/** Cartão de uma pessoa na etapa Conferir. Sem nome conhecido, mostra traço (nunca o id). */
export function cartaoDaPessoa(
  consolidacao: ConsolidacaoPessoa,
  pessoa: { nome: string; cargo: string } | undefined,
  empresaNome: string,
): CartaoConferencia {
  const { dados } = consolidacao;
  // Dado antigo pode ter sido gravado antes dos campos de destino das horas: ausente conta como zero.
  const compensadasMinutos = dados.horasCompensadasMinutos ?? 0;
  const excedentesMinutos = dados.horasExcedentesMinutos ?? 0;
  const acimaDoTetoMinutos = dados.minutosHeAcimaDoTeto ?? 0;
  const ajustesTardios = dados.ajustesTardios ?? 0;
  const funcao = [pessoa?.cargo ?? '', empresaNome]
    .filter((parte) => parte !== '')
    .join(' · ');
  return {
    vinculoId: consolidacao.vinculoId,
    nome: pessoa?.nome ?? '—',
    funcao,
    compensadas: horaMinutoDeMinutos(compensadasMinutos),
    excedentes: horaMinutoDeMinutos(excedentesMinutos),
    acimaDoTeto: horaMinutoDeMinutos(acimaDoTetoMinutos),
    temAcimaDoTeto: acimaDoTetoMinutos > 0,
    ajustesTardios: diasDeAjusteTardio(ajustesTardios),
  };
}
