import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { uploadDir } from '@/server/images'

export async function GET(_request: Request, { params }: { params: Promise<{ nome: string }> }) {
  const { nome } = await params
  if (!/^[0-9a-f-]{36}\.webp$/.test(nome)) return new Response(null, { status: 404 })
  try {
    return new Response(new Uint8Array(await readFile(path.join(uploadDir(), nome))), {
      headers: {
        'Content-Type': 'image/webp',
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch {
    return new Response(null, { status: 404 })
  }
}
