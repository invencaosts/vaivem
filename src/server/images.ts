import 'server-only'
import { randomUUID } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import { DomainError } from '@/domain/errors'

export const uploadDir = () => path.resolve(/* turbopackIgnore: true */ process.env.UPLOAD_DIR ?? './uploads')

/** Reprocessa a foto: o arquivo original nunca é servido. */
export async function saveImage(file: FormDataEntryValue | null): Promise<string | null> {
  if (!(file instanceof File) || file.size === 0) return null
  const invalid = new DomainError('IMAGEM_INVALIDA', 'Envie uma foto JPG, PNG ou WebP de até 8 MB.')
  if (file.size > 8 * 1024 * 1024) throw invalid
  const name = `${randomUUID()}.webp`
  try {
    const image = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 60_000_000 })
    const { format } = await image.metadata()
    if (!['jpeg', 'png', 'webp'].includes(format)) throw invalid
    const data = await image
      .rotate()
      .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer()
    await mkdir(uploadDir(), { recursive: true })
    await writeFile(path.join(uploadDir(), name), data)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code?.startsWith?.('E')) throw error
    throw invalid
  }
  return `/arquivos/${name}`
}
