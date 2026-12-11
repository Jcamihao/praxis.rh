import type { EnderecosFormularios } from '../app/nucleo/formularios/tipo-formulario';

/* Build de produção (padrão do `ng build`). Troque os endereços pelos do serviço de formulários
   (Formspree, Getform, Basin...). Os dados vão no corpo de um POST em JSON, nunca na URL.
   Com "SEU_ID" ou vazio, o envio falha de forma visível: nada é simulado em produção. */
export const environment: {
  readonly producao: boolean;
  readonly enderecosFormularios: EnderecosFormularios;
} = {
  producao: true,
  enderecosFormularios: {
    aviso: 'https://formspree.io/f/SEU_ID_AVISO',
    contratar: 'https://formspree.io/f/SEU_ID_CONTRATAR',
  },
};
