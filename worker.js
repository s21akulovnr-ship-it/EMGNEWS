export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    
    // Если запрашивают главную страницу, принудительно отдаем index.html
    if (url.pathname === '/') {
      return env.ASSETS.fetch(new Request(new URL('/index.html', request.url), request));
    }
    
    // Для всех остальных адресов ищем файлы как обычно
    return env.ASSETS.fetch(request);
  }
}
