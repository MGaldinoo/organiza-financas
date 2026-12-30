// Junta e encolhe tudo em compacto/site.json, o arquivo que o carregador publica.
// Uso: npm install --no-save esbuild html-minifier-terser && node compacto/gerar.mjs
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build, transform } from 'esbuild';
import { minify } from 'html-minifier-terser';

const caminho = (nome) => fileURLToPath(new URL(`../${nome}`, import.meta.url));
const ler = (nome, formato = 'utf8') => readFile(caminho(nome), formato);

async function juntar(entrada, opcoes) {
  const { outputFiles } = await build({
    entryPoints: [caminho(entrada)], bundle: true, minify: true, format: 'esm', charset: 'utf8', write: false, ...opcoes,
  });
  return outputFiles[0].text;
}

const encolher = async (nome, opcoes) => (await transform(await ler(nome), { minify: true, charset: 'utf8', ...opcoes })).code;

const site = {
  'js/app.js': await juntar('site/js/app.js', { target: 'es2022' }),
  'css/estilo.css': await encolher('site/css/estilo.css', { loader: 'css' }),
  'sw.js': await encolher('site/sw.js'),
  'manifest.json': JSON.stringify(JSON.parse(await ler('site/manifest.json'))),
  'icone-180.png': await ler('site/icone-180.png', 'base64'),
  'logo.webp': await ler('site/logo.webp', 'base64'),
};

const html = await minify(await ler('site/index.html'), {
  collapseWhitespace: true, conservativeCollapse: true, removeComments: true,
});
const versao = createHash('sha256').update(html + JSON.stringify(site)).digest('hex').slice(0, 12);

// O endereço muda a cada versão, então nenhum navegador fica com o arquivo antigo
site['index.html'] = html
  .replace('<html lang="pt-BR"', `<html lang="pt-BR" data-versao="${versao}"`)
  .replace('/css/estilo.css"', `/css/estilo.css?v=${versao}"`)
  .replace('/js/app.js"', `/js/app.js?v=${versao}"`);
if (site['index.html'].split(versao).length !== 4) throw new Error('A versão não entrou no HTML.');

site['servidor.mjs'] = await juntar('servidor/index.mjs', {
  platform: 'node',
  define: { 'import.meta.url': '"file:///x/"', 'process.env.VERSAO_DO_SITE': JSON.stringify(versao) },
  plugins: [{
    name: 'arquivos-no-banco',
    setup: (etapa) => etapa.onResolve({ filter: /^node:fs\/promises$/ }, () => ({ path: caminho('compacto/leitor.mjs') })),
  }],
});

await writeFile(caminho('compacto/site.json'), JSON.stringify(site));
console.log(`compacto/site.json pronto, versão ${versao}`);
