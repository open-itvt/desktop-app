import type { VodItem } from '@/types'

const API_URL = 'https://api.lbry.tv/api/v1/proxy'
const CHANNEL = '@itvt:9'

interface LbryClaim {
  name: string
  claim_id: string
  value: {
    title?: string
    description?: string
    thumbnail?: { url: string }
    release_time: number
    stream_type?: string
    source?: { media_type?: string; duration?: number }
  }
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function extractPart(title: string): number | undefined {
  const match = title.match(/#(\d+)/)
  return match ? parseInt(match[1], 10) : undefined
}

function parseProgramName(title: string): string {
  const cleaned = title.replace(/#\d+\s*\|\s*.*$/, '').trim()
  return cleaned || title
}

function mapClaimToVodItem(claim: LbryClaim): VodItem | null {
  if (claim.value.stream_type !== 'video') return null

  const title = claim.value.title || claim.name
  const part = extractPart(title)
  const videoName = claim.name
  const programName = title.includes('Oliwier Stream') || videoName.startsWith('o.stream')
    ? 'Oliwier Stream'
    : parseProgramName(title)
  const claimId = claim.claim_id
  const releaseDate = claim.value.release_time
    ? new Date(claim.value.release_time * 1000).toISOString().split('T')[0]
    : undefined

  const thumbnailUrl = claim.value.thumbnail?.url ||
    `https://thumbnails.odycdn.com/card/s:640:360/quality:85/plain/https://odysee.com/${videoName}/${claimId}`

  return {
    id: parseInt(claimId.slice(0, 8), 16) || Math.random(),
    title,
    programName,
    part: part || 0,
    programSlug: slugify(programName),
    videoName,
    claimId,
    thumbnailUrl,
    date: releaseDate,
    releaseTime: claim.value.release_time || 0,
    views: 0,
  }
}

export async function searchVideos(query: string): Promise<VodItem[]> {
  if (!query.trim()) return []

  try {
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        method: 'claim_search',
        params: {
          text: query,
          channel: CHANNEL,
          claim_type: 'stream',
          page_size: 20,
          order_by: ['release_time'],
        },
      }),
    })

    if (!response.ok) throw new Error(`HTTP ${response.status}`)

    const data = await response.json()
    const claims: LbryClaim[] = data?.result?.items ?? []

    return claims
      .map(mapClaimToVodItem)
      .filter((v): v is VodItem => v !== null)
  } catch (err) {
    console.warn('Search failed:', err)
    return []
  }
}
