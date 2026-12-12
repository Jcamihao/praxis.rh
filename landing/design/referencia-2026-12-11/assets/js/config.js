/* Configuração dos envios de formulário.
   Troque pelos endereços do seu serviço de formulários (Formspree, Getform, Basin…).
   Os dados vão no corpo de um POST em JSON, nunca na URL.
   Enquanto o endereço tiver "SEU_ID", o site roda em modo de demonstração:
   o envio é simulado e nada sai do navegador. */
window.PRAXIS_FORMS = {
  aviso: "https://formspree.io/f/SEU_ID_AVISO",
  contratar: "https://formspree.io/f/SEU_ID_CONTRATAR"
};
