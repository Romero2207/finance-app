import { useNavigate } from 'react-router-dom'
import { setPendingFiles, STATEMENT_ACCEPT } from '../lib/statements'

/** Сразу открывает выбор файлов и передаёт их на экран загрузки. */
export function UploadButton({ label = 'Загрузить выписки', className = 'btn' }: { label?: string; className?: string }) {
  const navigate = useNavigate()
  return (
    <label className={`${className} file-btn`}>
      <svg viewBox="0 0 24 24" aria-hidden><path d="M12 16V4M7 9l5-5 5 5M5 20h14" /></svg>
      {label}
      <input
        type="file"
        multiple
        accept={STATEMENT_ACCEPT}
        className="sr-only"
        onChange={(e) => {
          const files = [...(e.target.files || [])]
          e.target.value = ''
          if (!files.length) return
          setPendingFiles(files)
          navigate('/import')
        }}
      />
    </label>
  )
}
