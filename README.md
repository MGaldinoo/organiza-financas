# Organiza Finanças

Controle de gastos, contas, reserva de emergência e transição de CLT para PJ, feito para um casal.

**No ar:** https://br-summer-term-bl6484ax-financas.compute.c-17.us-east-1.aws.neon.tech

## O que faz

- Anota um gasto por frase: `gasolina 60 pix` vira valor, categoria e forma de pagamento.
- Mostra para onde foi o dinheiro, mês a mês.
- Controla as contas fixas, com calendário de vencimentos.
- Acompanha a reserva de emergência e a meta.
- Calcula quanto dá para se pagar por mês como PJ, com férias e 13º.
- Mostra os mesmos dados em todos os aparelhos da casa e diz quem fez cada gasto.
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

Abra http://localhost:8080/casa/teste/

## Publicar

Cada envio para a `main` publica sozinho no Neon. Só precisa do segredo `NEON_API_KEY` em
*Settings > Secrets and variables > Actions*.

## Segurança

- Não há login. O painel abre por um endereço particular, `/casa/CHAVE/`, que já vem no aplicativo.
- Sem a chave, o servidor não mostra nem grava nada.
- A chave fica só no Neon (variável `CHAVE`) e dentro do APK, nunca neste repositório.
- Se o endereço vazar, basta trocar a variável `CHAVE` e gerar o APK de novo.
- A chave que assina o APK também não fica aqui. Sem ela não dá para atualizar o aplicativo.
