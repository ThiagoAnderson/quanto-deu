# Quanto Deu?

Controle e comparação de preços de supermercado. Registre o que comprou, onde e por quanto, e acompanhe como cada produto evolui de preço ao longo do tempo e entre mercados.

## Stack

- **App**: Expo (React Native + Web via `react-native-web`), Expo Router, NativeWind/Tailwind
- **Backend**: Express + tRPC, PostgreSQL (Supabase) via Drizzle ORM
- **Autenticação**: Supabase Auth (opcional — veja "Modo demonstração" abaixo)
- **Câmera/scanner**: `expo-camera` (leitura real de código de barras EAN-13/EAN-8/UPC-A)
- **Foto de produto**: `expo-image-picker` (câmera ou galeria), com abstração para upload no Supabase Storage
- **Testes**: Vitest

## Instalação

```bash
pnpm install
```

> Este projeto foi editado num ambiente sem acesso à internet, então `expo-camera` e `expo-image-picker` foram adicionados ao `package.json` "de cabeça" (versões compatíveis com o Expo SDK usado aqui). **Antes de rodar pela primeira vez**, confirme as versões exatas com:
> ```bash
> npx expo install expo-camera expo-image-picker
> ```
> Isso corrige a versão para a exata combinação esperada pelo SDK do Expo instalado, se houver alguma divergência.

## Variáveis de ambiente

Crie um arquivo `.env` na raiz (ele **nunca** deve ser commitado — já está no `.gitignore`):

```bash
# Opcional — sem isso o app funciona em modo demonstração (ver abaixo)
EXPO_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=eyJ...

# Banco de dados (PostgreSQL) — necessário só para persistência no backend
# Supabase: botão "Connect" > "Session pooler"
DATABASE_URL=postgresql://postgres.xxxx:SENHA@aws-0-regiao.pooler.supabase.com:5432/postgres
SUPABASE_URL=https://xxxx.supabase.co

# Só em desenvolvimento, para o celular alcançar a API (IP do seu computador)
EXPO_PUBLIC_API_BASE_URL=http://localhost:3000
```

## Executando

```bash
pnpm dev          # sobe API (server/_core) + Metro/Expo web juntos
pnpm dev:metro    # só o app (Expo)
pnpm dev:server   # só a API
pnpm android      # abre no emulador/dispositivo Android
pnpm ios          # abre no simulador/dispositivo iOS
```

## Testes e verificação de tipos

```bash
pnpm check   # tsc --noEmit
pnpm test    # vitest run
pnpm lint    # expo lint
```

## Banco de dados

O schema fica em `drizzle/schema.pg.ts` (PostgreSQL). Para gerar e aplicar migrações no banco configurado em `DATABASE_URL`:

```bash
pnpm db:push
```

Sem `DATABASE_URL` configurada, o app continua funcionando normalmente em **modo demonstração** (dados só no dispositivo, via `AsyncStorage`) — o backend só é necessário para sincronizar dados entre aparelhos/contas reais.

## Modo demonstração

Sem `EXPO_PUBLIC_SUPABASE_URL`/`EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` configuradas, o app abre direto em modo demonstração: sem login, com produtos/compras de exemplo, tudo salvo localmente (`AsyncStorage`). É o modo padrão para desenvolver e testar sem precisar de credenciais.

Para habilitar contas reais (cadastro, login, recuperação de senha por e-mail):

1. Configure as duas variáveis `EXPO_PUBLIC_SUPABASE_*` acima.
2. Aplique `supabase/migrations/001_profiles.sql` no SQL Editor do seu projeto Supabase.
3. Em **Authentication → URL Configuration**, adicione os redirects:
   - `<scheme>://auth/callback`
   - `<scheme>://auth/reset-password`
   (o `scheme` exato está em `app.config.ts`, gerado a partir do bundle ID).

## Câmera, scanner de código de barras e foto

- O scanner (`src/components/barcode/BarcodeScanner.tsx`) usa a câmera real do aparelho via `expo-camera`. Sem permissão de câmera, ou em ambientes sem câmera (web sem `getUserMedia`, simulador), ele cai automaticamente para digitação manual do código (`BarcodeInput`).
- Permissões necessárias (já configuradas nos plugins do `app.config.ts`, com textos em pt-BR):
  - **Câmera** — para escanear código de barras e tirar foto do produto.
  - **Fotos/galeria** — para escolher uma foto já existente.
- Fotos de produto ficam só no aparelho (URI local) em modo demonstração. Com Supabase configurado, são enviadas para o bucket `product-images` do Supabase Storage (você precisa criar esse bucket manualmente, como público, uma única vez) — nunca são guardadas como base64 no banco.

## Estrutura (resumo)

```
app/                 rotas (Expo Router)
src/screens/          telas (Home, Produtos, Comparar, Histórico, Nova Compra, Produto...)
src/components/       componentes reutilizáveis (barcode/, product/, purchase/...)
src/data/             estado local (AppDataContext) e repositório (repository.ts)
src/theme/            paleta de cores única do app (colors.ts)
src/lib/               utilidades puras (barcode.ts, dates.ts)
server/                API tRPC + Express
drizzle/               schema e migrações do banco
tests/                  testes (Vitest)
```

## Backend e autenticação

Quando o Supabase estiver configurado, o access token do Supabase é enviado ao backend tRPC e validado pelo endpoint JWKS do projeto. O backend cria/sincroniza o usuário correspondente na tabela `users` do Postgres e mantém os dados de produtos, mercados e compras isolados por usuário (o isolamento é feito pelos filtros `userId` no servidor, já que o backend conecta direto no Postgres).

O servidor precisa de `SUPABASE_URL` (ou pode reutilizar `EXPO_PUBLIC_SUPABASE_URL`) além de `DATABASE_URL`.

## Publicação (site na internet)

O servidor Express entrega a API (`/api/trpc`) e o site (export web do Expo) no mesmo endereço, então não há CORS nem URL de API para configurar em produção.

```bash
npm run build   # gera web-dist/ (site) e dist/server.cjs (servidor)
npm start       # NODE_ENV=production node dist/server.cjs
```

O `Dockerfile` e o `render.yaml` já deixam tudo pronto para Render ou Railway. Variáveis necessárias no serviço: `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_URL` e `DATABASE_URL`. As duas `EXPO_PUBLIC_*` são lidas no momento do build. **Não** defina `EXPO_PUBLIC_API_BASE_URL` em produção.

Depois de publicar, no Supabase em **Authentication → URL Configuration**, ajuste o *Site URL* para o endereço do site e adicione em *Redirect URLs*: `https://SEU-SITE/auth/callback` e `https://SEU-SITE/auth/reset-password`.

## Limitações conhecidas

- A persistência real depende de `DATABASE_URL` e da configuração do Supabase. Sem banco PostgreSQL, o modo demonstração continua local.
- Fotos remotas dependem da criação do bucket `product-images` e das policies do Supabase Storage.


## Scanner de código de barras

O aplicativo possui scanner real com `expo-camera`, e não apenas uma interface visual. O scanner pode ser aberto pelo Dashboard e pela tela de produtos, além de aparecer no cadastro de produto e nos itens de uma compra.

Fluxo atual:
- código já cadastrado → abre o produto correspondente;
- código ainda não cadastrado → abre o cadastro de produto com o EAN preenchido;
- leitura válida → feedback tátil e bloqueio contra leituras duplicadas;
- câmera indisponível/permissão negada → entrada manual do código;
- durante a câmera → lanterna e moldura de leitura animada.

A consulta automática a bancos externos de produtos por EAN ainda não está incluída nesta versão.


## Edição integrada (v2.0.0)

Esta versão combina a consulta automática de produtos por código de barras com a leitura/importação de NFC-e. Consulte [MELHORIAS-INTEGRADAS.md](./MELHORIAS-INTEGRADAS.md) para os recursos reunidos, comandos de validação e limitações conhecidas.
