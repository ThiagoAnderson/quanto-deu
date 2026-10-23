# Quanto Deu? — edição integrada

Esta edição combina as duas versões recebidas, usando a versão com consulta de produtos como base e reincorporando a importação de NFC-e da versão completa.

## O que foi integrado

- Consulta de produtos por código de barras com Open Food Facts e resolução de códigos/payloads (`src/lib/openFoodFacts.ts`, `src/lib/productLookup.ts`).
- Scanner de código de barras e fluxo de cadastro/compra já existentes na base melhorada.
- Leitura e validação do QR Code da NFC-e (`src/lib/nfce.ts`).
- Busca da página pública da nota no servidor, análise do HTML e conversão dos itens para rascunho de compra (`server/nfceFetch.ts`, `shared/nfceHtml.ts`, `src/lib/nfceImport.ts`).
- Endpoint tRPC protegido `nfce.importFromUrl`, com validação de URL e limite de chamadas por usuário.
- Testes da consulta de produtos e testes da leitura/importação de NFC-e.

## Como executar

Requer Node.js 20 ou compatível com Expo SDK 54 e pnpm 9 (recomendado).

```bash
pnpm install
pnpm check
pnpm test
pnpm dev
```

Para iniciar apenas a aplicação web: `pnpm dev:metro`. Para iniciar apenas a API: `pnpm dev:server`.

## Configuração

O aplicativo mantém o modo demonstração sem credenciais, com dados locais. Para autenticação e persistência no servidor, configure as variáveis Supabase e `DATABASE_URL` descritas no `README.md`.

## Limites importantes

- Open Food Facts pode não ter todos os produtos; nome, marca e categoria dependem dos dados comunitários disponíveis. Não fornece preço confiável de supermercado para a compra atual.
- A leitura da NFC-e depende do portal estadual estar acessível e de seu HTML continuar compatível. A nota deve ser conferida antes de salvar; o leitor não deve ser tratado como garantia fiscal.
- A execução dos comandos de verificação deve ser feita no ambiente de desenvolvimento após instalar dependências e configurar o ambiente. A integração foi feita no código-fonte, mas a compilação/testes não puderam ser confirmados nesta sessão por falta de conclusão da instalação de dependências.
