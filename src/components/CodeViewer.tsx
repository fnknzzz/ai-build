import { useEffect, useMemo, useState } from 'react'
import hljs from 'highlight.js/lib/core'
import css from 'highlight.js/lib/languages/css'
import javascript from 'highlight.js/lib/languages/javascript'
import xml from 'highlight.js/lib/languages/xml'
import 'highlight.js/styles/github-dark.css'
import { formatHtmlForDisplay, getCachedFormattedHtml, hasFormatFailure } from '../lib/formatHtml'

hljs.registerLanguage('css', css)
hljs.registerLanguage('javascript', javascript)
hljs.registerLanguage('html', xml)

interface CodeViewerProps {
  code: string
}

export function CodeViewer({ code }: CodeViewerProps) {
  const initialCachedCode = getCachedFormattedHtml(code)
  const initialFailed = hasFormatFailure(code)
  const [formattedCode, setFormattedCode] = useState<string | null>(initialCachedCode ?? (initialFailed ? code : null))
  const [formatStatus, setFormatStatus] = useState<'formatting' | 'done' | 'fallback'>(
    initialCachedCode ? 'done' : initialFailed ? 'fallback' : 'formatting',
  )

  useEffect(() => {
    if (formattedCode !== null) return
    let cancelled = false
    formatHtmlForDisplay(code)
      .then((result) => {
        if (cancelled) return
        setFormattedCode(result)
        setFormatStatus('done')
      })
      .catch(() => {
        if (cancelled) return
        setFormattedCode(code)
        setFormatStatus('fallback')
      })

    return () => {
      cancelled = true
    }
  }, [code, formattedCode])

  const highlighted = useMemo(
    () => formattedCode ? hljs.highlight(formattedCode, { language: 'html', ignoreIllegals: true }).value : '',
    [formattedCode],
  )
  const lineCount = formattedCode ? Math.max(1, formattedCode.split('\n').length) : 0

  return (
    <section className="code-viewer" aria-label="HTML 源代码，只读">
      <header className="code-viewer-header">
        <div><span className="code-language-dot" />HTML</div>
        <span className={`format-status is-${formatStatus}`}>
          {formatStatus === 'formatting' && '正在自动格式化…'}
          {formatStatus === 'done' && '已自动格式化 · 只读'}
          {formatStatus === 'fallback' && '格式化失败，显示原始代码 · 只读'}
        </span>
      </header>
      {formattedCode === null ? (
        <div className="code-format-wait" role="status" aria-live="polite">
          <span className="format-spinner" />
          <strong>正在准备代码视图</strong>
          <p>完成格式化后再显示，避免内容跳动。</p>
        </div>
      ) : (
        <div className="code-viewer-scroll">
          <pre className="code-line-numbers" aria-hidden="true">
            {Array.from({ length: lineCount }, (_, index) => <span key={index}>{index + 1}</span>)}
          </pre>
          <pre className="code-highlight"><code dangerouslySetInnerHTML={{ __html: highlighted }} /></pre>
        </div>
      )}
    </section>
  )
}
