export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
}

// ... (списки RSS_BANTIKI и RSS_POLITICS остаются без изменений)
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

// ... (POLITICS_MUST_HAVE и POLITICS_BLACKLIST остаются)

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    // ... (код fetch остается без изменений)
    const url = new URL(request.url);
    if (url.pathname === '/api/init') { /* ... */ }
    if (url.pathname === '/api/news') { /* ... */ }
    if (url.pathname === '/api/collect') {
      try {
        const results = await collectNews(env);
        return new Response(JSON.stringify({ success: true, results }), { headers: { "Content-Type": "application/json" } });
      } catch (e: any) {
        return new Response(JSON.stringify({ error: e.message }), { status: 500, headers: { "Content-Type": "application/json" } });
      }
    }
    try { return await env.ASSETS.fetch(request); } catch (e) { return new Response("Not found", { status: 404 }); }
  },
  async scheduled(event: ScheduledEvent, env: Env, ctx: ExecutionContext): Promise<void> {
    await collectNews(env);
  }
};

// --- ФУНКЦИЯ ПЕРЕВОДА ---
async function translateText(text: string, targetLang: string = 'ru'): Promise<string> {
  try {
    // Неофициальный endpoint Google
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${targetLang}&dt=t&q=${encodeURIComponent(text)}`;
    const response = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
    if (!response.ok) return text; // Если ошибка - возвращаем оригинал
    const data = await response.json();
    // Парсим ответ Google (он приходит в виде вложенных массивов)
    if (data && data[0] && data[0][0] && data[0][0][0]) {
      return data[0][0][0];
    }
    return text;
  } catch (e) {
    return text; // В случае ошибки возвращаем оригинал
  }
}

async function collectNews(env: Env) {
  const messages: any[] = [];
  const twoDaysAgo = new Date();
  twoDaysAgo.setDate(twoDaysAgo.getDate() - 2);

  const clean = (str: string) => { /* ... */ return str; }; // (оставляем как было)
  const isPolitics = (text: string) => { /* ... */ return false; }; // (оставляем как было)

  async function processRSS(feeds: any[], section: string) {
    for (const feed of feeds) {
      try {
        const response = await fetch(feed.url, { headers: { "User-Agent": "Mozilla/5.0" } });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        
        const text = await response.text();
        const items = text.match(/<item>[\s\S]*?<\/item>/g) || [];
        
        let added = 0;
        let filtered = 0;
        const MAX_ITEMS_PER_FEED = 10; // Ограничиваем, чтобы не превысить лимиты

        for (let i = 0; i < items.length && i < MAX_ITEMS_PER_FEED; i++) {
          const item = items[i];
          const titleMatch = item.match(/<title>(.*?)<\/title>/);
          const linkMatch = item.match(/<link>(.*?)<\/link>/);
          const dateMatch = item.match(/<pubDate>(.*?)<\/pubDate>/);

          if (titleMatch && linkMatch) {
            let title = clean(titleMatch[1]);
            const link = clean(linkMatch[1]);
            const pubDateStr = dateMatch ? clean(dateMatch[1]) : new Date().toISOString();
            const pubDate = new Date(pubDateStr);

            if (pubDate < twoDaysAgo) continue;
            if (!link || !title) continue;

            if (section === 'politics') {
              if (!isPolitics(title)) { filtered++; continue; }
            }

            // ПЕРЕВОДИМ ЗАГОЛОВОК (только для бантиков, где текст английский)
            if (section === 'bantiki') {
              title = await translateText(title, 'ru');
            }

            // Проверка на дубли (по первым 30 символам)
            const titlePrefix = title.substring(0, 30).toLowerCase();
            const existing = await env.DB.prepare(
              "SELECT id FROM news WHERE source_url = ? OR LOWER(SUBSTR(title, 1, 30)) = ?"
            ).bind(link, titlePrefix).first();

            if (!existing) {
              // Сохраняем переведенный заголовок
              await env.DB.prepare(
                "INSERT INTO news (title, content, source_url, source_name, category, section, published_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
              ).bind(title, "", link, feed.source, feed.cat, section, pubDate.toISOString()).run();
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
