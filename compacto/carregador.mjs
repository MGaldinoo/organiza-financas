// A Function que roda no Neon. Descobre no banco qual versão está no ar e a executa.
// Na primeira vez, busca essa versão neste repositório e guarda no banco.
const BANCO = process.env.DATABASE_URL;
const SQL = process.env.SQL_URL || `https://${new URL(BANCO).hostname.replace(/^[^.]+\./, 'api.')}/sql`;
const ORIGEM = process.env.ORIGEM || 'https://raw.githubusercontent.com/MGaldinoo/organiza-financas';

async function consultar(query, params = []) {
  const resposta = await fetch(SQL, {
    method: 'POST',
    headers: { 'Neon-Connection-String': BANCO, 'Neon-Raw-Text-Output': 'true' },
    body: JSON.stringify({ query, params }),
  });
  if (!resposta.ok) throw new Error(await resposta.text());
  return (await resposta.json()).rows;
}

const ler = async (nome) => (await consultar('SELECT parte FROM site_arquivos WHERE nome = $1', [nome]))[0]?.parte;

async function abrir() {
  const versao = await ler('versao');
  let codigo = await ler(`${versao}/servidor.mjs`);

  if (!codigo) {
    const pacote = await fetch(`${ORIGEM}/${versao}/compacto/site.json`);
    if (!pacote.ok) throw new Error(`GitHub respondeu ${pacote.status}`);
    await consultar(
      "INSERT INTO site_arquivos SELECT $1 || '/' || key, 0, value FROM json_each_text($2::json) ON CONFLICT DO NOTHING",
      [versao, await pacote.text()],
    );
    codigo = await ler(`${versao}/servidor.mjs`);
  }

  process.env.VERSAO = versao;
  return (await import(`data:text/javascript;base64,${Buffer.from(codigo).toString('base64')}`)).default;
}

let servidor;

export default {
  async fetch(pedido) {
    servidor ??= abrir();
    try {
      return await (await servidor).fetch(pedido);
    } catch (erro) {
      servidor = null;
      throw erro;
    }
  },
};
