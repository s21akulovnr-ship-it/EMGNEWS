<!DOCTYPE html>
<html lang="ru">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>ЭФИР — Бантики</title>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Playfair+Display:wght@600;700&display=swap" rel="stylesheet">
    <style>
        :root {
            --bg: #0a1628; --surface: #16273d; --text: #f0f4f8; --text-muted: #8ba3c0; --accent: #e63946;
            --font-sans: 'Inter', sans-serif; --font-serif: 'Playfair Display', serif; --radio-font: 'Times New Roman', serif;
        }
        body { background: var(--bg); color: var(--text); font-family: var(--font-sans); margin: 0; padding: 0; }
        header { background: #111f33; padding: 20px; border-bottom: 1px solid #1e3350; display: flex; align-items: center; justify-content: space-between;}
        .logo { font-size: 24px; font-weight: 700; }
        .logo span { color: var(--accent); }
        .nav { display: flex; gap: 15px; overflow-x: auto; padding: 15px 20px; background: #0d1b2a; border-bottom: 1px solid #1e3350; }
        .nav a { color: var(--text-muted); text-decoration: none; font-size: 14px; white-space: nowrap; }
        .nav a.active { color: var(--accent); border-bottom: 2px solid var(--accent); padding-bottom: 5px; }
        main { max-width: 900px; margin: 40px auto; padding: 0 20px; }
        .card { background: var(--surface); border-radius: 12px; padding: 30px; margin-bottom: 24px; border: 1px solid #1e3350; }
        .meta { font-size: 13px; color: var(--text-muted); margin-bottom: 10px; display: flex; gap: 10px; flex-wrap: wrap; }
        .badge { background: rgba(230, 57, 70, 0.15); color: var(--accent); padding: 4px 8px; border-radius: 4px; font-size: 11px; text-transform: uppercase; }
        h2 { font-family: var(--font-serif); font-size: 24px; margin: 0 0 15px 0; }
        .radio-text { background: #0a1628; padding: 20px; border-radius: 8px; border: 1px solid #1e3350; margin-bottom: 15px; }
        .radio-text p { font-family: var(--radio-font); font-size: 14pt; line-height: 1.6; color: #c8d6e5; margin: 0 0 10px 0; }
        .radio-text p:last-child { margin-bottom: 0; }
        a.source { color: var(--text-muted); text-decoration: none; font-size: 14px; }
        a.source:hover { color: var(--accent); }
        .loader { text-align: center; padding: 40px; color: var(--text-muted); }
    </style>
</head>
<body>
    <header>
        <div class="logo">EM<span>G</span> · ЭФИР</div>
        <div style="color: var(--accent); font-size: 12px; border: 1px solid var(--accent); padding: 4px 10px; border-radius: 20px;">В ЭФИРЕ</div>
    </header>
    <nav class="nav">
        <a href="#" class="active">Бантики</a>
        <a href="#">Афиша</a>
        <a href="#">Политика</a>
        <a href="#">Социальное</a>
        <a href="#">Международное</a>
        <a href="#">Погода</a>
    </nav>

    <main>
        <div id="feed-container" class="feed">
            <div class="loader">Загрузка новостей...</div>
        </div>
    </main>

    <script>
        async function loadNews() {
            try {
                const response = await fetch('/api/news');
                const news = await response.json();
                const container = document.getElementById('feed-container');
                
                if (!Array.isArray(news) || news.length === 0) {
                    container.innerHTML = '<div class="loader">Пока новостей нет. Сборщик запустится в ближайшие 30 минут.</div>';
                    return;
                }

                container.innerHTML = news.map(item => {
                    const paragraphs = item.content.split('\n').filter(p => p.trim() !== '').map(p => `<p>${p}</p>`).join('');
                    
                    return `
                    <article class="card">
                        <div class="meta">
                            <span class="badge">${item.category}</span>
                            <span>${item.source_name}</span>
                            <span>·</span>
                            <span>${new Date(item.published_at).toLocaleString('ru-RU')}</span>
                        </div>
                        <h2>${item.title}</h2>
                        <div class="radio-text">
                            ${paragraphs}
                        </div>
                        <a href="${item.source_url}" target="_blank" class="source">Читать оригинал ↗</a>
                    </article>
                    `;
                }).join('');
            } catch (e) {
                document.getElementById('feed-container').innerHTML = '<div class="loader">Ошибка загрузки новостей. Проверьте настройки базы данных.</div>';
            }
        }
        loadNews();
    </script>
</body>
</html>
