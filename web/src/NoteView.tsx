import { useEffect, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { documentLabel } from './ExamList.tsx'
import './note.css'

type Note = { markdown: string }

export default function NoteView({ url, onBack }: { url: string; onBack: () => void }) {
  const [status, setStatus] = useState('loading')
  const [markdown, setMarkdown] = useState('')
  const label = documentLabel(url)

  useEffect(() => {
    let active = true
    setStatus('loading')
    setMarkdown('')
    async function loadNote() {
      try {
        const res = await fetch(url)
        if (!res.ok) throw new Error()
        const data: Note = await res.json()
        if (active) {
          setMarkdown(data.markdown)
          setStatus('ready')
        }
      } catch {
        if (active) setStatus('error')
      }
    }
    loadNote()
    return () => {
      active = false
    }
  }, [url])

  return (
    <section>
      <button type="button" className="back" onClick={onBack}>
        <span aria-hidden="true">‹</span> 뒤로
      </button>
      {status === 'loading' && <p className="course-status">불러오는 중…</p>}
      {status === 'error' && (
        <p className="course-error" role="alert">
          노트를 불러오지 못했어요
        </p>
      )}
      {status === 'ready' && (
        <article className="note">
          {label.tag && (
            <div className="doc-meta">
              <span>{label.tag}</span>
              <small>{label.name}</small>
            </div>
          )}
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            components={{
              table: ({ children }) => (
                <div className="table-scroll">
                  <table>{children}</table>
                </div>
              ),
            }}
          >
            {markdown}
          </ReactMarkdown>
        </article>
      )}
    </section>
  )
}
