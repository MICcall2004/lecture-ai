import { documentLabel } from './ExamList.tsx'

export default function Toolbar({
  course,
  label = course,
  path,
  hideSide,
  hideList,
  onToggleSide,
  onToggleList,
  onFocus,
}: {
  course: string
  label?: string
  path: string
  hideSide: boolean
  hideList: boolean
  onToggleSide: () => void
  onToggleList: () => void
  onFocus: () => void
}) {
  const focused = hideSide && hideList
  const docTitle = path.startsWith('exams/') ? documentLabel(`/${path}`).name : path ? '강의노트' : ''

  return (
    <div className="main-bar">
      <div className="main-bar-left">
        <button
          type="button"
          className="icon-btn"
          aria-label="과목 사이드바"
          aria-pressed={!hideSide}
          onClick={onToggleSide}
        >
          <svg className="ic" viewBox="0 0 24 24" aria-hidden="true">
            <rect x="3" y="4" width="18" height="16" rx="3" />
            <path d="M9 4v16" />
          </svg>
        </button>
        <button
          type="button"
          className="icon-btn"
          aria-label="강의 목록"
          aria-pressed={course !== '' && !hideList}
          disabled={course === ''}
          onClick={onToggleList}
        >
          <svg className="ic" viewBox="0 0 24 24" aria-hidden="true">
            <rect x="3" y="4" width="18" height="16" rx="3" />
            <path d="M9 4v16M14 4v16" />
          </svg>
        </button>
        <div className="crumb">
          {course === '' ? (
            <strong>달력 홈</strong>
          ) : docTitle === '' ? (
            <strong>{label}</strong>
          ) : (
            <>
              <span>{label}</span>
              <span aria-hidden="true">›</span>
              <strong>{docTitle}</strong>
            </>
          )}
        </div>
      </div>
      <button type="button" className="focus-btn" aria-pressed={focused} onClick={onFocus}>
        <svg className="ic" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
        </svg>
        {focused ? '패널 펼치기' : '큰 화면'}
      </button>
    </div>
  )
}
