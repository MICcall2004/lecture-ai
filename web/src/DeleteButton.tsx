import { useState } from 'react'
import './delete.css'

export const trashIcon = <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>

export default function DeleteButton({ url, label, onDeleted, text = '삭제', question }: {
  url: string; label: string; onDeleted: () => void; text?: string; question?: string
}) {
  const [confirming, setConfirming] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')

  async function remove() {
    setDeleting(true)
    setError('')
    try {
      const res = await fetch(url, { method: 'DELETE' })
      if (res.ok) {
        setConfirming(false)
        onDeleted()
      } else {
        setError(res.status === 409 ? '처리 중이라 지울 수 없어요' : '지우지 못했어요')
      }
    } catch {
      setError('지우지 못했어요')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <span className="del-wrap">
      {confirming ? (
        <>
          {question && <span className="del-q">{question}</span>}
          <span className="del-actions">
            <button type="button" className="mini del-confirm" disabled={deleting} onClick={remove}>삭제</button>
            <button type="button" className="mini" disabled={deleting} onClick={() => { setConfirming(false); setError('') }}>취소</button>
          </span>
        </>
      ) : (
        <button type="button" className="mini del" aria-label={`${label} 삭제`} onClick={() => { setConfirming(true); setError('') }}>
          {text}
        </button>
      )}
      {error && <span className="del-err" role="alert">{error}</span>}
    </span>
  )
}
