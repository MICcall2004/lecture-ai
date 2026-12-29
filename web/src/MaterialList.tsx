import { useEffect, useState } from 'react'
import DeleteButton from './DeleteButton.tsx'
import FileUpload from './FileUpload.tsx'

type MaterialsResponse = string[]

function uploadErrorMessage(status: number) {
  if (status === 400) return 'PDF 파일만 올릴 수 있어요'
  if (status === 409) return '같은 이름의 파일이 이미 있어요'
  if (status === 413) return '파일이 너무 커요(500MB까지)'
  return '올리지 못했어요'
}

export default function MaterialList({ course, editing = false }: { course: string; editing?: boolean }) {
  const initialMaterials: MaterialsResponse = []
  const [materials, setMaterials] = useState(initialMaterials)
  const [loaded, setLoaded] = useState(false)
  const [loadFailed, setLoadFailed] = useState(false)
  const [reloadCount, setReloadCount] = useState(0)
  const materialsUrl = `/api/courses/${encodeURIComponent(course)}/materials`

  useEffect(() => {
    let active = true
    async function loadMaterials() {
      try {
        const res = await fetch(materialsUrl)
        if (!res.ok) throw new Error()
        const data: MaterialsResponse = await res.json()
        if (active) {
          setMaterials(data)
          setLoaded(true)
          setLoadFailed(false)
        }
      } catch {
        if (active) setLoadFailed(true)
      }
    }
    loadMaterials()
    return () => {
      active = false
    }
  }, [materialsUrl, reloadCount])

  return (
    <section className="materials">
      {loadFailed && (
        <p className="course-error" role="alert">
          강의자료를 불러오지 못했어요
        </p>
      )}
      {loaded && materials.length === 0 && <p className="course-status">아직 강의자료가 없어요</p>}
      {materials.length > 0 && (
        <div className="card">
          <ul className="rows">
            {materials.map((name) => (
              <li key={name}>
                <span className="sq c0" aria-hidden="true">
                  <svg className="ic" viewBox="0 0 24 24"><path d="M6 3h8l4 4v14H6zM14 3v4h4" /></svg>
                </span>
                <div>
                  <b>{name}</b>
                  <small>강의자료</small>
                </div>
                {editing && <DeleteButton url={`${materialsUrl}/${encodeURIComponent(name)}`} label={name} onDeleted={() => setReloadCount((count) => count + 1)} />}
              </li>
            ))}
          </ul>
        </div>
      )}
      <FileUpload id="material-upload" label="PDF 올리기" accept=".pdf" url={materialsUrl} errorMessage={uploadErrorMessage} onUploaded={() => setReloadCount((count) => count + 1)} />
    </section>
  )
}
