# Como publicar o Engarrafou na Google Play

## O que só você pode fazer
1. **Criar a conta de desenvolvedor** em https://play.google.com/console (taxa única, paga com cartão; o Google pede documento).
2. **Guardar a chave.** `engarrafou-upload.jks` e `keystore.properties` assinam o aplicativo. Guarde os dois em lugar seguro, fora do GitHub, e não mande para ninguém.
3. **Consultar a marca "Engarrafou"** em https://busca.inpi.gov.br antes de gastar com divulgação.

## Passo a passo
1. No Play Console, toque em **Criar app**: nome "Engarrafou: Cidade e Trânsito", português (Brasil), jogo, gratuito ou pago. **Um app gratuito não pode virar pago depois.**
2. Em **Teste fechado**, crie uma versão e envie `engarrafou-1.0.1.aab`. Aceite a assinatura pelo Google Play.
3. Preencha a página da loja com `store/textos.md`, o ícone, o banner e as fotos da pasta `store/`.
4. Responda aos formulários com a parte final de `store/textos.md`.
5. Conta pessoal nova: convide **12 pessoas** por e-mail. Elas precisam ficar no teste por **14 dias seguidos**.
6. Depois disso, peça o acesso à produção e publique.

O identificador `br.com.engarrafou` não pode mais mudar depois do primeiro envio.

## Antes do primeiro envio: anúncio e cobrança
Hoje o aplicativo usa **anúncio e compra de teste**, que liberam tudo sem cobrar. Não envie à loja assim.
- Ligue os de verdade em `app/main.js`: `native.showAd`, `native.buy` e `native.owned` (devolve a compra a quem reinstalou; os formatos estão em `src/native.js`).
- `showAd` precisa chamar `opened()` quando o anúncio aparece; sem isso o jogo desiste em 8 segundos. Se ele carregar depois, não o mostre.
- Reescreva em `store/textos.md` a linha "Sem anúncios e sem compras" e as respostas dos formulários.

## Gerar uma versão nova
Precisa de Node 24, Java 21 e Android SDK 37.

1. Aumente `engarrafou` em `versoes.json` (na pasta de cima) e some 1 em `versionCode`, em `android/app/build.gradle`. As regras estão em `VERSOES.md`.
2. Copie `keystore.properties` para `android/` e ajuste o caminho em `storeFile`.
3. Rode `npm install` nesta pasta e na de cima, depois `npm run aab`.

O pacote sai em `android/app/build/outputs/bundle/release/`.
