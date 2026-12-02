export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
}

const RSS_BANTIKI = [
  { url: "https://www.sciencedaily.com/rss/top/science.xml", source: "ScienceDaily", cat: "Наука" },
  { url: "https://www.sciencedaily.com/rss/strange_offbeat.xml", source: "ScienceDaily", cat: "Удивительное" },
  { url: "https://www.nasa.gov/rss/dyn/breaking_news.rss", source: "NASA", cat: "Космос" },
  { url: "https://api.quantamagazine.org/feed/", source: "Quanta", cat: "Наука" },
  { url: "https://daily.afisha.ru/export/rss/google_newsstand/", source: "Афиша Daily", cat: "Культура" },
  { url: "https://gorillagazette.co.uk/feed.xml", source: "Gorilla Gazette", cat: "Удивительное" },
  { url: "https://www.atlasobscura.com/feeds/latest", source: "Atlas Obscura", cat: "Удивительное" },
  { url: "https://www.mentalfloss.com/rss.xml", source: "Mental Floss", cat: "Удивительное" }
];

const RSS_POLITICS = [
  { url: "http://tass.ru/rss/v2.xml", source: "ТАСС", cat: "Политика" },
  { url: "https://ria.ru/export/rss2/archive/index.xml", source: "РИА Новости", cat: "Политика" },
  { url: "https://lenta.ru/rss/news", source: "Лента.ру", cat: "Политика" },
  { url: "https://www.interfax.ru/rss.asp", source: "Интерфакс", cat: "Политика" }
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

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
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
            UNIQUE(source_url)
          )
        `).run();
        return new Response("Таблица обновлена!");
      } catch (e: any) {
        return new Response("Ошибка: " + e.message, { status: 500 });
      }
    }

    if (url.pathname === '/api/news') {
      try {
        const section = url.searchParams.get('section') || 'bantiki';
        const { results } = await env.DB.prepare(
          "SELECT * FROM news WHERE section = ? ORDER BY published_at DESC LIMIT 20"
        ).bind(section).all();
        return new Response(JSON.stringify(results), {
          headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
        });
      } catch (e: any) {
        return new Response(JSON.stringify({ error: e.message }), {
          status: 500, headers: { "Content-Type": "application/json" }
        });
      }
    }

    if (url.pathname === '/api/collect') {
      try {
        const results = await collectNews(env);
        return new Response(JSON.stringify({ success: true, results }), {
          headers: { "Content-Type": "application/json" }
        });
      } catch (e: any) {
        return new Response(JSON.stringify({ error: e.message }), {
          status: 500, headers: { "Content-Type": "application/json" }
        });
      }
    }

    try {
      return await env.ASSETS.fetch(request);
    } catch (e) {
      return new Response("Not found", { status: 404 });
    }
  },

  async scheduled(event: ScheduledEvent, env: Env, ctx: ExecutionContext): Promise<void> {
    await collectNews(env);
  }
};

async function collectNews(env: Env) {
  const messages: any[] = [];
  const twoDaysAgo = new Date();
  twoDaysAgo.setDate(twoDaysAgo.getDate() - 2);

  const clean = (str: string) => {
    if (!str) return "";
    return str
      .replace(/<!\[CDATA\[|\]\]>/g, '')
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/<[^>]*>?/gm, '')
      .trim();
  };

  const isPolitics = (text: string) => {
    const lowerText = text.toLowerCase();
    for (const word of POLITICS_BLACKLIST) {
      if (lowerText.includes(word)) return false;
    }
    for (const word of POLITICS_MUST_HAVE) {
      if (lowerText.includes(word)) return true;
    }
    return false;
  };

  // Новая функция: скачивает страницу и вытаскивает текст
  async function fetchArticleText(url: string): Promise<string> {
    try {
      const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
      if (!res.ok) return "";
      const html = await res.text();

      // Убираем скрипты, стили, меню, футеры
      let text = html
        .replace(/<script[\s\S]*?<\/script>/gi, '')
        .replace(/<style[\s\S]*?<\/style>/gi, '')
        .replace(/<nav[\s\S]*?<\/nav>/gi, '')
        .replace(/<header[\s\S]*?<\/header>/gi, '')
        .replace(/<footer[\s\S]*?<\/footer>/gi, '')
        .replace(/<aside[\s\S]*?<\/aside>/gi, '');

      // Пытаемся найти основной блок (article, main, или div с большим текстом)
      let mainContent = "";
      const articleMatch = text.match(/<article[\s\S]*?<\/article>/i);
      if (articleMatch) {
        mainContent = articleMatch[0];
      } else {
        const mainMatch = text.match(/<main[\s\S]*?<\/main>/i);
        if (mainMatch) {
          mainContent = mainMatch[0];
        } else {
          // Если нет article/main, берем все параграфы
          mainContent = text;
        }
      }

      // Вытаскиваем текст из параграфов
      const paragraphs = mainContent.match(/<p[^>]*>([\s\S]*?)<\/p>/gi) || [];
      let fullText = "";
      for (const p of paragraphs) {
        const cleaned = clean(p);
        if (cleaned.length > 30) {
          fullText += cleaned + "\n";
        }
        if (fullText.length > 800) break; // Ограничиваем 800 символами
      }

      return fullText.trim();
    } catch (e) {
      return "";
    }
  }

  async function processRSS(feeds: any[], section: string) {
    for (const feed of feeds) {
      try {
        const response = await fetch(feed.url, { headers: { "User-Agent": "Mozilla/5.0" } });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        
        const text = await response.text();
        const items = text.match(/<item>[\s\S]*?<\/item>/g) || [];
        
        let added = 0;
        let filtered = 0;
        for (const item of items) {
          const titleMatch = item.match(/<title>(.*?)<\/title>/);
          const linkMatch = item.match(/<link>(.*?)<\/link>/);
          const descMatch = item.match(/<description>(.*?)<\/description>/);
          const dateMatch = item.match(/<pubDate>(.*?)<\/pubDate>/);

          if (titleMatch && linkMatch) {
            const title = clean(titleMatch[1]);
            const link = clean(linkMatch[1]);
            let description = descMatch ? clean(descMatch[1]) : "";
            const pubDateStr = dateMatch ? clean(dateMatch[1]) : new Date().toISOString();
            const pubDate = new Date(pubDateStr);

            if (pubDate < twoDaysAgo) continue;
            if (!link || !title) continue;

            if (section === 'politics') {
              const fullText = `${title} ${description}`;
              if (!isPolitics(fullText)) {
                filtered++;
                continue;
              }
            }

            // Если описание короткое — идем на сайт за текстом
            if (description.length < 50) {
              description = await fetchArticleText(link);
              // Если и там пусто — пропускаем
              if (description.length < 50) {
                filtered++;
                continue;
              }
            }

            const existing = await env.DB.prepare(
              "SELECT id FROM news WHERE source_url = ? OR title = ?"
            ).bind(link, title).first();

            if (!existing) {
              await env.DB.prepare(
                "INSERT INTO news (title, content, source_url, source_name, category, section, published_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
              ).bind(title, description, link, feed.source, feed.cat, section, pubDate.toISOString()).run();
              added++;
            }
          }
        }
        messages.push({ feed: feed.source, section, added, filtered, total: items.length });
      } catch (error: any) {
        messages.push({ feed: feed.source, section, error: error.message });
      }
    }
  }

  await processRSS(RSS_BANTIKI, 'bantiki');
  await processRSS(RSS_POLITICS, 'politics');

  return messages;
}
