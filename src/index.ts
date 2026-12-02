export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  DEEPSEEK_API_KEY: string;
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
            processed INTEGER DEFAULT 0,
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

    if (url.pathname === '/api/collect') {
      try {
        const results = await collectAndProcess(env);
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
    await collectAndProcess(env);
  }
};

async function rewriteWithAI(title: string, description: string, apiKey: string): Promise<{ success: boolean, text: string, error?: string }> {
  const prompt = `Ты — редактор радио «ЭФИР». Напиши короткую новость (6-7 строк) на основе этого заголовка и текста. Пиши живым, но сухим языком, без воды. Текст должен отличаться от исходника. Верни только готовый текст.
Заголовок: ${title}
Текст: ${description}`;

  try {
    const response = await fetch('https://api.deepseek.com/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: 'deepseek-flash',
            thinking: { type: 'disabled' },
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.7,
        max_tokens: 300
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      return { success: false, text: "", error: `HTTP ${response.status}: ${errorText}` };
    }
    
    const data = await response.json();
    return { success: true, text: data.choices[0].message.content.trim() };
  } catch (e: any) {
    return { success: false, text: "", error: e.message };
  }
}

async function collectAndProcess(env: Env) {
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
    for (const feed of feeds) {
      try {
        const response = await fetch(feed.url, { headers: { "User-Agent": "Mozilla/5.0" } });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        
        const text = await response.text();
        const items = text.match(/<item>[\s\S]*?<\/item>/g) || [];
        
        let added = 0;
        let filtered = 0;
        let aiErrors = 0;
        const MAX_ITEMS_PER_FEED = 2; 

        for (let i = 0; i < items.length && i < MAX_ITEMS_PER_FEED; i++) {
          const item = items[i];
          const titleMatch = item.match(/<title>(.*?)<\/title>/);
          const linkMatch = item.match(/<link>(.*?)<\/link>/);
          const descMatch = item.match(/<description>(.*?)<\/description>/);
          const dateMatch = item.match(/<pubDate>(.*?)<\/pubDate>/);

          if (titleMatch && linkMatch) {
            const title = clean(titleMatch[1]);
            const link = clean(linkMatch[1]);
            const description = descMatch ? clean(descMatch[1]) : "";
            const pubDateStr = dateMatch ? clean(dateMatch[1]) : new Date().toISOString();
            const pubDate = new Date(pubDateStr);

            if (pubDate < twoDaysAgo) continue;
            if (!link || !title) continue;

            if (section === 'politics') {
              if (!isPolitics(title)) { filtered++; continue; }
            }

            const titlePrefix = title.substring(0, 30).toLowerCase();
            const existing = await env.DB.prepare(
              "SELECT id FROM news WHERE source_url = ? OR LOWER(SUBSTR(title, 1, 30)) = ?"
            ).bind(link, titlePrefix).first();

            if (!existing) {
              const insertResult = await env.DB.prepare(
                "INSERT INTO news (title, content, source_url, source_name, category, section, published_at, processed) VALUES (?, ?, ?, ?, ?, ?, ?, 0)"
              ).bind(title, description || title, link, feed.source, feed.cat, section, pubDate.toISOString()).run();
              
              const newId = insertResult.meta.last_row_id;

              if (env.DEEPSEEK_API_KEY && env.DEEPSEEK_API_KEY !== "") {
                const aiResult = await rewriteWithAI(title, description || title, env.DEEPSEEK_API_KEY);
                if (aiResult.success) {
                  await env.DB.prepare("UPDATE news SET title = ?, content = ?, processed = 1 WHERE id = ?").bind(title, aiResult.text, newId).run();
                } else {
                  aiErrors++;
                  console.error("AI Error:", aiResult.error);
                }
              }
              added++;
            }
          }
        }
        messages.push({ feed: feed.source, section, added, filtered, aiErrors, total: items.length });
      } catch (error: any) {
        messages.push({ feed: feed.source, section, error: error.message });
      }
    }
  }

  await processRSS(RSS_BANTIKI, 'bantiki');
  await processRSS(RSS_POLITICS, 'politics');

  return messages;
}
