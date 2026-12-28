import { useState } from 'react'

export default function FileUpload({
  id,
  label,
  accept,
  url,
  date,
  errorMessage,
  onUploaded,
}: {
  id: string
  label: string
  accept: string
  url: string
  date?: string
  errorMessage: (status: number) => string
  onUploaded: () => void
}) {
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState('')

  async function uploadFile(file: File) {
    setUploading(true)
    setUploadError('')
    try {
      const formData = new FormData()
      formData.append('file', file)
      if (date) formData.append('lecture_date', date)
      const res = await fetch(url, { method: 'POST', body: formData })
      if (res.status === 201) {
        onUploaded()
      } else {
        setUploadError(errorMessage(res.status))
      }
    } catch {
      setUploadError('올리지 못했어요')
    } finally {
      setUploading(false)
    }
  }

  return (
    <>
      <div className="upload">
        <label htmlFor={id}>{label}</label>
        <input
          id={id}
          type="file"
          accept={accept}
          disabled={uploading}
          onChange={async (event) => {
            const input = event.target
            const file = input.files?.[0]
            if (!file) return
            await uploadFile(file)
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
    </>
  )
}
