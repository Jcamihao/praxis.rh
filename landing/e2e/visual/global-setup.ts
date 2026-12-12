import {
  derrubar,
  subir,
  variavelDePorta,
  type NomeAmbiente,
} from './servidores';

const AMBIENTES: NomeAmbiente[] = ['referencia', 'producao', 'desenvolvimento'];

export default async function globalSetup(): Promise<() => Promise<void>> {
  const servidores = [];
  for (const nome of AMBIENTES) {
    const servidor = await subir(nome);
    process.env[variavelDePorta(nome)] = String(servidor.porta);
    servidores.push(servidor);
  }
  return async () => {
    await derrubar(servidores);
    console.log(
      'Portas sem listener: ' + servidores.map((s) => s.porta).join(', '),
    );
  };
}
