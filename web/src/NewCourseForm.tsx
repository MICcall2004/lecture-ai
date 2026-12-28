import { useId, useState } from 'react'

export default function NewCourseForm({ onCreated }: { onCreated: (name: string) => void }) {
  const inputId = useId()
  const [formOpen, setFormOpen] = useState(false)
  const [name, setName] = useState('')
  const [createError, setCreateError] = useState('')

  async function createCourse() {
    setCreateError('')
    try {
      const res = await fetch('/api/courses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      })
      if (res.status === 201) {
        setName('')
        setFormOpen(false)
        onCreated(name)
      } else {
        setCreateError(
          res.status === 422 ? '영문 소문자, 숫자, -만 쓸 수 있어요' : '과목을 만들지 못했어요',
        )
      }
    } catch {
      setCreateError('과목을 만들지 못했어요')
    }
  }

  if (!formOpen) {
    return (
      <button type="button" className="new-course" onClick={() => setFormOpen(true)}>
        + 새 과목 추가하기
      </button>
    )
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        createCourse()
      }}
    >
      <label htmlFor={inputId}>새 과목</label>
      <input
        id={inputId}
        className="input"
        type="text"
        autoCapitalize="none"
        placeholder="예: linear-algebra"
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      {createError && (
        <p className="course-error" role="alert">
          {createError}
        </p>
      )}
      <button type="submit" className="cta">
        만들기
      </button>
    </form>
  )
}
