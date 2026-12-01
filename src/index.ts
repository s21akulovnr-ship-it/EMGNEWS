export interface Env {
  DB: D1Database;
}

const RSS_FEEDS = [
  { url: "https://www.sciencedaily.com/rss/top/science.xml", source: "ScienceDaily", cat: "Наука" },
  { url: "https://www.sciencedaily.com/rss/strange_offbeat.xml", source: "ScienceDaily", cat: "Удивительное" },
  { url: "https://www.nasa.gov/rss/dyn/breaking_news.rss", source: "NASA", cat: "Космос" },
  { url: "https://api.quantamagazine.org/feed/", source: "Quanta", cat: "Наука" },
  { url: "https://www.atlasobscura.com/feeds/latest", source: "Atlas Obscura", cat: "Удивительное" },
  { url: "https://www.mentalfloss.com/rss.xml", source: "Mental Floss", cat: "Удивительное" },
  { url: "https://www.iflscience.com/rss", source: "IFLScience", cat: "Наука" }
];

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // 1. Проверка соединения и создание таблицы (при первом запуске)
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
            published_at DATETIME NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(source_url)
          )
        `).run();
        return new Response("Таблица успешно создана или уже существует!");
      } catch (e: any) {
        return new Response("Ошибка при создании таблицы: " + e.message, { status: 500 });
      }
    }

    // 2. Получение новостей
    if (url.pathname === '/api/news') {
      try {
        const { results } = await env.DB.prepare(
          "SELECT * FROM news ORDER BY published_at DESC LIMIT 20"
        ).all();
        
        return new Response(JSON.stringify(results), {
          headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
        });
      } catch (e: any) {
        return new Response(JSON.stringify({ error: e.message }), {
          status: 500, headers: { "Content-Type": "application/json" }
        });
      }
    }

    // 3. Принудительный запуск сбора (для теста)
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

    // 4. Отдаем index.html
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

// Функция сбора новостей
async function collectNews(env: Env) {
  const messages = [];
  const twoDaysAgo = new Date();
  twoDaysAgo.setDate(twoDaysAgo.getDate() - 2);

  for (const feed of RSS_FEEDS) {
    try {
      const response = await fetch(feed.url, { headers: { "User-Agent": "EMGNewsBot/1.0" } });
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
              "INSERT INTO news (title, content, source_url, source_name, category, published_at) VALUES (?, ?, ?, ?, ?, ?)"
            ).bind(title, description, link, feed.source, feed.cat, pubDate.toISOString()).run();
            added++;
          }
        }
      }
      messages.push({ feed: feed.source, added, total: items.length });
    } catch (error: any) {
      messages.push({ feed: feed.source, error: error.message });
    }
  }
  return messages;
}
