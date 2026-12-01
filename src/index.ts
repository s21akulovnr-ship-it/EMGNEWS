export interface Env {
  DB: D1Database;
}

// Расширенный список источников для Бантиков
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

    // API для получения новостей
    if (url.pathname === '/api/news') {
      try {
        const { results } = await env.DB.prepare(
          "SELECT * FROM news ORDER BY published_at DESC LIMIT 20"
        ).all();
        
        return new Response(JSON.stringify(results), {
          headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
        });
      } catch (e) {
        return new Response(JSON.stringify({ error: "DB error" }), {
          status: 500, headers: { "Content-Type": "application/json" }
        });
      }
    }

    // Отдаем index.html
    try {
      return await env.ASSETS.fetch(request);
    } catch (e) {
      return new Response("Not found", { status: 404 });
    }
  },

  async scheduled(event: ScheduledEvent, env: Env, ctx: ExecutionContext): Promise<void> {
    console.log("Начинаем сбор новостей...");
    
    // Граница: 2 дня назад (как в твоих правилах)
    const twoDaysAgo = new Date();
    twoDaysAgo.setDate(twoDaysAgo.getDate() - 2);

    for (const feed of RSS_FEEDS) {
      try {
        const response = await fetch(feed.url);
        const text = await response.text();
        const items = text.match(/<item>[\s\S]*?<\/item>/g) || [];
        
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

            // Проверка на возраст (не старше 2 дней)
            if (pubDate < twoDaysAgo) continue;

            // Проверка на дубликаты
            const existing = await env.DB.prepare(
              "SELECT id FROM news WHERE source_url = ? OR title = ?"
            ).bind(link, title).first();

            if (!existing) {
              await env.DB.prepare(
                "INSERT INTO news (title, content, source_url, source_name, category, published_at) VALUES (?, ?, ?, ?, ?, ?)"
              ).bind(title, description, link, feed.source, feed.cat, pubDate.toISOString()).run();
              
              console.log(`Добавлена новость: ${title}`);
            }
          }
        }
      } catch (error) {
        console.error(`Ошибка при чтении ${feed.url}:`, error);
      }
    }
  }
};
