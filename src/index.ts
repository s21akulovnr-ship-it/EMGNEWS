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
            duplicate_of INTEGER DEFAULT NULL,
            UNIQUE(source_url)
          )
        `).run();
        try { await env.DB.prepare("ALTER TABLE news ADD COLUMN duplicate_of INTEGER DEFAULT NULL").run(); } catch (_) { /* колонка уже существует */ }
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
        const { results } = await env.DB.prepare(
          "SELECT * FROM news WHERE section = ? AND processed = 1 AND duplicate_of IS NULL ORDER BY published_at DESC, id DESC LIMIT ? OFFSET ?"
        ).bind(section, limit, offset).all();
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


let schemaReady = false;
async function ensureSchema(env: Env) {
  if (schemaReady) return;
  try {
    await env.DB.prepare("ALTER TABLE news ADD COLUMN duplicate_of INTEGER DEFAULT NULL").run();
  } catch (_) {
    // Колонка уже существует.
  }
  schemaReady = true;
}

async function rewriteWithAI(title: string, description: string, apiKey: string): Promise<{ success: boolean, title: string, text: string, error?: string }> {
  const prompt = `Ты — редактор новостной редакции «ЭФИР». Подготовь полноценный новостной сюжет на русском языке из 6–7 содержательных предложений.
СТРОГИЕ ПРАВИЛА:
1. Не используй внешние знания, догадки, типичные для новостей детали или предположения. Если факт прямо не указан в исходнике, его нельзя включать.
2. Используй ИСКЛЮЧИТЕЛЬНО факты из предоставленного заголовка и текста источника. Ничего не додумывай и не добавляй фоновые сведения от себя.
3. Сохраняй имена, должности, даты, числа, географию, причинно-следственные связи и степень достоверности утверждений.
4. Если исходный материал на иностранном языке — обязательно переведи его на естественный русский язык, не оставляя иностранные фразы без необходимости.
5. Не повторяй одну мысль разными словами, не добавляй оценок, прогнозов, предположений и неподтверждённых деталей.
6. Если исходник слишком короткий для 6–7 предложений, напиши столько содержательных предложений, сколько позволяют факты. Не заполняй объём выдумками.
7. Переведи заголовок на русский, если он иностранный. Верни результат строго в формате: первая строка — готовый русский заголовок, со второй строки — текст сюжета. Не добавляй метки «Заголовок» или пояснения.
Заголовок источника: ${title}
Материал источника: ${description}`;

  try {
    const response = await fetch('https://api.deepseek.com/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: 'deepseek-flash',
            thinking: { type: 'disabled' },
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.2,
        max_tokens: 650
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      return { success: false, text: "", error: `HTTP ${response.status}: ${errorText}` };
    }
    
    const data = await response.json();
    const output = String(data.choices?.[0]?.message?.content || "").trim();
    const lines = output.split(/\r?\n/);
    const translatedTitle = (lines.shift() || title).replace(/^Заголовок:\s*/i, "").trim() || title;
    const story = lines.join("\n").trim();
    return { success: true, title: translatedTitle, text: story || output };
  } catch (e: any) {
    return { success: false, text: "", error: e.message };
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
  if (!env.DEEPSEEK_API_KEY) return { retried: 0, errors: 0 };
  const result = await env.DB.prepare(
    "SELECT id, title, content FROM news WHERE processed = 0 AND duplicate_of IS NULL ORDER BY id ASC LIMIT 3"
  ).all();
  let retried = 0;
  let errors = 0;
  for (const row of (result.results || []) as any[]) {
    const ai = await rewriteWithAI(String(row.title || ""), String(row.content || ""), env.DEEPSEEK_API_KEY);
    if (ai.success) {
      await env.DB.prepare("UPDATE news SET title = ?, content = ?, processed = 1 WHERE id = ?").bind(ai.title, ai.text, row.id).run();
      retried++;
    } else errors++;
  }
  return { retried, errors };
}

async function collectAndProcess(env: Env) {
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
          const descMatch = item.match(/<description>([\s\S]*?)<\/description>/);
          const encodedMatch = item.match(/<(?:content:encoded|encoded)>([\s\S]*?)<\/(?:content:encoded|encoded)>/i);
          const dateMatch = item.match(/<pubDate>(.*?)<\/pubDate>/);

          if (titleMatch && linkMatch) {
            const title = clean(titleMatch[1]);
            const link = clean(linkMatch[1]);
            const description = encodedMatch ? clean(encodedMatch[1]) : (descMatch ? clean(descMatch[1]) : "");
            const pubDateStr = dateMatch ? clean(dateMatch[1]) : new Date().toISOString();
            const pubDate = new Date(pubDateStr);

            if (pubDate < twoDaysAgo) continue;
            if (!link || !title) continue;

            if (section === 'politics') {
              if (!isPolitics(title)) { filtered++; continue; }
            }

            const exactExisting = await env.DB.prepare("SELECT id FROM news WHERE source_url = ? LIMIT 1").bind(link).first();
            const recentExisting = await env.DB.prepare(
              "SELECT title, content FROM news WHERE section = ? AND published_at >= ? AND processed = 1 ORDER BY published_at DESC LIMIT 250"
            ).bind(section, new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString()).all();
            const duplicate = !!exactExisting || isSameStory(title, description || title, recentExisting.results || []);

            if (!duplicate) {
              const insertResult = await env.DB.prepare(
                "INSERT INTO news (title, content, source_url, source_name, category, section, published_at, processed) VALUES (?, ?, ?, ?, ?, ?, ?, 0)"
              ).bind(title, description || title, link, feed.source, feed.cat, section, pubDate.toISOString()).run();
              
              const newId = insertResult.meta.last_row_id;

              if (env.DEEPSEEK_API_KEY && env.DEEPSEEK_API_KEY !== "") {
                const aiResult = await rewriteWithAI(title, description || title, env.DEEPSEEK_API_KEY);
                if (aiResult.success) {
                  await env.DB.prepare("UPDATE news SET title = ?, content = ?, processed = 1 WHERE id = ?").bind(aiResult.title, aiResult.text, newId).run();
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

  const pending = await retryPending(env);
  const titles = await translateLegacyTitles(env);
  const dedup = await deduplicateRecent(env);
  messages.push({ maintenance: { pending, titles, dedup } });
  return messages;
}
