export const STARTER_HTML = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>等待你的创意</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      display: grid;
      place-items: center;
      font-family: Inter, ui-sans-serif, system-ui, sans-serif;
      color: #161616;
      background:
        radial-gradient(circle at 20% 10%, rgba(101, 72, 255, .15), transparent 35%),
        radial-gradient(circle at 85% 85%, rgba(255, 190, 85, .18), transparent 30%),
        #f7f7f4;
    }
    main { width: min(680px, 90vw); text-align: center; }
    .mark {
      width: 54px; height: 54px; margin: 0 auto 28px;
      display: grid; place-items: center; border-radius: 17px;
      color: white; font-size: 24px;
      background: #5a45f5; box-shadow: 0 18px 45px rgba(90, 69, 245, .3);
    }
    h1 { margin: 0; font-size: clamp(40px, 8vw, 72px); letter-spacing: -.055em; line-height: 1; }
    p { max-width: 520px; margin: 22px auto 0; color: #707070; font-size: 18px; line-height: 1.7; }
    .hint { display: inline-flex; align-items: center; gap: 8px; margin-top: 30px; padding: 10px 14px; border: 1px solid #dddcd7; border-radius: 99px; background: rgba(255,255,255,.65); font-size: 13px; color: #606060; }
    .dot { width: 7px; height: 7px; border-radius: 50%; background: #5a45f5; box-shadow: 0 0 0 4px rgba(90,69,245,.12); }
  </style>
</head>
<body>
  <main>
    <div class="mark">✦</div>
    <h1>从一个想法开始</h1>
    <p>在左侧描述你想创建的网站。AI 生成后，你可以继续对话修改，并在这里实时预览。</p>
    <div class="hint"><span class="dot"></span>本地安全预览已就绪</div>
  </main>
</body>
</html>`

export function extractHtml(raw: string) {
  const withoutFence = raw
    .replace(/^\s*```(?:html)?\s*/i, '')
    .replace(/\s*```\s*$/i, '')
    .trim()
  const doctypeIndex = withoutFence.toLowerCase().indexOf('<!doctype html')
  const htmlIndex = withoutFence.toLowerCase().indexOf('<html')
  const start = doctypeIndex >= 0 ? doctypeIndex : htmlIndex
  if (start < 0) throw new Error('模型响应中没有找到完整 HTML，请重试或更换模型。')

  const endTagIndex = withoutFence.toLowerCase().lastIndexOf('</html>')
  const end = endTagIndex >= 0 ? endTagIndex + '</html>'.length : withoutFence.length
  return withoutFence.slice(start, end).trim()
}

export function extractFavicon(html: string) {
  const document = new DOMParser().parseFromString(html, 'text/html')
  const links = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel][href]'))
  const favicon = links.find((link) => link.rel.toLowerCase().split(/\s+/).includes('icon'))
  const href = favicon?.getAttribute('href')?.trim() || ''
  if (!href || href.length > 64_000) return ''
  if (/^data:image\/(?:svg\+xml|png|gif|webp|x-icon|vnd\.microsoft\.icon)[;,]/i.test(href)) return href
  if (/^https?:\/\//i.test(href)) return href
  return ''
}

export function downloadHtml(html: string, filename = 'localforge-page.html') {
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}

export async function copyText(text: string) {
  await navigator.clipboard.writeText(text)
}
