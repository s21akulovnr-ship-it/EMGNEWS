export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
}

// Бантики (RSS)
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

// Политика (Российские RSS)
const RSS_POLITICS = [
  { url: "http://tass.ru/rss/v2.xml", source: "ТАСС", cat: "Политика" },
  { url: "https://ria.ru/export/rss2/archive/index.xml", source: "РИА Новости", cat: "Политика" },
  { url: "https://iz.ru/xml/rss/news.xml", source: "Известия", cat: "Политика" },
  { url: "https://lenta.ru/rss/news", source: "Лента.ру", cat: "Политика" },
  { url: "https://www.interfax.ru/rss.asp", source: "Интерфакс", cat: "Политика" }
];

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // Инициализация базы данных (добавляем колонку section, если её нет)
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
        return new Response("Таблица обновлена (добавлено поле section)!");
      } catch (e: any) {
        return new Response("Ошибка: " + e.message, { status: 500 });
      }
    }

    // Получение новостей по разделу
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

    // Сбор новостей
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

  // Функция для обработки RSS
  async function processRSS(feeds: any[], section: string) {
    for (const feed of feeds) {
      try {
        const response = await fetch(feed.url, { headers: { "User-Agent": "Mozilla/5.0 (compatible; EMGNewsBot/1.0)" } });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        
        const text = await response.text();
        const items = text.match(/<item>[\s\S]*?<\/item>/g) || [];
        
        let added = 0;
        for (const item of items) {
          const titleMatch = item.match(/<title>(.*?)<\/title>/);
          const linkMatch = item.match(/<link>(.*?)<\/link>/);
          const descMatch = item.match(/<description>(.*?)<\/description>/);
          const dateMatch = item.match(/<pubDate>(.*?)<\/pubDate>/);

          if (titleMatch && linkMatch) {
            const title = titleMatch[1].replace(/<!\[CDATA\[|\]\]>/g, '').trim();
            const link = linkMatch[1].trim();
            const description = descMatch ? descMatch[1].replace(/<!\[CDATA\[|\]\]>/g, '').trim() : "";
            const pubDateStr = dateMatch ? dateMatch[1] : new Date().toISOString();
            const pubDate = new Date(pubDateStr);

            if (pubDate < twoDaysAgo) continue;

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
        messages.push({ feed: feed.source, section, added, total: items.length });
      } catch (error: any) {
        messages.push({ feed: feed.source, section, error: error.message });
      }
    }
  }

  await processRSS(RSS_BANTIKI, 'bantiki');
  await processRSS(RSS_POLITICS, 'politics');

  return messages;
}
