export interface Channel {
  name: string
  currentProgram: string
  timeRange: string
}

export interface VodItem {
  id: number
  title: string
  programName: string
  part: number
  programSlug: string
  videoName: string
  claimId: string
  url?: string
  exclusive?: { publicAt: number }
  thumbnailUrl: string
  date: string | undefined
  releaseTime: number
  views: number
}

export interface NavItem {
  label: string
  icon: string
  route: string
}
