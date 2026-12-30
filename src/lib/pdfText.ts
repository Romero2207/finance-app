import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist'
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

GlobalWorkerOptions.workerSrc = pdfWorker

type PdfItem = { str: string; x: number; y: number }

/** Собирает строки по вертикали: в выписках Яндекс Банка продолжение описания стоит на следующей строке. */
function linesOf(items: PdfItem[]): string[] {
  const rows: { y: number; parts: PdfItem[] }[] = []
  for (const item of items) {
    const row = rows.find((r) => Math.abs(r.y - item.y) <= 2)
    if (row) row.parts.push(item)
    else rows.push({ y: item.y, parts: [item] })
  }
  return rows
    .sort((a, b) => b.y - a.y)
    .map((row) =>
      row.parts
        .sort((a, b) => a.x - b.x)
        .map((p) => p.str)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim(),
    )
    .filter(Boolean)
}

export async function extractPdfText(file: File): Promise<string> {
  const data = new Uint8Array(await file.arrayBuffer())
  const pdf = await getDocument({ data }).promise
  const pages: string[] = []
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i)
    const content = await page.getTextContent()
    const items: PdfItem[] = []
    for (const item of content.items) {
      if (!('str' in item) || !item.str) continue
      items.push({ str: String(item.str), x: item.transform[4], y: item.transform[5] })
    }
    pages.push(linesOf(items).join('\n'))
  }
  return pages.join('\n')
}
