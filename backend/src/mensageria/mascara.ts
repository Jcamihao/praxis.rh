// Mascara de e-mail para listagens (a API nunca expoe o destinatario inteiro).
// 'joao.marcos@gmail.com' -> 'j***@g***.com'; qualquer forma estranha -> '*'.
export function mascaraEmail(endereco: string): string {
  const [local, ...dominioPartes] = endereco.trim().split('@');
  if (!local || dominioPartes.length !== 1) return '*';
  const dominio = dominioPartes[0];
  const rotulos = dominio.split('.');
  if (!dominio || rotulos.length < 2 || rotulos.some((r) => r.length === 0))
    return '*';
  return `${local[0]}***@${rotulos[0][0]}***.${rotulos[rotulos.length - 1]}`;
}
