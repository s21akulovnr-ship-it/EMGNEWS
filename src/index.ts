export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  DEEPSEEK_API_KEY: string;
}

// Основные новостные ленты работают. Афиша временно отключена отдельно до проверки географии событий.
const COLLECTION_PAUSED = false;
const AFISHA_COLLECTION_PAUSED = true;

const RSS_BANTIKI = [
  { url: "https://www.sciencedaily.com/rss/top/science.xml", source: "ScienceDaily", cat: "Наука" },
  { url: "https://www.sciencedaily.com/rss/strange_offbeat.xml", source: "ScienceDaily", cat: "Удивительное" },
  { url: "https://www.nasa.gov/rss/dyn/breaking_news.rss", source: "NASA", cat: "Космос" },
  { url: "https://api.quantamagazine.org/feed/", source: "Quanta", cat: "Наука" },
  { url: "https://gorillagazette.co.uk/feed.xml", source: "Gorilla Gazette", cat: "Удивительное" },
  { url: "https://thekidshouldseethis.com/feed", source: "The Kid Should See This", cat: "Удивительное" },
  { url: "https://daily.afisha.ru/export/rss/google_newsstand/", source: "Афиша Daily", cat: "Удивительное" },
  { url: "https://knife.media/feed/", source: "Нож", cat: "Удивительное" },
  { url: "https://www.billboard.com/c/music/feed/", source: "Billboard", cat: "Музыка" },
  { url: "https://www.nme.com/news/music/feed", source: "NME", cat: "Музыка" }
];

const RSS_AFISHA = [
  { url: "https://daily.afisha.ru/export/rss/google_newsstand/", source: "Афиша Daily", cat: "Афиша" }
];

const RSS_POLITICS = [
  { url: "http://tass.ru/rss/v2.xml", source: "ТАСС", cat: "Политика" },
  { url: "https://ria.ru/export/rss2/archive/index.xml", source: "РИА Новости", cat: "Политика" },
  { url: "https://lenta.ru/rss/news", source: "Лента.ру", cat: "Политика" },
  { url: "https://www.interfax.ru/rss.asp", source: "Интерфакс", cat: "Политика" },
  { url: "https://iz.ru/xml/rss/all.xml", source: "Известия", cat: "Политика" }
];

const POLITICS_MUST_HAVE = [
  "росси", "рф", "путин", "кремл", "госдум", "совфед", "мид", "лавров", "песков", 
  "минобороны", "правительств", "кабмин", "мишустин", "премьер", "министр", "ведомств",
  "цб", "центробанк", "набиуллин", "федеральн", "госсовет", "администраци", "чиновник",
  "депутат", "сенатор", "парламент", "законопроект", "указ", "постановление",
  "украин", "санкци", "нато", "байден", "трамп", "сша", "переговор", "саммит", 
  "дипломат", "конфликт", "договор", "соглашени", "внешнеполитическ",
  "госкорпораци", "ростех", "роснефт", "газпром", "роскосмос", "бюджет", "налоги", 
  "тариф", "госдолг", "инфляци", "ключевая ставка"
];

const POLITICS_BLACKLIST = [
  "дед мороз", "снегурочк", "биолог", "олимпиадник", "врач", "мошенник", 
  "криминал", "дтп", "авари", "пожар", "умер", "смерт", "похорон", "здоров", 
  "болезн", "лечен", "спорт", "футбол", "хокке", "олимпиад", "кино", "сериал", 
  "концерт", "певц", "актер", "звезд", "шоу", "развлечен", "гороскоп", "погод"
];

// Дополнительная проверка раздела только по исходному тексту.
// Сильные политические маркеры не позволяют модели отправить явную политику в «Бантики».
function hasPoliticalSignal(text: string): boolean {
  const value = String(text || "").toLowerCase();
  const signals = [
    "президент", "правительств", "премьер-министр", "премьер министр",
    "госдум", "совфед", "парламент", "депутат", "сенатор", "законопроект",
    "министр", "министерств", "мид ", "дипломат", "санкци", "выбор",
    "избират", "политик", "политическая партия", "чиновник",
    "кремл", "белый дом", "госдеп", "нато", "саммит", "переговор",
    "внешнеполит", "международн отнош", "указ", "постановлен",
    "путин", "собянин", "песков", "лавров", "мишустин", "зеленск",
    "губернатор", "госдума", "совет федерации", "государственн",
    "president", "government", "prime minister", "parliament", "congress",
    "senate", "minister", "ministry", "election", "political", "diplomacy",
    "sanctions", "foreign policy", "white house", "state department",
    "kremlin", "lawmakers", "legislation", "summit", "treaty"
  ];
  return signals.some(signal => value.includes(signal));
}

function hasRussiaReference(text: string): boolean {
  const value = String(text || "").toLowerCase().replace(/ё/g, "е");
  const markers = [
    "росси", "россий", "рф", "российской федерац", "российскую федерац",
    "путин", "кремл", "москва", "лавров", "песков", "мишустин",
    "мид россии", "минобороны россии", "госдума", "совет федерации",
    "росгвард", "центробанк россии", "банк россии", "российский парламент",
    "российские власти", "российское правительств", "российский президент"
  ];
  return markers.some(marker => value.includes(marker));
}

function isPoliticsSource(sourceName: string): boolean {
  return String(sourceName || "") === "РБК" || RSS_POLITICS.some(feed => feed.source === String(sourceName || ""));
}

function isBantikiSource(sourceName: string): boolean {
  return RSS_BANTIKI.some(feed => feed.source === String(sourceName || ""));
}

function resolveNewsSection(aiSection: string, title: string, sourceText: string, sourceName = ""): "politics" | "bantiki" | "afisha" | "review" {
  if (["КП Афиша", "The City"].includes(sourceName)) return aiSection === "afisha" ? "afisha" : "review";
  if (aiSection === "afisha") return "review";
  const politicalSignal = hasPoliticalSignal(title + " " + sourceText);

  // Жёсткая изоляция источников: политические RSS не идут в «Бантики»,
  // а источники «Бантиков» не идут в «Политику».
  if (isPoliticsSource(sourceName)) {
    if (aiSection === "bantiki") return "review";
    if (aiSection === "politics" || politicalSignal) return "politics";
  }
  if (isBantikiSource(sourceName)) {
    // Если материал с тематического сайта неожиданно выглядит политическим,
    // не публикуем его в «Политике»: отправляем на дополнительную проверку.
    if (aiSection === "politics" || politicalSignal) return "review";
    if (aiSection === "bantiki") return "bantiki";

    return "review";
  }

  if (aiSection === "politics" || politicalSignal) return "politics";
  if (aiSection === "bantiki") return "bantiki";

  return "review";
}

// Проверяем не длину ради длины, а наличие самостоятельного текста.
// Короткая содержательная заметка допустима; один заголовок — нет.
function isSubstantiveSourceText(title: string, sourceText: string): boolean {
  const clean = (value: string) => String(value || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/[\u00A0\u200B-\u200D\uFEFF]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase()
    .replace(/ё/g, "е");
  const body = clean(sourceText);
  const headline = clean(title);
  if (!body || body.length < 100) return false;
  const bodyWords = body.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (bodyWords.length < 16) return false;
  if (headline && diceSimilarity(headline, body) >= 0.82) return false;
  // Отсекаем повтор заголовка с незначительными добавками вроде подписи или рубрики.
  if (headline && body.length < headline.length + 35) return false;
  return true;
}


// Жёсткий тематический фильтр «Бантиков»: болезни, смерть и тяжёлые темы не публикуются.
function isBantikiSensitiveTopic(title: string, sourceText: string): boolean {
  const value = (String(title || "") + " " + String(sourceText || ""))
    .toLowerCase().replace(/ё/g, "е").replace(/[^a-zа-я0-9]+/gi, " ");
  const blocked = [
    "болезн", "заболеван", "болеет", "больной", "больные", "болезни",
    "смерт", "умер", "умерла", "умерли", "погиб", "погибла", "погибли",
    "скончал", "убийств", "убит", "жертв", "пострад", "ранен", "травм",
    "бесплод", "фертильн", "онколог", "опухол", "злокачествен", "доброкачественн опух",
    "раков", "лейкем", "лейкоз", "метастаз", "химиотерап",
    "диагноз", "лечение", "лечен", "терапи", "симптом", "пациент",
    "больниц", "госпитал", "операци", "эпидеми", "инфекц", "вирус",
    "инсульт", "инфаркт", "деменц", "альцгеймер", "паркинсон",
    "депресс", "суицид", "самоубий", "психическ расстрой",
    "cancer", "tumor", "tumour", "disease", "illness", "death", "died",
    "dead", "fatal", "infertility", "diagnosis", "treatment", "patient",
    "hospital", "epidemic", "infection", "suicide", "dementia"
  ];
  const words = value.split(" ");
  const standaloneCancer = words.some(word => /^рак(а|у|ом|е|и|ов|овый|овая|овые|овых)?$/.test(word));
  return standaloneCancer || blocked.some(term => value.includes(term));
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/api/init') {
      try {
        await env.DB.prepare(`
          CREATE TABLE IF NOT EXISTS news (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            content TEXT NOT NULL,
            source_url TEXT NOT NULL,
            source_name TEXT NOT NULL,
            category TEXT NOT NULL,
            section TEXT NOT NULL DEFAULT 'bantiki',
            published_at DATETIME NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            processed INTEGER DEFAULT 0,
            duplicate_of INTEGER DEFAULT NULL,
            raw_title TEXT,
            raw_content TEXT,
            editorial_status TEXT DEFAULT 'pending',
            last_reviewed_at DATETIME DEFAULT NULL,
            UNIQUE(source_url)
          )
        `).run();
        for (const sql of [
          "ALTER TABLE news ADD COLUMN duplicate_of INTEGER DEFAULT NULL",
          "ALTER TABLE news ADD COLUMN raw_title TEXT",
          "ALTER TABLE news ADD COLUMN raw_content TEXT",
          "ALTER TABLE news ADD COLUMN editorial_status TEXT DEFAULT 'pending'",
          "ALTER TABLE news ADD COLUMN last_reviewed_at DATETIME DEFAULT NULL",
          "ALTER TABLE news ADD COLUMN interest_score INTEGER DEFAULT NULL",
          "ALTER TABLE news ADD COLUMN interest_breakdown TEXT DEFAULT NULL",
          "ALTER TABLE news ADD COLUMN score_version TEXT DEFAULT NULL"
        ]) { try { await env.DB.prepare(sql).run(); } catch (_) {} }
        return new Response("Таблица обновлена!");
      } catch (e: any) {
        return new Response("Ошибка: " + e.message, { status: 500 });
      }
    }

    if (url.pathname === '/api/news') {
      try {
        await ensureSchema(env);
        const section = url.searchParams.get('section') || 'bantiki';
        const limit = Math.min(50, Math.max(1, Number.parseInt(url.searchParams.get('limit') || '20', 10) || 20));
        const offset = Math.max(0, Number.parseInt(url.searchParams.get('offset') || '0', 10) || 0);
        const from = url.searchParams.get('from');
        const to = url.searchParams.get('to');
        if (section === "all") return new Response(JSON.stringify({ error: "Раздел «Все новости» отключён" }), { status: 404, headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" } });
        const baseWhere = section === 'bantiki'
          ? "section = ? AND processed = 1 AND duplicate_of IS NULL AND interest_score >= 55"
          : "section = ? AND processed = 1 AND duplicate_of IS NULL";
        const dateWhere = from && to ? " AND published_at >= ? AND published_at < ?" : "";
        const query = "SELECT * FROM news WHERE " + baseWhere + dateWhere + " ORDER BY published_at DESC, id DESC LIMIT ? OFFSET ?";
        const statement = env.DB.prepare(query);
        const bindings = from && to ? [section, from, to, limit, offset] : [section, limit, offset];
        const { results } = await statement.bind(...bindings).all();
        return new Response(JSON.stringify(results), {
          headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
        });
      } catch (e: any) {
        return new Response(JSON.stringify({ error: e.message }), {
          status: 500, headers: { "Content-Type": "application/json" }
        });
      }
    }

    if (url.pathname === '/api/politics-fresh-status') {
      try {
        const counts = await env.DB.prepare(
          "SELECT status, COUNT(*) AS count, SUM(CASE WHEN priority_score IS NULL THEN 1 ELSE 0 END) AS unscored, MIN(published_at) AS oldest_published_at, MAX(published_at) AS newest_published_at FROM politics_fresh_queue WHERE published_at >= ? GROUP BY status ORDER BY status"
        ).bind(new Date(Date.now() - 60 * 60 * 1000).toISOString()).all();
        const recentErrors = await env.DB.prepare(
          "SELECT id, source_name, raw_title, status, attempts, priority_score, last_error, published_at, updated_at FROM politics_fresh_queue WHERE last_error IS NOT NULL AND last_error <> '' AND published_at >= ? ORDER BY updated_at DESC, id DESC LIMIT 12"
        ).bind(new Date(Date.now() - 60 * 60 * 1000).toISOString()).all();
        const latest = await env.DB.prepare(
          "SELECT id, source_name, raw_title, status, attempts, priority_score, priority_reason, published_at, batch_id FROM politics_fresh_queue WHERE published_at >= ? ORDER BY published_at DESC, id DESC LIMIT 12"
        ).bind(new Date(Date.now() - 60 * 60 * 1000).toISOString()).all();
        return new Response(JSON.stringify({
          success: true,
          task: "politics_fresh_queue_status_read_only",
          read_only: true,
          window_minutes: 60,
          counts: counts.results || [],
          recent_errors: recentErrors.results || [],
          latest_queue_items: latest.results || []
        }), { headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
      } catch (e: any) {
        return new Response(JSON.stringify({
          success: false,
          read_only: true,
          error: String(e.message || e),
          hint: "Сначала запустите /api/collect, чтобы создать свежую очередь."
        }), { status: 500, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
      }
    }

    if (url.pathname === '/api/politics-status') {
      try {
        // Только чтение: endpoint не запускает сбор и не меняет очередь.
        const counts = await env.DB.prepare(
          "SELECT status, COUNT(*) AS count, SUM(CASE WHEN priority_score IS NULL THEN 1 ELSE 0 END) AS unscored FROM politics_queue GROUP BY status ORDER BY status"
        ).all();
        const recentErrors = await env.DB.prepare(
          "SELECT id, source_name, raw_title, status, attempts, priority_score, last_error, updated_at FROM politics_queue WHERE last_error IS NOT NULL AND last_error <> '' ORDER BY updated_at DESC, id DESC LIMIT 10"
        ).all();
        const latest = await env.DB.prepare(
          "SELECT id, source_name, raw_title, status, attempts, priority_score, updated_at FROM politics_queue ORDER BY updated_at DESC, id DESC LIMIT 5"
        ).all();
        return new Response(JSON.stringify({
          success: true,
          task: "politics_queue_status_read_only",
          read_only: true,
          counts: counts.results || [],
          recent_errors: recentErrors.results || [],
          latest_queue_items: latest.results || []
        }), { headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
      } catch (e: any) {
        return new Response(JSON.stringify({
          success: false,
          read_only: true,
          error: String(e.message || e),
          hint: "Если таблица politics_queue ещё не создана, политический сборщик ещё не дошёл до её инициализации."
        }), { status: 500, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
      }
    }

    if (url.pathname === '/api/test-ai') {
      try {
        const apiKey = env.DEEPSEEK_API_KEY;
        if (!apiKey) return new Response("Ключ не найден!", { status: 500 });
        const response = await fetch('https://api.deepseek.com/chat/completions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
          body: JSON.stringify({
            model: 'deepseek-flash',
            thinking: { type: 'disabled' },
            messages: [{ role: 'user', content: 'Напиши слово "Привет"' }],
            max_tokens: 10
          })
        });
        const data = await response.json();
        return new Response(JSON.stringify({ status: response.status, data }), {
          headers: { "Content-Type": "application/json" }
        });
      } catch (e: any) {
        return new Response(JSON.stringify({ error: e.message }), {
          status: 500, headers: { "Content-Type": "application/json" }
        });
      }
    }

    if (url.pathname === '/api/afisha-preview') {
      try {
        const testWeekend = url.searchParams.get("weekend") || undefined;
        const result = await previewAfishaPages(testWeekend);
        return new Response(JSON.stringify({ success: true, task: "afisha_read_only_preview", writes: 0, result }), {
          headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
        });
      } catch (e: any) {
        return new Response(JSON.stringify({ success: false, error: String(e?.message || e) }), {
          status: 500, headers: { "Content-Type": "application/json; charset=utf-8" }
        });
      }
    }

    if (url.pathname === '/api/afisha-city-demo-publish') {
      try {
        const result = await publishTheCityAfishaPreview(env);
        return new Response(JSON.stringify({ success: true, task: "afisha_city_demo_publish", result }), {
          headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
        });
      } catch (e: any) {
        return new Response(JSON.stringify({ success: false, error: String(e?.message || e) }), {
          status: 500, headers: { "Content-Type": "application/json; charset=utf-8" }
        });
      }
    }

    if (url.pathname === '/api/collect-afisha') {
      try {
        if (AFISHA_COLLECTION_PAUSED) {
          return new Response(JSON.stringify({ success: false, error: "Afisha collection is paused" }), {
            status: 503, headers: { "Content-Type": "application/json" }
          });
        }
        const results = await processAfishaPages(env);
        return new Response(JSON.stringify({ success: true, task: "afisha_only", results }), {
          headers: { "Content-Type": "application/json" }
        });
      } catch (e: any) {
        return new Response(JSON.stringify({ error: e.message }), {
          status: 500, headers: { "Content-Type": "application/json" }
        });
      }
    }

    if (url.pathname === '/api/debug-knife') {
      try {
        const feedResponse = await fetch("https://knife.media/feed/", {
          headers: { "User-Agent": "Mozilla/5.0 (compatible; EMGNEWS/1.0)", "Accept": "application/rss+xml, application/xml, text/xml, */*" },
          redirect: "follow"
        });
        const feedText = await feedResponse.text();
        const items = feedText.match(/<item>[\s\S]*?<\/item>/g) || [];
        const first = items[0] || "";
        const linkMatch = first.match(/<link>([\s\S]*?)<\/link>/i);
        const titleMatch = first.match(/<title>([\s\S]*?)<\/title>/i);
        const descriptionMatch = first.match(/<description>([\s\S]*?)<\/description>/i);
        const articleUrl = linkMatch ? linkMatch[1].replace(/<!\[CDATA\[|\]\]>/g, "").trim() : "";
        let page: any = { url: articleUrl, fetched: false };
        if (articleUrl) {
          const response = await fetch(articleUrl, {
            headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36", "Accept": "text/html,application/xhtml+xml" },
            redirect: "follow"
          });
          const html = await response.text();
          page = {
            url: response.url,
            status: response.status,
            content_type: response.headers.get("content-type"),
            html_length: html.length,
            has_article: /<article[\s>]/i.test(html),
            has_main: /<main[\s>]/i.test(html),
            has_body: /<body[\s>]/i.test(html),
            has_article_body: /articleBody/i.test(html),
            has_json_ld: /application\/ld\+json/i.test(html),
            has_next_data: /__NEXT_DATA__/i.test(html),
            has_wp_content: /wp-content|entry-content|post-content/i.test(html),
            sample: html.slice(0, 700)
          };
        }
        return new Response(JSON.stringify({
          feed: { status: feedResponse.status, content_type: feedResponse.headers.get("content-type"), length: feedText.length, items: items.length },
          first_item: { title: titleMatch?.[1]?.replace(/<[^>]*>/g, "").slice(0, 250) || "", description_length: descriptionMatch?.[1]?.replace(/<[^>]*>/g, "").length || 0 },
          page
        }), { headers: { "Content-Type": "application/json; charset=utf-8" } });
      } catch (e: any) {
        return new Response(JSON.stringify({ error: e.message }), { status: 500, headers: { "Content-Type": "application/json" } });
      }
    }

    if (url.pathname === '/api/collect-rbc') {
      return new Response(JSON.stringify({ success: false, error: "РБК собирается общим политическим сборщиком через /api/collect" }), {
        status: 410, headers: { "Content-Type": "application/json" }
      });
    }

    if (url.pathname === '/api/collect-bantiki') {
      try {
        const results = await collectAndProcess(env, "bantiki");
        return new Response(JSON.stringify({ success: true, task: "bantiki_only", results }), {
          headers: { "Content-Type": "application/json" }
        });
      } catch (e: any) {
        return new Response(JSON.stringify({ success: false, error: e.message }), {
          status: 500, headers: { "Content-Type": "application/json" }
        });
      }
    }

    if (url.pathname === '/api/delete-politics-news') {
      try {
        if (url.searchParams.get('confirm') !== 'DELETE-POLITICS-NEWS') {
          return new Response(JSON.stringify({ success: false, error: "Добавьте confirm=DELETE-POLITICS-NEWS" }), {
            status: 400, headers: { "Content-Type": "application/json" }
          });
        }
        const sourceUrls = url.searchParams.getAll('url').filter(Boolean);
        if (sourceUrls.length === 0 || sourceUrls.length > 10) {
          return new Response(JSON.stringify({ success: false, error: "Передайте от 1 до 10 точных URL через параметр url" }), {
            status: 400, headers: { "Content-Type": "application/json" }
          });
        }
        const statements = sourceUrls.map(sourceUrl =>
          env.DB.prepare("DELETE FROM news WHERE section = 'politics' AND source_url = ?").bind(sourceUrl)
        );
        const results = await env.DB.batch(statements);
        const deleted = results.reduce((sum, result) => sum + Number(result.meta?.changes || 0), 0);
        return new Response(JSON.stringify({
          success: true,
          task: "delete_selected_politics_news",
          requested: sourceUrls.length,
          deleted,
          urls: sourceUrls
        }), { headers: { "Content-Type": "application/json" } });
      } catch (e: any) {
        return new Response(JSON.stringify({ success: false, error: e.message }), {
          status: 500, headers: { "Content-Type": "application/json" }
        });
      }
    }

    if (url.pathname === '/api/delete-bantiki-article') {
      try {
        if (url.searchParams.get('confirm') !== 'DELETE-BANTIKI-ARTICLE') {
          return new Response(JSON.stringify({ success: false, error: "Добавьте confirm=DELETE-BANTIKI-ARTICLE" }), {
            status: 400, headers: { "Content-Type": "application/json" }
          });
        }
        const title = url.searchParams.get('title');
        if (!title) {
          return new Response(JSON.stringify({ success: false, error: "Передайте точный title новости" }), {
            status: 400, headers: { "Content-Type": "application/json" }
          });
        }
        const result = await env.DB.prepare(
          "DELETE FROM news WHERE section = 'bantiki' AND title = ?"
        ).bind(title).run();
        return new Response(JSON.stringify({
          success: true,
          task: "delete_selected_bantiki_article",
          deleted_news: Number(result.meta?.changes || 0),
          exact_title_match: true
        }), { headers: { "Content-Type": "application/json" } });
      } catch (e: any) {
        return new Response(JSON.stringify({ success: false, error: e.message }), {
          status: 500, headers: { "Content-Type": "application/json" }
        });
      }
    }

    if (url.pathname === '/api/remove-sensitive-bantiki-news') {
      try {
        if (url.searchParams.get('confirm') !== 'REMOVE-SENSITIVE-BANTIKI') {
          return new Response(JSON.stringify({ success: false, error: "Добавьте confirm=REMOVE-SENSITIVE-BANTIKI" }), {
            status: 400, headers: { "Content-Type": "application/json" }
          });
        }
        const rows = await env.DB.prepare(
          "SELECT id, title, content, raw_title, raw_content FROM news WHERE section = 'bantiki'"
        ).all();
        const ids = (rows.results || []).filter((row: any) =>
          isBantikiSensitiveTopic(String(row.raw_title || row.title || ""), String(row.raw_content || row.content || ""))
        ).map((row: any) => Number(row.id)).filter((id: number) => Number.isFinite(id));
        if (ids.length) {
          const statements = ids.map((id: number) => env.DB.prepare("DELETE FROM news WHERE id = ? AND section = 'bantiki'").bind(id));
          await env.DB.batch(statements);
        }
        return new Response(JSON.stringify({
          success: true,
          task: "remove_sensitive_bantiki_news",
          deleted_news: ids.length,
          editorial_filter_enabled: true
        }), { headers: { "Content-Type": "application/json" } });
      } catch (e: any) {
        return new Response(JSON.stringify({ success: false, error: e.message }), {
          status: 500, headers: { "Content-Type": "application/json" }
        });
      }
    }

    if (url.pathname === '/api/delete-atlas-obscura-news') {
      try {
        if (url.searchParams.get('confirm') !== 'DELETE-ATLAS-OBSCURA') {
          return new Response(JSON.stringify({ success: false, error: "Добавьте confirm=DELETE-ATLAS-OBSCURA" }), {
            status: 400, headers: { "Content-Type": "application/json" }
          });
        }
        const deleted = await env.DB.prepare(
          "DELETE FROM news WHERE section = 'bantiki' AND (LOWER(source_name) = 'atlas obscura' OR LOWER(source_url) LIKE '%atlasobscura.com%')"
        ).run();
        return new Response(JSON.stringify({
          success: true,
          task: "delete_atlas_obscura_news",
          deleted_news: Number(deleted.meta?.changes || 0),
          other_sources_preserved: true,
          other_sections_preserved: true,
          collection_state_preserved: true,
          cron_preserved: true
        }), { headers: { "Content-Type": "application/json" } });
      } catch (e: any) {
        return new Response(JSON.stringify({ success: false, error: e.message }), {
          status: 500, headers: { "Content-Type": "application/json" }
        });
      }
    }

    if (url.pathname === '/api/delete-bantiki-news') {
      try {
        if (url.searchParams.get('confirm') !== 'DELETE-BANTIKI-NEWS') {
          return new Response(JSON.stringify({ success: false, error: "Добавьте confirm=DELETE-BANTIKI-NEWS" }), {
            status: 400, headers: { "Content-Type": "application/json" }
          });
        }
        const deleted = await env.DB.prepare("DELETE FROM news WHERE section = 'bantiki'").run();
        return new Response(JSON.stringify({
          success: true,
          task: "delete_bantiki_news",
          deleted_news: Number(deleted.meta?.changes || 0),
          other_sections_preserved: true,
          collection_state_preserved: true,
          rss_sources_preserved: true,
          cron_preserved: true
        }), { headers: { "Content-Type": "application/json" } });
      } catch (e: any) {
        return new Response(JSON.stringify({ success: false, error: e.message }), {
          status: 500, headers: { "Content-Type": "application/json" }
        });
      }
    }

    if (url.pathname === '/api/reset-all-news') {
      try {
        if (url.searchParams.get('confirm') !== 'RESET-ALL-NEWS') {
          return new Response(JSON.stringify({ success: false, error: "Для полного сброса добавьте параметр confirm=RESET-ALL-NEWS" }), {
            status: 400, headers: { "Content-Type": "application/json" }
          });
        }
        await ensureSchema(env);
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS politics_queue (id INTEGER PRIMARY KEY AUTOINCREMENT, source_url TEXT NOT NULL UNIQUE, source_name TEXT NOT NULL, raw_title TEXT NOT NULL, raw_content TEXT DEFAULT '', published_at TEXT, status TEXT NOT NULL DEFAULT 'pending', attempts INTEGER NOT NULL DEFAULT 0, last_error TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();
        for (const sql of [
          "ALTER TABLE politics_queue ADD COLUMN priority_score INTEGER DEFAULT NULL",
          "ALTER TABLE politics_queue ADD COLUMN priority_reason TEXT DEFAULT NULL",
          "ALTER TABLE politics_queue ADD COLUMN scored_at TEXT DEFAULT NULL",
          "ALTER TABLE politics_queue ADD COLUMN score_version TEXT DEFAULT NULL"
        ]) { try { await env.DB.prepare(sql).run(); } catch (_) {} }
        const resetAt = new Date().toISOString();
        const deletedNews = await env.DB.prepare("DELETE FROM news").run();
        const deletedPoliticsQueue = await env.DB.prepare("DELETE FROM politics_queue").run();
        await env.DB.prepare("DELETE FROM collection_state").run();
        await env.DB.prepare("INSERT INTO collection_state (key,value,updated_at) VALUES ('politics_reset_at',?,CURRENT_TIMESTAMP)").bind(resetAt).run();
        return new Response(JSON.stringify({
          success: true,
          task: "full_news_reset",
          deleted_news: Number(deletedNews.meta?.changes || 0),
          deleted_politics_queue: Number(deletedPoliticsQueue.meta?.changes || 0),
          collection_state_cleared: true,
          bantiki_feed_index_reset_to: 0,
          politics_feed_index_reset_to: 0,
          reset_at: resetAt,
          site_and_schema_preserved: true,
          rss_sources_preserved: true
        }), { headers: { "Content-Type": "application/json" } });
      } catch (e: any) {
        return new Response(JSON.stringify({ success: false, error: e.message }), {
          status: 500, headers: { "Content-Type": "application/json" }
        });
      }
    }

    if (url.pathname === '/api/reset-politics-queue') {
      try {
        await ensureSchema(env);
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS politics_queue (id INTEGER PRIMARY KEY AUTOINCREMENT, source_url TEXT NOT NULL UNIQUE, source_name TEXT NOT NULL, raw_title TEXT NOT NULL, raw_content TEXT DEFAULT '', published_at TEXT, status TEXT NOT NULL DEFAULT 'pending', attempts INTEGER NOT NULL DEFAULT 0, last_error TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();
        const resetAt = new Date().toISOString();
        const deleted = await env.DB.prepare("DELETE FROM politics_queue").run();
        await env.DB.prepare("INSERT INTO collection_state (key,value,updated_at) VALUES ('politics_reset_at',?,CURRENT_TIMESTAMP) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=CURRENT_TIMESTAMP").bind(resetAt).run();
        return new Response(JSON.stringify({ success: true, task: "politics_queue_reset", deleted: Number(deleted.meta?.changes || 0), reset_at: resetAt, published_news_preserved: true, primary_window_hours: 1, maximum_window_hours: 3 }), { headers: { "Content-Type": "application/json" } });
      } catch (e: any) {
        return new Response(JSON.stringify({ success: false, error: e.message }), { status: 500, headers: { "Content-Type": "application/json" } });
      }
    }

    if (url.pathname === '/api/review-published-politics') {
      try {
        await ensureSchema(env);
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS politics_revision_preview (news_id INTEGER PRIMARY KEY, source_url TEXT NOT NULL, original_title TEXT NOT NULL, original_content TEXT NOT NULL, new_title TEXT NOT NULL, new_content TEXT NOT NULL, source_text TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS politics_revision_job (id INTEGER PRIMARY KEY CHECK(id=1), mode TEXT NOT NULL, status TEXT NOT NULL, cursor INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();
        if (url.searchParams.get("status") === "1") {
          const job = await env.DB.prepare("SELECT mode,status,cursor,updated_at FROM politics_revision_job WHERE id=1").first();
          const staged = await env.DB.prepare("SELECT COUNT(*) AS total FROM politics_revision_preview").first() as any;
          return new Response(JSON.stringify({ success: true, task: "review_published_politics_status", job: job || null, staged_ready: Number(staged?.total || 0) }), { headers: { "Content-Type": "application/json" } });
        }
        const afterId = Math.max(0, Number.parseInt(url.searchParams.get("after_id") || "0", 10) || 0);
        const runAll = url.searchParams.get("all") === "1";
        // Один Worker-вызов обрабатывает максимум три записи; all=1 автоматически
        // запускает следующие небольшие партии в фоне, не превышая лимит одного вызова.
        const limit = runAll ? 3 : Math.min(3, Math.max(1, Number.parseInt(url.searchParams.get("limit") || "3", 10) || 3));
        const apply = url.searchParams.get("apply") === "1";
        if (runAll && afterId === 0 && !apply) {
          await env.DB.prepare("INSERT INTO politics_revision_job (id,mode,status,cursor,updated_at) VALUES (1,'preview','running',0,CURRENT_TIMESTAMP) ON CONFLICT(id) DO UPDATE SET mode='preview',status='running',cursor=0,updated_at=CURRENT_TIMESTAMP").run();
        }
        if (runAll && afterId === 0 && apply) {
          const job = await env.DB.prepare("SELECT mode,status FROM politics_revision_job WHERE id=1").first() as any;
          if (!job || job.mode !== "preview" || job.status !== "completed") {
            return new Response(JSON.stringify({ success: false, error: "Сначала дождитесь завершения полного предварительного просмотра. Статус: /api/review-published-politics?status=1" }), { status: 409, headers: { "Content-Type": "application/json" } });
          }
          await env.DB.prepare("UPDATE politics_revision_job SET mode='apply',status='running',cursor=0,updated_at=CURRENT_TIMESTAMP WHERE id=1").run();
        }
        if (apply && url.searchParams.get("confirm") !== "REVIEW-PUBLISHED-POLITICS") {
          return new Response(JSON.stringify({
            success: false,
            error: "Для записи исправлений добавьте confirm=REVIEW-PUBLISHED-POLITICS. Сначала выполните предварительный просмотр без apply=1."
          }), { status: 400, headers: { "Content-Type": "application/json" } });
        }
        if (!apply && !env.DEEPSEEK_API_KEY) throw new Error("Не задан DEEPSEEK_API_KEY");
        const rowsResult = await env.DB.prepare(
          "SELECT id,title,content,raw_title,source_url,source_name,category,published_at FROM news WHERE section='politics' AND processed=1 AND COALESCE(editorial_status,'published')='published' AND COALESCE(duplicate_of,0)=0 AND id>? ORDER BY id ASC LIMIT ?"
        ).bind(afterId, limit).all();
        const rows: any[] = rowsResult.results || [];
        const results: any[] = [];
        let updated = 0;
        let approved = 0;
        let needsReview = 0;
        let lastProcessedId = afterId;

        for (const row of rows) {
          lastProcessedId = Number(row.id);
          const oldTitle = String(row.title || "");
          const oldContent = String(row.content || "");
          try {
            if (apply) {
              const staged = await env.DB.prepare(
                "SELECT source_url,original_title,original_content,new_title,new_content,source_text,created_at FROM politics_revision_preview WHERE news_id=?"
              ).bind(row.id).first() as any;
              const stagedAt = staged?.created_at ? new Date(String(staged.created_at).replace(" ", "T") + "Z").getTime() : 0;
              const freshEnough = stagedAt > 0 && Date.now() - stagedAt <= 24 * 60 * 60 * 1000;
              if (!staged || String(staged.source_url) !== String(row.source_url) || String(staged.original_title) !== oldTitle || String(staged.original_content) !== oldContent || !freshEnough) {
                needsReview++;
                results.push({ id: row.id, source: row.source_name, old_title: oldTitle, status: "preview_missing_or_stale", error: "Нет актуального предварительно проверенного варианта для этой версии публикации. Сначала выполните preview." });
                continue;
              }
              const updateResult = await env.DB.prepare(
                "UPDATE news SET title=?,content=?,raw_content=?,last_reviewed_at=CURRENT_TIMESTAMP WHERE id=? AND section='politics' AND processed=1 AND title=? AND content=?"
              ).bind(staged.new_title, staged.new_content, staged.source_text, row.id, oldTitle, oldContent).run();
              if (!Number(updateResult.meta?.changes || 0)) {
                needsReview++;
                results.push({ id: row.id, source: row.source_name, old_title: oldTitle, status: "concurrent_change", error: "Публикация изменилась после предварительной проверки; автоматическое обновление отменено." });
                continue;
              }
              await env.DB.prepare("DELETE FROM politics_revision_preview WHERE news_id=?").bind(row.id).run();
              updated++;
              results.push({ id: row.id, source: row.source_name, status: "updated", old_title: oldTitle, new_title: staged.new_title, old_content: oldContent, new_content: staged.new_content });
              continue;
            }

            const sourceTitle = String(row.raw_title || row.title || "");
            const sourceText = await fetchFullArticleText(String(row.source_url || ""));
            if (!isSubstantiveSourceText(sourceTitle, sourceText)) {
              needsReview++;
              await env.DB.prepare("DELETE FROM politics_revision_preview WHERE news_id=?").bind(row.id).run();
              results.push({ id: row.id, source: row.source_name, old_title: oldTitle, status: "source_unavailable", error: "Не удалось получить полный содержательный текст оригинальной статьи; публикация оставлена без изменений." });
              continue;
            }
            const ai = await rewriteWithAI(sourceTitle, sourceText, env.DEEPSEEK_API_KEY, "news");
            if (!ai.success) {
              needsReview++;
              await env.DB.prepare("DELETE FROM politics_revision_preview WHERE news_id=?").bind(row.id).run();
              results.push({ id: row.id, source: row.source_name, old_title: oldTitle, status: "verification_error", error: ai.error || "Ошибка редакторской обработки; публикация оставлена без изменений." });
              continue;
            }
            if (!ai.publish || ai.section !== "politics") {
              needsReview++;
              await env.DB.prepare("DELETE FROM politics_revision_preview WHERE news_id=?").bind(row.id).run();
              results.push({ id: row.id, source: row.source_name, old_title: oldTitle, status: "not_approved", error: "После проверки материал не получил разрешение на публикацию в разделе «Политика»; прежняя версия сохранена." });
              continue;
            }
            approved++;
            await env.DB.prepare(
              "INSERT INTO politics_revision_preview (news_id,source_url,original_title,original_content,new_title,new_content,source_text,created_at) VALUES (?,?,?,?,?,?,?,CURRENT_TIMESTAMP) ON CONFLICT(news_id) DO UPDATE SET source_url=excluded.source_url,original_title=excluded.original_title,original_content=excluded.original_content,new_title=excluded.new_title,new_content=excluded.new_content,source_text=excluded.source_text,created_at=CURRENT_TIMESTAMP"
            ).bind(row.id, row.source_url, oldTitle, oldContent, ai.title, ai.text, sourceText).run();
            results.push({ id: row.id, source: row.source_name, status: "ready_to_update", old_title: oldTitle, new_title: ai.title, old_content: oldContent, new_content: ai.text });
          } catch (e: any) {
            needsReview++;
            results.push({ id: row.id, source: row.source_name, old_title: oldTitle, status: "error", error: String(e?.message || e).slice(0, 700) + " Публикация оставлена без изменений." });
          }
        }

        const finished = rows.length < limit;
        if (runAll) {
          await env.DB.prepare("UPDATE politics_revision_job SET cursor=?,status=?,updated_at=CURRENT_TIMESTAMP WHERE id=1").bind(lastProcessedId, finished ? "completed" : "running").run();
        }
        let nextBatchScheduled = false;
        if (runAll && !finished) {
          const nextUrl = new URL(request.url);
          nextUrl.searchParams.set("after_id", String(lastProcessedId));
          ctx.waitUntil(fetch(nextUrl.toString()).catch(() => undefined));
          nextBatchScheduled = true;
        }
        return new Response(JSON.stringify({
          success: true,
          task: "review_published_politics",
          mode: apply ? "applied_staged_preview" : (runAll ? "preview_all_background" : "preview_and_stage"),
          batch_limit: limit,
          after_id: afterId,
          next_after_id: rows.length ? lastProcessedId : null,
          finished,
          next_batch_scheduled: nextBatchScheduled,
          selected: rows.length,
          approved,
          updated,
          needs_manual_review: needsReview,
          results
        }), { headers: { "Content-Type": "application/json" } });
      } catch (e: any) {
        return new Response(JSON.stringify({ success: false, error: e.message }), { status: 500, headers: { "Content-Type": "application/json" } });
      }
    }

    const politicsStageRoutes: Record<string, () => Promise<any>> = {
      "/api/collect": () => collectAllPoliticsSources(env),
      "/api/score-politics": () => scorePoliticsBatch(env),
      "/api/publish-politics": () => publishPoliticsBatch(env)
    };
    if (politicsStageRoutes[url.pathname]) {
      try {
        const result = await politicsStageRoutes[url.pathname]();
        return new Response(JSON.stringify({ success: true, result }), { headers: { "Content-Type": "application/json" } });
      } catch (e: any) {
        return new Response(JSON.stringify({ success: false, error: e.message }), { status: 500, headers: { "Content-Type": "application/json" } });
      }
    }

    try {
      return await env.ASSETS.fetch(request);
    } catch (e) {
      return new Response("Not found", { status: 404 });
    }
  },

  async scheduled(event: ScheduledEvent, env: Env, ctx: ExecutionContext): Promise<void> {
    // Единственный автоматический цикл проекта: «Бантики» каждые 15 минут.
    ctx.waitUntil((async () => {
      try {
        if (event.cron !== "*/15 * * * *") {
          console.log("Unknown cron trigger skipped:", event.cron);
          return;
        }
        const result = await collectAndProcess(env, "bantiki");
        console.log("Scheduled bantiki collection completed", JSON.stringify(result));
      } catch (error) {
        console.error("Scheduled bantiki collection failed:", error);
      }
    })());
  }
};


let schemaReady = false;
async function ensureSchema(env: Env) {
  if (schemaReady) return;
  const migrations = [
    "ALTER TABLE news ADD COLUMN duplicate_of INTEGER DEFAULT NULL",
    "ALTER TABLE news ADD COLUMN raw_title TEXT",
    "ALTER TABLE news ADD COLUMN raw_content TEXT",
    "ALTER TABLE news ADD COLUMN editorial_status TEXT DEFAULT 'pending'",
    "ALTER TABLE news ADD COLUMN last_reviewed_at DATETIME DEFAULT NULL",
    "ALTER TABLE news ADD COLUMN interest_score INTEGER DEFAULT NULL",
    "ALTER TABLE news ADD COLUMN interest_breakdown TEXT DEFAULT NULL",
    "ALTER TABLE news ADD COLUMN score_version TEXT DEFAULT NULL"
  ];
  for (const sql of migrations) { try { await env.DB.prepare(sql).run(); } catch (_) {} }
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS collection_state (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at DATETIME DEFAULT CURRENT_TIMESTAMP)").run();
  schemaReady = true;
}

// Независимая пост-проверка политического пересказа по ТЕЛУ статьи.
// Каждое предложение и заголовок должны иметь дословную опору в исходном тексте.
// Если проверка не может подтвердить материал, публикация блокируется.
async function verifyPoliticalCopy(title: string, content: string, sourceText: string, apiKey: string): Promise<{ publish: boolean; title: string; content: string }> {
  const prompt = [
    "Ты — независимый фактчекер. Проверь готовый политический пересказ перед публикацией.",
    "ЕДИНСТВЕННЫЙ ДОПУСТИМЫЙ ИСТОЧНИК ФАКТОВ — ТЕЛО оригинальной статьи, переданное ниже.",
    "Заголовок источника и заголовок пересказа НЕ являются доказательствами. Не используй их как источник фактов.",
    "Проверь заголовок пересказа и КАЖДОЕ предложение текста. Имена, должности, даты, цифры, причины, условия, последствия, оценки и позиции должны прямо подтверждаться телом статьи.",
    "Удали неподтверждённые детали, выводы, догадки, обобщения и повторы. Не заменяй их фразами о том, что сведений нет. Запрещены формулировки «других подробностей не приводится», «в сообщении не уточняется», «неизвестно» и любые аналогичные редакторские комментарии.",
    "Не добавляй новые факты при исправлении. Сохраняй только то, что прямо подтверждается телом статьи. Если после удаления неподтверждённых утверждений самостоятельная новость не получается, верни publish=false.",
    "Для заголовка укажи title_evidence — дословную короткую цитату из тела статьи, подтверждающую его смысл.",
    "Для КАЖДОГО предложения content верни отдельный элемент claims в исходном порядке: sentence — точное предложение из итогового content; evidence — дословная цитата из тела статьи, подтверждающая фактическое содержание именно этого предложения; supported — true только если всё предложение подтверждается цитатой. Не объединяй несколько предложений в одну проверку. Не используй заголовок источника как evidence.",
    "Если хотя бы одно утверждение нельзя подтвердить, сначала удали или перепиши его, затем повторно проверь итоговый текст. Если подтверждение невозможно — publish=false.",
    "Верни только JSON: {\"publish\":true,\"title\":\"...\",\"content\":\"...\",\"title_evidence\":\"дословная цитата\",\"claims\":[{\"sentence\":\"полное предложение\",\"evidence\":\"дословная цитата из тела\",\"supported\":true}]}",
    "ТЕЛО ОРИГИНАЛЬНОЙ СТАТЬИ:\n" + sourceText,
    "ЗАГОЛОВОК ПЕРЕСКАЗА (не источник фактов):\n" + title,
    "ТЕКСТ ПЕРЕСКАЗА:\n" + content
  ].join("\n\n");

  const response = await fetch("https://api.deepseek.com/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": "Bearer " + apiKey },
    body: JSON.stringify({
      model: "deepseek-flash",
      thinking: { type: "disabled" },
      messages: [{ role: "user", content: prompt }],
      temperature: 0,
      max_tokens: 1100
    })
  });
  if (!response.ok) throw new Error("Political fact-check HTTP " + response.status + ": " + (await response.text()).slice(0, 500));
  const data: any = await response.json();
  let output = String(data.choices?.[0]?.message?.content || "").trim();
  output = output.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
  const first = output.indexOf("{"), last = output.lastIndexOf("}");
  if (first < 0 || last <= first) throw new Error("Political fact-check вернул некорректный JSON");
  const checked = JSON.parse(output.slice(first, last + 1));
  if (checked.publish !== true) return { publish: false, title, content };
  const finalTitle = String(checked.title || "").trim();
  const finalContent = String(checked.content || "").trim();
  const titleEvidence = String(checked.title_evidence || "").trim();
  const claims = Array.isArray(checked.claims) ? checked.claims : [];
  if (!finalTitle || !finalContent || !titleEvidence || !claims.length) {
    throw new Error("Political fact-check не вернул полный набор подтверждений");
  }
  const normalize = (value: string) => String(value || "").toLowerCase().replace(/ё/g, "е").replace(/\s+/g, " ").trim();
  const source = normalize(sourceText);
  if (!source.includes(normalize(titleEvidence))) throw new Error("Political fact-check: цитата для заголовка отсутствует в теле статьи");
  const sentences = finalContent.split(/(?<=[.!?])\s+(?=[А-ЯЁA-Z«"0-9])/u).map((x: string) => x.trim()).filter(Boolean);
  if (claims.length !== sentences.length) throw new Error("Political fact-check: число проверок не совпадает с числом предложений");
  for (let i = 0; i < sentences.length; i++) {
    const claim = claims[i];
    const sentence = String(claim?.sentence || "").trim();
    const evidence = String(claim?.evidence || "").trim();
    if (claim?.supported !== true || normalize(sentence) !== normalize(sentences[i]) || !evidence || !source.includes(normalize(evidence))) {
      // Диагностика без дополнительных AI-запросов: сохраняем проблемное предложение,
      // цитату, которую предложил фактчекер, и ближайший фрагмент исходной статьи.
      const normalizedSentence = normalize(sentence || sentences[i]);
      const sourceLower = sourceText.toLowerCase().replace(/ё/g, "е");
      const anchors = (normalizedSentence.match(/[\p{L}\p{N}]{5,}/gu) || []).sort((a, b) => b.length - a.length);
      let excerptAt = -1;
      for (const anchor of anchors) {
        excerptAt = sourceLower.indexOf(anchor.replace(/ё/g, "е"));
        if (excerptAt >= 0) break;
      }
      const sourceExcerpt = excerptAt >= 0
        ? sourceText.slice(Math.max(0, excerptAt - 100), Math.min(sourceText.length, excerptAt + 180)).replace(/\s+/g, " ").trim()
        : sourceText.slice(0, 220).replace(/\s+/g, " ").trim();
      const diagnostic = {
        sentence: String(sentences[i] || "").slice(0, 220),
        factchecker_sentence: sentence.slice(0, 180),
        evidence: evidence.slice(0, 180),
        supported: claim?.supported === true,
        sentence_match: normalize(sentence) === normalize(sentences[i]),
        evidence_found_in_source: !!evidence && source.includes(normalize(evidence)),
        source_excerpt: sourceExcerpt.slice(0, 220)
      };
      throw new Error("Political fact-check: предложение " + (i + 1) + " не прошло проверку. Диагностика: " + JSON.stringify(diagnostic));
    }
  }
  if (/других подробност|иных подробност|не уточня(?:ется|ют)|неизвестно|подробност.{0,30}не привод/i.test(finalTitle + " " + finalContent)) {
    throw new Error("Political fact-check: обнаружен запрещённый комментарий об отсутствии сведений");
  }
  const words = (finalContent.match(/[\p{L}\p{N}]+/gu) || []).length;
  if (words > 100) throw new Error("Political fact-check: итоговый текст превышает 100 слов");
  return { publish: true, title: finalTitle, content: finalContent };
}

async function rewriteWithAI(title: string, sourceText: string, apiKey: string, mode: "news" | "afisha" = "news"): Promise<{ success: boolean, title: string, text: string, category: string, section: string, publish: boolean, editorial_reason?: string, interest_score: number, interest_breakdown: Record<string, number>, error?: string }> {
  const prompt = mode === "afisha" ? `Ты — редактор городской афиши Москвы и Московской области.\nРаботай ИСКЛЮЧИТЕЛЬНО с текстом источника ниже. Не используй внешние знания, догадки и типичные сведения. Не придумывай даты, время, адреса, цены, имена, программу или организаторов.\nВ ленту допускаются ТОЛЬКО мероприятия, которые прямо проходят в Москве или Московской области. Для конкретного мероприятия место проведения должно быть явно указано в исходнике как Москва либо конкретный населённый пункт Московской области. Одного упоминания Москвы в статье недостаточно. Если город проведения неясен, мероприятие находится в другом регионе или географию нельзя подтвердить по тексту — верни publish=false.\nИз исходного материала подготовь ОДИН самостоятельный новостной сюжет об одном конкретном мероприятии. Если источник описывает подборку, выбери одно конкретное событие, о котором в тексте больше всего фактов; не объединяй разные события в одну новость.\nОформи каждое событие как заметку для раздела «Бантики»: отдельный выразительный заголовок и один цельный абзац примерно на 40–80 слов (не более 80 слов). Карточка должна быть сопоставима по объёму и содержательности с обычной карточкой «Бантиков», а не состоять из одной короткой обрезанной фразы. Передай, что это за место или событие, где оно проходит и чем примечательно — только если эти сведения есть в исходнике. Не добавляй рекламных оценок, общих фраз и выдуманных подробностей. Не обрывай предложения механически. Даты, время, место и цену укажи только при наличии в источнике.\nЕсли невозможно составить содержательную новость об одном конкретном мероприятии в Москве или Московской области, верни publish=false.\nВерни ТОЛЬКО JSON: {"title":"заголовок","content":"текст новости","category":"Культура","section":"afisha","publish":true или false}.\nЗаголовок источника:\n${title}\nПолный текст источника:\n${sourceText}` : `Ты — строгий редактор новостного издания.
РАБОТАЙ ТОЛЬКО С ТЕКСТОМ ИСХОДНОЙ НОВОСТИ НИЖЕ. Заголовок источника дан только для ориентации и НЕ является доказательством фактов. Тело статьи является единственным источником фактов; каждое утверждение пересказа должно подтверждаться именно им.
Запрещено использовать внешние знания, память, догадки, типичные детали, фоновые сведения и выводы, которых прямо нет в исходном тексте.
Не добавляй имена, должности, даты, цифры, причины, последствия, оценки, прогнозы или реакции, отсутствующие в исходнике.
Переведи иностранный текст на естественный русский, сохраняя точный смысл и степень достоверности. Все заявления и обвинения обязательно оставляй с атрибуцией.
Подготовь ясный, содержательный новостной пересказ. Не сокращай материал до пары общих предложений: сохрани конкретные факты, обстоятельства, цифры, имена и позиции сторон, если они есть в источнике. Объём зависит от полноты исходника; не добавляй факты ради длины.
КРИТЕРИЙ ПУБЛИКАЦИИ ПОЛИТИЧЕСКИХ НОВОСТЕЙ: если исходный текст сообщает хотя бы об одном конкретном политическом событии, официальном заявлении, решении, инициативе, встрече, переговорах, голосовании, назначении, отставке, действиях государственного органа или позиции политического участника — это достаточное основание для publish=true. Не требуй исключительной важности, масштабных последствий, нескольких источников, реакции оппонентов или большого количества подробностей. Обычные, но конкретные политические новости тоже публикуются. Не отклоняй материал только потому, что событие касается одной страны, заявление выглядит рутинным или исходник короткий. Коротко и точно перескажи имеющиеся факты. publish=false ставь только если в теле нет конкретного проверяемого события или заявления, текст представляет собой рекламу, анонс без факта, мнение без новостного события, бессодержательную заметку либо факты невозможно понять даже после краткого пересказа. Не путай отсутствие дополнительных подробностей с отсутствием самого события.
Выбери category строго из списка: Политика, Экономика, Общество, Международное, Культура, Наука, Технологии, Космос, Удивительное, Спорт, Происшествия, Авто, Туризм, Здоровье.
СНАЧАЛА определи редакционную пригодность и раздел. Это два разных решения.
section="politics" — если главная тема: политика, государственное управление, действия российских государственных органов, официальные заявления российских политиков/чиновников, внутренняя политика России, а также политические события других стран, если в новости прямо упоминается Россия или российская сторона.\nsection="international" — если главная тема: политика, государственное управление, дипломатия, выборы, санкции или международные отношения других стран, но в заголовке и теле новости нет упоминаний России, российских властей или российских представителей. Такие материалы публикуй в «Международном», а не в «Политике».
section="bantiki" — ТОЛЬКО если это достоверная необычная, удивительная, забавная или познавательная история, вызывающая эффект «Ничего себе!». Подходят: научные открытия и достоверные археологические загадки; необычные явления природы и истории животных; культура и история с неожиданным сюжетом; технологии и изобретения; необычные человеческие истории; забавные случаи, ошибки и совпадения; необычные инициативы жителей, самоорганизация и социальные проекты; нестандартные городские инициативы, если сама история действительно необычна.
Также в «Бантиках» есть отдельная категория «Музыка». В неё можно публиковать качественные мировые новости о европейских и американских исполнителях любого возраста и поколения: подтверждённые анонсы и выходы альбомов и синглов, крупные мировые туры и необычные концертные проекты, музыкальные коллаборации, фестивали, значимые награды, рекорды и другие действительно интересные события карьеры. Это должны быть новости о творчестве и музыкальной индустрии, а не жёлтая пресса. Не публикуй слухи, сплетни, неподтверждённые сообщения, подробности личной жизни, отношений, семейных конфликтов, внешности, обычные скандалы и кликбейт. Возраст артиста не является критерием отбора. Для подходящих материалов выбирай category="Музыка" и section="bantiki".
Материалы, которые не относятся к политике, международной политике или «Бантикам», не публикуй: верни section="review" и publish=false. Не отправляй обычную экономическую, бытовую, спортивную или криминальную хронику в политические разделы только из-за упоминания чиновника или страны.
section="review" и publish=false — если исходника недостаточно, факты нельзя надёжно изложить или материал вообще не является пригодной новостью. Не отправляй такую запись в публичные разделы.
СТРОГИЙ ЗАПРЕТ ДЛЯ «БАНТИКОВ»: не публикуй материалы о болезнях, заболеваниях, медицинских диагнозах, симптомах, лечении, лекарствах, пациентах, больницах, бесплодии, фертильности, онкологии, раке, опухолях, эпидемиях, инфекциях, психических расстройствах, а также о смерти, гибели, убийствах, жертвах, ранениях, травмах и любых трагических или печальных событиях. Запрет действует даже тогда, когда материал оформлен как научное открытие, исследование или позитивный прогресс медицины. Не пытайся смягчить такую тему пересказом: верни publish=false, section="review", interest_score=0. Если в материале одновременно есть интересное открытие и запрещённая медицинская/трагическая тема, отклоняй материал целиком.\nОБЯЗАТЕЛЬНО НЕ ПУБЛИКОВАТЬ в «Бантиках»: обычную новостную хронику; сообщения о ранениях, гибели, атаках БПЛА, обстрелах и военных инцидентах; бытовые происшествия; обычную криминальную хронику; трагедии; рутинные финансовые, биржевые и корпоративные новости; обычные заявления, отчёты и административную рутину; обычные спортивные результаты; погоду и болезни; сплетни и обычные скандалы знаменитостей.
Строго запрещены мистика, паранормальные явления, НЛО без подтверждений, псевдонаука и конспирология. Допустимы только подтверждённые научные загадки и археологические тайны.
Необычная инициатива мэра или чиновника может быть «Бантиками» только тогда, когда в центре материала — необычная общественная история, а не политическое заявление или административная рутина.
Если не уверен, подходит ли материал для «Бантиков», выбирай section="review" и publish=false.
Никаких фраз от имени редакции, анонсов следующих выпусков, экспертных комментариев или заключений.
Для политических новостей строго запрещено добавлять редакционные выводы о недостатке информации. Не пиши фразы вроде «других подробностей в исходном тексте не приводится», «в сообщении не уточняется», «неизвестно» и не перечисляй отсутствующие в источнике сведения (имена, даты, контекст, реакции и т. п.). Если какого-либо факта нет в теле исходной новости, просто не упоминай его. Не делай самостоятельных выводов, предположений или обобщений сверх прямо изложенных фактов. Каждый факт пересказа должен подтверждаться текстом источника. ОБЯЗАТЕЛЬНЫЙ СТИЛЬ ДЛЯ «ПОЛИТИКИ»: пиши полноценный, содержательный информационный пересказ одним связным абзацем. ЦЕЛЕВОЙ ОБЪЁМ — 70–90 слов в поле content. Если исходный материал содержит достаточно фактов, обязательно используй этот объём: раскрывай, что произошло, кто участвовал, какие решения, цифры, условия, последствия или позиции сторон указаны в источнике. Не ограничивайся двумя-тремя короткими предложениями и не своди новость к общей формулировке. Не выбрасывай существенные подробности ради краткости. Если исходник короткий или фактов объективно недостаточно для 70 слов, пиши столько, сколько необходимо для точной передачи сути, не выдумывая и не повторяясь. При необходимости указывай источник информации в естественной форме («сообщает РИА Новости», «заявили в министерстве» и т. п.), не приписывай источнику сведения, которых он не сообщал. Заголовок в лимит не входит. ЖЁСТКИЙ МАКСИМУМ — 100 слов в поле content.
ОБЯЗАТЕЛЬНОЕ ОГРАНИЧЕНИЕ ДЛЯ «БАНТИКОВ»: если section="bantiki", поле content должно содержать НЕ БОЛЕЕ 80 слов. Заголовок не входит в лимит. Самостоятельно выбери самые важные факты и напиши короткий цельный пересказ; не обрывай текст механически. Сохраняй факты, имена, цифры, смысл и атрибуцию. Второстепенные подробности опускай. Это ограничение длины, а не причина отклонять новость.
Если section="bantiki", дополнительно оцени ИНТЕРЕСНОСТЬ материала по шкале 0–100: необычность и оригинальность — 0–25; интерес широкой аудитории — 0–20; значимость открытия/события — 0–20; эффект удивления и любопытства — 0–15; новизна информации — 0–10; качество и полнота исходного материала — 0–10. Сумма interest_score должна точно равняться сумме шести чисел в interest_breakdown. Оценивай фактическое содержание, а не громкость заголовка и не известность источника. Если материал не заслуживает раздела "bantiki", укажи другой section и interest_score=0.
Для разделов кроме "bantiki" укажи interest_score=0 и все значения interest_breakdown=0.
Если publish=false, обязательно укажи короткую конкретную причину в editorial_reason. Если publish=true, editorial_reason оставь пустой строкой.
Верни ТОЛЬКО корректный JSON без Markdown и пояснений:
{"title":"русский заголовок","content":"новостной текст","category":"одна категория из списка","section":"politics, international, bantiki или review","publish":true или false,"editorial_reason":"причина отказа или пустая строка","interest_score":0,"interest_breakdown":{"originality":0,"audience_interest":0,"significance":0,"surprise":0,"novelty":0,"source_quality":0}}
Заголовок источника:
${title}
Полный текст источника:
${sourceText}`;

  try {
    const response = await fetch('https://api.deepseek.com/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: 'deepseek-flash',
        thinking: { type: 'disabled' },
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.1,
        max_tokens: 750
      })
    });
    if (!response.ok) {
      const errorText = await response.text();
      return { success: false, title, text: "", category: "", section: "", publish: false, interest_score: 0, interest_breakdown: {}, error: `HTTP ${response.status}: ${errorText}` };
    }
    const data: any = await response.json();
    let output = String(data.choices?.[0]?.message?.content || "").trim();
    output = output.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
    let parsed = JSON.parse(output);
    const countWords = (value: string) => (value.match(/[\p{L}\p{N}]+/gu) || []).length;
    if (parsed.section === "bantiki" && countWords(String(parsed.content || "")) > 80) {
      for (let attempt = 0; attempt < 2 && countWords(String(parsed.content || "")) > 80; attempt++) {
        const retryResponse = await fetch('https://api.deepseek.com/chat/completions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
          body: JSON.stringify({
            model: 'deepseek-flash',
            thinking: { type: 'disabled' },
            messages: [{ role: 'user', content: prompt + "\n\nПОВТОРНАЯ РЕДАКТОРСКАЯ ПРАВКА: предыдущий вариант превышает лимит 80 слов. Перепиши поле content заново, сократи до 80 слов или меньше, сохранив главные факты и смысл. Не отказывайся от новости и не меняй оценку интересности без причины. Верни полный JSON в том же формате." }],
            temperature: 0.1,
            max_tokens: 750
          })
        });
        if (!retryResponse.ok) throw new Error(`Не удалось повторно сократить новость: HTTP ${retryResponse.status}`);
        const retryData: any = await retryResponse.json();
        let retryOutput = String(retryData.choices?.[0]?.message?.content || "").trim();
        retryOutput = retryOutput.replace(/^\`\`\`(?:json)?\s*/i, "").replace(/\s*\`\`\`$/, "");
        parsed = JSON.parse(retryOutput);
      }
    }
    if (parsed.section === "bantiki" && countWords(String(parsed.content || "")) > 80) {
      throw new Error("AI не смог сократить пересказ до 80 слов после двух повторных попыток");
    }
    if (parsed.section === "politics" && (countWords(String(parsed.content || "")) > 100 || (sourceText.length >= 1400 && countWords(String(parsed.content || "")) < 65))) {
      for (let attempt = 0; attempt < 2 && (countWords(String(parsed.content || "")) > 100 || (sourceText.length >= 1400 && countWords(String(parsed.content || "")) < 65)); attempt++) {
        const retryResponse = await fetch('https://api.deepseek.com/chat/completions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
          body: JSON.stringify({
            model: 'deepseek-flash',
            thinking: { type: 'disabled' },
            messages: [{ role: 'user', content: prompt + (countWords(String(parsed.content || "")) > 100 ? "\\n\\nПОВТОРНАЯ РЕДАКТОРСКАЯ ПРАВКА: пересказ превышает жёсткий максимум 100 слов. Перепиши его в диапазоне 70–90 слов, если фактов источника достаточно; сохрани важные обстоятельства, подробности, цифры, имена и атрибуцию. Не добавляй неподтверждённые сведения. Если фактов недостаточно, используй меньший объём. Заголовок не входит в лимит. Верни полный JSON." : "\\n\\nПОВТОРНАЯ РЕДАКТОРСКАЯ ПРАВКА: исходный материал достаточно подробный, но твой пересказ слишком короткий (" + countWords(String(parsed.content || "")) + " слов). Перепиши поле content более полно — целевой объём 70–90 слов. Верни основные обстоятельства, имена, цифры, детали решения и позиции сторон, которые прямо содержатся в исходнике. Не добавляй ничего от себя, не используй воду и повторы. Заголовок не входит в лимит. Верни полный JSON.") }],
            temperature: 0.1,
            max_tokens: 750
          })
        });
        if (!retryResponse.ok) throw new Error(`Не удалось повторно сократить политическую новость: HTTP ${retryResponse.status}`);
        const retryData: any = await retryResponse.json();
        let retryOutput = String(retryData.choices?.[0]?.message?.content || "").trim();
        retryOutput = retryOutput.replace(/^\\`\\`\\`(?:json)?\\s*/i, "").replace(/\\s*\\`\\`\\`$/, "");
        parsed = JSON.parse(retryOutput);
      }
    }
    if (parsed.section === "politics" && countWords(String(parsed.content || "")) > 100) {
      throw new Error("AI не смог сократить политический пересказ до 100 слов после двух повторных попыток");
    }
    const categories = ["Политика","Экономика","Общество","Международное","Культура","Наука","Технологии","Космос","Удивительное","Спорт","Происшествия","Авто","Туризм","Здоровье"];
    if (!categories.includes(String(parsed.category))) throw new Error("AI вернул категорию вне разрешённого списка");
    if (parsed.section !== "politics" && parsed.section !== "international" && parsed.section !== "bantiki" && parsed.section !== "afisha" && parsed.section !== "review") throw new Error("AI вернул неизвестный раздел");
    if (typeof parsed.publish !== "boolean") throw new Error("AI не указал publish true/false");
    const category = String(parsed.category);
    const section = parsed.section;
    const resultTitle = String(parsed.title || "").trim();
    const resultText = String(parsed.content || "").trim();
    if (!resultTitle || !resultText) throw new Error("AI вернул пустой заголовок или текст");
    const interestScore = Number(parsed.interest_score ?? 0);
    const breakdown = parsed.interest_breakdown && typeof parsed.interest_breakdown === "object" ? parsed.interest_breakdown : { originality: 0, audience_interest: 0, significance: 0, surprise: 0, novelty: 0, source_quality: 0 };
    const scoreParts = ["originality","audience_interest","significance","surprise","novelty","source_quality"];
    const normalizedBreakdown: Record<string, number> = {};
    for (const key of scoreParts) {
      const value = Number((breakdown as any)[key]);
      if (!Number.isFinite(value) || value < 0 || !Number.isInteger(value)) throw new Error("AI вернул некорректную разбивку рейтинга");
      normalizedBreakdown[key] = value;
    }
    const breakdownTotal = Object.values(normalizedBreakdown).reduce((sum, value) => sum + value, 0);
    if (!Number.isInteger(interestScore) || interestScore < 0 || interestScore > 100 || breakdownTotal !== interestScore) throw new Error("AI вернул некорректную оценку интересности");
    if (section === "bantiki" && (normalizedBreakdown.originality > 25 || normalizedBreakdown.audience_interest > 20 || normalizedBreakdown.significance > 20 || normalizedBreakdown.surprise > 15 || normalizedBreakdown.novelty > 10 || normalizedBreakdown.source_quality > 10)) throw new Error("Оценка превышает максимум одного из критериев");
    let finalTitle = resultTitle;
    let finalText = resultText;
    let finalPublish = parsed.publish === true;
    if (section === "politics" && finalPublish) {
      const checked = await verifyPoliticalCopy(finalTitle, finalText, sourceText, apiKey);
      finalPublish = checked.publish;
      if (finalPublish) {
        finalTitle = checked.title;
        finalText = checked.content;
      }
    }
    return { success: true, title: finalTitle, text: finalText, category, section, publish: finalPublish, editorial_reason: String(parsed.editorial_reason || "").slice(0, 400), interest_score: interestScore, interest_breakdown: normalizedBreakdown };
  } catch (e: any) {
    return { success: false, title, text: "", category: "", section: "", publish: false, error: e.message };
  }
}
// Диагностический сбор афиши: только чтение источников, без AI и без записи в D1.
async function previewAfishaEventBlocks(articleUrl: string) {
  const response = await fetch(articleUrl, {
    headers: {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36",
      "Accept": "text/html,application/xhtml+xml"
    },
    redirect: "follow"
  });
  if (!response.ok) throw new Error("Article HTTP " + response.status);
  const events: Array<{ title: string; text: string }> = [];
  let current: { title: string; text: string } | null = null;
  let inHeading = false;
  let currentParagraphText = "";
  const clean = (value: string) => value.replace(/[\s\u00a0]+/g, " ").trim();
  const isUsefulDescription = (value: string) => {
    const text = clean(value);
    if (text.length < 65 || text.length > 1800) return false;
    if (/^(https?:\/\/|www\.|@|Читайте также|Фото:|Источник:)/i.test(text)) return false;
    if (/^(ул\.|улица|пр-т|проспект|шоссе|д\.|дом |москва,|московская область)/i.test(text)) return false;
    if (/^(билеты|вход|цена|стоимость)\b/i.test(text)) return false;
    return /[.!?…]/.test(text);
  };
  const finish = () => {
    if (!current) return;
    const title = clean(current.title);
    const text = clean(current.text);
    if (title.length >= 4 && title.length <= 100 && !/^(Читайте также|Читайте еще|Похожие материалы)$/i.test(title) && isUsefulDescription(text)) {
      events.push({ title, text });
    }
  };
  await new HTMLRewriter()
    .on("h2,h3,h4", {
      element(element: any) {
        finish();
        current = { title: "", text: "" };
        inHeading = true;
        element.onEndTag(() => { inHeading = false; });
      },
      text(chunk: any) {
        if (current && inHeading) current.title += chunk.text;
      }
    })
    .on("p", {
      element(element: any) {
        currentParagraphText = "";
        element.onEndTag(() => {
          if (current && !current.text && isUsefulDescription(currentParagraphText)) current.text = currentParagraphText;
        });
      },
      text(chunk: any) {
        currentParagraphText += chunk.text;
      }
    })
    .on("script,style,noscript,nav,footer,header,aside,form,svg,button", {
      element(element: any) { element.remove(); }
    })
    .transform(response)
    .text();
  finish();
  return events.slice(0, 20);
}

async function previewAfishaStructure(url: string) {
  const profiles = [
    {
      name: "current_chrome",
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
        "Accept-Language": "ru-RU,ru;q=0.9,en-US;q=0.8,en;q=0.7",
        "Referer": "https://www.kp.ru/afisha/msk/"
      }
    },
    {
      name: "desktop_navigation",
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "ru-RU,ru;q=0.9",
        "Referer": "https://www.kp.ru/",
        "Upgrade-Insecure-Requests": "1",
        "Cache-Control": "no-cache"
      }
    },
    {
      name: "mobile_safari",
      headers: {
        "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "ru-RU,ru;q=0.9",
        "Referer": "https://www.kp.ru/"
      }
    }
  ];
  const targets = [
    { url, profile: "www_kp_ru" },
    { url: url.replace("https://www.kp.ru/", "https://amp.kp.ru/"), profile: "amp_kp_ru" },
    { url: url.replace("https://www.kp.ru/", "https://pda.kp.ru/"), profile: "pda_kp_ru" },
    { url: url.replace("https://www.kp.ru/", "https://m.kp.ru/"), profile: "m_kp_ru" },
    { url: url.replace("https://www.kp.ru/", "https://web.kp.ru/"), profile: "web_kp_ru" }
  ];
  const attempts: any[] = [];
  let best: any = null;
  for (const target of targets) {
    const profile = profiles[0];
    try {
      const response = await fetch(target.url, { headers: profile.headers, redirect: "follow" });
      const html = await response.text();
      const counts: Record<string, number> = {};
      for (const tag of ["article", "main", "section", "h1", "h2", "h3", "h4", "p", "a"]) {
        const matches = html.match(new RegExp("<" + tag + "\\b", "gi"));
        counts[tag] = matches ? matches.length : 0;
      }
      const headings = Array.from(html.matchAll(/<h[1-4][^>]*>([\s\S]*?)<\/h[1-4]>/gi))
        .slice(0, 20)
        .map(match => String(match[1]).replace(/<[^>]+>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim());
      const diagnostic = {
        profile: target.profile,
        requested_url: target.url,
        http_status: response.status,
        final_url: response.url,
        content_type: response.headers.get("content-type") || "",
        html_length: html.length,
        html_preview: html.slice(0, 700),
        counts,
        heading_sample: headings
      };
      attempts.push(diagnostic);
      if (!best || (counts.h1 + counts.h2 + counts.h3 + counts.h4 + counts.p + counts.article + counts.main) >
          (best.counts.h1 + best.counts.h2 + best.counts.h3 + best.counts.h4 + best.counts.p + best.counts.article + best.counts.main)) best = diagnostic;
    } catch (error: any) {
      attempts.push({ profile: target.profile, requested_url: target.url, error: String(error?.message || error) });
    }
  }
  let readerDiagnostic: any = null;
  try {
    const readerUrl = "https://r.jina.ai/" + url;
    const readerResponse = await fetch(readerUrl, {
      headers: {
        "Accept": "text/plain",
        "X-Timeout": "30",
        "X-Respond-With": "markdown",
        "X-Cache-Tolerance": "0"
      },
      redirect: "follow"
    });
    const readerText = await readerResponse.text();
    readerDiagnostic = {
      profile: "jina_reader",
      requested_url: readerUrl,
      http_status: readerResponse.status,
      final_url: readerResponse.url,
      content_type: readerResponse.headers.get("content-type") || "",
      text_length: readerText.length,
      has_article_title: /30 лучших идей|куда сходить на выходных/i.test(readerText),
      has_event_sections: /## .{4,}/.test(readerText),
      text_preview: readerText.slice(0, 6000)
    };
  } catch (error: any) {
    readerDiagnostic = { profile: "jina_reader", error: String(error?.message || error) };
  }
  return { attempts, reader_attempt: readerDiagnostic, selected_profile: best?.profile || null, selected_url: best?.final_url || null, ...(best || {}) };
}

function buildKpWeekendUrl(saturday: Date) {
  const sunday = new Date(saturday.getTime() + 86400000);
  const months = ["yanvarya", "fevralya", "marta", "aprelya", "maya", "iyunya", "iyulya", "avgusta", "sentyabrya", "oktyabrya", "noyabrya", "dekabrya"];
  const slug = saturday.getUTCDate() + "-" + sunday.getUTCDate() + "-" + months[saturday.getUTCMonth()] + "-" + saturday.getUTCFullYear();
  return { saturday: saturday.toISOString().slice(0, 10), sunday: sunday.toISOString().slice(0, 10), url: "https://www.kp.ru/afisha/msk/obzory/kuda-shodit-v-moskve-na-vykhodnye/luchshie-idei-uikenda-" + slug + "/" };
}
function getUpcomingWeekendKpUrl(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Moscow", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const part = (type: string) => Number(parts.find(item => item.type === type)?.value || 0);
  const localDate = new Date(Date.UTC(part("year"), part("month") - 1, part("day")));
  const daysUntilSaturday = (6 - localDate.getUTCDay() + 7) % 7 || 7;
  return buildKpWeekendUrl(new Date(localDate.getTime() + daysUntilSaturday * 86400000));
}
async function previewAfishaPages(testWeekend?: string) {
  let kpWeekend;
  if (testWeekend) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(testWeekend)) throw new Error("weekend must use YYYY-MM-DD format");
    const saturday = new Date(testWeekend + "T00:00:00.000Z");
    if (Number.isNaN(saturday.getTime()) || saturday.toISOString().slice(0, 10) !== testWeekend || saturday.getUTCDay() !== 6) {
      throw new Error("weekend must be a valid Saturday date");
    }
    kpWeekend = buildKpWeekendUrl(saturday);
  } else {
    kpWeekend = getUpcomingWeekendKpUrl();
  }
  const sources = [
    { name: "КП Афиша", url: kpWeekend.url, mode: "article" },
    { name: "The City", url: "https://thecity.m24.ru/air", mode: "listing" }
  ];
  const result: any[] = [];
  for (const source of sources) {
    try {
      let articleUrls: string[] = [];
      if (source.mode === "article") {
        const diagnostics = await previewAfishaStructure(source.url);
        const articleUrl = diagnostics.selected_url || source.url;
        articleUrls = [articleUrl];
        const events = await previewAfishaEventBlocks(articleUrl);
        result.push({ source: source.name, weekend: kpWeekend, listing_url: source.url, diagnostics, articles: [{ url: articleUrl, event_blocks_found: events.length, events: events.slice(0, 12) }] });
        continue;
      } else {
        const listing = await fetch(source.url, {
          headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36", "Accept": "text/html,application/xhtml+xml" },
          redirect: "follow"
        });
        if (!listing.ok) throw new Error("Listing HTTP " + listing.status);
        const found: string[] = [];
        const base = new URL(source.url);
        await new HTMLRewriter().on("a[href]", {
          element(element: any) {
            const href = element.getAttribute("href") || "";
            try {
              const parsed = new URL(href, base);
              if (parsed.hostname === base.hostname && parsed.pathname.startsWith("/articles/")) {
                const normalized = parsed.origin + parsed.pathname;
                if (!found.includes(normalized)) found.push(normalized);
              }
            } catch (_) {}
          }
        }).transform(listing).text();
        articleUrls = found.slice(0, 2);
      }
      const articles: any[] = [];
      for (const articleUrl of articleUrls) {
        const events = await previewAfishaEventBlocks(articleUrl);
        articles.push({ url: articleUrl, event_blocks_found: events.length, events: events.slice(0, 12) });
      }
      result.push({ source: source.name, listing_url: source.url, articles });
    } catch (e: any) {
      result.push({ source: source.name, listing_url: source.url, error: String(e?.message || e) });
    }
  }
  let kpRssProbe: any;
  try {
    const rssUrl = "https://www.kp.ru/rss/allsections.xml";
    const rssResponse = await fetch(rssUrl, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; EMGNEWS-AfishaPreview/1.0)", "Accept": "application/rss+xml, application/xml, text/xml, */*" },
      redirect: "follow"
    });
    const xml = await rssResponse.text();
    const decode = (value: string) => String(value || "")
      .replace(/<!\[CDATA\[|\]\]>/g, "")
      .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<").replace(/&gt;/g, ">")
      .replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
    const items = [...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)].map(match => {
      const body = match[1];
      const field = (tag: string) => {
        const openTag = new RegExp("<" + tag + "(?:\\s[^>]*)?>", "i");
        const closeTag = new RegExp("</" + tag + "\\s*>", "i");
        const open = body.match(openTag);
        if (!open || open.index === undefined) return "";
        const from = open.index + open[0].length;
        const rest = body.slice(from);
        const close = rest.match(closeTag);
        return close && close.index !== undefined ? decode(rest.slice(0, close.index)) : "";
      };
      return { title: field("title"), link: field("link"), pubDate: field("pubDate"), description: field("description") };
    });
    const relevant = items.filter(item => /афиш|куда сходить|выходн|москв/i.test(item.title + " " + item.description + " " + item.link));
    kpRssProbe = {
      url: rssUrl, http_status: rssResponse.status, final_url: rssResponse.url,
      content_type: rssResponse.headers.get("content-type") || "", xml_length: xml.length,
      items_found: items.length, relevant_count: relevant.length,
      relevant_items: relevant.slice(0, 12).map(item => ({ ...item, description: item.description.slice(0, 500) })),
      sample_items: items.slice(0, 3).map(item => ({ ...item, description: item.description.slice(0, 250) }))
    };
  } catch (error: any) {
    kpRssProbe = { url: "https://www.kp.ru/rss/allsections.xml", error: String(error?.message || error) };
  }
  return { sources: result, kp_rss_probe: kpRssProbe };
}

async function publishTheCityAfishaPreview(env: Env) {
  await ensureSchema(env);
  const listingUrl = "https://thecity.m24.ru/air";
  const listing = await fetch(listingUrl, {
    headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36", "Accept": "text/html,application/xhtml+xml" },
    redirect: "follow"
  });
  if (!listing.ok) throw new Error("The City listing HTTP " + listing.status);

  const articleUrls: string[] = [];
  const base = new URL(listingUrl);
  await new HTMLRewriter().on("a[href]", {
    element(element: any) {
      const href = element.getAttribute("href") || "";
      try {
        const parsed = new URL(href, base);
        if (parsed.hostname === base.hostname && parsed.pathname.startsWith("/articles/")) {
          const normalized = parsed.origin + parsed.pathname;
          if (!articleUrls.includes(normalized)) articleUrls.push(normalized);
        }
      } catch (_) {}
    }
  }).transform(listing).text();

  const summary: any = { source: "The City", listing_url: listingUrl, articles_checked: 0, events_found: 0, inserted: 0, updated: 0, skipped: 0, events: [] };
  for (const articleUrl of articleUrls.slice(0, 2)) {
    const events = await previewAfishaEventBlocks(articleUrl);
    summary.articles_checked++;
    summary.events_found += events.length;
    for (const event of events) {
      const clean = (value: string) => String(value || "").replace(/[\s\u00a0]+/g, " ").trim();
      const rawTitle = clean(event.title);
      const rawText = clean(event.text);
      if (!rawTitle || !rawText) continue;

      const sourceUrl = articleUrl + "#event=" + encodeURIComponent(rawTitle.toLowerCase().replace(/\s+/g, "-"));
      const ai = await rewriteWithAI(rawTitle, rawText, env.DEEPSEEK_API_KEY, "afisha");
      if (!ai.success || !ai.publish || ai.section !== "afisha" || !ai.title || !ai.text) {
        summary.skipped++;
        summary.events.push({
          title: rawTitle,
          status: "skipped",
          reason: ai.error || (!ai.publish ? "AI вернул publish=false" : "AI выбрал другой раздел"),
          ai_section: ai.section || null,
          ai_publish: ai.publish,
          source_text: rawText.slice(0, 700)
        });
        continue;
      }

      const title = clean(ai.title);
      const body = clean(ai.text);
      const wordCount = (body.match(/[\p{L}\p{N}]+/gu) || []).length;
      if (!title || !body || wordCount > 80) {
        summary.skipped++;
        summary.events.push({ title: rawTitle, status: "skipped", reason: "Пустой текст или превышен лимит 80 слов", word_count: wordCount });
        continue;
      }

      const exists = await env.DB.prepare("SELECT id FROM news WHERE source_url = ? LIMIT 1").bind(sourceUrl).first();
      if (exists) {
        await env.DB.prepare(
          "UPDATE news SET title = ?, content = ?, raw_title = ?, raw_content = ?, source_name = 'The City', category = 'Культура', section = 'afisha', processed = 1, editorial_status = 'published' WHERE source_url = ?"
        ).bind(title, body, rawTitle, rawText, sourceUrl).run();
        summary.updated++;
        summary.events.push({ title, word_count: wordCount, status: "updated" });
      } else {
        await env.DB.prepare(
          "INSERT INTO news (title,content,raw_title,raw_content,source_url,source_name,category,section,published_at,processed,editorial_status) VALUES (?,?,?,?,?,?,?,'afisha',?,1,'published')"
        ).bind(title, body, rawTitle, rawText, sourceUrl, "The City", "Культура", new Date().toISOString()).run();
        summary.inserted++;
        summary.events.push({ title, word_count: wordCount, status: "inserted" });
      }
    }
  }
  return summary;
}
async function processAfishaPages(env: Env) {
  const summary: any[] = [];
  for (const page of [
    { url: "https://www.kp.ru/afisha/msk/obzory/kuda-shodit-v-moskve-na-vyhodnye/", source: "КП Афиша" },
    { url: "https://thecity.m24.ru/air", source: "The City" }
  ]) {
    let added = 0, checked = 0, skipped = 0;
    const reasons = { invalid_url: 0, short_title: 0, duplicate_url: 0, already_in_db: 0, empty_or_short_text: 0, no_moscow_signal: 0, ai_rejected: 0, duplicate_story: 0 };
    try {
      const response = await fetch(page.url, { headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36", "Accept": "text/html,application/xhtml+xml" }, redirect: "follow" });
      if (!response.ok) throw new Error("Listing HTTP " + response.status);
      const found: any[] = [];
      let current: any = null;
      await new HTMLRewriter().on("a[href]", {
        element(element: any) {
          current = { url: element.getAttribute("href") || "", title: "" };
          element.onEndTag(() => { if (current) found.push(current); current = null; });
        },
        text(chunk: any) { if (current) current.title += chunk.text; }
      }).transform(response).text();
      const base = new URL(page.url);
      const seen = new Set<string>();
      let attempts = 0;
      for (const item of found) {
        if (checked >= 3 || attempts >= 18) break;
        let articleUrl = "";
        try {
          const u = new URL(item.url, base);
          if (u.hostname !== base.hostname || u.href === base.href) { reasons.invalid_url++; continue; }
          if (page.source === "КП Афиша" && !u.pathname.startsWith("/afisha/msk/")) { reasons.invalid_url++; continue; }
          articleUrl = u.href.split("#")[0];
        } catch (_) { reasons.invalid_url++; continue; }
        if (seen.has(articleUrl)) { reasons.duplicate_url++; continue; }
        seen.add(articleUrl);
        const articleTitle = String(item.title || "").replace(/\s+/g, " ").trim();
        if (articleTitle.length < 18) { reasons.short_title++; continue; }
        const exists = await env.DB.prepare("SELECT id FROM news WHERE source_url = ? LIMIT 1").bind(articleUrl).first();
        if (exists) { skipped++; reasons.already_in_db++; continue; }
        attempts++;
        const sourceText = await fetchFullArticleText(articleUrl);
        if (!isSubstantiveSourceText(articleTitle, sourceText)) { skipped++; reasons.empty_or_short_text++; continue; }
        const geoText = (articleTitle + " " + sourceText).toLowerCase().replace(/ё/g, "е");
        const moscowRegionSignals = ["москв", "подмосков", "московской области", "московская область", "химк", "мытищ", "красногорск", "одинцов", "балаших", "люберц", "королев", "реутов", "домодедов", "пушкин", "серпухов", "коломн", "клин", "истра", "долгопрудн", "железнодорожн", "видное", "чехов", "раменск", "ногинск", "зеленоград"];
        if (!moscowRegionSignals.some(signal => geoText.includes(signal))) { skipped++; reasons.no_moscow_signal++; continue; }
        checked++;
        const ai = await rewriteWithAI(articleTitle, sourceText, env.DEEPSEEK_API_KEY, "afisha");
        if (!ai.success || !ai.publish || ai.section !== "afisha") { skipped++; reasons.ai_rejected++; continue; }
        const duplicate = await env.DB.prepare("SELECT id, title, content FROM news WHERE section = 'afisha' AND processed = 1 ORDER BY published_at DESC LIMIT 150").all();
        if (isSameStory(ai.title, ai.text, duplicate.results || [])) { skipped++; reasons.duplicate_story++; continue; }
        await env.DB.prepare("INSERT INTO news (title,content,raw_title,raw_content,source_url,source_name,category,section,published_at,processed,editorial_status) VALUES (?,?,?,?,?,?,?,'afisha',?,1,'published')").bind(ai.title, ai.text, articleTitle, sourceText, articleUrl, page.source, "Культура", new Date().toISOString()).run();
        added++;
      }
      summary.push({ source: page.source, listing_url: page.url, links_found: found.length, checked, added, skipped, reasons });
    } catch (e: any) { summary.push({ source: page.source, listing_url: page.url, error: e.message, reasons }); }
  }
  return summary;
}
// Политический конвейер: сканируем все источники, дедуплицируем кандидатов,
// сохраняем очередь в D1 и обрабатываем ограниченную порцию за один вызов Worker.
async function collectAllPoliticsSources(env: Env) {
  await ensureSchema(env);
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS politics_fresh_queue (id INTEGER PRIMARY KEY AUTOINCREMENT, source_url TEXT NOT NULL UNIQUE, source_name TEXT NOT NULL, raw_title TEXT NOT NULL, raw_content TEXT DEFAULT '', published_at TEXT, status TEXT NOT NULL DEFAULT 'pending', attempts INTEGER NOT NULL DEFAULT 0, last_error TEXT, priority_score INTEGER DEFAULT NULL, priority_reason TEXT DEFAULT NULL, scored_at TEXT DEFAULT NULL, score_version TEXT DEFAULT NULL, batch_id TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();

  const batchId = new Date().toISOString();
  await env.DB.prepare("INSERT INTO collection_state (key,value,updated_at) VALUES ('politics_active_batch',?,CURRENT_TIMESTAMP) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=CURRENT_TIMESTAMP").bind(batchId).run();
  const sources = [];
  const candidates = [];
  const now = Date.now();
  const since1h = now - 1 * 60 * 60 * 1000;
  const since3h = now - 3 * 60 * 60 * 1000;
  const resetState = await env.DB.prepare("SELECT value FROM collection_state WHERE key='politics_reset_at'").first() as any;
  const resetAtMs = resetState?.value ? new Date(String(resetState.value)).getTime() : 0;
  const effectiveSince3h = Math.max(since1h, Number.isFinite(resetAtMs) ? resetAtMs : 0);
  const cleanXml = (v: string) => String(v || "").replace(/<!\[CDATA\[|\]\]>/g, "").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  const trackDate = (stat: any, dateMs: number) => {
    stat.dates_parsed++;
    if (stat.newest_published_ms === null || dateMs > stat.newest_published_ms) stat.newest_published_ms = dateMs;
    if (stat.oldest_published_ms === null || dateMs < stat.oldest_published_ms) stat.oldest_published_ms = dateMs;
    if (dateMs > now + 60 * 60 * 1000) stat.future_over_1h++;
    else if (resetAtMs && dateMs < resetAtMs) stat.before_reset++;
    else if (dateMs < since3h) stat.older_than_3h++;
    else if (dateMs < since1h) stat.between_1h_and_3h++;
    else stat.within_1h++;
  };
  const finishDateStats = (stat: any) => {
    stat.newest_published_at = stat.newest_published_ms === null ? null : new Date(stat.newest_published_ms).toISOString();
    stat.oldest_published_at = stat.oldest_published_ms === null ? null : new Date(stat.oldest_published_ms).toISOString();
    stat.newest_age_minutes = stat.newest_published_ms === null ? null : Math.round((now - stat.newest_published_ms) / 60000);
    delete stat.newest_published_ms;
    delete stat.oldest_published_ms;
  };

  for (const feed of RSS_POLITICS) {
    const stat: any = { source: feed.source, feed_items: 0, items_inspected: 0, dates_parsed: 0, date_missing: 0, date_invalid: 0, before_reset: 0, older_than_3h: 0, between_1h_and_3h: 0, within_1h: 0, future_over_1h: 0, newest_published_ms: null, oldest_published_ms: null, candidates_loaded: 0, already_known: 0, error: null };
    try {
      const response = await fetch(feed.url, { headers: { "User-Agent": "Mozilla/5.0" }, redirect: "follow" });
      if (!response.ok) throw new Error("RSS HTTP " + response.status);
      const xml = await response.text();
      const items = xml.match(/<item\b[\s\S]*?<\/item>/gi) || [];
      stat.feed_items = items.length;
      for (const item of items.slice(0, 15)) {
        stat.items_inspected++;
        const tm = item.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
        const lm = item.match(/<link\b[^>]*>([\s\S]*?)<\/link>/i);
        const bm = item.match(/<(?:content:encoded|encoded|description)\b[^>]*>([\s\S]*?)<\/(?:content:encoded|encoded|description)>/i);
        const dm = item.match(/<pubDate\b[^>]*>([\s\S]*?)<\/pubDate>/i);
        const title = tm ? cleanXml(tm[1]) : "";
        const articleUrl = lm ? cleanXml(lm[1]) : "";
        const body = bm ? cleanXml(bm[1]) : "";
        if (!dm) { stat.date_missing++; continue; }
        const date = new Date(cleanXml(dm[1]));
        if (!Number.isFinite(date.getTime())) { stat.date_invalid++; continue; }
        const publishedMs = date.getTime();
        trackDate(stat, publishedMs);
        if (!title || !/^https?:\/\//i.test(articleUrl) || publishedMs < effectiveSince3h || publishedMs > now + 60 * 60 * 1000 || title.length < 12) continue;
        candidates.push({ title, url: articleUrl, source: feed.source, category: feed.cat, text: body.slice(0, 5000), publishedAt: date.toISOString(), publishedMs });
        stat.candidates_loaded++;
      }
    } catch (e: any) { stat.error = e.message; }
    finishDateStats(stat);
    sources.push(stat);
  }

  const rbcStat: any = { source: "РБК", article_scan_limit: 8, links_found: 0, articles_inspected: 0, dates_parsed: 0, date_missing: 0, date_invalid: 0, before_reset: 0, older_than_3h: 0, between_1h_and_3h: 0, within_1h: 0, future_over_1h: 0, newest_published_ms: null, oldest_published_ms: null, candidates_loaded: 0, error: null };
  try {
    const listingUrl = "https://www.rbc.ru/rubric/politics";
    const response = await fetch(listingUrl, { headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36", "Accept": "text/html,application/xhtml+xml" }, redirect: "follow" });
    if (!response.ok) throw new Error("РБК listing HTTP " + response.status);
    const found: any[] = [];
    let current: any = null;
    const base = new URL(listingUrl);
    await new HTMLRewriter().on("a[href]", {
      element(element: any) {
        const href = element.getAttribute("href") || "";
        try { const p = new URL(href, base); if (p.hostname !== "www.rbc.ru" || !/^\/(politics|world)\//.test(p.pathname)) return; } catch (_) { return; }
        current = { url: href, title: "" };
        element.onEndTag(() => { if (current) { const title = current.title.replace(/\s+/g, " ").trim(); if (title.length >= 18) found.push({ url: current.url, title }); } current = null; });
      },
      text(chunk: any) { if (current) current.title += chunk.text; }
    }).transform(response).text();
    rbcStat.links_found = found.length;
    const seen = new Set<string>();
    for (const item of found) {
      if (rbcStat.articles_inspected >= 8) break;
      let articleUrl = "";
      try { const p = new URL(item.url, base); articleUrl = p.origin + p.pathname; } catch (_) { continue; }
      if (seen.has(articleUrl)) continue;
      seen.add(articleUrl);
      try {
        rbcStat.articles_inspected++;
        const articleResponse = await fetch(articleUrl, { headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36" }, redirect: "follow" });
        if (!articleResponse.ok) { rbcStat.article_http_errors = (rbcStat.article_http_errors || 0) + 1; continue; }
        const html = await articleResponse.text();
        const dateMatch = html.match(/(?:property=["']article:published_time["']|name=["']datePublished["']|itemprop=["']datePublished["'])[^>]*content=["']([^"']+)["']/i) || html.match(/"datePublished"\s*:\s*"([^"]+)"/i);
        if (!dateMatch) { rbcStat.date_missing++; continue; }
        const published = new Date(dateMatch[1]);
        if (!Number.isFinite(published.getTime())) { rbcStat.date_invalid++; continue; }
        const publishedMs = published.getTime();
        trackDate(rbcStat, publishedMs);
        if (publishedMs < effectiveSince3h || publishedMs > now + 60 * 60 * 1000) continue;
        candidates.push({ title: item.title, url: articleUrl, source: "РБК", category: "Политика", text: "", publishedAt: published.toISOString(), publishedMs });
        rbcStat.candidates_loaded++;
      } catch (_) { rbcStat.article_errors = (rbcStat.article_errors || 0) + 1; }
    }
  } catch (e: any) { rbcStat.error = e.message; }
  finishDateStats(rbcStat);
  sources.push(rbcStat);

  // Основное окно — 1 час. Если в нём меньше 15 кандидатов,
  // расширяем поиск максимум до 3 часов; после ручного сброса старые материалы не берём.
  const fresh1hCount = candidates.filter(c => c.publishedMs >= since1h).length;
  const searchWindowHours = 1;
  const selectedCandidates = candidates.filter(c => c.publishedMs >= Math.max(since1h, Number.isFinite(resetAtMs) ? resetAtMs : 0) && c.publishedMs <= now + 60 * 60 * 1000);
  candidates.length = 0;
  candidates.push(...selectedCandidates);

  // Старую очередь не обслуживаем и не изменяем: этапы работают только с batch_id текущего сбора.

  const dedupSince = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString();
  const existingResult = await env.DB.prepare("SELECT title,content FROM news WHERE section='politics' AND processed=1 AND duplicate_of IS NULL AND published_at>=? ORDER BY published_at DESC LIMIT 500").bind(dedupSince).all();
  const existing = existingResult.results || [];
  // Важно: проверяем не только опубликованные новости, но и все уже находящиеся в очереди истории.
  // Иначе одинаковая новость с другого RSS, пришедшая в следующем Cron-запуске, попадёт в очередь повторно.
  const knownStories = [...existing];
  const unique: any[] = [];
  let exactDuplicates = 0, storyDuplicates = 0, queued = 0, alreadyQueued = 0;

  // Пакетная проверка URL вместо отдельного D1-запроса на каждого кандидата.
  const candidateUrls = [...new Set(candidates.map(c => String(c.url || "")).filter(Boolean))];
  const urlPlaceholders = candidateUrls.map(() => "?").join(",");
  const knownNewsRows = candidateUrls.length
    ? await env.DB.prepare("SELECT source_url FROM news WHERE source_url IN (" + urlPlaceholders + ")").bind(...candidateUrls).all()
    : { results: [] as any[] };
  const knownQueueRows = candidateUrls.length
    ? await env.DB.prepare("SELECT source_url FROM politics_fresh_queue WHERE source_url IN (" + urlPlaceholders + ")").bind(...candidateUrls).all()
    : { results: [] as any[] };
  const knownNewsUrls = new Set((knownNewsRows.results || []).map((row: any) => String(row.source_url)));
  const knownQueueUrls = new Set((knownQueueRows.results || []).map((row: any) => String(row.source_url)));

  for (const c of candidates) {
    if (knownNewsUrls.has(c.url)) { exactDuplicates++; continue; }
    if (knownQueueUrls.has(c.url)) { alreadyQueued++; continue; }
    if (isSamePoliticsStory(c.title, c.text, knownStories)) { storyDuplicates++; continue; }
    if (isSamePoliticsStory(c.title, c.text, unique.map(x => ({ title: x.title, content: x.text })))) { storyDuplicates++; continue; }
    unique.push(c);
  }

  const INTAKE_LIMIT = 6;
  unique.sort((a, b) => b.publishedMs - a.publishedMs);
  const intakeCandidates = unique.slice(0, INTAKE_LIMIT);
  const deferredByBackpressure = Math.max(0, unique.length - intakeCandidates.length);
  if (intakeCandidates.length) {
    const insertStatements = intakeCandidates.map(c =>
      env.DB.prepare("INSERT OR IGNORE INTO politics_fresh_queue (source_url,source_name,raw_title,raw_content,published_at,status,batch_id) VALUES (?,?,?,?,?,'pending',?)")
        .bind(c.url, c.source, c.title, c.text, c.publishedAt, batchId)
    );
    const insertResults = await env.DB.batch(insertStatements);
    for (const result of insertResults) {
      if (result.meta?.changes) queued++; else alreadyQueued++;
    }
  }

  return {
    stage: "collection", batch_id: batchId, freshness_window_hours: 1,
    sources, candidates_found: candidates.length, unique_after_dedup: unique.length,
    duplicates: { exact_source_url: exactDuplicates, same_story: storyDuplicates },
    queue: { newly_queued: queued, already_queued: alreadyQueued, intake_limit: INTAKE_LIMIT, deferred_by_backpressure: deferredByBackpressure }
  };
}

async function getActivePoliticsBatch(env: Env): Promise<string> {
  await ensureSchema(env);
  const row = await env.DB.prepare("SELECT value FROM collection_state WHERE key='politics_active_batch'").first() as any;
  return String(row?.value || "");
}

async function scorePoliticsBatch(env: Env) {
  const cutoff = new Date(Date.now()-60*60*1000).toISOString();
  const rowsResult = await env.DB.prepare("SELECT id,batch_id,source_name,raw_title,raw_content,published_at FROM politics_fresh_queue WHERE status='pending' AND attempts<3 AND priority_score IS NULL AND published_at>=? ORDER BY published_at DESC,id DESC LIMIT 6")
    .bind(cutoff).all();
  const rows: any[] = rowsResult.results || [];
  if (!rows.length) return { stage: "scoring", selected: 0, scored: 0, reason: "Нет свежих материалов для оценки" };
  if (!env.DEEPSEEK_API_KEY) throw new Error("Не задан DEEPSEEK_API_KEY");
  const input = rows.map(row => ({ id: Number(row.id), source: String(row.source_name||""), date: String(row.published_at||""), title: String(row.raw_title||"").slice(0,350), teaser: String(row.raw_content||"").slice(0,500) }));
  const prompt = [
    "Ты — выпускающий редактор политической новостной ленты. Оцени важность материалов по политической и общественной значимости, масштабу последствий, срочности, новизне и конкретности фактов. Источник не даёт бонуса. Не выдумывай подробности.",
    "Поставь целое число 0–100. 90–100 — исключительная важность; 75–89 — высокая; 50–74 — заметная и достойная приоритетного рассмотрения; 35–49 — обычная, но заслуживающая внимания при конкретных фактах; 0–34 — низкая. Не занижай оценку только потому, что событие касается одной страны или имеет региональный масштаб. Верни каждый id ровно один раз. Только JSON: {\"items\":[{\"id\":123,\"score\":87,\"reason\":\"...\"}]}",
    "Материалы:\n"+JSON.stringify(input)
  ].join("\n");
  const response=await fetch("https://api.deepseek.com/chat/completions",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+env.DEEPSEEK_API_KEY},body:JSON.stringify({model:"deepseek-flash",thinking:{type:"disabled"},messages:[{role:"user",content:prompt}],temperature:0.1,max_tokens:2500})});
  if(!response.ok) throw new Error("Priority AI HTTP "+response.status+": "+(await response.text()).slice(0,500));
  const data:any=await response.json(); const output=String(data.choices?.[0]?.message?.content||"");
  const first=output.indexOf("{"),last=output.lastIndexOf("}"); if(first<0||last<=first) throw new Error("Priority AI вернул некорректный JSON");
  const parsed=JSON.parse(output.slice(first,last+1)); const scores=new Map<number,any>();
  for(const item of (Array.isArray(parsed.items)?parsed.items:[])){const id=Number(item.id),score=Number(item.score);if(Number.isInteger(id)&&Number.isFinite(score)&&score>=0&&score<=100)scores.set(id,{score:Math.round(score),reason:String(item.reason||"").slice(0,400)});}
  const updates:any[]=[];
  for(const row of rows){const score=scores.get(Number(row.id));if(!score)continue;updates.push(env.DB.prepare("UPDATE politics_fresh_queue SET priority_score=?,priority_reason=?,scored_at=CURRENT_TIMESTAMP,score_version='fresh-hour-v1',last_error=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=? AND batch_id=? AND priority_score IS NULL").bind(score.score,score.reason,row.id,row.batch_id));}
  if(updates.length) await env.DB.batch(updates);
  return {stage:"scoring",selected:rows.length,scored:updates.length,unscored:rows.length-updates.length,oldest_selected_at:rows[rows.length-1]?.published_at||null};
}

async function publishPoliticsBatch(env: Env) {
  const cutoff=new Date(Date.now()-60*60*1000).toISOString();
  const rowsResult=await env.DB.prepare("SELECT id,batch_id,source_url,source_name,raw_title,published_at,priority_score,attempts FROM politics_fresh_queue WHERE status='pending' AND attempts<3 AND priority_score IS NOT NULL AND published_at>=? ORDER BY priority_score DESC,published_at DESC,id DESC LIMIT 2").bind(cutoff).all();
  const rows:any[]=rowsResult.results||[]; let published=0,publishedPolitics=0,publishedInternational=0,rejected=0,errors=0; const details:any[]=[];
  for(const row of rows){
    try{
      const sourceText=await fetchFullArticleText(String(row.source_url));
      if(!isSubstantiveSourceText(String(row.raw_title),sourceText)) throw new Error("Не удалось получить содержательный текст статьи");
      const ai=await rewriteWithAI(String(row.raw_title),sourceText,env.DEEPSEEK_API_KEY,"news");
      if(!ai.success) throw new Error(String(ai.error||"Ошибка AI"));
      if(!ai.publish||!["politics","international"].includes(ai.section)){
        const reason = !ai.publish ? "AI отклонил материал: " + String(ai.editorial_reason || "причина не указана") : "AI определил раздел: " + String(ai.section || "не указан");
        await env.DB.prepare("UPDATE politics_fresh_queue SET status='rejected',last_error=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND batch_id=?").bind(reason,row.id,row.batch_id).run(); rejected++; details.push({title:row.raw_title,status:"rejected",reason}); continue;
      }
      // Зарубежная политика без упоминания России публикуется в «Международном».
      const targetSection = hasRussiaReference(String(row.raw_title||"") + " " + sourceText) ? "politics" : "international";
      const targetCategory = targetSection === "international" ? "Международное" : ai.category;
      const checked=await verifyPoliticalCopy(ai.title,ai.text,sourceText,env.DEEPSEEK_API_KEY);
      if(!checked.publish){
        const reason = "Материал не прошёл независимую проверку фактов";
        await env.DB.prepare("UPDATE politics_fresh_queue SET status='rejected',last_error=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND batch_id=?").bind(reason,row.id,row.batch_id).run(); rejected++; details.push({title:row.raw_title,status:"rejected",reason}); continue;
      }
      const recent=await env.DB.prepare("SELECT title,content FROM news WHERE section=? AND processed=1 AND duplicate_of IS NULL AND published_at>=? ORDER BY published_at DESC LIMIT 100").bind(targetSection,new Date(Date.now()-14*86400000).toISOString()).all();
      if(isSamePoliticsStory(checked.title,checked.content,recent.results||[])){
        await env.DB.prepare("UPDATE politics_fresh_queue SET status='duplicate',last_error='Дубликат после редакторской обработки',updated_at=CURRENT_TIMESTAMP WHERE id=? AND batch_id=?").bind(row.id,row.batch_id).run(); continue;
      }
      await env.DB.batch([
        env.DB.prepare("INSERT INTO news (title,content,raw_title,raw_content,source_url,source_name,category,section,published_at,processed,editorial_status) VALUES (?,?,?,?,?,?,?,?,?,1,'published')").bind(checked.title,checked.content,row.raw_title,sourceText,row.source_url,row.source_name,targetCategory,targetSection,row.published_at||new Date().toISOString()),
        env.DB.prepare("UPDATE politics_fresh_queue SET status='published',raw_content=?,last_error=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=? AND batch_id=?").bind(sourceText,row.id,row.batch_id)
      ]);
      published++;
      if(targetSection==="politics") publishedPolitics++; else publishedInternational++;
    }catch(e:any){
      errors++; const reason=String(e?.message||e).slice(0,900);
      await env.DB.prepare("UPDATE politics_fresh_queue SET attempts=attempts+1,last_error=?,updated_at=CURRENT_TIMESTAMP,status=CASE WHEN attempts+1>=3 THEN 'failed' ELSE 'pending' END WHERE id=? AND batch_id=?").bind(reason,row.id,row.batch_id).run();
      details.push({title:row.raw_title,error:reason});
    }
  }
  const dedup=await deduplicatePoliticsNews(env);
  return {stage:"publishing",selected:rows.length,published,published_by_section:{politics:publishedPolitics,international:publishedInternational},rejected,errors,details,deduplication:dedup};
}

// Отдельный сборщик политических публикаций РБК: читает рубрику сайта, а не RSS.
async function collectRbcPolitics(env: Env) {
  await ensureSchema(env);
  const listingUrl = "https://www.rbc.ru/rubric/politics";
  const response = await fetch(listingUrl, {
    headers: {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36",
      "Accept": "text/html,application/xhtml+xml"
    },
    redirect: "follow"
  });
  if (!response.ok) throw new Error("РБК listing HTTP " + response.status);
  const found: Array<{ url: string; title: string }> = [];
  let current: { url: string; title: string } | null = null;
  const listingBase = new URL(listingUrl);
  await new HTMLRewriter().on("a[href]", {
    element(element: any) {
      const href = element.getAttribute("href") || "";
      try {
        const candidate = new URL(href, listingBase);
        // Берём только ссылки на материалы внутри политических/международных рубрик РБК.
        // Навигация, меню, рекламные и внешние ссылки отсекаются прямо при разборе страницы.
        if (candidate.hostname !== "www.rbc.ru" || !/^\/(politics|world)\//.test(candidate.pathname)) return;
      } catch (_) { return; }
      current = { url: href, title: "" };
      element.onEndTag(() => {
        if (current) {
          const title = current.title.replace(/\s+/g, " ").trim();
          if (title.length >= 18) found.push({ url: current.url, title });
        }
        current = null;
      });
    },
    text(chunk: any) {
      if (current) current.title += chunk.text;
    }
  }).transform(response).text();

  let added = 0, checked = 0, skipped = 0, aiErrors = 0, duplicates = 0;
  const reasons = { invalid_url: 0, short_title: 0, already_in_db: 0, insufficient_text: 0, ai_rejected: 0, duplicate_story: 0 };
  const seen = new Set<string>();
  const base = new URL(listingUrl);
  let attempts = 0;

  for (const item of found) {
    if (checked >= 10 || attempts >= 30) break;
    let articleUrl = "";
    try {
      const parsedUrl = new URL(item.url, base);
      if (parsedUrl.hostname !== "www.rbc.ru" || !/^\/(politics|world)\//.test(parsedUrl.pathname)) {
        reasons.invalid_url++;
        continue;
      }
      articleUrl = parsedUrl.origin + parsedUrl.pathname;
    } catch (_) {
      reasons.invalid_url++;
      continue;
    }
    if (seen.has(articleUrl)) continue;
    seen.add(articleUrl);

    const title = String(item.title || "").replace(/\s+/g, " ").trim();
    if (title.length < 18) { reasons.short_title++; continue; }
    const exists = await env.DB.prepare("SELECT id FROM news WHERE source_url = ? LIMIT 1").bind(articleUrl).first();
    if (exists) { skipped++; reasons.already_in_db++; continue; }

    attempts++;
    const article = await fetchRbcArticle(articleUrl);
    const sourceText = article.text;
    if (!isSubstantiveSourceText(title, sourceText)) {
      skipped++;
      reasons.insufficient_text++;
      continue;
    }

    checked++;
    if (!env.DEEPSEEK_API_KEY) { aiErrors++; continue; }
    const ai = await rewriteWithAI(title, sourceText, env.DEEPSEEK_API_KEY, "news");
    if (!ai.success) {
      aiErrors++;
      console.error("RBC AI error:", ai.error);
      continue;
    }
    if (!ai.publish || ai.section !== "politics") {
      skipped++;
      reasons.ai_rejected++;
      continue;
    }

    const recent = await env.DB.prepare(
      "SELECT title, content FROM news WHERE section = 'politics' AND processed = 1 AND published_at >= ? ORDER BY published_at DESC LIMIT 250"
    ).bind(new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString()).all();
    if (isSameStory(ai.title, ai.text, recent.results || [])) {
      duplicates++;
      reasons.duplicate_story++;
      continue;
    }

    await env.DB.prepare(
      "INSERT INTO news (title,content,raw_title,raw_content,source_url,source_name,category,section,published_at,processed,editorial_status) VALUES (?,?,?,?,?,?,?,'politics',?,1,'published')"
    ).bind(ai.title, ai.text, title, sourceText, articleUrl, "РБК", ai.category, article.publishedAt || new Date().toISOString()).run();
    added++;
  }

  return {
    source: "РБК",
    listing_url: listingUrl,
    links_found: found.length,
    checked,
    added,
    skipped,
    duplicates,
    aiErrors,
    reasons
  };
}

// Извлекаем текст и исходную дату публикации статьи РБК одним запросом.
async function fetchRbcArticle(articleUrl: string): Promise<{ text: string; publishedAt: string | null }> {
  try {
    const response = await fetch(articleUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml"
      },
      redirect: "follow"
    });
    if (!response.ok) return { text: "", publishedAt: null };
    const contentType = response.headers.get("content-type") || "";
    if (!contentType.includes("text/html") && !contentType.includes("application/xhtml")) return { text: "", publishedAt: null };
    const html = await response.text();

    const dateCandidates: string[] = [];
    const metaTags = html.match(/<meta\b[^>]*>/gi) || [];
    for (const tag of metaTags) {
      const property = tag.match(/(?:property|name)=["']([^"']+)["']/i)?.[1]?.toLowerCase() || "";
      const content = tag.match(/content=["']([^"']+)["']/i)?.[1] || "";
      if (content && ["article:published_time", "datepublished", "date"].includes(property)) dateCandidates.push(content);
    }
    const jsonDates = html.match(/"datePublished"\s*:\s*"([^"]+)"/gi) || [];
    for (const match of jsonDates) {
      const value = match.match(/"datePublished"\s*:\s*"([^"]+)"/i)?.[1];
      if (value) dateCandidates.push(value);
    }
    const timeTags = html.match(/<time\b[^>]*>/gi) || [];
    for (const tag of timeTags) {
      const value = tag.match(/datetime=["']([^"']+)["']/i)?.[1];
      if (value) dateCandidates.push(value);
    }
    let publishedAt: string | null = null;
    for (const candidate of dateCandidates) {
      const parsed = new Date(candidate);
      if (Number.isFinite(parsed.getTime()) && parsed.getUTCFullYear() >= 2000 && parsed.getTime() <= Date.now() + 24 * 60 * 60 * 1000) {
        publishedAt = parsed.toISOString();
        break;
      }
    }

    const extract = async (selector: string): Promise<string> => {
      let captured = false;
      let depth = 0;
      let value = "";
      const handler = {
        element(element: any) {
          captured = true;
          depth++;
          element.onEndTag(() => {
            depth--;
            if (depth <= 0) captured = false;
          });
        },
        text(chunk: any) {
          if (captured) value += chunk.text;
        }
      };
      await new HTMLRewriter()
        .on(selector, handler)
        .on("script, style, noscript, nav, footer, header, aside, form, svg, button", {
          element(element: any) { element.remove(); }
        })
        .transform(new Response(html))
        .text();
      return value.replace(/\s+/g, " ").trim();
    };

    let articleText = await extract("article");
    if (articleText.length < 200) articleText = await extract("main");
    if (articleText.length < 200) articleText = await extract("[itemprop='articleBody']");
    if (articleText.length < 200) articleText = await extract("body");
    return { text: articleText.length >= 100 ? articleText.slice(0, 14000) : "", publishedAt };
  } catch (error) {
    console.error("RBC article extraction failed:", articleUrl, error);
    return { text: "", publishedAt: null };
  }
}

// Получаем текст самой статьи со страницы источника, если RSS содержит только короткий анонс.
async function fetchFullArticleText(articleUrl: string): Promise<string> {
  try {
    const response = await fetch(articleUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml"
      },
      redirect: "follow"
    });
    if (!response.ok) return "";
    const contentType = response.headers.get("content-type") || "";
    if (!contentType.includes("text/html") && !contentType.includes("application/xhtml")) return "";

    const extract = async (selector: string): Promise<string> => {
      let captured = false;
      let depth = 0;
      let value = "";
      const handler = {
        element(element: any) {
          captured = true;
          depth++;
          element.onEndTag(() => {
            depth--;
            if (depth <= 0) captured = false;
          });
        },
        text(chunk: any) {
          if (captured) value += chunk.text;
        }
      };
      await new HTMLRewriter()
        .on(selector, handler)
        .on("script, style, noscript, nav, footer, header, aside, form, svg, button", {
          element(element: any) { element.remove(); }
        })
        .transform(response.clone())
        .text();
      return value.replace(/\s+/g, " ").trim();
    };

    let articleText = await extract("article");
    if (articleText.length < 200) articleText = await extract("main");
    if (articleText.length < 200) articleText = await extract("[itemprop='articleBody']");
    if (articleText.length < 200) articleText = await extract("body");
    if (articleText.length < 100) return "";
    return articleText.slice(0, 14000);
  } catch (error) {
    console.error("Article extraction failed:", articleUrl, error);
    return "";
  }
}

function normalizeForComparison(value: string): string[] {
  const stopWords = new Set(["это","этот","эта","эти","также","после","перед","который","которая","которые","the","and","for","with","that","this","from","have","has","will","was","were","are","into","about","что","как","для","при","его","ее","они","она","это","или","над","под","был","была","были"]);
  return (value || "").toLowerCase()
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/ё/g, "е")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .split(/\s+/)
    .filter(word => word.length > 2 && !stopWords.has(word));
}
function diceSimilarity(a: string, b: string): number {
  const left = new Set(normalizeForComparison(a));
  const right = new Set(normalizeForComparison(b));
  if (!left.size || !right.size) return 0;
  let common = 0;
  for (const token of left) if (right.has(token)) common++;
  return (2 * common) / (left.size + right.size);
}
function isSameStory(title: string, sourceText: string, existing: any[]): boolean {
  const candidate = title + " " + sourceText;
  for (const row of existing) {
    const oldTitle = String(row.title || "");
    const oldContent = String(row.content || "");
    const titleScore = diceSimilarity(title, oldTitle);
    const bodyScore = diceSimilarity(candidate, oldTitle + " " + oldContent);
    if (titleScore >= 0.78 || (titleScore >= 0.62 && bodyScore >= 0.52)) return true;
  }
  return false;
}

// Более строгая по смыслу, но менее зависимая от дословного совпадения проверка именно для политики.
// Используем коэффициент включения токенов: заголовок-синоним может быть короче/длиннее,
// а общий ключевой набор слов всё равно выявляет перепечатку. Одного совпавшего имени недостаточно.
function isSamePoliticsStory(title: string, sourceText: string, existing: any[]): boolean {
  const stop = new Set(["россия","россии","российский","российская","российские","рф","страна","страны","заявил","заявила","заявили","сообщил","сообщила","сообщили","рассказал","рассказала","стало","стали","будет","будут","может","могут","сегодня","вчера","завтра","новый","новая","новые","глава","министр","президент","власти","вопрос","решение","заявление","по","из","на","в","во","к","ко","с","со","о","об","от","до","для","при","что","как","это","его","ее","их","они","она","он","также","после","перед","the","and","for","with","that","this"]);
  const tokens = (v: string) => normalizeForComparison(v).filter(x => !stop.has(x));
  const titleTokens = new Set(tokens(title));
  const fullTokens = new Set(tokens(title + " " + sourceText));
  for (const row of existing) {
    const oldTitle = String(row.title || row.raw_title || "");
    const oldContent = String(row.content || row.raw_content || "");
    const oldTitleTokens = new Set(tokens(oldTitle));
    if (!titleTokens.size || !oldTitleTokens.size) continue;
    let titleCommon = 0;
    for (const token of titleTokens) if (oldTitleTokens.has(token)) titleCommon++;
    const smallerTitleSize = Math.min(titleTokens.size, oldTitleTokens.size);
    const titleContainment = titleCommon / smallerTitleSize;
    const titleDice = (2 * titleCommon) / (titleTokens.size + oldTitleTokens.size);
    const oldFullTokens = new Set(tokens(oldTitle + " " + oldContent));
    let bodyCommon = 0;
    for (const token of fullTokens) if (oldFullTokens.has(token)) bodyCommon++;
    const smallerBodySize = Math.min(fullTokens.size, oldFullTokens.size);
    const bodyContainment = smallerBodySize ? bodyCommon / smallerBodySize : 0;
    // Не считаем общую фамилию или название страны достаточным признаком.
    if (titleCommon >= 3 && (titleContainment >= 0.72 || titleDice >= 0.60)) return true;
    if (titleCommon >= 2 && titleContainment >= 0.85 && bodyContainment >= 0.58) return true;
  }
  return false;
}

// Скрывает повторные политические публикации, сохраняя исходную запись в базе.
async function deduplicatePoliticsNews(env: Env) {
  const since = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString();
  const result = await env.DB.prepare("SELECT id,title,content,published_at FROM news WHERE section='politics' AND processed=1 AND duplicate_of IS NULL AND published_at>=? ORDER BY published_at DESC,id DESC LIMIT 500").bind(since).all();
  const rows: any[] = result.results || [];
  const kept: any[] = [];
  const updates: any[] = [];
  for (const row of rows) {
    let duplicateOf: number | null = null;
    for (const candidate of kept) {
      const diff = Math.abs(new Date(candidate.published_at).getTime() - new Date(row.published_at).getTime());
      if (!Number.isFinite(diff) || diff > 36 * 60 * 60 * 1000) continue;
      if (isSamePoliticsStory(String(row.title || ""), String(row.content || ""), [candidate])) {
        duplicateOf = Number(candidate.id);
        break;
      }
    }
    if (duplicateOf !== null) {
      updates.push(env.DB.prepare("UPDATE news SET duplicate_of=? WHERE id=? AND duplicate_of IS NULL").bind(duplicateOf, row.id));
    } else {
      kept.push(row);
    }
  }
  if (updates.length) await env.DB.batch(updates);
  return { scanned: rows.length, hidden_duplicates: updates.length };
}

// Мягкая очистка: дубликаты не удаляются физически, а связываются с основной записью.
async function deduplicateRecent(env: Env) {
  const since = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString();
  const rowsResult = await env.DB.prepare(
    "SELECT id, title, content, section, published_at FROM news WHERE processed = 1 AND duplicate_of IS NULL AND published_at >= ? ORDER BY published_at DESC, id DESC LIMIT 500"
  ).bind(since).all();
  const rows: any[] = rowsResult.results || [];
  const hidden: number[] = [];
  const kept: any[] = [];
  for (const row of rows) {
    let duplicateOf: number | null = null;
    for (const candidate of kept) {
      if (candidate.section !== row.section) continue;
      const timeDiff = Math.abs(new Date(candidate.published_at).getTime() - new Date(row.published_at).getTime());
      if (!Number.isFinite(timeDiff) || timeDiff > 36 * 60 * 60 * 1000) continue;
      const titleScore = diceSimilarity(row.title, candidate.title);
      const bodyScore = diceSimilarity(row.content, candidate.content);
      const titleTokens = new Set(normalizeForComparison(row.title));
      if (titleTokens.size >= 3 && titleScore >= 0.80) { duplicateOf = candidate.id; break; }
      if (titleTokens.size >= 3 && titleScore >= 0.64 && bodyScore >= 0.58) { duplicateOf = candidate.id; break; }
    }
    if (duplicateOf !== null) {
      await env.DB.prepare("UPDATE news SET duplicate_of = ? WHERE id = ? AND duplicate_of IS NULL").bind(duplicateOf, row.id).run();
      hidden.push(row.id);
    } else {
      kept.push(row);
    }
  }
  return { scanned: rows.length, linked_duplicates: hidden.length };
}

async function translateLegacyTitles(env: Env) {
  if (!env.DEEPSEEK_API_KEY) return { translated: 0, errors: 0 };
  const result = await env.DB.prepare(
    "SELECT id, title, content FROM news WHERE processed = 1 AND duplicate_of IS NULL ORDER BY published_at DESC LIMIT 100"
  ).all();
  let translated = 0;
  let errors = 0;
  for (const row of (result.results || []) as any[]) {
    if (translated + errors >= 3) break;
    const title = String(row.title || "");
    const latin = (title.match(/[A-Za-z]/g) || []).length;
    const cyrillic = (title.match(/[А-Яа-яЁё]/g) || []).length;
    if (latin < 3 || latin <= cyrillic) continue;
    try {
      const response = await fetch("https://api.deepseek.com/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": "Bearer " + env.DEEPSEEK_API_KEY },
        body: JSON.stringify({
          model: "deepseek-flash",
          thinking: { type: "disabled" },
          messages: [{ role: "user", content:
            "Переведи заголовок новости на естественный русский язык. Верни только перевод заголовка, без кавычек и пояснений. Не добавляй фактов.\nЗаголовок: " +
            title + "\nКонтекст новости: " + String(row.content || "").slice(0, 1800)
          }],
          temperature: 0.1,
          max_tokens: 120
        })
      });
      if (!response.ok) { errors++; continue; }
      const data: any = await response.json();
      const translatedTitle = String(data.choices?.[0]?.message?.content || "").trim().replace(/^["'«]|["'»]$/g, "");
      if (translatedTitle && /[А-Яа-яЁё]/.test(translatedTitle)) {
        await env.DB.prepare("UPDATE news SET title = ? WHERE id = ?").bind(translatedTitle, row.id).run();
        translated++;
      }
    } catch (_) { errors++; }
  }
  return { translated, errors };
}

async function retryPending(env: Env) {
  // Старые записи, в которых сохранился только заголовок, нельзя отдавать модели как полноценную новость.
  if (!env.DEEPSEEK_API_KEY) return { attempted: 0, published: 0, sent_to_review: 0, errors: 0, insufficient_source_text: 0 };
  const result = await env.DB.prepare(
    "SELECT id, raw_title, raw_content, source_name FROM news WHERE processed = 0 AND duplicate_of IS NULL AND raw_title IS NOT NULL AND raw_content IS NOT NULL AND length(trim(raw_content)) > 0 AND COALESCE(editorial_status, 'pending') = 'pending' ORDER BY id ASC LIMIT 3"
  ).all();
  let attempted = 0;
  let published = 0;
  let sentToReview = 0;
  let errors = 0;
  let insufficientSourceText = 0;
  for (const row of (result.results || []) as any[]) {
    attempted++;
    const rawTitle = String(row.raw_title || "");
    const rawContent = String(row.raw_content || "");
    if (String(row.source_name || "") && isBantikiSource(String(row.source_name || "")) && isBantikiSensitiveTopic(rawTitle, rawContent)) {
      await env.DB.prepare("UPDATE news SET editorial_status = 'rejected', processed = 0, section = 'review' WHERE id = ?").bind(row.id).run();
      sentToReview++;
      continue;
    }
    if (!isSubstantiveSourceText(rawTitle, rawContent)) {
      await env.DB.prepare("UPDATE news SET editorial_status = 'review', processed = 0, section = 'review' WHERE id = ?").bind(row.id).run();
      sentToReview++;
      insufficientSourceText++;
      continue;
    }
    const ai = await rewriteWithAI(rawTitle, rawContent, env.DEEPSEEK_API_KEY, ["Афиша Daily", "КП Афиша", "The City"].includes(String(row.source_name || "")) ? "afisha" : "news");
    const section = ai.success ? resolveNewsSection(ai.section, rawTitle, rawContent, String(row.source_name || "")) : "review";
    if (ai.success && ai.publish && section !== "review") {
      await env.DB.prepare("UPDATE news SET title = ?, content = ?, category = ?, section = ?, processed = 1, editorial_status = 'published' WHERE id = ?")
        .bind(ai.title, ai.text, ai.category, section, row.id).run();
      published++;
    } else if (ai.success) {
      await env.DB.prepare("UPDATE news SET editorial_status = 'review', processed = 0, section = 'review' WHERE id = ?").bind(row.id).run();
      sentToReview++;
    } else {
      errors++;
      console.error("Pending AI Error:", row.id, ai.error);
    }
  }
  return { attempted, published, sent_to_review: sentToReview, errors, insufficient_source_text: insufficientSourceText };
}


async function reviewPublished(env: Env) {
  if (!env.DEEPSEEK_API_KEY) return { checked: 0, updated: 0, moved_to_review: 0, errors: 0 };
  const result = await env.DB.prepare(
    "SELECT id, raw_title, raw_content, source_name FROM news WHERE processed = 1 AND editorial_status = 'published' AND raw_title IS NOT NULL AND raw_content IS NOT NULL AND (last_reviewed_at IS NULL OR last_reviewed_at < ?) ORDER BY id DESC LIMIT 10"
  ).bind(new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()).all();
  let checked = 0, updated = 0, movedToReview = 0, errors = 0;
  for (const row of (result.results || []) as any[]) {
    const rawTitle = String(row.raw_title || "");
    const rawContent = String(row.raw_content || "");
    if (isBantikiSource(String(row.source_name || "")) && isBantikiSensitiveTopic(rawTitle, rawContent)) {
      await env.DB.prepare("UPDATE news SET processed = 0, editorial_status = 'rejected', section = 'review', last_reviewed_at = CURRENT_TIMESTAMP WHERE id = ?").bind(row.id).run();
      checked++;
      movedToReview++;
      continue;
    }
    if (!isSubstantiveSourceText(rawTitle, rawContent)) {
      await env.DB.prepare("UPDATE news SET processed = 0, editorial_status = 'review', section = 'review', last_reviewed_at = CURRENT_TIMESTAMP WHERE id = ?").bind(row.id).run();
      checked++;
      movedToReview++;
      continue;
    }
    const ai = await rewriteWithAI(rawTitle, rawContent, env.DEEPSEEK_API_KEY, String(row.source_name || "") === "Афиша Daily" ? "afisha" : "news");
    if (!ai.success) { errors++; continue; }
    checked++;
    const section = resolveNewsSection(ai.section, rawTitle, rawContent, String(row.source_name || ""));
    if (!ai.publish || section === "review") {
      await env.DB.prepare("UPDATE news SET processed = 0, editorial_status = 'review', section = 'review', last_reviewed_at = CURRENT_TIMESTAMP WHERE id = ?").bind(row.id).run();
      movedToReview++;
    } else {
      await env.DB.prepare("UPDATE news SET title = ?, content = ?, category = ?, section = ?, last_reviewed_at = CURRENT_TIMESTAMP WHERE id = ?")
        .bind(ai.title, ai.text, ai.category, section, row.id).run();
      updated++;
    }
  }
  return { checked, updated, moved_to_review: movedToReview, errors };
}

async function runMaintenanceOnly(env: Env) {
  await ensureSchema(env);
  const pending = await retryPending(env);
  const reviewed = await reviewPublished(env);
  const titles = await translateLegacyTitles(env);
  const dedup = await deduplicateRecent(env);
  return { maintenance: { pending, reviewed, titles, dedup }, collection: "paused" };
}

async function collectAndProcess(env: Env, target: "bantiki" | "politics" = "bantiki") {
  await ensureSchema(env);
  const messages: any[] = [];
  const twoDaysAgo = new Date();
  twoDaysAgo.setDate(twoDaysAgo.getDate() - 2);

  const clean = (str: string) => {
    if (!str) return "";
    return str.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/<[^>]*>?/gm, '').trim();
  };

  const isPolitics = (text: string) => {
    const lowerText = text.toLowerCase();
    for (const word of POLITICS_BLACKLIST) { if (lowerText.includes(word)) return false; }
    for (const word of POLITICS_MUST_HAVE) { if (lowerText.includes(word)) return true; }
    return false;
  };

  async function processRSS(feeds: any[], section: string) {
    await ensureSchema(env);
    for (const feed of feeds) {
      try {
        const response = await fetch(feed.url, { headers: { "User-Agent": "Mozilla/5.0" } });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const text = await response.text();
        const items = text.match(/<item>[\s\S]*?<\/item>/g) || [];
        let added = 0, filtered = 0, aiErrors = 0, lowScore = 0, duplicates = 0;
        // Сканируем до 10 заголовков, но полностью обрабатываем не более 4 новых кандидатов за запуск.
        // Это ограничивает внешние fetch/AI-запросы и сохраняет запас по subrequests.
        const MAX_CANDIDATES_PER_FEED = 10;
        const MAX_NEW_CANDIDATES_PER_FEED = 2;
        const candidateItems = items.slice(0, MAX_CANDIDATES_PER_FEED).map((item) => {
          const linkMatch = item.match(/<link>(.*?)<\/link>/);
          return linkMatch ? clean(linkMatch[1]) : "";
        }).filter(Boolean);
        const existingUrls = new Set<string>();
        if (candidateItems.length) {
          const placeholders = candidateItems.map(() => "?").join(",");
          const existing = await env.DB.prepare(
            `SELECT source_url FROM news WHERE source_url IN (${placeholders})`
          ).bind(...candidateItems).all();
          for (const row of (existing.results || []) as any[]) existingUrls.add(String(row.source_url));
        }
        const recentExisting = await env.DB.prepare(
          "SELECT title, content FROM news WHERE section = ? AND published_at >= ? AND processed = 1 ORDER BY published_at DESC LIMIT 250"
        ).bind(section, new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString()).all();
        const seenLinks = new Set<string>();
        let processedCandidates = 0;
        const insertStatements: any[] = [];
        for (let i = 0; i < items.length && i < MAX_CANDIDATES_PER_FEED; i++) {
          const item = items[i];
          const titleMatch = item.match(/<title>(.*?)<\/title>/);
          const linkMatch = item.match(/<link>(.*?)<\/link>/);
          const descMatch = item.match(/<description>([\s\S]*?)<\/description>/);
          const encodedMatch = item.match(/<(?:content:encoded|encoded)>([\s\S]*?)<\/(?:content:encoded|encoded)>/i);
          const dateMatch = item.match(/<pubDate>(.*?)<\/pubDate>/);
          if (!titleMatch || !linkMatch) continue;
          const title = clean(titleMatch[1]);
          const link = clean(linkMatch[1]);
          const description = encodedMatch ? clean(encodedMatch[1]) : (descMatch ? clean(descMatch[1]) : "");
          const pubDateStr = dateMatch ? clean(dateMatch[1]) : new Date().toISOString();
          const pubDate = new Date(pubDateStr);
          if (!Number.isFinite(pubDate.getTime()) || pubDate < twoDaysAgo || !link || !title) continue;
          if (existingUrls.has(link) || seenLinks.has(link)) { duplicates++; continue; }
          seenLinks.add(link);
          if (isSameStory(title, description || title, recentExisting.results || [])) { duplicates++; continue; }
          if (processedCandidates >= MAX_NEW_CANDIDATES_PER_FEED) continue;
          processedCandidates++;
          let sourceText = description;
          if (sourceText.length < 1200) {
            const articleText = await fetchFullArticleText(link);
            if (articleText.length > sourceText.length) sourceText = articleText;
          }
          if (!isSubstantiveSourceText(title, sourceText)) { filtered++; continue; }
          if (section === "bantiki" && isBantikiSensitiveTopic(title, sourceText)) { filtered++; continue; }

          if (section === "bantiki") {
            if (!env.DEEPSEEK_API_KEY) { aiErrors++; continue; }
            const aiResult = await rewriteWithAI(title, sourceText, env.DEEPSEEK_API_KEY, "news");
            if (!aiResult.success) { aiErrors++; console.error("Bantiki scoring error:", aiResult.error); continue; }
            const finalSection = resolveNewsSection(aiResult.section, title, sourceText, feed.source);
            const score = Number(aiResult.interest_score);
            if (finalSection !== "bantiki" || !aiResult.publish || !Number.isFinite(score) || score < 55) {
              lowScore++;
              continue;
            }
            insertStatements.push(env.DB.prepare(
              "INSERT INTO news (title,content,raw_title,raw_content,source_url,source_name,category,section,published_at,processed,editorial_status,interest_score,interest_breakdown,score_version) VALUES (?,?,?,?,?,?,?,'bantiki',?,1,'published',?,?,?)"
            ).bind(aiResult.title, aiResult.text, title, sourceText, link, feed.source, aiResult.category, pubDate.toISOString(), score, JSON.stringify(aiResult.interest_breakdown || {}), "bantiki-v1"));
            added++;
            continue;
          }

          const insertResult = await env.DB.prepare(
            "INSERT INTO news (title, content, raw_title, raw_content, source_url, source_name, category, section, published_at, processed, editorial_status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'pending')"
          ).bind(title, sourceText || title, title, sourceText, link, feed.source, feed.cat, section, pubDate.toISOString()).run();
          const newId = insertResult.meta.last_row_id;
          if (env.DEEPSEEK_API_KEY) {
            const aiResult = await rewriteWithAI(title, sourceText, env.DEEPSEEK_API_KEY, section === "afisha" ? "afisha" : "news");
            const finalSection = aiResult.success ? resolveNewsSection(aiResult.section, title, sourceText, feed.source) : "review";
            if (aiResult.success && aiResult.publish && finalSection !== "review") {
              await env.DB.prepare("UPDATE news SET title = ?, content = ?, category = ?, section = ?, processed = 1, editorial_status = 'published' WHERE id = ?")
                .bind(aiResult.title, aiResult.text, aiResult.category, finalSection, newId).run();
            } else if (aiResult.success) {
              await env.DB.prepare("UPDATE news SET editorial_status = 'review', processed = 0, section = 'review' WHERE id = ?").bind(newId).run();
            } else {
              aiErrors++;
              console.error("AI Error:", aiResult.error);
            }
          } else {
            await env.DB.prepare("UPDATE news SET editorial_status = 'review', section = 'review' WHERE id = ?").bind(newId).run();
          }
          added++;
        }
        if (insertStatements.length) await env.DB.batch(insertStatements);
        messages.push({ feed: feed.source, section, added, filtered, below_55_or_wrong_section: lowScore, duplicates, aiErrors, candidates_checked: Math.min(items.length, MAX_CANDIDATES_PER_FEED), candidates_processed: processedCandidates, max_new_candidates: MAX_NEW_CANDIDATES_PER_FEED, feed_items: items.length });
      } catch (error: any) {
        messages.push({ feed: feed.source, section, error: error.message });
      }
    }
  }

  // Один вызов обрабатывает одну ленту выбранного раздела.
  // Отдельные индексы не дают политике и «Бантикам» влиять друг на друга.
  const feeds = target === "politics" ? RSS_POLITICS : RSS_BANTIKI;
  const stateKey = target === "politics" ? "politics_feed_index" : "bantiki_feed_index";
  const state = await env.DB.prepare("SELECT value FROM collection_state WHERE key = ?").bind(stateKey).first();
  const feedIndex = Number(state?.value || 0) % feeds.length;
  const feedsPerInvocation = target === "bantiki" ? 2 : 1;
  const selectedFeeds = Array.from({ length: feedsPerInvocation }, (_, index) => feeds[(feedIndex + index) % feeds.length]);
  const nextFeedIndex = (feedIndex + feedsPerInvocation) % feeds.length;
  await env.DB.prepare(
    "INSERT INTO collection_state (key, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP"
  ).bind(stateKey, String(nextFeedIndex)).run();

  await processRSS(selectedFeeds, target);
  messages.push({
    other_sections: "paused",
    batch: "one_feed_per_invocation",
    section: target,
    current_feed_index: feedIndex,
    feeds_processed: selectedFeeds.map(feed => feed.source),
    next_feed_index: nextFeedIndex,
    next_feed: feeds[nextFeedIndex].source
  });

  // Обслуживаем только небольшую очередь. Повторная AI-проверка уже опубликованных
  // новостей и массовый перевод старых заголовков не запускаются при каждом сборе.
  const pending = await retryPending(env);
  const dedup = await deduplicateRecent(env);
  messages.push({ maintenance: { pending, dedup } });
  return messages;
}
