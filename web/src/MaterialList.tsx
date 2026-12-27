import { useEffect, useState } from 'react'
import FileUpload from './FileUpload.tsx'

type MaterialsResponse = string[]

function uploadErrorMessage(status: number) {
  if (status === 400) return 'PDF 파일만 올릴 수 있어요'
  if (status === 409) return '같은 이름의 파일이 이미 있어요'
  if (status === 413) return '파일이 너무 커요(500MB까지)'
  return '올리지 못했어요'
}

export default function MaterialList({ course }: { course: string }) {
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
      <h3>강의자료</h3>
      <FileUpload
        id="material-upload"
        label="PDF 올리기"
        accept=".pdf"
        url={materialsUrl}
        errorMessage={uploadErrorMessage}
        onUploaded={() => setReloadCount((count) => count + 1)}
      />
      {loadFailed && (
        <p className="course-error" role="alert">
          강의자료를 불러오지 못했어요
        </p>
      )}
      {loaded && materials.length === 0 && <p className="course-status">아직 강의자료가 없어요</p>}
      {materials.length > 0 && (
        <ul className="material-list">
          {materials.map((name) => (
            <li key={name}>{name}</li>
          ))}
        </ul>
      )}
    </section>
  )
}
