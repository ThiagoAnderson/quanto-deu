# Implementação do preenchimento automático

Esta versão integra a funcionalidade do pacote `autopreenchimento-scan.zip` ao projeto principal `quanto-deu-atualizado.zip`.

## O que foi integrado

- Consulta de produto por código de barras à Open Food Facts.
- Preenchimento de nome, marca, categoria e embalagem quando a base externa tem dados.
- Preservação do cadastro manual quando o produto não é encontrado ou a rede falha.
- Leitura de QR Code com payload JSON compatível.
- Sugestão do último preço registrado no histórico do usuário.
- Testes unitários de resolução de códigos e mapeamento de respostas externas.

## Limitações

- Open Food Facts não é uma base de preços de supermercados e não retorna preço de venda.
- A cobertura de produtos varia; produtos de limpeza e higiene podem não estar cadastrados.
- QR de nota fiscal não é o mesmo que QR de produto: a leitura fiscal depende de um fluxo específico e compatível.
- O código precisa ser testado no dispositivo e com as credenciais/configuração reais do projeto antes de publicar.

## Verificação local

Na pasta do projeto, execute:

```bash
pnpm install
pnpm check
pnpm test
pnpm lint
npx expo start
```

No celular Android, abra o Expo Go se o projeto e os módulos nativos utilizados forem compatíveis; caso contrário, gere um development build conforme a documentação do Expo.
