# Organiza Finanças

Controle de gastos, contas, reserva de emergência e transição de CLT para PJ, sem cadastro.

**No ar:** https://br-summer-term-bl6484ax-financas.compute.c-17.us-east-1.aws.neon.tech

## O que faz

- Anota um gasto por frase: `gasolina 60 pix` vira valor, categoria e forma de pagamento.
- Mostra para onde foi o dinheiro, mês a mês.
- Controla as contas fixas, com calendário de vencimentos.
- Acompanha a reserva de emergência e a meta.
- Calcula quanto dá para se pagar por mês como PJ, com férias e 13º.
- Abre direto, sem login. Cada aparelho tem os próprios lançamentos e ninguém vê os de outra pessoa.
- No Android, recebe o texto de comprovantes pelo botão Compartilhar.

## Pastas

| Pasta | O que tem |
| --- | --- |
| `site/` | HTML, CSS e JavaScript da página |
| `servidor/` | Gravação dos dados e tabelas do banco |
| `android/` | Aplicativo Android e o script que gera o APK |
| `testes/` | Roda tudo no computador, com um banco de mentira |

## Rodar no computador

```bash
npm install --no-save @electric-sql/pglite
node testes/local.mjs
```

Abra http://localhost:8080

## Publicar

Cada envio para a `main` publica sozinho no Neon. Só precisa do segredo `NEON_API_KEY` em
*Settings > Secrets and variables > Actions*.

## Como os dados ficam separados

- Na primeira visita, o aparelho recebe um código secreto de 64 letras, em um cookie que a página não lê.
- Cada lançamento é gravado com esse código embaralhado, e toda consulta filtra por ele.
- Se a pessoa limpar os dados do navegador ou desinstalar o aplicativo, o código se perde e o painel recomeça do zero.
- A chave que assina o APK não fica neste repositório. Sem ela não dá para atualizar o aplicativo.
