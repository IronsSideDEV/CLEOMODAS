# Cleo Modas — site institucional

Site com abertura cinematográfica (assinatura do logo + 4 manequins girando), showroom de roupas em arara
(leque em perspectiva, arraste, destaque e rotação por frames) e SEO local.
Stack: React · Bun · Vite · TypeScript · GSAP + ScrollTrigger. Sem backend, sem e-commerce.

## 1. Requisitos
- **Bun** (https://bun.sh). No Windows, abra o PowerShell e rode:
  ```powershell
  powershell -c "irm bun.sh/install.ps1 | iex"
  ```
  Feche e abra o terminal e confira com `bun --version`.
- **VS Code** (opcional, mas recomendado).
- Python 3 só é necessário se você for **reprocessar fotos** novas (seção 5). Para rodar o site não precisa.

## 2. Rodar o site
1. Extraia o ZIP.
2. Abra a pasta `cleo-modas` no VS Code (Arquivo > Abrir Pasta).
3. Abra o terminal integrado (Ctrl + ").
4. Instale as dependências (GSAP e tudo o mais já estão no `package.json`):
   ```powershell
   bun install
   ```
5. Inicie o servidor local:
   ```powershell
   bun run dev
   ```
6. Abra o endereço mostrado no terminal (normalmente http://localhost:5173).

## 3. Versão de produção
```powershell
bun run build
```
```powershell
bun run preview
```
O build gera a pasta `dist/` (é ela que vai para a hospedagem). O `preview` mostra a versão de produção em http://localhost:4173.
O build também cria `sitemap.xml`, `robots.txt` e as páginas `/masculino/`, `/feminino/`, `/infantil/` e `/marcas/`.

## 4. O que você precisa preencher
Tudo fica em **`src/config/site.ts`**:
| Campo | Situação |
|---|---|
| `domain` | **Troque pelo domínio real.** Hoje é um exemplo (`https://www.cleomodas.com.br`) e vai em canonical, sitemap, Open Graph e Schema.org |
| `phoneE164`, `whatsappNumber`, `phoneDisplay` | Já preenchidos com (11) 91532-9749 |
| `instagramUser` | **Vazio.** Preencha (sem @) e o Instagram aparece no contato e no Schema |
| `openingHours` | **Vazio.** Há um exemplo comentado. Enquanto vazio, o site diz "consulte pelo WhatsApp" |
| `address.postalCode` | Opcional (CEP) |
| `analytics.ga4MeasurementId` | **Vazio.** Cole o ID `G-XXXXXXXXXX` quando tiver |
| `analytics.searchConsoleVerification` | **Vazio.** Cole o código da meta tag do Search Console |

**Fachada:** salve a foto como `src/assets/brand/fachada.jpg` (ou .webp/.png). Ela aparece sozinha na seção "A loja".

## 5. Roupas e frames
Cada roupa é uma pasta em `src/assets/frames/<id-da-peca>/` com arquivos `01.webp`, `02.webp`, ...
A ordem é numérica (2 vem antes de 10). Cada peça pode ter uma quantidade diferente de frames (2, 4, 30, 50...).

**Adicionar uma roupa**
1. Crie `src/assets/frames/feminino-blusa-rosa/` e coloque os frames numerados (WebP, fundo transparente).
2. Rode `bun run assets:meta` (grava `meta.json` com tamanho e quantidade; exige Python 3).
3. Em `src/data/pieces.ts` acrescente um item com `id` igual ao nome da pasta, categoria, nome, texto alternativo e marca.

**Trocar frames de uma peça:** substitua os arquivos da pasta e rode `bun run assets:meta`.

**Reprocessar as fotos originais** (as sheets estão em `originais/`): `pip install rembg onnxruntime pillow numpy scipy scikit-image` e depois
`python3 tools/process_assets.py <pasta-com-as-sheets>`. O script recorta cada frame, remove o fundo e converte para WebP.

**Manequins da abertura:** `src/assets/mannequins/<masculino|feminino|menino|menina>/01..12.webp` (giro completo de 12 frames, 0 = frente, 5 = costas).
A coreografia (de qual frame a qual frame cada manequim gira) está em `src/animations/mannequins.ts`.

## 6. Marcas
As fotos recebidas **não têm nenhuma marca legível** (a polo tem só uma etiqueta ilegível; "Sweet Treat" é estampa).
Por isso **nenhuma marca foi inventada**: as peças aparecem como "Marca não identificada" e a seção Marcas tem um texto geral.
- Para a peça: em `src/data/pieces.ts`, preencha `brand: "Nome da marca"`. A marca aparece na legenda, no painel e no índice.
- Para a seção Marcas: adicione em `src/data/brands.ts` (`{ name: "Nome" }`, logo opcional). Só liste marcas confirmadas.
- Para esconder "Marca não identificada": `SHOW_UNIDENTIFIED_BRAND = false` em `src/data/brands.ts`.

## 7. Estrutura
```
src/config/site.ts      dados da loja (nome, telefone, endereço, domínio, analytics)
src/data/               categorias, peças, marcas
src/components/         Hero (abertura), Rack (arara), Showroom, Brands, About, Contact...
src/animations/         coreografia dos manequins
src/lib/                frames (fila de carga, cross-fade), sequências, rotas, movimento
src/assets/             frames das roupas, manequins, logo e traços da assinatura
seo/plugin.ts           meta tags, Open Graph, Schema.org, sitemap, robots e páginas por rota
tools/                  scripts Python de tratamento de imagens
originais/              fotos originais enviadas (para reprocessar quando quiser)
```

## 8. Performance e acessibilidade
- Frames carregam sob demanda: só a peça em foco e as vizinhas; o que fica longe é liberado da memória.
- Aparelhos com pouca memória/CPU carregam menos peças à frente.
- Movimento reduzido (`prefers-reduced-motion`): sem abertura animada, vai direto ao estado final.
- Botão "Pular abertura"; rolar a página durante a abertura acelera até o fim.
- Gesto horizontal move a arara/gira a roupa; gesto vertical rola a página normalmente.
- O site não usa WebGL.
