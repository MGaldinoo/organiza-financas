// Na versão compacta, os arquivos do site ficam no banco, e não em uma pasta.
// Este módulo ocupa o lugar do readFile do Node.
import { consultar } from '../servidor/banco.mjs';

const lidos = {};

export async function readFile(endereco) {
  const nome = endereco.pathname.split('/site/')[1];

  if (!lidos[nome]) {
    const [linha] = await consultar('SELECT parte FROM site_arquivos WHERE nome = $1', [`${process.env.VERSAO}/${nome}`]);
    if (!linha) throw new Error(`Falta o arquivo ${nome}`);
    lidos[nome] = linha.parte;
  }
  return /(png|webp)$/.test(nome) ? Buffer.from(lidos[nome], 'base64') : lidos[nome];
}
