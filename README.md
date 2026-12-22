# Múltipla Pro

App (PWA) para o dia a dia do síndico: cadastros de condomínios, manutenções com fotos, leituras de gás e água por apartamento e relatório mensal em PDF.

- Funciona offline no celular e no PC; sincroniza com o Supabase quando há internet.
- Contas novas precisam ser aprovadas por um administrador (menu lateral, Equipe).
- `supabase/` tem os scripts SQL do banco (rodar em ordem no SQL Editor).

## Android (Google Play)

`android/twa-manifest.json` descreve o app da loja, que abre o PWA em tela cheia (Trusted Web Activity).
Para gerar o projeto e o pacote `.aab`: `npx @bubblewrap/cli update` e `npx @bubblewrap/cli build`, dentro de `android/`.

- O `packageId` não pode mudar depois da primeira publicação.
- A chave de assinatura (`android.keystore`) nunca entra no repositório.
- O endereço do app precisa publicar `/.well-known/assetlinks.json` com a impressão digital da chave mostrada no Play Console.
