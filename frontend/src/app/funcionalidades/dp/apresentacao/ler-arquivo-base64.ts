/** Lê o arquivo escolhido e devolve só o conteúdo em base64, sem o prefixo "data:...;base64,". */
export function lerArquivoEmBase64(arquivo: Blob): Promise<string> {
  return new Promise((resolver, rejeitar) => {
    const leitor = new FileReader();
    leitor.onerror = () => rejeitar(leitor.error ?? new Error('leitura'));
    leitor.onload = () => {
      const resultado = typeof leitor.result === 'string' ? leitor.result : '';
      resolver(resultado.slice(resultado.indexOf(',') + 1));
    };
    leitor.readAsDataURL(arquivo);
  });
}
