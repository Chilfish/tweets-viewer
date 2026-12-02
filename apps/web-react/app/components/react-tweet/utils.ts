import type { MediaAnimatedGif, MediaDetails, MediaVideo } from '@tweets-viewer/tweet-types'
import { proxyMedia } from '~/lib/utils'

/** 推文媒体图片/视频封面的统一 URL 出口，统一走媒体代理。 */
export function getMediaUrl(media: MediaDetails, size: 'small' | 'medium' | 'large'): string {
  const url = new URL(media.media_url_https)
  const extension = url.pathname.split('.').pop()

  if (!extension)
    return proxyMedia(media.media_url_https)

  url.pathname = url.pathname.replace(`.${extension}`, '')
  url.searchParams.set('format', extension)
  url.searchParams.set('name', size)

  return proxyMedia(url.toString())
}

export function getMp4Videos(media: MediaAnimatedGif | MediaVideo) {
  const { variants } = media.video_info
  const sortedMp4Videos = variants
    .filter(vid => vid.content_type === 'video/mp4')
    .sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0))

  return sortedMp4Videos
}

export function getMp4Video(media: MediaAnimatedGif | MediaVideo) {
  const mp4Videos = getMp4Videos(media)
  // Skip the highest quality video and use the next quality
  const video = mp4Videos.length > 1
    ? mp4Videos[1]!
    : mp4Videos[0]!
  return video
}

export function formatNumber(n: number): string {
  if (!n)
    return '0'
  if (n > 999999)
    return `${(n / 1000000).toFixed(1)}M`
  if (n > 999)
    return `${(n / 1000).toFixed(1)}K`
  return n.toString()
}
