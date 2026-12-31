# Organiza Finanças

Controle de gastos, contas, reserva de emergência e transição de CLT para PJ, com uma conta para cada pessoa.

**No ar:** https://br-summer-term-bl6484ax-financas.compute.c-17.us-east-1.aws.neon.tech

## O que faz

- Anota um gasto por frase: `gasolina 60 pix` vira valor, categoria e forma de pagamento.
- Mostra para onde foi o dinheiro, mês a mês.
- Controla contas de todo mês e de uma vez só, com calendário de vencimentos.
- Deixa criar as próprias categorias.
- Tem conta de casal: duas pessoas, cada uma com seu login, veem e alteram os mesmos lançamentos.
- Acompanha compras parceladas, com contagem das parcelas que faltam: 10 de 10, 9 de 10...
- Acompanha a reserva de emergência e a meta.
- Calcula quanto dá para se pagar por mês como PJ, com férias e 13º.
- Tem cadastro e login por e-mail. Cada pessoa vê só os próprios lançamentos, em qualquer aparelho.
- No Android, recebe o texto de comprovantes pelo botão Compartilhar.

## Pastas

| Pasta | O que tem |
| --- | --- |
| `site/` | HTML, CSS e JavaScript da página |
| `servidor/` | Contas de acesso, gravação dos dados e tabelas do banco |
| `android/` | Aplicativo Android e o script que gera o APK |
| `compacto/` | Junta e encolhe tudo em `site.json`, que é o que o Neon publica |
| `testes/` | Roda tudo no computador, com um banco de mentira |

## Rodar no computador

```bash
npm install --no-save @electric-sql/pglite
node testes/local.mjs
```

Abra http://localhost:8080

## Publicar

1. `npm install --no-save esbuild html-minifier-terser && node compacto/gerar.mjs`
2. Enviar para o GitHub.
3. No banco, gravar o código do commit na linha `versao` de `site_arquivos` e publicar a Function com
   outro valor em `PUBLICACAO`. Sem mudar esse valor, o Neon mantém ligado o servidor antigo.

A Function (`compacto/carregador.mjs`) busca aquela versão neste repositório uma vez só e guarda no
banco. Para voltar atrás, basta gravar o código do commit anterior. Quem está com o site aberto
recebe a versão nova sozinho.

## Segurança

- Cada conta tem um código de dono. Tudo é gravado com ele e toda consulta filtra por ele.
- As senhas são embaralhadas com scrypt. Ninguém consegue ler a original.
- Oito senhas erradas travam a entrada daquele e-mail por 15 minutos.
- O login fica em cookie que o JavaScript não alcança.
- Ainda não existe recuperação de senha por e-mail.
- A chave que assina o APK não fica neste repositório. Sem ela não dá para atualizar o aplicativo.

---

Desenvolvido por **[Galddino.Dev](https://github.com/MGaldinoo)** · [Saiba mais e fale comigo](https://galddinodev.netlify.app/)
