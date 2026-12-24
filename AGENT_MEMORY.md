# Instablack — memória do agente

Arquivo vivo. **Antes de mexer em dashboard, publish, timezone ou deploy**, leia isto.  
**Depois de cada correção relevante**, atualize a seção "Log de mudanças" no final.

Produção: `https://instablack-production.up.railway.app`  
Stack: FastAPI (web) + Celery workers + Beat + Postgres + Redis (Railway).

---

## Duas ferramentas — NÃO misturar

| Nome curto | O que é | Onde | Como abrir |
|------------|---------|------|------------|
| **Instablack Web (Meta)** | Painel web + API **oficial Meta** / cookies web / Celery | Este repo `C:\Users\kauan\Downloads\instagram` + Railway | `RODAR_LOCAL.bat` → `http://127.0.0.1:8000` |
| **InstablackAPI (instagrapi)** | App desktop — post Reels/foto/story via **instagrapi** (API mobile) | **Código:** `C:\Users\kauan\Downloads\@oi.kauawqii_Instablack` · **Exe entrega:** `@oi.kauawqii_InstablackAPI` | Dev: `ABRIR.bat` / `python main.py` **nessa pasta de código**. Nunca abrir o `.exe` quando o usuário pedir “por código”. |

Quando o usuário falar “ferramenta de postar Reels com instagrapi” / “InstablackAPI” → código em `@oi.kauawqii_Instablack` (`python main.py`).  
Quando falar “produção”, “Railway”, “Meta”, “dashboard web” → **este repo**.  
**Nunca** abrir `RODAR_LOCAL` nem o `.exe` da entrega quando pedirem a API instagrapi por código.

**Creator → Viralyze (sem 2FA):** pós-criação com `sessionid`, `push_to_instablack.py` grava/conecta no DB do **Viralyze** (código `@oi.kauawqii_Instablack`) **só por sessionid**. Toggle Montagem **Conectar no Viralyze** (`push_to_viralyze` / legado `push_to_instablack`, default true). Não chamar `totp_*` em sessionid web. Manual: `python electron_bridge.py push-instablack @user`.

---

## Regra de ouro

1. Se posts aparecem no Instagram mas o painel fica em 0 → **não inventar**: olhar `PublishLog`, worker-publish logs e timezone BRT.
2. Se **uma** área do dashboard tem dados e **outra** não → as queries são diferentes; alinhar ao caminho que já funciona (bounds BRT), não “otimizar” fuso no SQL à cega.
3. Redeploy: mudança em `publish.py` / Celery → **worker-publish** (e misc se tocar). Mudança em `dashboard.py` / templates → **web**. Build antigo no worker já causou falso “não funcionou”.
4. Horário do produto é **America/Sao_Paulo (BRT)**. Nunca misturar “dia UTC” com “dia BRT” no KPI.

---

## O que já quebrou (não repetir)

### 1) Meta async publish sem `PublishLog` (corrigido ~`9a14772`)

Fluxo Phase C: `submit_media_container` → Redis pending (`started_at` ISO **string**) → poll → `finalize_media_publish` (post **já no IG**) → `_complete_meta_pending_success` → `_publish_timing(job["started_at"])`.

Bug: `started_at` era `str`, código fazia `started - sched` → `TypeError`. Post ia pro IG, **sem** `PublishLog` / `total_runs` / `last_run_at`.

Sintoma: painel morto, Instagram ok.  
Fix: parse ISO em `_publish_timing`; gravar log antes de notificação; recuperar log se complete falhar após publish.

### 2) KPI / gráfico zerados com logs e Top do Dia ok (corrigido ~`d7ff7b4`)

- **Ok:** `/logs`, Log de atividades, Top do Dia, Total publicado — usam `PublishLog` simples ou `_brt_day_bounds` + `_utc_naive`.
- **Quebrado:** Publicações hoje, Taxa de sucesso, Seu Desempenho — `_batch_status_counts` no Postgres com:

```text
date(timezone('America/Sao_Paulo', timezone('UTC', created_at)))
```

em coluna **timestamptz**. O double-convert jogava posts da **noite de hoje** para o **dia seguinte**; o gráfico (só últimos 7 dias BRT) **descartava** esses counts → card 0 + chart vazio.

Fix atual (`app/routes/dashboard.py`):

- Bucket do gráfico em **Python** com `_brt_date_from_db` (mesmo critério BRT).
- KPI do dia via `_count_logs_by_accounts(..., day=today)` (bounds BRT), igual ranking.

**Nunca** voltar a agrupar dia com `timezone('UTC', timestamptz)` + `America/Sao_Paulo` nesse padrão.

### 3) Insights / activity sob carga

- N+1 em Insights esvaziava o painel sob `statement_timeout` — batch + timeout maior.
- Activity card: preferir HTML server-render de `PublishLog`; poll `since_id` quebrou a UI.
- Avatars: cache `/media/avatars/ig/...`; enqueue com cooldown.

### 3.1) instagrapi/aiograpi bloqueante dentro de `async def` (web)

Rota `async def` chamando instagrapi (ou o `asyncio.run` do wrapper aiograpi) **trava o event loop** do UvicornWorker. O gunicorn roda com `--timeout 120` (`Procfile` / `scripts/railway-web.sh`) e **mata o worker**: a conexão cai e o navegador só mostra erro genérico de rede, com a tela presa em "carregando".

Sintoma real: `/accounts/profile-edit` com link (mais round-trips que a bio) ficava carregando e caía no `catch` do fetch.

Obs.: `account_edit(external_url=…)` responde sucesso mas o link **não** entra no perfil — não reintroduzir sem testar de verdade no app do Instagram.

Regras:

- Trabalho de rede bloqueante em rota async → `await run_in_threadpool(...)` (ou rota `def` normal).
- Lote longo → **uma requisição por conta** (`POST /accounts/profile-edit/one`), com progresso no front. Um POST único com N contas estoura qualquer timeout.
- No front, nunca engolir o erro: mostrar status/mensagem do servidor.

### 3.2) Botão Reconectar sem feedback (SPA)

Modal `#reconnect-session-modal` fora de `#app-content` → navegação SPA não trazia o HTML → JS fazia `if (!modal) return` **sem alert**. Challenge nativo (“Manual verification… challenge_code_handler”) **não** se resolve só com senha do cofre — liberar no app/site do IG e colar sessionid/cookies novos.

### 3.3) Login senha: Phantom TLS + login oficial instagrapi

A pasta `melhorias/` **não é importada**. O runtime é `phantom/` + `core/instagram.py`.

Não usar `Client()` stock no connect (TLS `requests` + `/accounts/login/` morto → 429). Não usar o `LoginFlow` Bloks do Phantom no `EnhancedClient.login` (2FA em loop).

- Connect: `EnhancedClient` (curl_cffi + headers) e `super().login()` do **instagrapi 2.18.16** (CAA prepare / `bloks_caa_login_prepare` restaurado).
- Device: **Samsung SM-E045F** (`phantom/device.py`) — alinhado ao User-Agent Phantom. Sem isso o body ficava Pixel 8 Pro e o header Samsung → challenge.
- **Armadilha:** `set_device` com app Samsung **sem** `bloks_versioning_id` zera o hash (CAA: `Client.bloks_versioning_id is empty`). Sempre incluir o hash instagrapi (`7189b949…`) no dict Samsung.
- CAA **primeiro** (`_try_caa_login`); legado só se o CAA falhar. Sem código + `two_step` → modal 2FA.
- **2FA 2ª volta:** salva `two_step_verification_context` no Redis (`pending_2fa`) e **retoma Bloks** — não reinicia CAA senha (isso gerava novo push Samsung + spinner ~85s).
- Um ipify no connect; 2FA com settings não re-checa proxy. `delay_range` [1, 2].
- Teto 85s + gunicorn 180s. Erro de auth no fetch → JSON; UI aborta fetch em ~95s (modal não fica eterno).
- Aprovar login no celular **não** completa o painel sozinho — ainda precisa do TOTP no modal, ou cookies/sessionid.

### 4) Contas Meta `code=190`

Token inválido / checkpoint (“You cannot access the app till you log in”). Afeta publish e Insights (0 views). **Não** é o mesmo bug de KPI/timezone. Conta fica `needs_login`; skip silencioso sem log ainda pode confundir — preferir `PublishLog` skipped/failed ao pular.

**Armadilha Unificado vs IG Graph (2026-12-15):** Login Unificado (`config_id` / BISUAT) só autentica em `graph.facebook.com`. Health/publish já usavam host facebook; **insights** (`fetch_ig_user_metrics`) ia em `graph.instagram.com` → `Invalid OAuth access token - Cannot parse access token` → marcava `needs_login` à toa (ex.: `@cstcauew213`). Sempre passar `unified=True` / host facebook nas métricas/permalinks Unificados. Recover one-shot: chave Redis `recover:post_phantom_publish_v2`.

---

### 5) Cofre senha + TOTP (Authenticator)

- Campo `encrypted_totp_secret` em `instagram_accounts` (cifrado com `encrypt_secret`).
- UI: Contas conectadas → **Credenciais / 2FA** (código 6 dígitos ao vivo + copiar) + página `/accounts/vault`.
- Login/reconectar: se Instagram pedir 2FA e houver TOTP, gera o código automaticamente (`app/utils/totp.py` + `pyotp`).
- Nunca devolver o secret em plaintext — só o OTP.
- **View As:** cofre / TOTP / cookies / Meus Apps ficam bloqueados para admin comum. **Dono (`is_owner`)** pode **consultar** cofre e bloco de notas do alvo (GET only) para auditar golpe; POST continua bloqueado.

---

### 6) Segurança — Fase 1 (`c280915`) e Fase 2

**Fase 1 (auth):** `SECRET_KEY` fail-closed em produção; rate limit login/register (Redis); senha atual + `session_version` ao trocar senha; **cada login novo incrementa `session_version`** (1 sessão ativa — quem compartilha senha derruba o outro), **exceto** `is_owner` e usuários com `allow_multi_session` (não bumpam no login; cookies antigos continuam válidos); CSRF + headers HTTP; logout só POST; `session.clear()` no login. Redirect `/login?reason=session` quando a sessão foi invalidada. Troca de senha ainda bumpa para todos.

**Fase 2 (mídia / View As / Redis):**

- `/media/{key}` **não é mais público** só pela key. Acesso: assinatura HMAC `?exp=&sig=` **ou** sessão + ownership (`app/media_access.py`).
- Meta / worker usam `public_media_url` / `absolute_signed_media_url` (TTL ~6h). UI assina avatars/previews (TTL ~2h). Filtro Jinja `signed_media`.
- **Nunca** voltar a servir `/media` anônimo sem sig/owner — Meta precisa da URL assinada, não da R2 crua.
- Celery `rediss://`: `ssl_cert_reqs=CERT_REQUIRED`. Se worker não sobe no Railway Redis: escape hatch `REDIS_SSL_INSECURE=1` (temporário).
- Proxy: `validate_proxy_url` (esquemas http/https/socks*; bloqueia localhost / link-local / `file://`).

Redeploy Fase 2: **web** + **worker-publish** + **worker-misc** + **beat** (Celery TLS + `publish.py` URL assinada).

**Armadilha Starlette 1.x / FastAPI 0.141:** `TemplateResponse` agora é `(request, name, context)`. Chamadas legadas `TemplateResponse("x.html", {"request": ...})` quebram com `TypeError: unhashable type: 'dict'`. Mantemos `CompatJinja2Templates` em `app/templating.py` — não remover sem migrar todas as rotas.

---

## Mapa rápido do dashboard

| UI | Fonte | Notas |
|----|--------|--------|
| Contas / Automações ativas | contas + lista automações | OK |
| Publicações hoje / Taxa | `_count_logs_by_accounts` + dia BRT | Alinhar sempre a isto |
| Seu Desempenho | `_batch_status_counts` → `_brt_date_from_db` | Não reintroduzir SQL timezone quebrado |
| Log de atividades | `_recent_publish_logs` ORDER BY id DESC | Simples e confiável |
| Top do Dia | ranking API + bounds BRT | Referência de “hoje” correto |
| Contas conectadas (N posts) | success ~30d por conta | Número menor que Top do Dia (dia vs 30d / por conta) é esperado |
| Insights API oficial | Meta insights sync | 0 views ≠ bug de PublishLog |

Timezone helpers: `_brt_day_bounds`, `_utc_naive`, `_brt_date_from_db`, `brt_now()` em `app/routes/dashboard.py` / `app/utils/timezone.py`.

Carga do painel: `GET /dashboard` usa `_dashboard_shell_context` (sem as queries pesadas). O HTML marca `data-dash-lazy="1"` e o `app.js` busca `/api/dashboard/panel`, que chama `_dashboard_context`. Não voltar a montar o painel inteiro no GET só para “simplificar”. SPA com `X-Partial: 1` não deve voltar a baixar sidebar + scripts da página inteira.

SPA e CSS da página: os templates escrevem `<link rel="stylesheet" ... />`. O parcial precisa coletar esses hrefs também em `handle_startendtag`. Se o parcial sair só com a fonte do Google, a navegação SPA e o Voltar remontam a dashboard sem `dash-v2.css` — estrela gigante e cards comprimidos. Não “corrigir” isso com reload completo.

---

## Deploy Railway (checklist)

**Remote certo:** Railway deste painel (`zayonflow.com`) acompanha o GitHub **`instablack`** (`git push instablack HEAD:main`). `origin` = `viralyze` — push só em `origin` **não** atualiza produção. Favicon/aba + CSS mobile somem se o deploy estiver no remote errado.

Serviços típicos: **web**, **worker-publish**, **worker-misc**, **beat**.

| Mudou | Redeploy |
|-------|----------|
| `celery_app/tasks/publish.py`, fila publish | worker-publish |
| insights / tasks misc | worker-misc |
| beat schedule / `celery_app/config.py` (TLS Redis) | beat + **todos** os workers |
| `app/routes/*`, templates, estáticos, `/media` | web |
| `app/media_access.py` + `public_media_url` | web **e** worker-publish (Meta URL assinada) |

Confirmar no deploy ativo a linha/commit — já houve caso de worker ainda no build velho enquanto o git estava certo.

---

## Pendências (UX / marca)

- **Login e cadastro (`login.html` / `register.html`):** substituir o texto **Viralyze** ao lado da estrela por **PNG sem fundo** (wordmark gerado em IA ou exportado). Manter estrela + tagline halftone como estão. Pedido do usuário (2026-12-07) — **deixar para depois**; não ficar trocando fonte no CSS até ter o asset.

## Convenções ao editar

- Status de `PublishLog`: `success` \| `failed` \| `skipped` (não traduzir no banco).
- Contas visíveis no dash: `active`, `paused`, `needs_login`, `proxy_down`, `banned`.
- Não commitar `.env`, credenciais, `.venv-test2-req.txt`, `login_instagram.py` (locais).
- Commits só quando o usuário pedir (exceto se ele pedir push/deploy explícito no fluxo).

---

## Log de mudanças

| Data | Commit / nota | O quê |
|------|----------------|-------|
| 2026-12-23 | **causa real** dos vídeos sumindo no upload | Logs: 15 `upload-batch` 200 e playlist com 11. `upload_reel_batch`/`register_direct_uploads` carregam a automação em `_get_owned` e depois fazem `SELECT … FOR UPDATE`, mas o SQLAlchemy devolvia o objeto do identity map com `videos_json` de antes do lock: uploads paralelos (3–4 por vez) gravavam por cima uns dos outros. Correção: `.execution_options(populate_existing=True)` no select travado. Teste `tests/test_reel_upload_race.py` (falha sem a correção). **Armadilha: todo `with_for_update()` depois de já ter carregado a linha precisa de `populate_existing=True`.** Obs.: o PUT direto ao R2 está falhando no navegador (presign 200 e depois só `upload-batch`), provável CORS do bucket; tudo cai no servidor. |
| 2026-12-23 | seleção de vídeos soma | Outro cliente: 21 vídeos → 9 sem erro. O `<input type=file multiple>` troca a seleção a cada abertura; quem escolhe em várias vezes perde as anteriores. Em Reels/foto (`#video-input`) e em Editar → Adicionar vídeos, as escolhas agora somam (DataTransfer, dedupe nome+tamanho+data) e a lista tem × para remover. Logs `reel-upload pedido/registrado/finalizado/limite` (user, automation, quantidades) na web para conferir no Railway. `app.js?v=198`. |
| 2026-12-22 | upload de Reels sem corte silencioso | Cliente enviou 53 vídeos e a playlist ficou com 19. No upload direto ao R2, uma falha de rede num arquivo abortava tudo e reenviava **todos** pelo servidor um a um (`upload-batch` grava cada vídeo na hora); a falha seguinte parava no meio e o que já tinha entrado ficava. Agora `uploadReelFiles` (app.js): cada PUT tenta 4x, um arquivo que falha não derruba os outros, registra só os que subiram (registro com 3 tentativas e servidor ignora `video_key` repetido), reenvia pelo servidor só os que falharam (3x cada; 4xx como limite de mídia para na hora) e mostra quais não subiram. `app.js?v=197`. Redeploy **web**. |
| 2026-12-22 | filtro tojson quebrava scripts | `templating.py` trocava `tojson` por `json.dumps` puro, que o autoescape virava `&#34;…&#34;`: o `<script>` do checkout dava SyntaxError (aba Cartão sem clique e o poll do PIX nunca rodava; `chat.html` idem). Agora devolve `Markup` com `< > & '` em `\u00XX`. **Não voltar a `json.dumps` cru.** |
| 2026-12-22 | cartão SyncPay | Aba Cartão (iFrame SyncPay, até 12x, Apple Pay) no checkout de planos e contas extras quando `SYNCPAY_PUBLIC_KEY` está setada. `POST /billing/card` cobra com o valor salvo; plano só libera pelo webhook. Ver §3.7. Redeploy **web**. |
| 2026-12-22 | gateway SyncPay | SyncPay substitui a WiinPay quando `SYNCPAY_CLIENT_ID`/`SYNCPAY_CLIENT_SECRET` estão no Railway (WiinPay vira reserva). Cash-in + webhook assinado `/webhooks/syncpay` (`SYNCPAY_WEBHOOK_SECRET`). Consultas de status limitadas (máx. 5 por transação na SyncPay). Checkout pelo WhatsApp desliga sozinho com SyncPay. Ver §3.7. Redeploy **web**. |
| 2026-12-22 | admin rápido, abas e demos recolhidos | `/admin` travava: 4 consultas por usuário (contas, automações, último pagamento, e-mails com falha). Agora contas e automações vêm em `GROUP BY` único; pagamento e e-mail só dos 25 da página. Abas `tab=todos|pagantes|free|banidos` (pagante = `plan_id` pro/master/creator) + `page=`. Demos só carregam com `?demos=1` ou quando `ok`/`error` começa com `demo` (redirects das ações de demo continuam abertos). Notificar todos virou botão + `<dialog id="admin-broadcast">` dentro do `content`. `dashboard.css?v=74`. Redeploy **web**. |
| 2026-12-22 | views removidas do servidor + tick isolado | **Nenhuma automação disparava desde ~16:15** (Próxima parada, 0 publicados). O worker-misc ficou lotado com `sync_all_views`: cada Reel publicado agendava uma sync (`publish.py`, sem trava no caminho async), o dashboard chamava outra quando views=0, e o beat rodava a cada 5 min. Cada post fazia ~8 chamadas de insights que a Meta recusava com `code=10`. O tick (fila `beat`, `expires=120`) ficava atrás e vencia. Views saíram do produto: sem gatilho no publish nem no dashboard. `sync_all_views` (nome mantido) só busca curtidas (`fields=like_count`) e permalink de contas Meta, com lock Redis `insights:sync_lock`, 120 posts, 7 dias, reconsulta a cada 6 h, e marca `insights_fetched_at` mesmo se a Meta recusar. Beat a cada 15 min. `railway-worker-misc.sh` sobe um worker só para `-Q beat` (tick) e outro para `health,default`. **Não religar sync de views.** Redeploy **worker-misc + worker-publish + web**. |
| 2026-12-21 | popup ZayonOTP no login | Login e `/login/2fa` gravam `session["promo_zayonotp"]`; `GET /dashboard` faz `pop` e renderiza `<dialog id="zo-promo">` dentro do bloco `content` (SPA) com `showModal()` após 700 ms. Aparece 1x por login, nunca no Ver como. `?otp_promo=1` força para conferir. CTA abre `https://zayonotp.com/`. Estilos `.zo-promo` em `dash-v2.css?v=85`. Redeploy **web**. |
| 2026-12-20 | checkout pelo WhatsApp | A WiinPay não aceita valores altos e o cliente não conseguia pagar. Com `checkout_via_whatsapp=True` (padrão, env `CHECKOUT_VIA_WHATSAPP`), plano pago em `GET/POST /billing/checkout?plan=` e compra de contas extras redirecionam para `wa.me/{SUPPORT_WHATSAPP}` com plano, ciclo e valor na mensagem. PIX pendente por `ext=` e webhooks continuam. Quando o gateway novo for aprovado, pôr `CHECKOUT_VIA_WHATSAPP=false` no Railway. Testes de PIX desligam a flag numa fixture. Redeploy **web**. |
| 2026-12-18 | cadastro free sem bloqueio por IP | `/register` não chama mais `claim_trial_allowed`: o bloqueio por IP/fingerprint barrava clientes novos (IP de operadora compartilhado, celulares iguais) com "Já existe um período gratuito neste dispositivo ou rede". Também saiu `record_trial_claim` do cadastro: `trial_claims.ip_hash`/`fp_hash` são UNIQUE, então o insert falhava com IP repetido e mostrava a mesma mensagem. IP fica só em `users.signup_ip`. Não religar sem pedido. Redeploy **web**. |
| 2026-12-18 | paginação em contas conectadas + loop visível | `/accounts/connected` pagina a tabela no cliente (20 por página, `#acc-pager`, `accPagerState`) depois de pasta + busca em `filterConnectedAccounts`; "selecionar visíveis" pega só a página atual. Bloco de loop saiu de `#interval-wrap` em criar automação (aparece também no modo calendário). Redeploy **web**. |
| 2026-12-18 | loop de playlist + seletor de contas + teto do stagger | Automação ganhou `loop_enabled` / `loop_max` (0 = sem parar) / `loop_count`: ao fim da playlist volta ao vídeo 1 em `_claim_next_slot` em vez de `completed`; reiniciar/retomar zeram `loop_count`. Seletor de contas virou `partials/account_picker.html` (busca, filtros, lista com rolagem) em criar e editar; JS `initAccountPickers`. Fan-out de contas agora tem teto de 90% do `interval_minutes` (`stagger_spread_cap_seconds`): antes, 90+ contas × 2–8 min estouravam o intervalo e a rodada durava horas. Upload de Reels mostra em qual etapa a conexão caiu e cai no envio pelo servidor se o PUT ao R2 falhar por rede. Redeploy **web + worker-publish + beat**. |
| 2026-12-17 | demos para admin | A seção de usuários demo do `/admin` deixou de ser só do dono: qualquer admin cria, edita, apaga e mexe nos posts. Cada demo ganhou edição de @ e nome (`POST /admin/demo/{id}/profile`); o @ aceita letras, números, ponto e _, e não pode repetir. Demos saem da lista principal para todos os admins. Redeploy **web**. |
| 2026-12-17 | cadastro sem convite | A tela Criar conta voltou a aceitar o trial grátis sem código de convite. O campo e a trava no `/register` saíram. Convites Meta de conexão de Instagram continuam. Redeploy **web**. |
| 2026-12-17 | card de contas | O primeiro KPI da dash deixou de mostrar visualizações. O card agora mostra só o número de contas conectadas. Curtidas, Reels publicados e seguidores ficaram iguais. Redeploy **web**. |
| 2026-12-17 | views oficiais da Meta | O card de visualizações soma `play_count`. Curtidas atualizavam e views ficavam 0 porque a sync lia `like_count` da mídia mesmo quando `/insights` não devolvia views. A consulta de mídia pede `views` e `reach`, com curtidas, comentários, compartilhamentos e salvos quando a Meta aceita. Saiu o fallback para `plays`, `impressions` e `video_views`. Views da conta usam `period=day` e `metric_type=total_value`, sem somar posts. Erro de Insights mantém o code e a mensagem da Meta. `/api/dashboard/views-diag` compara a resposta crua, o valor processado e o `play_count` gravado, sem token. Redeploy **web + worker-misc**. |
| 2026-12-17 | navegação, travas e views | Adicionar conta e Nova automação deixaram o reload completo e passam pela SPA, com prefetch no hover e sem esperar a fonte externa. Blur e feixe dos formulários ficaram desligados; a grade 3D do visual embutido também. Views: a sync do usuário na dash não depende mais do Redis, o painel relê o card enquanto as views seguem 0, e Insights tenta `period=lifetime` e o campo `insights.metric(views)`. O card só sobe depois que a Meta gravar `play_count`. `style.css?v=115`, `login.css?v=26`, `app.js?v=194`, `ib-app-v` 189. Redeploy **web + worker-misc**. |
| 2026-12-17 | adicionar conta, linha e views | O travamento era em **Adicionar conta**, não em Contas conectadas. A tela tirava blur dos cards, o feixe do card de conexão e a animação contínua da estrela; a navegação SPA recarrega `login-fx.js`. A linha branca do gráfico ficou em `1.15px` e o brilho em `2px`. Views: a sync pede `views` sozinho antes das outras métricas, tenta o outro host só se o token não abrir, grava curtidas mesmo se Insights falhar, e a dash pede a sync do usuário quando há Reels e o card está em 0. Beat de views a cada 5 min. `style.css?v=114`, `dash-v2.css?v=84`, `login.css?v=25`, `login-fx.js?v=15`, `app.js?v=191`, `ib-app-v` 186. Redeploy **web + worker-misc + beat**. |
| 2026-12-17 | gráfico Evolução dos Reels | O card compara o período atual com o anterior. Linha branca e preenchimento em gradiente são os Reels do período; a tracejada cinza é o período anterior na mesma escala. Grade pontilhada, eixo com 4 faixas e tooltip com horário, Hoje e Anterior. Sem laranja. `dash-v2.css?v=82`, `app.js?v=189`, `ib-app-v` 184. Redeploy **web**. |
| 2026-12-17 | sidebar, cards e views | Hover da sidebar empurra o painel de novo (`sidebar-expanded` em `.main-wrap`); cards continuam sem blur e o feixe pausa na transição. Cards de baixo e Atividade de Reels ficam com altura fixa; a lista rola dentro e a barra não aparece. Views: `play_count` 0 não ficava preso só se fosse null; resposta vazia da Meta era gravada como 0; views `0` era tratado como ausente por `or`; publish Meta async não agendava `sync_all_views`. A sync relê zeros recentes a cada 10 min, não grava 0 quando a Meta ainda não devolve views, e o publish Meta agenda a sync. Curtidas vêm de `likes` ou `like_count` da mídia. `style.css?v=111`, `dash-v2.css?v=80`, `ib-app-v` 183. Redeploy **web + worker-misc + worker-publish**. |
| 2026-12-16 | planos e dash fluida | Conta logada que ia escolher plano caía num checkout único (perfil mandava para Master, extras e o checkout sem plano abriam um PIX só). `/` logado redireciona para o painel, então `/#planos` não mostrava a grade. Agora `/planos` mostra Free, Pro, Master e Creator mesmo logado. Perfil, extras, voltar do checkout e checkout sem `plan` vão para `/planos`. O PIX só abre depois de escolher o plano. Dash: cards sem `backdrop-filter`, marca sem `drop-shadow`, feixe pausa no scroll e no hover da sidebar. Hover da sidebar abre por cima; só o pin empurra o painel. `style.css?v=110`, `dash-v2.css?v=79`, `app.js?v=188`, `landing.js?v=14`, `ib-app-v` 182. Redeploy **web**. |
| 2026-12-16 | segurança restante | Cadastro aberto exige convite válido e não promove mais o usuário `admin` no boot. Login, 2FA, cadastro, reset e checkout voltam a exigir CSRF. 2FA tem limite de tentativas e o login pendente cai depois do limite. Logout revoga o `login_sid`. Reset novo invalida os links anteriores. Segredos novos usam Fernet; o formato antigo continua legível. Ver como não lê o autenticador nem os comentários Meta, salvo a leitura do dono já prevista. Teste de proxy exige login e recusa rede privada. Push não troca o dono do endpoint. Upload do calendário só aceita as extensões de vídeo e capa. Cor do FFmpeg só aceita hex ou nome da lista. Lucide sai de `/static/lucide.min.js`. Produção envia CSP. `/healthz` e `/readyz` respondem só `ok` ou `degraded`. Checkout guest de Gmail já ativado pede login; conta ainda sem senha continua reconsultando o PIX. Rate limit usa o último IP de `X-Forwarded-For` e, em produção, recusa se o Redis cair. Pillow fica em 12.3 porque `instagrapi` e `aiograpi` exigem `Pillow<13`. Redeploy **web**. |
| 2026-12-16 | dashboard Hoje | `/dashboard` sem `days` abria em 7 dias. Home, Dashboard e o login voltam para essa URL, então o período escolhido sumia. Sem cookie, o padrão é Hoje (`days=1`). A última escolha fica no cookie `zf_dash_days` (`0`, `1`, `7` ou `30`) e `/dashboard` reabre nela. Query explícita continua mandando. Fundo da dash sem `.ib2-stars`; a marca central `.ib2-mark` permanece. `app.js?v=187`, `ib-app-v` 180. Redeploy **web**. |
| 2026-12-16 | busca de contas | A busca de Contas conectadas escuta o campo no documento e filtra a lista na hora. Antes o filtro só ligava se a página terminasse a inicialização das pastas; quem entrava por outro caminho via a barra e a lista não mudava. O início da página também reconhece o marcador da própria tela, sem depender só do script que vem depois do `app.js`. `app.js?v=186`, `ib-app-v` 179. Redeploy **web**. |
| 2026-12-16 | worker-publish 2 réplicas | **worker-publish** está com **2/2** réplicas no Railway. Web (`viralyze`), **worker-misc** e **beat** ficam com 1. Não aumentar `numReplicas` em `railway.json`: esse arquivo vale para todos os serviços. |
| 2026-12-16 | gráfico, busca de contas, foto | O gráfico do dashboard desenha a curva preenchida dos **Reels publicados** por faixa (hora no Hoje/Ontem, dia no 7d/30d). Visualizações ficam na linha tracejada, porque `play_count` pode continuar 0 depois do post. Eixo, grade e marcador Hoje. Curva Catmull-Rom limitada entre o topo e a base para não descer abaixo do zero. `dash-v2.css?v=78`. Contas conectadas: busca por @, status ou app. Perfil: o campo antigo de foto saiu; a troca fica no círculo. `style.css?v=109`, `app.js?v=185`, `ib-app-v` 178. Redeploy **web**. |
| 2026-12-16 | gráfico do dashboard | A linha de visualizações usava `stroke="url(#ib2ViewsLine)"` com gradiente no padrão `objectBoundingBox`. Quando todos os dias têm o mesmo valor (views 0), a caixa do path fica com altura 0 e o Chrome não pinta o traço nem o preenchimento. A linha tracejada de engajamento, com cor sólida, continuava. O gráfico de Reels usa traço e preenchimento sólidos em `dash-v2.css?v=77`. |
| 2026-12-16 | perfil, ver como, postar agora | `/perfil` conta só contas visíveis (`active`, `paused`, `needs_login`, `proxy_down`, `banned`), igual Contas e dashboard. O `2 / Ilimitado` do dono vinha de linhas apagadas. Clique no círculo do perfil envia a foto em `POST /perfil/avatar` e a imagem aparece nesse círculo, na sidebar e no topo. Card de automação com `start_mode=now` mostra **Postar agora**, sem “A cada X min”. Ver como: `/dashboard` já renderiza o painel do usuário; timeout de contas não vira lista vazia — nova tentativa e, se falhar, `/api/dashboard/panel` responde 503 e o JS tenta de novo. Plano da sidebar no Ver como é o do usuário visto. `style.css?v=108`, `app.js?v=184`, `ib-app-v` 177. Redeploy **web**. A segunda réplica do worker-publish sobe só nesse serviço no Railway. Não aumentar `numReplicas` em `railway.json`: esse arquivo vale para todos os serviços. |
| 2026-12-16 | dash contas + Pro 99.90 | Primeiro KPI (“Visualizações totais”) mostra o badge `N contas conectadas` na mesma linha do título. O número vem de `accounts_count` do `/api/dashboard/panel`; no shell lazy fica `—` até hidratar, para não piscar 0. Sem card novo e sem texto extra embaixo. `dash-v2.css?v=76`. Pro mensal voltou de R$ 3,00 para R$ 99,90 no catálogo e na landing (`landing.js?v=13`). Checkout não reusa PIX pendente se o valor mudou. `/perfil`: o campo Usuário continua só leitura; a troca do @ fica no bloco Trocar usuário, com a senha atual. `style.css?v=107`. Redeploy **web**. |
| 2026-12-16 | fix SPA CSS/Voltar | O parcial da SPA (`build_spa_partial`) ignorava `<link rel="stylesheet" ... />` porque o HTMLParser entrega tag auto-fechada em `handle_startendtag`. A dashboard entrava sem `dash-v2.css`: estrela em 520px e KPIs sem grid. O Voltar dispara `popstate` e remonta a página por esse parcial. Corrigir a coleta dos links, esperar o CSS novo antes de trocar o conteúdo, e no `popstate` remontar a URL atual quando `history.state` é null. Não recarregar a página como solução. `app.js?v=183`, `ib-app-v` 176. Redeploy **web**. |
| 2026-12-16 | perfil/publish/pastas | Ranking do dia mostra `@username` do painel. `/perfil` troca esse usuário com a senha atual (3–30, `a-z0-9_`). Publish Meta prepara JPEG e MP4 com faststart antes do container. Poll e `media_publish` async usam o mesmo host do OAuth: Instagram Login `graph.instagram.com`, Login Unificado `graph.facebook.com`. Carrossel: filhos `is_carousel_item=true` (vídeo com `media_type=VIDEO`), pai `media_type=CAROUSEL` + `children`, depois `media_publish`. Limite lido em `GET /{ig}/content_publishing_limit` (`quota_usage` / `config.quota_total`). Contas: marcar várias e arrastar para a pasta (`POST /accounts/folders/move`). Redeploy **web + worker-publish**. |
| 2026-12-16 | webhook 503 | A WiinPay marcou o webhook como 503 e o checkout ficou em “Aguardando”. A consulta boa é `GET /payment/list/{paymentId}` com o `paymentId` da criação (`261216-...`). O id interno `data.payment.id` e um id de webhook que a consulta devolve 404 não liberam o plano. Confirmação tenta o `paymentId` gravado na resposta da criação, manda User-Agent, e só ativa se a consulta disser pago. Checkout e poll reconsultam o mesmo PIX. |
| 2026-12-16 | checkout visitante | Atualizar `/billing/checkout` reabre o PIX da sessão e reconsulta a WiinPay. O login fazia `session.clear()` e apagava `billing_guest_external_ids`; o `next` do checkout então gerava outro QR na conta que entrou. O login preserva esses ids e manda para `/billing/paid`. Se a sessão já tiver sido limpa, gerar de novo com o mesmo Gmail reconsulta o PIX pendente desse e-mail e, se a WiinPay disser pago, não cria outra cobrança. |
| 2026-12-16 | consulta WiinPay | A consulta real vem em `data.payment`. `status` e `paymentId` ficam aí. `value` é o líquido (ex. 2.87 num PIX de 3.00); o valor cobrado é `total`. Comparar `value` com `PlanPayment.amount` marcava divergência e o checkout ficava em “Aguardando confirmação”. O poll de `/billing/status` também reconsulta a WiinPay. |
| 2026-12-16 | teste Pro R$3 | Pro mensal ficou em R$ 3,00 só no teste de PIX. Voltou para 99.90. Landing `landing.js?v=13`. Checkout não reusa PIX pendente se o valor mudou. |
| 2026-12-16 | webhook PIX | Webhook WiinPay não confia no JSON. Reconsulta `GET /payment/list/{id}`, confere valor do `PlanPayment` e trava a linha antes de ativar. PIX novo leva `?wh=` por cobrança (`plan_payments.webhook_secret`). `WIINPAY_WEBHOOK_TOKEN` vazio não abre o endpoint. TichuPay webhook desligado por padrão (`TICHUPAY_WEBHOOK_ENABLED`); se ligar, ignora `x-webhook-event`. Mobile: barra Hoje/Ontem/7d/30d alinhada à direita. Redeploy **web**. |
| 2026-12-16 | mobile refresh | No celular o botão de recarregar da topbar saiu. Atualizar a tela é puxar o dedo para baixo em `#app-content` (o scroll não é o `body`, então o refresh nativo do navegador não dispara). O selo AO VIVO saiu da barra de períodos do dashboard. No celular o grupo Hoje/Ontem/7d/30d não pode usar `flex: 1`, senão o card estica a faixa inteira. |
| 2026-12-16 | contas extras | Compra de contas extras em `/billing/contas-extras`. PIX usa `plan_id=extra-{qtd}` e `cycle=x`. Webhook soma em `users.extra_accounts` e **não** chama `_apply_plan`. Limite efetivo = base do plano + extras. Renovar plano não zera extras. Admin busca por usuário/Gmail. Topbar: WhatsApp `wa.me/5511960453298`. |
| 2026-12-16 | sem aviso Instagrapi | Painel web não usa mais Instagrapi. Removido o aviso e a revogação que abriam outra sessão de banco em cada HTML autenticado. Não reintroduzir `_inject_instagrapi_down_notice` no `TemplateResponse`. |
| 2026-12-16 | perf SPA/dash | Navegação SPA (`X-Partial: 1`) passa a receber só topbar + `#app-content`. `GET /dashboard` entrega shell; KPIs/listas vêm de `/api/dashboard/panel`. SSE do log e timers do cofre fecham ao trocar de rota. Estático versionado: cache longo e sem gravar CSRF na sessão. Dia BRT / `PublishLog` inalterados. |
| 2026-12-16 | admin UI | Dono/admin: plano **Ilimitado**. Admin sem badges/botões Instagrapi. Menu Gerenciar em overlay (`position:fixed`); scroll **dentro** do menu não fecha. Dar plano pelo `/admin`. Deploy real = `instablack`. |
| 2026-12-16 | membros/intervalo | Vídeo aula só via `/membros/video/...` (login); `/static/members/*.mp4` = 404. Título: “Como criar app e conectar a conta na Zayon”. Calendário de dias some em intervalo/postar agora. Intervalo pode ter início BRT (`interval_start_at`). |
| 2026-12-15 | fix Meta host | Insights Unificado usava `graph.instagram.com` → falso “Sessão expirada” / Cannot parse. `unified` em metrics/insights/permalink; revive se métricas OK; recover Redis `v2`. Redeploy **web + worker-misc**. |
| 2026-12-14 | `91abbde` + push `instablack` | Favicon: `/favicon.ico` + PNG na aba (não na saudação). Globo/planeta `display:none` + skip JS ≤1100px. Deploy real = remote **instablack**, não só `origin`/viralyze. |
| 2026-12-14 | dash | Dashboard `.ib2` saiu do teto fixo `1400px` → `min(100%, 2200px)` + breakpoints 1500/1800/2200 (hero/globo/grid). Em monitor largo não deixar faixa preta; não voltar `max-width: 1400px` sem media query. |
| 2026-12-12 | dash | Globo entrega por região **revertido** (usuário preferiu globo decorativo original). Sidebar alinhada ao bot de vendas — sem vidro nos `nav-link`. |
| 2026-12-07 | auth | Viralyze web: cadastro por **pedido** (admin aprova + e-mail SMTP); login **sem Google**; **2FA** do painel no `/perfil`; layout auth restaurado ao original; wordmark PNG pendente (ver § Pendências). |
| 2026-11-03 | Creator IG | Pós-criação: `push_to_instablack` (sessionid → Instablack Reels). **Não** ativar 2FA via `totp_generate_seed` em sessionid web (invalida cookie). `enable_2fa=false` no config. |
| 2026-10-27 | ux | Dashboard bottom: restaurado grid **Log · Insights · Top do Dia · Contas · Falhas** (`og-bottom-grid` 3 cols). Rank neutro (sem dourado forçado no card). |
| 2026-10-26 | ux | Contorno do globo = **1 linha fina**; card atividade com SSE `/api/logs/stream` + fallback poll, animação, pausa, “N novas”, thumbs; `/logs` busca+paginação. **Não** reescrever o feed inteiro no poll. |
| 2026-07-30 | `9a14772` | Fix `started_at` str no Meta async → PublishLog volta a gravar |
| 2026-07-30 | `d7ff7b4` | Fix bucket BRT KPI + gráfico; não usar double timezone Postgres |
| 2026-07-30 | este arquivo | Criado `AGENT_MEMORY.md` a pedido do usuário para não repetir cagada |
| 2026-07-31 | local | `instagrapi` → **2.18.12** (`requirements.txt`); `login_instagram.py` login user/senha + validação de sessão (sem sessionid hardcoded) |
| 2026-07-31 | local | BadPassword em `@deborateixei091` com proxy ok = rejeição IG (`invalid_credentials`). Cookie browser expira rápido; sessão durável = `login(senha)` **uma vez** + `dump_settings`. Script alinhado a `core.instagram.login_with_credentials`. |
| 2026-08-03 | feature | Cofre virou aba `/accounts/vault` no sidebar (cards por conta). Botão na tabela não abria por modal fora do `#app-content`. |
| 2026-08-03 | fix | Cofre: UI Autenticador (código azul + anel), `/vault/codes` batch, salva chave de verdade; rejeita colar código 6 dígitos no lugar da secret. |
| 2026-08-28 | local (editor) | Anti-repost real: `audio_shift` (muda o tom via `asetrate`+`atempo` inverso, duração intacta) e `zoom` (scale+crop na janela). Metadado/nome de arquivo **não** afetam a detecção do IG — ele compara áudio e imagem. |
| 2026-08-28 | local (música) | `core/music.py`: `search_music` + `clip_upload_with_music` (instagrapi 2.18.18, testado ok). **Armadilha:** música do catálogo só existe na API mobile; escolher faixa força `clip_upload` e abandona o caminho web que entrega views. `to_json` precisa de `default=str` (instagrapi devolve `HttpUrl`). |
| 2026-08-28 | local (desktop) | Banner "postando" travado ≠ bug: `configure_reel_web` faz polling de "Transcode not finished" (até 120×5s). O IG publica o Reel no perfil **antes** de responder, por isso a dash atrasa. Agora `publish_reel_web`/`configure_reel_web` aceitam `on_status` e o painel mostra "Instagram processando o vídeo (Ns)…". Removido o texto "igual Railway" do banner (era só rótulo, confundia com a versão web). |
| 2026-08-05 | `c280915` | Segurança Fase 1: SECRET_KEY fail-closed, rate limit auth, CSRF, headers, session_version, senha atual, logout POST. |
| 2026-08-05 | Fase 2 | `/media` assinado + ownership; View As bloqueia vault/TOTP/cookies/meta-apps; Celery `CERT_REQUIRED`; `validate_proxy_url`. Ver §6. |
| 2026-08-05 | deps | `pip-audit` limpo: FastAPI 0.141.1 + Starlette ≥1.3.1, Jinja2 3.1.6, multipart 0.0.31, dotenv 1.2.2. |
| 2026-08-05 | brand | Tema azul → **preto + dourado** (`#D4AF37`); logo fantasma `logo-ghost.png` / favicon. |
| 2026-08-06 | hotfix | Starlette 1.x quebrou `TemplateResponse(name, ctx)` → 500 no `/login`. Compat em `app/templating.py`. |
| 2026-08-06 | bug | Story: form postava em `/automations/new` → erro/re-render virava tela de Reels. Fix: POST `/new/story` + `content_type` forçado + action do form. |
| 2026-08-06 | bug | Story “Envie o arquivo de mídia” com arquivo selecionado: CSRF middleware chamava `request.form()` no multipart (BaseHTTPMiddleware esvazia body). Reels ok (fetch+header). Fix: multipart CSRF só via header; Story/Foto postam via fetch. |
| 2026-08-06 | bug | Reels `body.name: Field required` intermitente: `reel-draft` usava `Form()` bind. Reescrito com `request.form()`; erros de validação em fetch voltam JSON. |
| 2026-08-06 | feat | Instagrapi (senha/sessionid/import) só para owner + `allow_instagrapi`. UI escondida; POST bloqueado; admin “Liberar Instagrapi”. Meta/cookies abertos. |
| 2026-08-06 | feat | Aviso global + `needs_login` para contas Instagrapi legadas (sem cookies web): “sessão expirada / API caiu”. Owner/liberados não veem. |
| 2026-08-06 | feat | Instagrapi UI visível pra todos; sem liberação o login “tenta” 2–4s e falha como erro de autenticação. Só owner/`allow_instagrapi` conecta de verdade. |
| 2026-08-06 | feat | Limite **150 vídeos Reels por usuário** (soma das playlists). Gate em create/upload-batch/direct-upload; UI mostra usados/restantes. |
| 2026-08-06 | feat | Revoga Instagrapi ativo sem liberação (`needs_login` + limpa session); publish bloqueia; admin “Desligar Instagrapi”; menu Gerenciar no admin; olho Top do Dia alinhado no mobile. |
| 2026-08-06 | ux | Drawer mobile com seções + Perfil; esconde nome Instagrapi na UI pública; Top do Dia sem views; login exclusivo (1 sessão — novo login derruba as outras). |
| 2026-08-07 | feat | Story Link Studio aceita login clássico (instagrapi) + cookies web; posição do sticker (x/y) vai no upload mobile. Meta continua sem link. |
| 2026-08-07 | feat | Bloco de notas (`/accounts/notes`): cola lote `user | senha` + URL 2FA (browserscan/#secret), guarda cifrado, mostra código TOTP e senha sob demanda. |
| 2026-08-08 | feat | Ver como: dono lê cofre/bloco do usuário (somente leitura). Ícone PWA Android usa PNG 192/512 do fantasma 3D (não SVG maskable). |
| 2026-08-08 | feat | 4ª API: **aiograpi** (`provider=aiograpi`) — chip “Login async”, wrapper `core/aiograpi_client.py`, publish no worker. Mesmo gate `allow_instagrapi`. Dep `aiograpi==1.12.8`. Redeploy **web + worker-publish**. |
| 2026-08-08 | feat | `/accounts/profile-edit`: bio + foto em lote (instagrapi/aiograpi). Meta fora. Gate `allow_instagrapi`. Redeploy **web**. |
| 2026-08-08 | nota | Editar perfil: **link no perfil removido**. `account_edit(external_url=…)` respondia OK mas o Instagram **não aplicava** o link (silencioso, sem erro). Spintax na bio também foi removido a pedido. Ficou bio + foto. |
| 2026-08-10 | fix | **Reconectar** não abria: modal estava fora de `#app-content` (SPA) e/ou clipado pelo overflow. Modal no content + move p/ `body` ao abrir; mensagem de challenge nativo; fallback alert. Redeploy **web**. |
| 2026-08-10 | feat | Health revive com senha+TOTP do cofre (cooldown Redis 6h); pula se `last_error` for challenge/checkpoint. Redeploy **worker** (fila health/misc). |
| 2026-08-10 | feat | aiograpi: `_stable_uuids(username)` no login sem settings (mesmo fingerprint do instagrapi). |
| 2026-08-10 | feat | Warmup: também curte/comenta posts dos **influenciadores** (`like_influencer` / `comment_influencer`), não só seguidores. |
| 2026-08-11 | feat | **Phantom** integrado (`phantom/`): EnhancedClient no login clássico — headers stealth, `x-ig-nav-chain`, TLS via `curl_cffi` (chrome131_android), login Bloks CAA. Flag `PHANTOM_ENABLED` (default true). Locale headers em **pt_BR**. Redeploy **web + todos workers** que usam instagrapi. |
| 2026-08-11 | fix | Pós-Phantom: health **aiograpi** não pode usar instagrapi/Phantom (marcava `needs_login` e pulava publish). `core/device_fingerprint.py` isola UUID estável; patch story só no 1º client instagrapi. Redeploy **worker-publish + worker-misc**. |
| 2026-08-11 | fix | Recovery one-shot `recover_publish_after_phantom`: reativa Meta/aiograpi `needs_login` (token/sessão OK), limpa locks Meta, `next_run_at=now` em automações **active**. Dispara via beat (60s, Redis NX). Redeploy **beat + worker-misc + worker-publish**. |
| 2026-08-12 | fix | Login user/senha **sem Phantom**: Bloks 2FA não aplicava auth → UI pedia código em loop (só dono “passava”). `allow_phantom=False` em `login_with_credentials`; Phantom não levanta mais `TwoFactorRequired` falso no apply; fallback stock se Bloks falhar com código. Redeploy **web**. |
| 2026-08-13 | fix | Connect senha = **PostagemIG** (`Client().login`, delay [2,5], sem locale BR forçado). CAA só se legado der 429. Redeploy **web**. |
| 2026-08-13 | dep | **instagrapi==2.18.14** (latest PyPI/GitHub; > 2.18.9). Não pinar 2.16.25 do PostagemIG. Redeploy **web + workers**. |
| 2026-08-13 | fix | Connect: teto 85s no login + fail-fast em PleaseWait/429 (sem CAA extra) + msg clara no "Failed to fetch". gunicorn `--timeout 180`. app-v **102**. Redeploy **web**. |
| 2026-08-13 | fix | PleaseWait/429 no legado → **CAA `_try_caa_login`** de novo (AGENT_MEMORY 3.3): sem isso o web não pedia 2FA. Redeploy **web**. |
| 2026-08-14 | fix | Connect instagrapi: Phantom **só TLS/headers**; `login()` volta ao oficial (não LoginFlow). Stock Client no connect = 429. Redeploy **web**. |
| 2026-08-14 | perf | Connect mais rápido: 1× ipify, delay [1,2], CAA-first (sem esperar 429 no legado). Redeploy **web**. |
| 2026-08-19 | hotfix | Web crash: `automations.py` perdeu import `get_effective_user`. Depois: `/accounts/connected` 500 porque `account_folders` não era criada no migrate Postgres (só `folder_id`). CREATE TABLE + página não cai se a tabela faltar. Redeploy **web**. |
| 2026-08-19 | feat | Dashboard KPI **Comentários respondidos** (tabela `comment_auto_replies`). Fotos feed: upload múltiplo + limite **150 mídias** Reels+fotos somadas por usuário (R2). Redeploy **web**. |
| 2026-08-21 | fix | Instagrapi **2.18.16** (CAA login prepare). Owner + `allow_multi_session` mantêm multi-sessão no login. Mobile: botão Atualizar tela (topbar + drawer). app-v **114**. Redeploy **web**. |
| 2026-08-21 | tool | `login_instagram.py`: login **local** (IP residencial) + Phantom + dump `sessions/@_session.json` pra importar no painel (bypass 429 senha no Railway). Import aceita `account.json` com `instagrapi_settings`. |
| 2026-08-21 | feat | **Call** (LiveKit Cloud): sala global voz+tela+chat. Flag `allow_voice_room` (owner libera no Admin). Rotas `/call` + `/call/token`. Envs `LIVEKIT_*`. app-v **115**. Redeploy **web**. |
| 2026-08-21 | ux | Call visual Discord (tiles + falando verde + dock). Mic pede permissão antes; parar tela não derruba sala; join mais rápido (SDK+token+mic em paralelo). app-v **116**. |
| 2026-08-21 | ux | Call: layout Discord (canais + Voz conectada + userbar), tela cheia/mobile. **Entra na sala primeiro**, mic depois (banner). Join não falha se mic bloquear. app-v **117**. |
| 2026-08-21 | fix | Call: mic banner só com `localParticipant`; botões com feedback (sem return silencioso); identity `u{id}-{device}` (PC+celular juntos); clique na tela → expandir stage. app-v **119**. Redeploy **web**. |
| 2026-08-22 | fix | Call: mic via `setMicrophoneEnabled` + sync por track; screen share ~8Mbps/1080p30 (idéia LANcord); tela abre expandida. app-v **120**. Redeploy **web**. |
| 2026-08-22 | feat | Call: modal **Qualidade da transmissão** (Fonte/1440/1080/720/480 + 5/15/30/60 fps) antes do share; bitrate por preset. app-v **121**. Redeploy **web**. |
| 2026-08-22 | feat | Call: câmera via `setCameraEnabled` (doc LiveKit); preview no tile. app-v **122**. Redeploy **web**. |
| 2026-08-22 | fix | Call: mic = `setMicrophoneEnabled` direto; dock mobile Discord; quem entra vê tela (`scanAllRemoteMedia`); banner re-share após F5. app-v **123**. Redeploy **web**. |
| 2026-08-22 | fix | Call: `/call/presence` (vê quem está antes de entrar); mic mobile com getUserMedia no toque + fallback publish; banner azul oculto no mobile. call v**15**, app-v **127**. |
| 2026-08-22 | feat | Call: salas privadas (`CallRoom` + senha + blur nomes); avatares reais; mic fix (`isMicrophoneEnabled` mentia → só ligar); chat fixo embaixo. call v**16**, app-v **128**. |
| 2026-08-22 | fix | Call: mic sem probe `getUserMedia` (Chrome já permitido mas app dizia negado); chat/criar sala com toast de erro + migração `call_rooms`/`call_chat_messages`. call v**18**, app-v **130**. |
| 2026-08-22 | fix | Call: lista salas com poll na voz; screen-host na sala certa; tela inline no PC; mic via `createLocalAudioTrack`. call v**19**, app-v **131**. |
| 2026-08-25 | fix | Auto-reply de comentários ignorava automações `completed`/`paused` (só `active`) — playlist terminava e parava de responder. Poll com round-robin + logs. Redeploy **beat + worker-misc**. |
| 2026-08-25 | feat | Demo: upload de foto de perfil (Top do Dia). Edit automação: save sem reexigir vídeos ao add contas. Redeploy **web**. |
| 2026-09-16 | local | Instablack Local: 2FA loop — 2ª volta usa `_login_with_bloks_two_factor` (não LoginFlow/CAA). Ver §3.5. |
| 2026-09-16 | local | Manual connect: `auto_totp=False` (não queima challenge); painel 2FA fixo no form (não popup). Lote continua auto. |
| 2026-09-16 | local | 2FA: context Bloks vem na **exception** CAA (`two_step_verification_context`), não no last_json. Capturar da exc; fallback same-request se pending sem ctx. |
| 2026-12-14 | ui | Dashboard: métricas da esquerda → **Órbita do dia** (`_orbit_day_payload` + `dash-orbit.js`). Globo intacto. Demo `?orbit_demo=1`. |
| 2026-12-14 | ui | Dashboard: remove órbita+globo; topo **Visão geral** com KPIs + luzes/neve de Natal. Ver §3.8. Redeploy **web**. |
| 2026-12-15 | ui | Dashboard: KPI Curtidas; card **Contas com problema** no lugar de Insights API; mais gap + cards suaves + estrela/estrelinhas de fundo. Redeploy **web**. |
| 2026-12-15 | ui | Dashboard: estrelinhas reforçadas (pontos + mini 4 pontas); `shark-content` transparente no ib2. Redeploy **web**. |

| 2026-08-23 | fix | 2FA: retomar Bloks com context Redis (sem CAA restart) + abort UI 95s. Aprovar no celular ≠ sessão no painel. app-v **135**. Redeploy **web**. |
| 2026-08-23 | fix | Samsung `set_device` sem `bloks_versioning_id` → CAA empty hash + modal 2FA preso. Incluir hash + JSON no fetch auth error. app-v **134**. Redeploy **web**. |
| 2026-08-22 | fix | Call: join timeout 28s, `room` só após connect, mic getUserMedia→LocalAudioTrack, CSS conn `[hidden]`, contagem live. call v**20**, app-v **132**. |
| 2026-08-28 | fix | **Local:** criar/excluir automação levava >10 min. `notify.log_event` escrevia no SQLite de dentro de `session_scope()` aberto → `busy_timeout` 120s × 6 tentativas. Log virou fila em thread (busy_timeout 3s) + chamadas fora da transação. Medido: 0,02s criar / 0,04s ativar / 0,05s excluir. Ver §7. |

### 7) Local (desktop) — `notify.log_event` dentro de transação = app travado 10 min

**Sintoma:** criar automação com 7 vídeos demorava >10 min. Excluir também pendurava.

**Causa:** `core/notify.py::log_event` abria a **própria** conexão (`SessionLocal`) e
commitava **na hora**. Quando alguém logava de dentro de um `session_scope()` ainda
aberto (`create_automation`, `activate_automation`, `pause_automation`, vários pontos
de `service.py`), a transação de fora segurava o write lock do SQLite. A conexão do log
esperava `busy_timeout=120000` (2 min), o `except` via "locked" e **tentava de novo até
6 vezes** → ~12 minutos de espera antes de a função de fora sequer commitar.

Não era o `_build_jobs` nem o cascade do ORM: medido, insert + fila de 35 jobs leva
0,02s / 0,04s.

**Fix:**
- `log_event` agora **enfileira** (`queue.Queue` + thread daemon `event-log`) e retorna
  na hora. O writer usa `PRAGMA busy_timeout=3000` — melhor perder uma linha de log do
  que travar o app. `flush_events()` para esvaziar ao fechar.
- Chamadas quentes movidas para **fora** do `session_scope` em `core/automations.py`.

**Regra:** no desktop, **nunca** escrever no SQLite de dentro de um `session_scope()`
aberto. Com `NullPool` cada sessão é uma conexão nova e o SQLite só aceita **um**
escritor — a segunda espera o `busy_timeout` inteiro.

**Armadilha ao medir:** processo de teste com janela CTk que não encerra fica segurando
conexão e falseia o benchmark (vi 93s numa medição suja e 0,02s depois de limpar).

---

### 3.4) Call / LiveKit — removido (2026-08-24)

O módulo `/call` (LiveKit Cloud in-app) foi **removido**. Chat fica em `/chat` (Backspace no VPS). Flag `allow_voice_room` no admin libera **Chat**, não Call. Envs `LIVEKIT_*` do Instablack não são mais usados.

### 3.5) Instablack Local (`postagemIG/instagramm`) — 2FA em loop

**Sintoma:** digita o código TOTP e o modal pede de novo.

**Causa:** 2ª volta usava Phantom `LoginFlow._handle_two_factor` / `cl.login(..., verification_code=)` → reiniciava CAA senha → novo challenge → popup infinito.

**Fix (igual §3.3 web):**
1. 1ª volta: salvar `two_step_verification_context` + slim `last_json` em `pending_2fa` (meta `_two_step_verification_context` / `_two_factor_login_json` nos settings).
2. 2ª volta: **só** `Client._login_with_bloks_two_factor` (`complete_two_factor`). Nunca LoginFlow Phantom nem CAA senha de novo.
3. `build_client` faz strip da meta antes de `set_settings`.
4. Código errado: manter o **mesmo** pending (não gerar challenge novo).

Arquivos: `postagemIG/instagramm/core/instagram.py`, `service.py`.

### 3.6) `RODAR_LOCAL` — várias abas com "Internal Server Error"

**Sintoma:** sidebar / SPA cai em `Internal Server Error`; às vezes só rotas de contas (`/accounts`, `/accounts/connected`), às vezes parece “tudo”.

**Causas comuns:**

1. **`APP_ENV` com espaço** (`development `) — Pydantic rejeita no segundo `get_settings()`; `/accounts` quebra ao ler `default_proxy`. Fix: `field_validator` strip em `app_env`; `.bat` usa `set "APP_ENV=development"`.
2. **Vários uvicorn na 8000** ou worker `--reload` zumbi — 500 aleatório. Fix: `taskkill /T` na 8000; `python -m uvicorn` + `--reload-dir app|core`.

Em dev, `FastAPI(debug=True)` mostra traceback no browser se voltar a falhar.

---

### 3.7) PIX planos — SyncPay (2026-12-22; WiinPay e TichuPay como reserva)

- **Ativo:** SyncPay se `SYNCPAY_CLIENT_ID` + `SYNCPAY_CLIENT_SECRET`; senão WiinPay se `WIINPAY_API_KEY`; senão TichuPay.
- SyncPay (`app/billing/syncpay.py`): token `POST /api/partner/v1/auth-token` (1 h, cache em memória + Redis `syncpay:access_token`); `POST /cash-in` → `pix_code` + `identifier` (= `PlanPayment.provider_tx_id`; QR gerado localmente). Sem idempotência: não recriar a cada refresh.
- Webhook `POST /webhooks/syncpay` (cadastrado na SyncPay com evento `transaction`; botão owner "Webhook SyncPay" no `/admin` chama `/billing/syncpay/webhook-setup` e mostra o token uma vez). Com `SYNCPAY_WEBHOOK_SECRET`: valida `X-SyncPay-Signature` (`t=…,v1=` HMAC-SHA256 de `{t}.{corpo}`, janela 300 s) e libera só com `status=completed` + valor ≥ `amount`. Sem segredo, o webhook retorna 503 para PIX e cartão.
- **Armadilha:** a SyncPay permite **no máximo 5 consultas de status por transação** (a 6ª é 429). O poll de `/billing/status` não consulta a cada request: até 3 consultas (PIX com 90 s+, 120 s entre elas). Não voltar a reconsultar em todo poll.
- Com SyncPay configurada, `CHECKOUT_VIA_WHATSAPP` é ignorado (checkout PIX direto).
- Apple Pay usa GET /.well-known/apple-developer-merchantid-domain-association. Conferir HTTP 200 depois do deploy web. Apple Pay e Google Pay em 1x. Prefixo google_pay_token. ainda depende de validar com a SyncPay.
- **Cartão** (só se `SYNCPAY_PUBLIC_KEY` = `pk_live_…`): aba Cartão no checkout com iFrame `https://app.syncpayments.com.br/embed/{pk}?amount=<centavos>&parent_origin=https://zayonflow.com` (URL montada no servidor). O iFrame manda o token por `postMessage`; o JS posta `POST /billing/card` (`ext`, `token`, `cpf`, `installments`, header `X-CSRF-Token`). O servidor cobra `POST /credit-card` com o valor do PIX salvo (nunca do navegador), CPF obrigatório e validado, `device` com IP real, e cria um `PlanPayment` novo `…-card-xxxx` (`pix_copia_cola` nulo, `provider_tx_id` = `transaction_id`). Libera só pelo webhook `completed`. Rate limit `card` 6/h por IP. `Permissions-Policy` libera `payment` para o domínio da SyncPay (Apple Pay). O domínio `https://zayonflow.com` precisa estar cadastrado em Developer API → Chave pública, senão o iFrame não carrega.
- WiinPay: `POST https://api-v2.wiinpay.com.br/payment/create` (api_key no body) → webhook `POST /webhooks/wiinpay?wh=<segredo do PIX>`. O JSON do webhook não libera plano: o servidor reconsulta `GET /payment/list/{paymentId}` com Bearer. `WIINPAY_WEBHOOK_TOKEN` é opcional e, vazio, não autoriza nada. Sem cadastro de webhook no painel WiinPay.
- TichuPay legado: `/webhooks/tichupay` + HMAC. Conta TichuPay tinha teto ~R$100 — Master/Creator quebravam.
- Fluxo: checkout → PIX → webhook → libera plano + e-mail ativação se `must_set_password`.
- Env: `WIINPAY_API_KEY`, `PUBLIC_BASE_URL`, `RESEND_API_KEY`, `EMAIL_FROM`, `APP_BASE_URL`.
- **Guest checkout + Resend:** nome/e-mail → User → PIX → webhook → `/activate-password`.

### 3.9) Análise ao vivo Meta (`/api-reels/realtime`, 2026-12-15)

- Analytics do menu aponta para `/api-reels/realtime`; `/analytics` redireciona.
- Layout 3 colunas (métricas/ritmo/pipeline · globo+top · log ao vivo). Dados: `PublishLog` BRT + `globe_delivery` (proxy geo).
- Globo: carregar `dash-globe.js` no `{% block scripts %}` **depois** do `app.js` (não `defer` no head — senão `initDashGlobe` some).

### 3.8) Dashboard — Reels overview

- Sem órbita/globo. Topo: 4 KPIs (contas conectadas / curtidas / publicados / seguidores) + gráfico + atividade ao vivo. O primeiro card mostra só `accounts_count`. Não voltar visualizações nesse card.
- Feixe prateado na borda (= “listras” que passam) via `::after` + `startIb2CardBeams` em `.ib2-kpi`, `.ib2-reels-main` e `.ib2-bottom` — **não** hatch diagonal.
- Períodos: `days` ∈ `{0=ontem,1,7,30}`. Sem filtro Total/`90`. Mobile: 4 KPIs em coluna. Views/likes de `PublishLog` (reel + success) com bounds BRT (§2).
- `reels` no context de `_dashboard_context` (`_build_reels_overview`).
- Views do card somam `PublishLog.play_count`. Se Reels publicados > 0 e views = 0, o problema é a sync de Insights (`sync_all_views` no worker-misc), não o fuso BRT. Resposta vazia da Meta não deve virar `play_count = 0`.
- Sidebar hover/pin empurra `.main-wrap`. Não voltar o hover a cobrir a dash. Cards da dash rolam a lista por dentro, sem barra visível.
- Gráfico “Evolução dos Reels”: curva branca = Reels do período; tracejada cinza = período anterior, mesma escala e bounds BRT. Não voltar a linha tracejada para views nesse card. A linha branca fica fina (`1.15px`) e o brilho em volta em `2px`.
- Adicionar conta (`/accounts`): o travamento vinha do blur dos cards (`form-card--premium` e `meta-glass-panel`), do feixe animado no card e da estrela do login redesenhando poeira a cada frame. Nessa tela o blur fica desligado, o feixe não roda no card de conexão e a estrela desenha uma vez só. A navegação SPA precisa carregar `login-fx.js` de novo, senão o canvas volta vazio.
- Navegação: `/accounts` e `/automations/new` entram pela SPA, sem reload completo. O hover no menu já busca o HTML e o CSS da página. A troca não espera fonte do Google e o conteúdo não escurece. O feixe animado não roda em `.form-card`.
- Views ainda em 0 com Reels no período: a dash sincroniza os Reels zerados deste usuário no próprio processo web, sem depender do Redis, e o painel relê o card algumas vezes enquanto `play_count` continua zerado. Insights pede `period=lifetime` e, se `/insights` vier vazio, tenta `fields=insights.metric(views)`. Resposta vazia continua sem gravar `play_count = 0`. Não mudar o SQL do dia BRT para “aparecer” views.
- Views do card são a soma de `play_count` dos Reels do período BRT, não as views gerais da conta. Views da conta saem de `GET /{ig-user-id}/insights` com `metric=views`, `period=day` e `metric_type=total_value`. Não somar posts para fingir o total da conta.
- Mídia: `GET /{ig-media-id}/insights?metric=views,reach`. Não pedir `plays`, `impressions` nem `video_views`. Erro de Insights com code 10 não pode ser reescrito como falta de permissão de publicação. O log precisa do code e da mensagem originais da Meta, sem token.
- Curtidas sobem e views ficam 0 quando `like_count` da mídia responde e `/insights` não grava `play_count`. Isso não é fuso BRT.
