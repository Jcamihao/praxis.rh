import { numeroDoDia } from '../../comum/datas';
import { TIPOS_EXIGIDOS_PELA_FOLHA, type TipoTabela } from './tabelas-carga';

export type VigenciaCarregada = {
  tipo: string;
  de: string;
  ate: string | null;
};

export type AvisoCobertura = 'SEM_COBERTURA_HOJE' | 'VENCE_EM_BREVE' | 'LACUNA';

export type CoberturaTipo = {
  tipo: TipoTabela;
  vigencias: Array<{ de: string; ate: string | null }>;
  avisos: AvisoCobertura[];
};

// Avisa quando a vigencia de hoje acaba em ate `dias` dias sem sucessora, ou quando ja nao cobre hoje.
// Fronteiras por dia civil: ate = hoje e "termina em 0 dias"; ate = hoje + dias ainda avisa.
export function avaliarCobertura(
  vigencias: VigenciaCarregada[],
  hoje: string,
  dias: number,
): CoberturaTipo[] {
  return TIPOS_EXIGIDOS_PELA_FOLHA.map((tipo) =>
    avaliarTipo(
      tipo,
      vigencias.filter((v) => v.tipo === tipo),
      hoje,
      dias,
    ),
  );
}

function avaliarTipo(
  tipo: TipoTabela,
  doTipo: VigenciaCarregada[],
  hoje: string,
  dias: number,
): CoberturaTipo {
  const ordenadas = [...doTipo].sort(
    (a, b) => numeroDoDia(a.de) - numeroDoDia(b.de),
  );
  const diaHoje = numeroDoDia(hoje);
  const avisos: AvisoCobertura[] = [];
  const atual = ordenadas.find((v) => cobre(v, diaHoje));
  if (!atual) {
    avisos.push('SEM_COBERTURA_HOJE');
  } else if (atual.ate !== null) {
    const fim = numeroDoDia(atual.ate);
    const semSucessora = !ordenadas.some((v) => cobre(v, fim + 1));
    if (semSucessora && fim - diaHoje <= dias) avisos.push('VENCE_EM_BREVE');
  }
  if (haLacunaAPartirDeHoje(ordenadas, diaHoje)) avisos.push('LACUNA');
  return {
    tipo,
    vigencias: ordenadas.map(({ de, ate }) => ({ de, ate })),
    avisos,
  };
}

function cobre(v: VigenciaCarregada, dia: number): boolean {
  return (
    numeroDoDia(v.de) <= dia && (v.ate === null || numeroDoDia(v.ate) >= dia)
  );
}

// Buraco entre duas vigencias consecutivas, com o fim da primeira ainda por vir (ou hoje).
function haLacunaAPartirDeHoje(
  ordenadas: VigenciaCarregada[],
  diaHoje: number,
): boolean {
  return ordenadas.some((antes, i) => {
    const depois = ordenadas[i + 1];
    if (!depois || antes.ate === null) return false;
    const fim = numeroDoDia(antes.ate);
    return fim >= diaHoje && numeroDoDia(depois.de) > fim + 1;
  });
}
