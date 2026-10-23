# Leitura automática de produto no Quanto Deu?

## O que foi implementado

- Ao confirmar um código de barras no campo manual ou ler com a câmera, o app procura primeiro o produto no cadastro local.
- Se não encontrar localmente, consulta a API pública Open Food Facts pelo EAN/UPC.
- Quando encontra os dados, preenche nome, marca, categoria e embalagem quando disponíveis.
- Quando não encontra, informa isso e deixa o formulário disponível para cadastro manual.
- Foi adicionado um botão para ler QR Code com payload JSON. O app reconhece campos comuns em português e inglês, incluindo `nome`/`name`, `marca`/`brand`, `categoria`/`category`, `ean`/`barcode` e `embalagem`/`packageSize`. Também aceita esses campos dentro de um objeto `product`.
- A busca não inventa preço nem estoque. O preço continua sendo informado pelo usuário, pois o código do produto normalmente não contém o preço praticado por cada mercado.

## Arquivos alterados

- `src/screens/ProductFormScreen.tsx`: integra a busca e o preenchimento automático ao formulário.
- `src/lib/productLookup.ts`: contém a consulta externa e a leitura de payload JSON de QR Code.

## Observações

A consulta Open Food Facts exige conexão com a internet e os dados dependem do que foi cadastrado na base pública. Produtos ausentes ou com informações incompletas continuam podendo ser cadastrados manualmente. QR Codes de notas fiscais não são tratados como payload de produto; o botão novo é destinado a QR Codes que carreguem os dados do produto em JSON.
