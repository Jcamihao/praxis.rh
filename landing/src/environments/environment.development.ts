import type { EnderecosFormularios } from '../app/nucleo/formularios/tipo-formulario';

/* Configuração de desenvolvimento (`ng serve`, `ng build --configuration development`, testes).
   Com "SEU_ID" ou vazio, o envio é simulado e nada sai do navegador. */
export const environment: {
  readonly producao: boolean;
  readonly enderecosFormularios: EnderecosFormularios;
} = {
  producao: false,
  enderecosFormularios: {
    aviso: 'https://formspree.io/f/SEU_ID_AVISO',
    contratar: 'https://formspree.io/f/SEU_ID_CONTRATAR',
  },
};
