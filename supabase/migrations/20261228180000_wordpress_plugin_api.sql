-- BlogAI Pro — plugin WordPress: vínculo de publicação + escopos de API Key.
-- Migration ADITIVA: só adiciona colunas/índices e reduz escopos legados
-- "*" para os escopos de plugin (nunca checkout/chaves/admin). Nada é
-- apagado nem renomeado; Blogger e app seguem intactos.

-- Artigos publicados/atualizados no WordPress pelo plugin.
ALTER TABLE public.articles
  ADD COLUMN IF NOT EXISTS wordpress_post_id bigint,
  ADD COLUMN IF NOT EXISTS wordpress_post_url text,
  ADD COLUMN IF NOT EXISTS wordpress_site_url text,
  ADD COLUMN IF NOT EXISTS wordpress_status text,
  ADD COLUMN IF NOT EXISTS wordpress_published_at timestamptz,
  ADD COLUMN IF NOT EXISTS wordpress_synced_at timestamptz;

CREATE INDEX IF NOT EXISTS articles_wordpress_post_idx
  ON public.articles (user_id, wordpress_post_id)
  WHERE wordpress_post_id IS NOT NULL;

-- Páginas institucionais publicadas no WordPress pelo plugin.
ALTER TABLE public.site_pages
  ADD COLUMN IF NOT EXISTS wordpress_page_id bigint,
  ADD COLUMN IF NOT EXISTS wordpress_page_url text,
  ADD COLUMN IF NOT EXISTS wordpress_site_url text,
  ADD COLUMN IF NOT EXISTS wordpress_status text,
  ADD COLUMN IF NOT EXISTS wordpress_published_at timestamptz,
  ADD COLUMN IF NOT EXISTS wordpress_synced_at timestamptz;

CREATE INDEX IF NOT EXISTS site_pages_wordpress_page_idx
  ON public.site_pages (user_id, wordpress_page_id)
  WHERE wordpress_page_id IS NOT NULL;

-- Escopos: chaves antigas nasceram com "*". Troca pelo conjunto de plugin
-- para que nenhuma chave existente ganhe checkout/gestão de chaves/admin
-- quando o middleware passar a aplicar escopos.
UPDATE public.api_keys
SET scopes = ARRAY[
  'dashboard:read',
  'articles:read',
  'articles:write',
  'pages:read',
  'pages:write',
  'scheduling:read',
  'scheduling:write',
  'clusters:read',
  'clusters:write',
  'credits:read',
  'profile:read',
  'seo:read'
]
WHERE scopes @> ARRAY['*']::text[];

ALTER TABLE public.api_keys
  ALTER COLUMN scopes SET DEFAULT ARRAY[
    'dashboard:read',
    'articles:read',
    'articles:write',
    'pages:read',
    'pages:write',
    'scheduling:read',
    'scheduling:write',
    'clusters:read',
    'clusters:write',
    'credits:read',
    'profile:read',
    'seo:read'
  ]::text[];
