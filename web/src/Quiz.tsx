import { useState } from 'react'
import { scoreQuiz } from './quiz.ts'
import type { QuizQuestion } from './quiz.ts'

function optionClass(graded: boolean, isAnswer: boolean, isPicked: boolean) {
  if (!graded) return isPicked ? 'quiz-opt quiz-picked' : 'quiz-opt'
  if (isAnswer) return 'quiz-opt quiz-correct'
  return isPicked ? 'quiz-opt quiz-wrong' : 'quiz-opt'
}

export default function Quiz({ questions, picks, onPick, graded, onGrade, onRetry }: {
  questions: QuizQuestion[]
  picks: (number | null)[]
  onPick: (index: number, choice: number) => void
  graded: boolean
  onGrade: () => void
  onRetry: () => void
}) {
  const [wrongOnly, setWrongOnly] = useState(false)
  const answered = questions.filter((_, index) => picks[index] !== null && picks[index] !== undefined).length
  const result = graded ? scoreQuiz(questions.map((item) => item.answer), picks) : null
  const visible = questions
    .map((item, index) => ({ item, index }))
    .filter(({ item, index }) => !graded || !wrongOnly || picks[index] !== item.answer)

  return (
    <div className="quiz-panel">
      <div className="quiz-bar">
        {graded && result ? (
          <>
            <p className="quiz-score">{result.score}점 · {result.correct} / {questions.length} 정답</p>
            <div className="quiz-actions">
              <button type="button" className="quiz-toggle" aria-pressed={wrongOnly} onClick={() => setWrongOnly(!wrongOnly)}>
                틀린 문제만 보기
              </button>
              <button type="button" className="quiz-retry" onClick={() => { setWrongOnly(false); onRetry() }}>
                다시 풀기
              </button>
            </div>
          </>
        ) : (
          <p className="quiz-progress">{answered} / {questions.length} 풀이 완료</p>
        )}
      </div>
      {graded && wrongOnly && visible.length === 0 && <p className="quiz-empty">틀린 문제가 없어요</p>}
      {visible.map(({ item, index }) => {
        const pick = picks[index] ?? null
        return (
          <article key={index} className="quiz-item">
            <h3>{index + 1}. {item.question}</h3>
            <div className="quiz-options">
              {item.options.map((option, choice) => {
                const isAnswer = choice === item.answer
                const isPicked = pick === choice
                return (
                  <label key={choice} className={optionClass(graded, isAnswer, isPicked)}>
                    <input type="radio" name={`quiz-${index}`} checked={isPicked} disabled={graded} onChange={() => onPick(index, choice)} />
                    <span className="quiz-opt-text">{option}</span>
                    {graded && isAnswer && <span className="quiz-badge quiz-ok">정답</span>}
                    {graded && isPicked && <span className="quiz-badge quiz-me">내 답</span>}
                  </label>
                )
              })}
            </div>
            {graded && item.explanation && <p className="quiz-exp">{item.explanation}</p>}
          </article>
        )
      })}
      {!graded && <button type="button" className="quiz-submit" onClick={onGrade}>채점하기</button>}
    </div>
  )
}
