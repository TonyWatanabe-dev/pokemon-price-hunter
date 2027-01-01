# Links de afiliado (Mercado Livre)

O site usa links de afiliado do Mercado Livre em **491 anúncios** (mapa de 17/10/2026, renovado em 30/10/2026, gerado pelo dono no Gerador de links do painel a partir das URLs que o site mostrava, etiqueta `tw20261010142247307`). Também em 30/10/2026, o dono gerou 183 links para anúncios que ainda não aparecem no site (catálogo de produtos Pokémon TCG e acessórios): eles só passam a valer quando o robô coletar aquele anúncio. Ficaram de fora os anúncios cujo link gerado se repetia em mais de um anúncio (46 em 17/10; 288 em 30/10, porque o gerador passou a devolver um link por página de catálogo `/p/`, igual para todos os vendedores) e 6 links novos idênticos a um link já mapeado para outro anúncio: não dá para garantir que ele leva a cada um. O link geral do dono (`https://meli.la/1BzQ4PU`) continua guardado e desligado. Anúncio fora do mapa abre na URL original da oferta, como antes.

Em 01/11/2026 entraram mais **191 anúncios** (total 682), gerados com a etiqueta `tcgpricehunter`, criada pelo dono nesse dia. Esses links foram gerados a partir da URL do anúncio (`https://produto.mercadolivre.com.br/MLB-<item_id>-_JM`), e não da página de catálogo. Foi conferido abrindo os links: um link gerado de `/p/MLB…?pdp_filters=item_id…` leva ao perfil social com o **produto de catálogo** e ignora o vendedor. Já o link gerado da URL do anúncio leva ao `item_id` certo. Ficaram de fora 7 anúncios que o gerador recusou por estarem pausados.

Em 03/11/2026 entraram mais **942 anúncios** e **21 links foram trocados** (total 1.913), gerados com a etiqueta `tcgpricehunter` pela mesma regra (URL do anúncio `MLB-<item_id>-_JM`, nunca `/p/`). A lista veio da busca "pokémon blister" do Mercado Livre (25 páginas): blisters unitários, duplos, triplos, quádruplos, gigantes, boosters avulsos, kits e caixas lacradas; cartas avulsas e outros TCGs ficaram de fora. Os 21 links trocados eram anúncios já mapeados com a etiqueta antiga `tw20261010142247307` e passaram para `tcgpricehunter`. Amostras abertas no navegador levaram ao `item_id` certo. O gerador recusou 5 anúncios (2 de produto usado e 3 de vendedor com reputação vermelha ou laranja), que não entraram.

Para renovar o mapa: listar os anúncios do ML em `data/offers.json` (branch `data`), montar a URL de cada anúncio no formato `produto.mercadolivre.com.br/MLB-<id>-_JM`, gerar os links no painel (no máximo 30 por vez), pedir a tabela "URL original ; link gerado" e acrescentar em `anuncios`. Não gere a partir de `/p/`. Link repetido em mais de um anúncio é descartado (o teste `test/affiliate-links-tests.js` recusa).

## Regra do dono (17/10/2026)

Decisão do proprietário, que paga a operação do site com as comissões:

- **Desempate a favor do link do dono.** Quando duas ofertas do mesmo produto têm o **mesmo total comparável** (mesma situação de frete), a que tem link de afiliado do dono aparece primeiro e vira a melhor oferta. Ela **nunca** passa na frente de uma oferta mais barata, nem de uma com frete conhecido quando a dela é desconhecido. Nenhum outro link perde visibilidade.
- **Sem etiqueta no site.** O link de afiliado é tratado como link normal: não há selo "Link de afiliado", ⓘ nem aviso junto do botão ou do bloco "Também na Amazon". A divulgação fica **geral**: rodapé (com a frase do Programa de Associados da Amazon e a regra do desempate) e Termos (seção 4). O atributo invisível `rel="nofollow sponsored"` continua nos links pagos (pedido do Google).
- **Grupos (Telegram/WhatsApp):** ofertas sem link do dono saem uma vez; as com link do dono são postadas e repostadas todo dia, a cada 24 h, espaçadas (regra dos bots, em `src/agents/social/auto.js`).
- **Posts dos grupos sem frase de afiliado (decisão do proprietário, 24/10/2026, PR #873).** O post traz só título, preço, loja, link e dica de cupom; a linha "Link de afiliado: podemos receber comissão…" saiu (`montarLegenda` em `src/agents/social/legenda.js`). A divulgação geral continua no rodapé e nos Termos do site. Os rascunhos editoriais (`rascunho.js`, carrossel) não mudaram.

## Regras que o código garante


1. **O afiliado só desempata.** Preço, frete, estoque e nota não mudam, e os módulos de ranking (`api/_lib/offer-rank.mjs`, `api/_lib/site.mjs`, `src/core/*`) continuam sem ler a configuração. O `offer-rank` tem um desempate registrável (`setTiePreference`), consultado só quando o total comparável empata, antes do id; as rotas que mostram ofertas (`api/v1.mjs`, `api/pagina.mjs`) registram `afiliadoPreferido` de `api/_lib/affiliates.mjs`. Na página, `byTot` e a ordem por preço usam `afPref` (mesma regra, com o mapa de `/api/v1/afiliados`). O Opportunity Engine (banco) não foi alterado: empate lá segue por id. Testes: `test/afiliado-desempate-tests.js` (só em empate, nunca acima de mais barata) e `test/affiliate-links-tests.js` (sem empate, resultados idênticos com e sem afiliado).
2. **A URL original continua sendo o dado.** `o.url` não é alterada em lugar nenhum: nem no robô, nem no banco, nem na API. Só o `href` do botão "Ver oferta" passa por `outUrl()` (em `index.html`), que devolve:
   - o link de afiliado **daquele anúncio**, quando ele está no mapa e passa na validação;
   - a própria URL original, intacta, em qualquer outro caso: outra loja, anúncio do ML fora do mapa, página de catálogo sem vendedor, destino inválido ou config ausente.
3. **Link de outra loja nunca vira link do ML.** A troca só acontece quando a URL da oferta é um anúncio do Mercado Livre (`MLB…` no caminho, ou `pdp_filters=item_id:MLB…`).
4. **O link geral nunca vai para um anúncio.** Ele só pode aparecer no rodapé, com o rótulo "Ver mais no Mercado Livre", sem etiqueta de afiliado (regra de 17/10). Isso exige duas marcações na config: `ativo: true` e `destinoConfirmado: true`.
5. **Nada é anexado à URL.** O link é usado inteiro, exatamente como o painel do ML gerou. Não montamos parâmetro de tracking e não inventamos parâmetro de afiliado. Isso mantém válido o teste `test/outbound-links-tests.js` (#116: "links de saída sem tracking"). A única forma de `href` nova que ele aceita é `${esc(safeUrl(outUrl(<url>)))}`, sempre dentro de `safeUrl`.
6. **Destino validado duas vezes**, no servidor e no navegador. Só é aceito link `https://` em `meli.la`, `mercadolivre.com.br`, `www.mercadolivre.com.br` ou `produto.mercadolivre.com.br`, sem credenciais, sem porta, sem espaço e sem aspas. Se o link for inválido, vale a URL original. Não existe redirecionador interno, então não há risco de open redirect.
7. **Layout igual, sem etiqueta.** Os botões mantêm `target="_blank"`, `rel="noopener"` e o texto `.sr` "(abre em nova aba)" da #181, e não ganham selo nem texto de afiliado (regra de 17/10; `test/affiliate-disclosure-site-tests.js` confere a ausência). Quando o destino é de afiliado, o `rel` ganha `nofollow sponsored` (`outRel` em `index.html`), igual aos links "Ver na Amazon" da #194; é um atributo invisível. O link geral do rodapé sai sempre com `rel="noopener nofollow sponsored"`. A divulgação é o aviso geral do rodapé e dos Termos.
8. **Cliques.** O evento agregado `click_store` que já existe (Vercel Analytics: loja, produto e preço, sem dados pessoais) não mudou. Não foi criado nenhum analytics novo.

## Onde configurar

Tudo fica num lugar só: **`config/affiliates.json`**. Quem lê esse arquivo é apenas `api/_lib/affiliates.mjs`. A página recebe a versão validada por `GET /api/v1/afiliados`, e esse pedido não consulta banco nem state.json.

```json
{
  "mercadolivre": {
    "anuncios": {
      "MLB1234567890": "https://meli.la/XXXXXXX"
    },
    "geral": { "url": "https://meli.la/1BzQ4PU", "rotulo": "Ver mais no Mercado Livre", "ativo": false, "destinoConfirmado": false }
  }
}
```

- **`anuncios`**: mapa do id do anúncio para o link de afiliado gerado para **esse** anúncio. O id é `MLB` seguido dos números. Ele aparece na URL da oferta (`produto.mercadolivre.com.br/MLB-1234567890-...` vira `MLB1234567890`; em `.../p/MLB19876543?pdp_filters=item_id%3AMLB4455667788`, o id é o do `item_id`: `MLB4455667788`). Uma entrada inválida é ignorada e não derruba o site.
- **`geral`**: o link geral do dono. Ele só é publicado (no rodapé) com `ativo: true` **e** `destinoConfirmado: true`.
- Os **Termos de uso** (seção 4) e o rodapé trazem sempre o aviso geral de afiliado (Mercado Livre, Amazon e Shopee) e a regra do desempate.
- Mudar a config exige um novo deploy das funções `api/v1.mjs` e `api/pagina.mjs`. O `vercel.json` inclui o arquivo nas duas com `includeFiles`.

## O que as regras oficiais do Mercado Livre dizem

As páginas do Programa de Afiliados e Criadores responderam 403 para leitura automática. Os trechos abaixo vêm dos resumos que a busca mostrou dessas mesmas páginas oficiais. Vale reler no painel antes de ativar qualquer link.

- **O link é gerado por página/oferta.** No Portal do Afiliado, em "Gerador de links", você abre a oferta que quer divulgar, copia o endereço da página, cola em "Insira 1 ou mais URLs separados por 1 linha", escolhe a etiqueta e clica em "Gerar". Dá para escolher entre link curto e completo. Fontes: [Gere seus links](https://www.mercadolivre.com.br/l/afiliados-gere-seus-links), [Primeiros passos](https://www.mercadolivre.com.br/l/afiliados-primeiros-passos) e [Portal do afiliado](https://www.mercadolivre.com.br/l/afiliados-portal-do-afiliado).
- **Compra de outro produto:** "Se alguém entrar pelo seu link e comprar outro produto, você também ganha", dentro de uma janela após o clique. O resumo de uma página oficial fala em 24 horas, e sites de terceiros falam em 30 dias. **Confirme nos termos.** Fontes: [Perguntas frequentes](https://www.mercadolivre.com.br/l/primeiros-passos-perguntas-frequentes-para-afiliados) e [Programa de afiliados e criadores](https://www.mercadolivre.com.br/l/afiliados-home).
- **Proibições:** impulsionar em buscadores ou em anúncios de busca/shopping (Google Ads, Google Shopping, Bing Ads, YouTube Ads); comprar pelos próprios links; e **compartilhar links ou IDs em grupos privados ou em sites que você não declarou**. Fontes: [Política](https://www.mercadolivre.com.br/l/afiliados-politica), [Quebra de política](https://www.mercadolivre.com.br/l/afiliados-quebra-de-politica) e [Motivos de suspensão](https://www.mercadolivre.com.br/ajuda/suspensao-conta-afiliado-regras_40039).
- **Comissão e pagamento:** até 16% por venda aprovada, variando por categoria. O pagamento cai no Mercado Pago, com período de revisão de 60 dias e mínimo de R$ 30. Fontes: [Ganhos](https://www.mercadolivre.com.br/l/afiliados-ganhos) e [Conheça o programa](https://www.mercadolivre.com.br/ajuda/27921).
- **Não foi encontrado nenhum parâmetro oficial e público** que transforme qualquer URL de anúncio em link de afiliado. Por isso o código não monta parâmetro nenhum.

### O link `meli.la/1BzQ4PU`

- Foi feita uma única requisição `HEAD`, sem seguir redirecionamento e sem login. A resposta foi **403 (CloudFront)**, sem cabeçalho `Location`. **O destino não pôde ser confirmado.**
- Pelas regras acima, `meli.la` é o formato de link curto que o gerador cria para uma página específica: um produto, uma lista, o perfil social ou uma campanha. **Não é um link "coringa"** que dá comissão em qualquer anúncio que a pessoa abrir sem passar por ele.
- Trocar o link de cada oferta pelo link geral mandaria a pessoa para outra página, e não para a oferta escolhida. Isso viola a regra 2. Por isso **o link geral não é aplicado a anúncios**.

## O que está confirmado e o que o dono precisa fazer

**Confirmado no código:** a infraestrutura, a validação, o fallback para a URL original, os resultados idênticos com e sem afiliado, e o fato de que nenhum link está ativo por padrão.

**O dono precisa, no painel de Afiliados (sem automação):**

1. **Declarar o site** (domínio do TCG Price Hunter) no perfil de afiliado. A política proíbe usar links em sites não declarados.
2. **Conferir para onde `https://meli.la/1BzQ4PU` leva**, abrindo o link logado no navegador. Se for uma página geral (perfil social, lista ou campanha) e você quiser exibi-la, marque `ativo: true` e `destinoConfirmado: true` em `geral`. Ela aparece só no rodapé.
3. **Para cada anúncio que quiser comissionar:** copiar a URL do anúncio que o site mostra, gerar o link no "Gerador de links" a partir **dessa** URL e adicionar `"MLB…": "<link gerado>"` em `anuncios`. O link precisa levar ao **mesmo anúncio**: o código não tem como conferir o destino de um link curto. Os anúncios do ML coletados mudam com o tempo (o robô escolhe os vendedores mais baratos), e uma entrada de um anúncio que saiu do site simplesmente não é usada.
4. **Revisar a janela de atribuição e as regras de divulgação** nos Termos e Condições do programa, e decidir se quer um aviso visível além do aviso dos Termos de uso e do texto para leitor de tela.

## Limitações

- Não há garantia de comissão. Ela depende das regras do ML (anúncio elegível, janela, compra não cancelada) e de o link do mapa ter sido gerado pela conta do dono para aquele anúncio.
- O destino do link curto não é verificado em tempo real, porque o site não faz rede para o ML.
- O arquivo `tools/page.template.html` (que diverge do `index.html`, issue #98) não usa o resolvedor. Os links dele continuam sendo a URL original.
- As pistas têm caminho próprio: `src/pistas-destino.js` (`PISTAS_DESTINO=0` desliga, `PISTAS_DESTINO_MAX` limita por rodada) segue o link curto do post só até descobrir o anúncio e guarda `{ loja, id, url }` sem nenhum parâmetro; o site troca pelo link do dono quando existe no mapa. O link de afiliado de quem postou nunca é publicado.
- Se a config ainda não carregou (ou falhou), os botões usam a URL original. Quando ela chega com anúncios, a tela é redesenhada uma vez.

## Fila de leitura manual das pistas

Com a API do ML barrada, a pista do ML não pode ser conferida (`src/pistas-ofertas.js`) e fica como "PISTA (NÃO VERIFICADA)", fora do site e do ranking. Para transformar essas pistas em oferta com dado lido por nós e link do dono:

```
node tools/pistas-fila-leitura.mjs --canal anjostcg --loja mercadolivre
```

A ferramenta lê a prévia pública do canal, identifica o produto no catálogo, resolve o destino de cada link curto (mesma regra de `src/pistas-destino.js`) e devolve a fila de anúncios com preço postado, produto, loja e id do anúncio. É somente leitura: não grava no banco nem na config, e **não lê configuração de afiliados** — esse ponto é só `api/_lib/affiliates.mjs` (`test/affiliate-isolation-tests.js`), então quais anúncios ainda precisam de link se confere no fluxo normal do mapa. A partir da fila, o preço/estoque é lido no navegador e gravado pelo fluxo normal (`config/afiliados/ml-leituras.json` + `tools/captura-importar.mjs`), e os links que faltam são gerados no linkbuilder com a conta `contato.tcgpricehunter`.

Opções: `--canal` (repetível; sem nenhum, usa `config/pistas.json`), `--horas` (padrão: `horasMaximas` da config), `--loja` (`mercadolivre`, `amazon`, `shopee`), `--json`, `--out`.

## Shopee

O site não coleta anúncios da Shopee, então não existe mapa por anúncio. Links gerados pelo dono no Portal de Afiliados em 17/10/2026 (ordem do pedido; o destino do link curto não pôde ser conferido daqui):

| Página | Link de afiliado | Onde é usado |
|---|---|---|
| `https://shopee.com.br` | `https://s.shopee.com.br/8fTCnyee7e` | "Link do canal" dos rascunhos de Social Media (`config/social-afiliados.json`) |
| `https://shopee.com.br/search?keyword=pokemon%20tcg` | `https://s.shopee.com.br/8pmd0He0mh` | Ainda não usado (candidato: botão da Shopee em /lojas) |
| `https://shopee.com.br/lvftcg` | `https://s.shopee.com.br/8KqMPMfunc` | Ainda não usado (candidato: LVF TCG em /lojas) |
| `https://shopee.com.br/asuamaneirafestas` | `https://s.shopee.com.br/8V9mbffHSf` | Ainda não usado (candidato: A Sua Maneira Festas em /lojas) |


## Emenda de 07/11/2026: site só com parceiros

Por decisão do proprietário em 07/11/2026, o site público passa a mostrar SÓ ofertas que levam o link de afiliado do dono: anúncios do Mercado Livre com link no mapa e as leituras manuais da Amazon e da Shopee (cada leitura sai sozinha em 48 h). As demais lojas continuam sendo lidas só como referência de mercado (ex.: "12% abaixo da média do mercado"); nome, link e oferta delas não são publicados. Isto emenda a regra "comissão nunca influencia ranking ou recomendação" em um ponto: a comissão passa a decidir QUEM entra no site. Entre os parceiros publicados a ordem continua por preço/nota e a comissão não reordena ninguém. A chave é a variável do repositório `SITE_SO_PARCEIROS` (padrão ligado, por decisão do dono; `0` em Settings → Actions → Variables e na env da Vercel volta ao antigo), lida só pelo workflow; ela não aparece em nenhum dado ou tela públicos.

Implementação (fase 1): `ofertaParceira` e `ofertasManuaisParceiras` em `api/_lib/affiliates.mjs` (único leitor da config); `src/parceiros.js` só as chama a partir de `src/run.js`. Filtro único e a montante: `state.json`, ranking, alertas, atividade, histórico do gráfico (`data/hist`), `history.jsonl` e o banco recebem só o conjunto publicado; `marketAverage` e `marketRef` vêm de todas as lojas lidas. Arquivos de operação (`offers.json`, `sources.json`, `review.json`) seguem completos para a rodada seguinte.

Implementação (fase 2, interface): `api/_lib/modo-parceiros.mjs` lê `SITE_SO_PARCEIROS` no servidor (padrão ligado; só `0` desliga; a Vercel não vê a variável do GitHub, então na dúvida o site fica restrito) e aplica `estadoParceiro` em `legacyState`, `catalogState` e `_seo.state`; as consultas de `read-db.mjs` recebem a lista de parceiras como parâmetro SQL. No SSR e no `index.html` saíram o diretório e a rota `/lojas` (301 para a Home), "Procurar em outras lojas" e os blocos "Também na Amazon/Shopee" (as leituras manuais entram no ranking como ofertas normais, com "lido em dd/mm às hh:mm" e frete desconhecido). Social/Telegram publicam só ofertas parceiras. Testes: `test/so-parceiros-ui-tests.js`; os testes antigos que cobrem o comportamento com todas as lojas fixam `SITE_SO_PARCEIROS=0`.

## 13/11/2026: lote de ofertas, ME06 no catálogo e cupom com preço final no grupo

Pedido do dono: pôr no site todas as ofertas levantadas na planilha "TCG Price Hunter — Ofertas afiliado (13/11/2026)", inclusive os unitários; no grupo, só blisters, unitários e outros produtos que valham a pena, com Black Friday de blister/unitário na frente; e todo post com cupom e o preço que sai com ele.

- **Mercado Livre:** 40 anúncios novos em `anuncios` (etiqueta `tcgpricehunter`, gerados da URL `MLB-<id>-_JM`) e 1 link trocado (MLB7640776150). Um anúncio pausado ficou de fora.
- **Reinado Delta (ME06)** entrou em `config/catalog.json` (já à venda nas três lojas); `FORA_DO_CATALOGO` ficou vazia. O alias "mega evolução 6" ficou de fora de propósito: "(6 Cartas)" virava ME06.
- **Shopee:** 8 anúncios relidos (preço e hora) e 18 links novos em `shopee.json`. Os 22 anúncios novos ainda **não** entram em `shopee-ofertas.json`: a regra pede o vendedor, que não foi lido nesse lote.
- **Amazon:** os ASINs novos dependem do link curto `link.amazon` da SiteStripe (regra das leituras manuais); ainda não gerados.
- **Grupo:** foco passou a incluir blister unitário e booster avulso (`TIPOS_FOCO` em `src/agents/social/economia.js`); dentro do bloco Black Friday e do resto, blister/unitário vêm antes dos outros produtos. `comCupom` (`tools/social-whatsapp.mjs`) põe em cada post o melhor cupom vigente da loja (`melhorCupom`/`linhaCupomComPreco` em `src/agents/social/cupons.js`, cupons com `loja` e `codigo` em `config/social-cupons.json`) e o preço final; sem cupom que sirva, nenhuma linha. `SOCIAL_CUPONS=0` desliga. Os cupons de código vieram de sites de cupom e não foram testados no carrinho: validade curta, somem sozinhos.

## 16/11/2026: lote de 19 anúncios novos do ML (coletor bloqueado)

Pedido do dono para atualizar os links de afiliado; achado antes de gerar qualquer link: **o coletor de ofertas do Mercado Livre está bloqueado** (`data/sources.json`: `status: "BLOCKED"`, "Mercado Livre exige token OAuth (ML_ACCESS_TOKEN); a busca pública retorna 403 desde 2025", 93 tentativas e 0 sucesso) — hoje nenhuma oferta do ML chega ao site por coleta automática, só os anúncios já mapeados manualmente. Isso não foi corrigido aqui (exigiria token/infra, fora do escopo deste lote).

Mesmo assim, foi gerado um lote novo de links, pela mesma regra já usada (URL do anúncio `produto.mercadolivre.com.br/MLB-<id>-_JM`, nunca `/p/`): busca "pokemon tcg blister" no próprio Mercado Livre (navegador do dono, sessão de afiliado já logada), 68 `item_id` coletados nos resultados, 19 ainda não estavam no mapa. Os 19 foram colados no Gerador de Links com a etiqueta `tcgpricehunter` e geraram 19 links `meli.la` únicos (sem repetição entre si nem com link já mapeado) — todos entraram em `anuncios` (total 3.774). `npm test` (389 arquivos) passou sem falhas depois da mudança.

Shopee (22 anúncios sem vendedor) e Amazon (ASINs novos sem `link.amazon` da SiteStripe) do lote de 13/11 continuam pendentes: dependem de dado que só existe na sessão/planilha do dono, não documentado no repositório.

## 19/11/2026: lote completo das três lojas e cupons

Pedido do dono: atualizar os links de afiliado de todos os produtos Pokémon TCG (foco em packs, blisters unitário/duplo/triplo/quádruplo/quíntuplo e produtos com bom desconto) no Mercado Livre, na Amazon e na Shopee, trazer os cupons ativos e publicar no site. Tudo lido no Chrome do dono, com a sessão de afiliado dele.

- **Mercado Livre:** 528 anúncios novos em `anuncios` (total 4.302), etiqueta `tcgpricehunter`, gerados da URL `MLB-<id>-_JM` (nunca `/p/`). 133 eram anúncios que o robô já coletava (`data/offers.json` do ramo `data`) e estavam sem link, ou seja, apareciam no site sem comissão; 395 vieram das buscas do próprio ML (blister unitário/duplo/triplo/quádruplo/quíntuplo, booster, ETB, box, coleção premium, lata, display, baralho, Reinado Delta, Escuridão Absoluta). Nenhum link repetido; o gerador não recusou nenhum. Amostra aberta no navegador levou ao `item_id` certo.
- **Amazon:** os 79 ASINs relidos (59 com preço, 20 sem oferta em destaque) e 13 ASINs novos casados com produto do site (ME06 blister triplo/quádruplo, booster, Box Treinador Avançado e display; coleções Mega Dragonite, Mega Emboar, Mega Gardevoir, Bellibolt; baralhos 30 anos Umbreon/Espeon e Mega Diancie; Desafio Estratégico Caos Ascendente). Link curto da SiteStripe (loja `tcgpricehunte-20`), conferido abrindo um deles.
- **Shopee:** 109 anúncios lidos no Portal de Afiliados com loja e preço (27 relidos, 82 novos em `shopee-ofertas.json`) e 63 links novos em `shopee.json` (Link personalizado, Sub ID `tcgpricehunter`). Fora: anúncio de várias opções (inclusive título com "ou"), sem estoque, kit de produtos diferentes e anúncio clonado de outro vendedor. A Shopee bloqueou o navegador uma vez ("Página indisponível") quando a leitura foi rápida demais; a leitura seguinte foi feita devagar, sem contornar nada.
- **Cupons (`config/social-cupons.json`):** vencidos saíram; ficaram os da Newstation Sorocaba (ML, até 30/11) e o BRINQU3DOS15 (Amazon, app, até 30/11); entraram 5 códigos da Shopee do Esquenta Black Friday de 18/11 (não testados no carrinho, validade de um dia). Os cupons 10OFFBF e PRIMEIRA20BF da Amazon valem só na primeira compra e não entram nos posts.
- **Aviso do Portal da Shopee:** "complete suas Informações de Pagamento e Fiscais para receber suas comissões" — pendência do dono.

## 20/11/2026: lote completo das três lojas e cupons

Pedido do dono: atualizar os links de afiliado de todos os produtos Pokémon TCG nas três lojas (foco em packs, blisters unitário a quíntuplo e produtos com bom desconto), trazer os cupons ativos e publicar no site. Tudo lido no Chrome do dono, com as sessões de afiliado dele.

- **Mercado Livre:** 504 anúncios novos em `anuncios` (total 4.806), etiqueta `tcgpricehunter`, gerados no Gerador de links da URL `MLB-<id>-_JM` (nunca `/p/`), 30 por vez. 26 eram anúncios que o robô já coletava sem link; 478 vieram de 47 páginas de busca do ML (só itens novos; blister unitário/duplo/triplo/quádruplo/quíntuplo, booster, booster box, ETB, box coleção, combo, lata, display, baralho, ME02–ME06, 30 anos e filtro de desconto de 20% ou mais). O gerador recusou 1 anúncio (vendedor com reputação vermelha/laranja). Nenhum link repetido; duas amostras abertas no navegador levaram ao `item_id` certo.
- **Amazon:** os 92 ASINs relidos (oferta em destaque, 13:43–13:48 UTC): 73 com preço, 19 sem oferta em destaque. Não entrou ASIN novo: a SiteStripe passou a devolver link curto `amzn.to` (o site só aceita `link.amazon`), e os 5 candidatos casados com produto do site ficaram de fora até essa decisão.
- **Shopee:** busca no Portal de Afiliados (22 termos, até 150 resultados cada, ~2.000 anúncios). Entraram só anúncios de uma opção, com estoque, casados por `src/match.js` com confiança de 0,8 ou mais, até 3 mais baratos por produto: 199 em `shopee-ofertas.json` (34 relidos, 165 novos; 101 produtos) e 140 links novos em `shopee.json` (Link personalizado, Sub ID `tcgpricehunter`). Ficaram de fora 5 anúncios que o matcher casou com o produto errado (packs de "19/25 cartas" e "cartas das fotos" chamados de combo; "booster" de 36 cartas).
- **Cupons (`config/social-cupons.json`):** entrou 1 cupom geral do ML sem nome de campanha (10% OFF, mínimo R$ 29, limite R$ 20, até 23/11); ficaram os da Newstation Sorocaba e o BRINQU3DOS15 da Amazon (até 30/11); os 5 códigos da Shopee de 18/11 venceram e saíram. Nenhum código novo da Shopee confirmado.

## 26/11/2026: lote completo das três lojas

Pedido do dono: atualizar os links de afiliado de todos os produtos Pokémon TCG nas três lojas (foco em packs, blisters e produtos com desconto), trazer os cupons ativos e publicar no site. Lido no Chrome do dono, com as sessões de afiliado dele.

- **Mercado Livre:** 45 anúncios novos em `anuncios` (total 4.851), etiqueta `tcgpricehunter`, gerados da URL `MLB-<id>-_JM` (nunca `/p/`). Só o gerador de links foi usado: o robots.txt do ML proíbe leitura por agente de IA e a API devolve 403 desde 23/11, então preços, estoque e cupons do ML não foram lidos.
- **Amazon:** 92 ASINs relidos (21:03–21:07 UTC): 70 com oferta em destaque, 22 sem. Nenhum ASIN novo (sem `link.amazon` da SiteStripe).
- **Shopee:** 345 ofertas em `shopee-ofertas.json` (27 relidas, 33 novas) e 845 links em `shopee.json` (Sub ID `tcgpricehunter`). Fora: três anúncios com preço fora da curva, anúncios de várias opções e vendedores de outros nichos.
- **Cupons:** `config/social-cupons.json` não foi alterado; nenhum cupom novo confirmado, os existentes vencem entre 29/11 e 21/12. Cupons do ML e da Shopee precisam de checagem do dono.
- **Pendência do Portal da Shopee:** aviso de informações de pagamento e fiscais para receber comissões.

## 26/11/2026: Shopee por planilha do Portal

Pedido do dono: importar os links das 4 planilhas do "Obter Link em Massa" (Sub ID `tcgpricehunter`), exportadas em 26/11 entre 20:50 e 20:59 UTC (horário do nome do arquivo convertido de Brasília). Planilha não traz estoque nem número de opções: o filtro de várias opções é pelo título.

- **Planilhas:** 101 linhas, 96 anúncios únicos (repetido entre arquivos: vale o mais recente).
- **`shopee-ofertas.json`:** 65 relidos (preço e hora; nenhum preço mudou), 0 novos. `shopee.json`: 0 links novos (links existentes mantidos). Nenhum produto ganhou a primeira oferta da Shopee.
- **Fora (31):** 12 já recusados em 03/11 (sem produto, faixa de preço por variação, vendedor de outro nicho, várias opções); 7 com confiança do matcher abaixo de 0,8 (ME01 e SV1); 5 sem produto no catálogo (booster box sem coleção, Pokémon GO, "1 pacote", "pack 36 booster"); kit de 2 blisters, 10 blisters e "Diversos"; 2 blisters quádruplos com preço fora do padrão (R$ 198,90 e R$ 248,90); 1 "booster de 36 cartas" que é box; 1 ETB acima do limite de 3 mais baratos.

## 27/11/2026: botão "Capturar ofertas" (ML, Shopee e Amazon)

A API do ML barra a leitura de anúncios de terceiros (403 PolicyAgent em `/products/{id}/items` desde 23/11; o canal de suporte é só para integradores certificados). Decisão do dono: as três lojas passam a ser lidas por ele mesmo, com poucos cliques.

- **Captura (no navegador do dono):** favorito gerado por `node tools/captura/build.mjs` a partir de `tools/captura/bookmarklet.js`. Na busca aberta por ele, um clique lê só o que está na tela (id, título, preço, preço "de", vendedor, frete grátis) e soma no `localStorage` da loja; "Baixar arquivo" gera `captura-<loja>-….json`. O script não navega, não pagina e não faz requisição.
- **Importação:** `node tools/captura-importar.mjs <arquivo>` casa com `src/match.js` (≥ 0,8), tira carta avulsa e anúncio de várias opções, fica até 5 mais baratos por produto e loja e grava: ML em `config/afiliados/ml-ofertas.json` (só anúncio com link no mapa), Shopee em `shopee-ofertas.json` (só com link em `shopee.json`), Amazon em `amazon.json`. Sem link do dono vai para `tools/captura/sem-link-<loja>.txt`. A gravação fica em `gravarCaptura` (`api/_lib/affiliates.mjs`, único arquivo que lê a config de afiliados) (gerar no painel e rodar de novo).
- **Site:** `ofertasManuaisParceiras` passou a aceitar o ML (URL do anúncio `MLB-<id>-_JM`; o botão troca pelo link do mapa) com a mesma validade de 48 h e frete desconhecido. Anúncio que o robô já leu na rodada não repete (`src/run.js`).
- **Amazon:** só ASIN que já tem o link curto do dono (`link.amazon`) é atualizado; ASIN novo vai para `sem-link-amazon.txt`. O código não monta link nem `tag=` (testes de isolamento e de links de saída).

## 27/11/2026: robô local do ML

Complemento do botão "Capturar ofertas": um robô que roda **no PC do dono** (Agendador do Windows, a cada 6 h; nunca no GitHub Actions) e alimenta o mesmo fluxo sem clique.

- **O que lê:** só as buscas públicas do ML do favorito (11 buscas `pokemon-tcg-…`, páginas 1 e 2 = 22 páginas em `lista.mercadolivre.com.br`). Mesma leitura do favorito (id MLB, título, preço, preço "de", vendedor, frete grátis). Saída em `tools/captura/auto/captura-mercadolivre-<data-hora>.json` (`origem: 'robo-local'`), que segue para `tools/captura-importar.mjs`.
- **Como se identifica:** `User-Agent: TCGPriceHunterBot/1.0 (+https://tcgpricehunter.com.br/bot)`. Sem cookie, login, proxy ou rotação de IP. Baixa o `robots.txt` antes de tudo (URL bloqueada para o nosso UA é pulada; se o arquivo não carregar, aborta).
- **Ritmo:** uma requisição por vez, 8 s + 0–4 s de intervalo.
- **Para na hora (código 2, sem nova tentativa e sem gravar nada)** se alguma resposta não for 200, cair em verificação/CAPTCHA/login (`captcha`, `account-verification`, `/jms/`, `suspicious` na URL final) ou vier sem nenhum cartão.
- **Orquestração:** `tools/captura/robo-ml-tarefa.mjs`, num clone dedicado do repo: branch `robo-ml/<data-hora>` a partir de `origin/main`, robô, importador e, se `config/afiliados` mudou, commit, PR e merge (auto-merge se o repo permitir; senão espera os checks). Checks vermelhos deixam o PR aberto. Nunca push direto na `main`. `sem-link-mercadolivre.txt` é ignorado pelo git e não entra no commit.
- **Log:** `tools/captura/auto/robo-ml.log` (data, buscas, itens, resultado, PR). A pasta `tools/captura/auto/` está no `.gitignore`.
- **Estado:** implementado e testado com fixture sintética (`test/robo-ml-tests.js`); ainda não integrado nem validado em runtime (nenhuma leitura real foi feita ao ML nesta tarefa).

## 27/11/2026: extensão de captura automática

O robô local do ML foi barrado (redirect para `/gz/account-verification`: o ML exige verificação de conta). Ele fica **desativado** (a tarefa agendada de 6 h deve ser removida; os arquivos continuam no repo, sem uso). Decisão do dono: uma extensão do Chrome captura sozinha as buscas que **ele** abre no navegador dele e publica sem clique nem envio de arquivo.

- **Instalar:** `chrome://extensions` → Modo do desenvolvedor → "Carregar sem compactação" → pasta `tools/captura/extensao`. Depois de editar `tools/captura/leitor.js` ou `content-cola.js`, rode `node tools/captura/build-extensao.mjs` (gera `extensao/leitor.js`, `content.js` e `buscas.js`; o teste confere que estão em dia).
- **O que lê:** a mesma leitura do favorito (`tools/captura/leitor.js`, compartilhada): id, título, preço, preço "de", vendedor, frete grátis, só das páginas de busca abertas pelo dono (ML `lista.mercadolivre.com.br`, Shopee `/search`, Amazon `/s`). Lê ao carregar e de novo quando o DOM muda (debounce de 2 s), então pega o que aparece quando ele rola. A extensão não navega, não rola, não clica e não faz requisição; não guarda token, senha nem cookie. Permissões: `storage`, `downloads` e os quatro hosts das lojas.
- **Para onde vai:** o service worker acumula o lote do dia por loja (dedupe por id, o último vence) e grava `Downloads/tph-capturas/captura-<loja>-<AAAA-MM-DD>.json` (`{versao:1, loja, origem:'extensao', itens}`, sobrescreve o do dia), no máximo 1 gravação por loja a cada 30 s. O ícone mostra o total do dia da loja da aba; o popup mostra a contagem por loja, a hora da última gravação, "Limpar lote de hoje" e os links das buscas (ML 11 com pág. 2, Shopee 6, Amazon 6) que o dono clica um a um. Limite conhecido: a gravação agrupada usa timer do service worker; se o Chrome o suspender antes, ela sai na próxima leitura de página.
- **Publicação:** `tools/captura/publicar-capturas-tarefa.mjs`, tarefa agendada **a cada 30 min** no PC do dono, num clone dedicado (como o robô do ML). Lê `%USERPROFILE%\Downloads\tph-capturas` (`TPH_CAPTURAS_DIR` sobrescreve); arquivo "novo" é o de hash diferente do último processado (`tools/captura/auto/publicados.json`, no `.gitignore`). Para cada um roda `tools/captura-importar.mjs` numa branch `capturas-extensao/<data-hora>` e abre **um PR por rodada** (`afiliados: capturas da extensão <data hora> (ML n, Shopee n, Amazon n)`), com auto-merge ou, na falta dele, espera os checks e faz squash. Só marca como publicado depois do merge (ou se a importação não mudou nada); falha não marca e tenta na próxima rodada. Log em `tools/captura/auto/publicar.log`. O fluxo git/PR é de `tools/captura/publicar-pr.mjs`, também usado por `robo-ml-tarefa.mjs`.
- **Estado:** integrado na `main` (#1073). Tarefa `TCGPriceHunter\PublicarCapturas` criada no PC do dono (30 min, `tph-publicar-capturas.cmd`) e testada com uma captura real do favorito (importou sem mudança). Tarefa do robô do ML desativada.
- **Buscas feitas (27/11, pedido do dono):** o popup marca cada busca com ✓ (lida nas últimas 48 h, a mesma validade do site: hora e nº de ofertas) ou ○ pendente, com o resumo "X de Y feitas"; as lojas com pendência abrem expandidas. O botão "Abrir as N pendentes" abre só as pendentes em abas de fundo, uma a cada 1,5 s, **apenas quando o dono clica** (equivale ao "Abrir tudo" dos favoritos do Chrome): nada abre por agenda, e a extensão continua sem rolar, clicar ou fazer requisição. Chave da busca: caminho no ML, `keyword` na Shopee, `k` na Amazon (`chaveBusca` em `extensao/lote.js`); estado em `chrome.storage.local.buscas`.

## 16/12/2026: lote de links gerados no linkbuilder/Portal (ML 96, Shopee 17)

Pedido do dono: links dos anúncios que ainda estavam sem link de afiliado, gerados só nos geradores oficiais (nada montado à mão).

- **Mercado Livre:** 96 links curtos `meli.la` gerados no linkbuilder a partir da URL do anúncio (`MLB-<id>-_JM`), etiqueta `tcgpricehunter` conferida em cada lote ("Links completos": 30/30, 30/30, 30/30, 6/6). Todos novos em `config/affiliates.json` (`anuncios`: 4.084 → 4.180); nenhum repetia link já mapeado. Esse mapa é o que os bots do Telegram/WhatsApp leem, então os posts passam a usar o link do dono quando a oferta é desses anúncios.
- **Shopee:** 17 links `s.shopee.com.br` gerados em "Link personalizado" com Sub ID `tcgpricehunter`, todos novos em `config/afiliados/shopee.json` (845 → 862). A etiqueta não aparece no link curto, então não dá para conferir pela saída.
- **Amazon:** 15 ASINs ficaram **sem link**: o navegador do agente não abre `amazon.com.br`, e o SiteStripe "Link curto" precisa ser gerado pelo dono (ou pela extensão de capturas). Pendente.
- **Limites:** só os anúncios que o robô já coleta aparecem no site; os demais passam a valer quando entrarem no catálogo. Link só vale na produção após merge e deploy.

## 16/12/2026: UPC Celebração 30 Anos (Espeon e Umbreon), pré-venda, 3 posts por dia

Pedido do dono: pôr as duas UPC no site e nos grupos, com o link de afiliado dele, 3 vezes ao dia.

- **Anúncios lidos no Chrome do dono:** Espeon `MLB5716872975` e Umbreon `MLB5716046995`, Loja Oficial Pokémon, R$ 1.099,99 (Pix R$ 1.044,99), **pré-venda com lançamento em 26/12**. Links gerados no linkbuilder com a etiqueta `tcgpricehunter` (Espeon `meli.la/1zfMX7V`, Umbreon `meli.la/1Q6L3P9`); gerados a partir da URL do anúncio, então o mapeamento link↔produto é certo.
- **Matcher:** `UPC` + nome do Pokémon vira `c30-colecao_premium-espeon` / `-umbreon` (um nome só no título; sem nome ou com os dois, sem produto). Teto de preço do importador para `colecao_premium`: R$ 900 → R$ 1.500.
- **Pré-venda:** oferta manual do ML com "pré-venda" no título entra como `PRE_ORDER` com `availableFrom` (`api/_lib/affiliates.mjs`). Vale 48 h a partir de `capturedAt`, como todas as leituras manuais; depois some até nova leitura.
- **Grupos:** `config/social-destaques.json` (lido por `src/agents/social/destaques.js`) põe o anúncio em destaque: até `vezesPorDia` = 3 por dia, com `gapHoras` = 4 entre os envios, e `preVenda: true` deixa a pré-venda passar na elegibilidade (`elegiveis.js`; por padrão só estoque confirmado sai). Os demais anúncios seguem a regra de 1 vez por dia. Testado no planejador (`test/destaques-upc-tests.js`); o envio real depende de os bots (PC do dono) rodarem com a `main` atualizada.
- **Cupom `BDMEL18`:** informado pelo dono, **não testado no carrinho**. Entrou em `config/social-cupons.json` como cupom do vendedor Pokémon (mín. R$ 1.000), R$ 80,99, valor derivado do preço final informado (R$ 964) sobre o Pix da página (R$ 1.044,99). Validade curta de propósito (até 18/12): o dono confirma ou renova.
- **Fora desta entrega:** Booster Box Fogo Fantasmagórico. O link do dono aponta para a página de catálogo (`/p/MLB61522974`, vários vendedores, sem `item_id`), e o repo só aceita link gerado a partir do anúncio de um vendedor.

## 16/12/2026: Booster Box Fogo Fantasmagórico (DELTATCG), 2 posts por dia

O link do dono (`meli.la/2oFxTND`, código `BA44JQ-8PCK`) abre o perfil social com a página de catálogo `/p/MLB61522974` (vários vendedores), que o repo não aceita. Pedido do dono: enviar o link dele e o valor que está na tela. Na página, o anúncio em destaque era `MLB4738195751` (DELTATCG, R$ 599, "últimas 2 unidades"; outras ofertas a partir de R$ 525,99). O link foi gerado no linkbuilder (`tcgpricehunter`) a partir da URL desse anúncio: `meli.la/1rBMwff`. Oferta `me02-box36` a R$ 599 em `ml-ofertas.json` (vale 48 h) e destaque de 2 posts por dia em `config/social-destaques.json` (folga de 6 h, sem pré-venda). Sem cupom: o preço postado é o da tela. Com 2 unidades em estoque, o anúncio pode esgotar antes da próxima leitura.

## 26/12/2026: capturas da extensão, links novos (ML 109, Shopee 25) e preço no Pix da Shopee

Pedido do dono: pôr o link de afiliado dele nas três capturas do dia, publicar e postar nos grupos.

- **Mercado Livre:** 109 links `meli.la` do linkbuilder (etiqueta `tcgpricehunter`, URL do anúncio). `MLB-5643409309` recusado pelo painel (vendedor com reputação vermelha ou laranja).
- **Shopee:** 25 links do "Link personalizado" com Sub ID `tcgpricehunter` (877 → 902). A captura veio sem vendedor; o nome foi lido na página de cada anúncio, no Chrome do dono, junto com preço e estoque.
- **Preço no Pix:** a busca da Shopee mostra o preço do Pix. Linha de `shopee-ofertas.json` com `precoPix: true` sai com `priceKind: 'pix'` (site e grupos dizem "no Pix"). A marca é posta à mão após conferir a página; o importador a preserva na releitura.
- **Fora de propósito:** `1766948313/58225850941` ("Box 360 cartas", R$ 188,96, provável réplica), `1927383025/58268014042` (preço de unitário em anúncio de quádruplo/triplo/unitário), `714969484/58269771250` (esgotado), `464326997/57671170280` (preço só com Pix + cupom).
- **Amazon:** 15 ASINs sem link curto da SiteStripe, pendentes do dono.

## 26/12/2026: Telegram também usa as leituras manuais (48 h)

O grupo do Telegram estava sem postar ("Elegíveis agora: 0"): só aceitava oferta com frescor "atual" (30 min), e a captura do dono chega ao robô depois disso. Agora `tools/social-telegram-auto.mjs` recebe `--shopee`, `--amazon` e `--ml` e usa a mesma seleção do WhatsApp (`candidatosWhatsApp`: 48 h, foco em economia, cupom), no ritmo do Telegram (`REGRAS`). O post diz quando o preço foi lido e, na Shopee com `precoPix`, "no Pix". Para voltar atrás: `SOCIAL_EXTERNAS=0` (vale para os dois grupos) ou tirar os três parâmetros do workflow.

## 26/12/2026 (tarde): segundo lote de capturas e cupons vigentes nos grupos

- **Links novos:** 16 do ML (etiqueta `tcgpricehunter`) e 30 da Shopee (Sub ID `tcgpricehunter`, 902 → 932). Vendedor, Pix, estoque e cupom da Shopee conferidos na página de cada anúncio novo. Ficaram sem link: loja joastcg (2) e A Sua Maneira (1), cujo preço da busca só sai com Pix + cupom, e um booster EV sem coleção definida.
- **Cupons (`config/social-cupons.json`):** os seis anteriores tinham vencido, por isso os posts saíam sem cupom. Entraram só cupons lidos na página da própria loja, com regra e validade (lista no campo `fonte`). Nada de código de site de cupom.
- **Cupom de vendedor nas leituras manuais:** `ofertasExternas` passou a levar o vendedor; antes o cupom de loja nunca casava. "COPAG por X" vale pelo vendedor X; "COPAG"/"POKÉMON" sozinho é marca e não casa com loja.
- **Shopee com cupom de loja:** a busca mostra o preço já com o cupom. A linha guarda `price` (cheio) e `priceCupom`; a releitura com o mesmo valor mantém os dois, sem descontar duas vezes.
- **Importador:** recusa anúncio que mistura formatos ("Quadruplo/Triplo/Unitário"), pôster + blister no mesmo anúncio e "Box 360 cartas".

## 30/12/2026: capturas da extensão e links novos (ML 64, Shopee 12)

Pedido do dono: pôr o link de afiliado dele nas três capturas do dia, publicar e postar nos grupos.

- **Mercado Livre:** 64 links `meli.la` do linkbuilder (etiqueta `tcgpricehunter`, URL do anúncio). O painel recusou 4 por anúncio pausado: `MLB-5176096757`, `MLB-5788590965`, `MLB-8263073216`, `MLB-8256428082`. `MLB-8033731972` ("Umbreon E Espeon", R$ 242,10) tem link, mas ficou sem oferta: o título junta dois baralhos.
- **Shopee:** 12 links com Sub ID `tcgpricehunter` (932 → 944). Vendedor, preço, Pix e estoque lidos na página de cada anúncio novo, no Chrome do dono; 9 ofertas novas ou de volta.
- **Shopee, link gerado e preço fora:** `1182269567/58219316478` e `1776253370/58270201478` (preço só com Pix + cupom) e `479251059/58264675104` e `479251059/58264675115` (oferta relâmpago que acaba no mesmo dia; a leitura vale 48 h). `1182269567/58269219697` (R$ 738,93 só com Pix + cupom; R$ 811,30 sem) tinha entrado pela captura automática #1269 sem esse aviso e foi retirado.
- **Amazon:** 15 ASINs sem link curto da SiteStripe, pendentes do dono; 3 com link e sem vendedor conhecido.

## 01/01/2027: capturas da extensão e links novos (ML 7, Shopee 16)

Pedido do dono: pôr o link de afiliado dele nas capturas do dia (ML e Shopee) e publicar no site.

- **Mercado Livre:** 7 links `meli.la` do linkbuilder (etiqueta `tcgpricehunter`, URL do anúncio), nenhum recusado.
- **Shopee:** 16 links com Sub ID `tcgpricehunter` (944 → 960). Vendedor, preço, Pix e estoque lidos na página de cada anúncio novo ou com preço alterado, no Chrome do dono.
- **Preço só com Pix + cupom:** entrou o preço cheio da página, válido em qualquer pagamento: `1182269567/58219211795` (R$ 629,90), `1182269567/58219316478` (R$ 659,90), `421628821/58219420885` (R$ 899,50), `818244241/12097743564` (R$ 434,00) e `454657733/58275810836` (R$ 1.299,90). Uma captura automática posterior pode regravar o preço da busca.
- **Fora:** `1776253370/58270201478` e `464326997/57671170280` (oferta relâmpago com prazo e preço só com Pix + cupom; a leitura vale 48 h).
