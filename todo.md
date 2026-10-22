# Quanto Deu? — status da implementação

## Concluído no código
- [x] Navegação Expo Router para onboarding, login, cadastro, abas, compras e produtos.
- [x] Modo demonstração local persistido em AsyncStorage.
- [x] Camada única de dados (`src/data/repository.ts`) para demo e backend.
- [x] Produtos, mercados, compras e itens de compra no schema Drizzle.
- [x] Compra com múltiplos itens e total calculado automaticamente.
- [x] Edição/exclusão de produtos e compras.
- [x] Histórico real de compras e preços.
- [x] Comparação de produto por mercado e comparação de cesta.
- [x] Estatísticas derivadas de compras reais.
- [x] Scanner real com `expo-camera`, com fallback para digitação manual.
- [x] Scanner disponível diretamente no Dashboard: código existente abre o produto; código novo abre o cadastro já preenchido.
- [x] Feedback tátil após leitura válida e controle contra leitura duplicada.
- [x] Botão de lanterna durante a leitura pela câmera.
- [x] Moldura/linha de leitura animada e instruções mais claras no scanner.
- [x] Foto do produto com câmera/galeria e abstração de upload.
- [x] Código de barras tratado como string, preservando zeros à esquerda.
- [x] Sistema de cores centralizado em `src/theme/colors.ts`.
- [x] Rotas antigas de Produtos/Mais migradas para telas baseadas no repositório novo.
- [x] `AppScreen`/`AppDataContext` antigos removidos do fluxo principal.
- [x] Backend tRPC preparado para autenticação Supabase Bearer token + PostgreSQL.
- [x] Validação de propriedade de mercados/produtos ao criar/editar compras no backend.
- [x] Rota de callback do Supabase restaurada.
- [x] Migration `supabase/migrations/001_profiles.sql` adicionada.

## Pendente de ambiente/validação
- [ ] Instalar dependências com `pnpm install` em ambiente com internet.
- [ ] Regenerar `pnpm-lock.yaml`: o lockfile recebido não contém `expo-camera` nem `expo-image-picker`.
- [ ] Executar `pnpm check` com as dependências instaladas.
- [ ] Executar `pnpm test`.
- [ ] Executar `pnpm lint`.
- [ ] Executar `pnpm exec expo export --platform web`.
- [ ] Executar teste nativo em Android/iOS para validar câmera e permissões.
- [ ] Configurar `EXPO_PUBLIC_SUPABASE_URL` e `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
- [ ] Configurar `SUPABASE_URL` no servidor (pode usar o mesmo valor da URL pública).
- [ ] Configurar `DATABASE_URL` do PostgreSQL.
- [ ] Aplicar `supabase/migrations/001_profiles.sql`.
- [ ] Criar/configurar o bucket `product-images` no Supabase Storage e suas policies.
- [ ] Rodar `pnpm db:push` para gerar/aplicar as tabelas novas do Drizzle no PostgreSQL.
- [ ] Testar login/cadastro real, sincronização tRPC e persistência entre dispositivos.

## Observação sobre compilação
A revisão desta entrega foi feita sem `node_modules` disponível e sem acesso do ambiente de execução ao registry npm. Portanto, não é correto declarar que `pnpm check`, `pnpm test` ou o export web foram executados com sucesso nesta cópia. A análise estática confirmou que os arquivos TypeScript/TSX alterados não apresentam erro de sintaxe.
