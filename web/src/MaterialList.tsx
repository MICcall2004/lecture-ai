import { useEffect, useState } from 'react'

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
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState('')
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

  async function uploadMaterial(file: File) {
    setUploading(true)
    setUploadError('')
    try {
      const formData = new FormData()
      formData.append('file', file)
      const res = await fetch(materialsUrl, { method: 'POST', body: formData })
      if (res.status === 201) {
        setReloadCount((count) => count + 1)
      } else {
        setUploadError(uploadErrorMessage(res.status))
      }
    } catch {
      setUploadError('올리지 못했어요')
    } finally {
      setUploading(false)
    }
  }

  return (
    <section className="materials">
      <h3>강의자료</h3>
      <div className="upload">
        <label htmlFor="material-upload">PDF 올리기</label>
        <input
          id="material-upload"
          type="file"
          accept=".pdf"
          disabled={uploading}
          onChange={async (event) => {
            const input = event.target
            const file = input.files?.[0]
            if (!file) return
            await uploadMaterial(file)
            input.value = ''
          }}
        />
      </div>
      {uploading && <p className="course-status">올리는 중…</p>}
      {uploadError && (
        <p className="course-error" role="alert">
          {uploadError}
        </p>
      )}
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
