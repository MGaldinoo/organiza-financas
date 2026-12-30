// Conversa com o Postgres do Neon por HTTPS, sem precisar instalar nenhum pacote.

const conexao = process.env.DATABASE_URL;

// SQL_URL só é usada nos testes. No Neon, o endereço sai da própria conexão.
const endereco = process.env.SQL_URL
  || `https://${new URL(conexao).hostname.replace(/^[^.]+\./, 'api.')}/sql`;

// Os valores sempre vão separados do comando ($1, $2...), o que impede injeção de SQL.
export async function consultar(comando, valores = []) {
  const resposta = await fetch(endereco, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Neon-Connection-String': conexao,
      'Neon-Raw-Text-Output': 'true',
    },
    body: JSON.stringify({
      query: comando,
      params: valores.map((valor) => (valor === null || valor === undefined ? null : String(valor))),
    }),
  });

  if (!resposta.ok) {
    throw new Error(`Banco respondeu ${resposta.status}: ${await resposta.text()}`);
  }
  return (await resposta.json()).rows;
}

// Para leituras: o próprio Postgres monta o JSON
export async function lerJson(comando, valores) {
  const [linha] = await consultar(`SELECT (${comando})::text AS json`, valores);
  return JSON.parse(linha.json);
}
