import { useEffect, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { documentLabel } from './ExamList.tsx'
import { parseExam, resolveImages, splitSummary } from './exam.ts'
import './reader.css'

function Markdown({ text }: { text: string }) {
  return <ReactMarkdown remarkPlugins={[remarkGfm]}>{text}</ReactMarkdown>
}

function SummaryCard({ number, title, body }: { number: string; title: string; body: string }) {
  return (
    <article className="card summary-card">
      {title && (
        <div className="summary-head">
          {number && <span className="summary-num">{number}</span>}
          <h3>{title}</h3>
        </div>
      )}
      {body && <Markdown text={body} />}
    </article>
  )
}

function Question({ title, question, answer }: { title: string; question: string; answer: string }) {
  const [open, setOpen] = useState(false)
  return (
    <article className="question">
      <h3>{title}</h3>
      <Markdown text={question} />
      {answer && (
        <button type="button" className="answer-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? '답 숨기기' : '답 보기'}
        </button>
      )}
      {open && <Markdown text={answer} />}
    </article>
  )
}

function ExamBody({ markdown }: { markdown: string }) {
  const [tab, setTab] = useState('요약')
  const exam = parseExam(markdown)
  if (!exam) return <div className="card"><Markdown text={markdown} /></div>

  const tabs = [
    { name: '요약', label: '요약' },
    { name: '용어', label: `용어 ${exam.terms.length}` },
    { name: '문제', label: `문제 ${exam.questions.length}` },
  ]
  return (
    <>
      <div className="seg">
        {tabs.map(({ name, label }) => (
          <button key={name} type="button" className={tab === name ? 'sel' : ''} aria-pressed={tab === name} onClick={() => setTab(name)}>
            {label}
          </button>
        ))}
      </div>
      {tab === '요약' &&
        splitSummary(exam.summary).map((part, index) => <SummaryCard key={index} {...part} />)}
      {tab !== '요약' && (
        <div className="card">
          {tab === '용어' &&
            exam.terms.map((term, index) => (
              <article key={index} className="term-card">
                <h3>{term.word} <small>{term.english}</small></h3>
                <Markdown text={term.desc} />
              </article>
            ))}
          {tab === '문제' && exam.questions.map((item, index) => <Question key={index} {...item} />)}
        </div>
      )}
    </>
  )
}

export default function ExamView({ url, onBack }: { url: string; onBack: () => void }) {
  const [status, setStatus] = useState('loading')
  const [markdown, setMarkdown] = useState('')
  const label = documentLabel(url)

  useEffect(() => {
    let active = true
    setStatus('loading')
    async function loadExam() {
      try {
        const res = await fetch(url)
        if (!res.ok) throw new Error()
        const data: { markdown: string } = await res.json()
        if (!active) return
        setMarkdown(data.markdown)
        setStatus('ready')
      } catch {
        if (active) setStatus('error')
      }
    }
    loadExam()
    return () => {
      active = false
    }
  }, [url])

  return (
    <section className="exam-view">
      <button type="button" className="back" onClick={onBack}>
        <span aria-hidden="true">‹</span> 뒤로
      </button>
      {label.tag && (
        <div className="doc-meta">
          <span>{label.tag}</span>
          <small>{label.name}</small>
        </div>
      )}
      {status === 'loading' && <p className="course-status">불러오는 중…</p>}
      {status === 'error' && <p className="course-error" role="alert">시험자료를 불러오지 못했어요</p>}
      {status === 'ready' && <ExamBody markdown={resolveImages(markdown, url)} />}
    </section>
  )
}
