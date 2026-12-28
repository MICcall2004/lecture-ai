export type Exam = {
  summary: string
  terms: { word: string; english: string; desc: string }[]
  questions: { title: string; question: string; answer: string }[]
}

function trimBlock(text: string) {
  return text.trim().replace(/(^|\n)-{3,}$/, '').trim()
}

function findSection(markdown: string, name: string) {
  const sections = markdown.split(/^## /m).slice(1)
  const section = sections.find((text) => text.split('\n')[0].includes(name))
  if (section === undefined) return null
  return trimBlock(section.split('\n').slice(1).join('\n'))
}

function parseTerm(row: string) {
  const cells = row.split(/(?<!\\)\|/).slice(1)
  const [word = '', english = '', desc = ''] = cells.map((cell) => cell.replaceAll('\\|', '|').trim())
  return { word: word.replace(/\*\*|`/g, ''), english: english.replace(/\*\*|`/g, ''), desc }
}

function parseQuestion(block: string) {
  const [title, ...lines] = block.split('\n')
  const questionEnd = [...lines, '모범 답안'].findIndex((line) => line.includes('모범 답안'))
  return {
    title: title.trim(),
    question: trimBlock(lines.slice(0, questionEnd).join('\n')),
    answer: trimBlock(lines.slice(questionEnd).join('\n')),
  }
}

export function parseExam(markdown: string): Exam | null {
  const summary = findSection(markdown, '핵심 개념')
  const termTable = findSection(markdown, '용어')
  const questionText = findSection(markdown, '예상 문제')
  if (summary === null || termTable === null || questionText === null) return null

  const questions = questionText.split(/^### /m).slice(1).map(parseQuestion)
  if (questions.length === 0) return null

  const rows = termTable.split('\n').filter((line) => line.trim().startsWith('|'))
  return { summary, terms: rows.slice(2).map(parseTerm), questions }
}

function formatSummaryBody(body: string) {
  return body.replace(
    /^[-*] \*\*([^*\n]+?)(?::\*\*|\*\*:)(?:[ \t]*(\S.*))?[ \t]*$/gm,
    (_, label, desc) => (desc ? `- #### ${label}\n  ${desc}` : `- #### ${label}`),
  )
}

function parseSummaryPart(block: string) {
  const cleaned = trimBlock(block)
  if (!cleaned) return null
  if (!cleaned.startsWith('### ')) {
    return { number: '', title: '', body: formatSummaryBody(cleaned) }
  }
  const [heading, ...rest] = cleaned.split('\n')
  const rawTitle = heading.slice(4).trim()
  const numbered = rawTitle.match(/^(\d+)\.\s+(.+)$/)
  return {
    number: numbered ? numbered[1] : '',
    title: numbered ? numbered[2] : rawTitle,
    body: formatSummaryBody(rest.join('\n').trim()),
  }
}

export function splitSummary(summary: string): { number: string; title: string; body: string }[] {
  return summary
    .split(/(?=^### )/m)
    .map(parseSummaryPart)
    .filter((part) => part !== null)
}

export function resolveImages(markdown: string, examUrl: string): string {
  const base = examUrl.replace(/\/exams\/[^/]+$/, '')
  if (base === examUrl) return markdown
  return markdown.replaceAll('](exam_images/', `](${encodeURI(base)}/exam_images/`)
}
