import type { ClassValue } from 'clsx'
import { apiUrl } from '@tweets-viewer/shared'
import Axios from 'axios'
import { buildMemoryStorage, buildWebStorage, setupCache } from 'axios-cache-interceptor'
import { clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

export const apiClient = Axios.create({
  baseURL: `${apiUrl}/v3`,
})

const cacheStorage = typeof sessionStorage === 'undefined'
  ? buildMemoryStorage(
    /* cloneData default= */ false,
      /* cleanupInterval default= */ 5 * 60 * 1000,
      /* maxEntries default= */ 1024,
      /* maxStaleAge default= */ 60 * 60 * 1000,
    )
  : buildWebStorage(sessionStorage, 'axios-cache:')

setupCache(apiClient, {
  storage: cacheStorage,
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** 媒体代理前缀（写死，暂不做配置项）：`<prefix><原始 URL>` */
const MEDIA_PROXY_PREFIX = 'https://proxy.chilfish.top/'

/** 本机地址（`LOCAL=1` 时的本地桶）不走远端代理。 */
const LOCAL_HOST_RE = /^https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?\//i

/**
 * 媒体图片/视频 → 代理地址（全站统一出口：MediaImage / MediaVideo / AvatarImage）。
 * 只代理绝对 http(s) URL；相对路径、本机地址、data/blob 与已代理地址原样返回，
 * 避免双重代理、本地资源被包坏。
 */
export function proxyMedia(url: string) {
  if (
    !url
    || !/^https?:\/\//i.test(url)
    || url.startsWith(MEDIA_PROXY_PREFIX)
    || LOCAL_HOST_RE.test(url)
  ) {
    return url
  }
  return `${MEDIA_PROXY_PREFIX}${url}`
}

export function callAll<Args extends Array<unknown>>(
  ...fns: Array<((...args: Args) => unknown) | undefined>
) {
  return (...args: Args) => {
    for (const fn of fns) {
      fn?.(...args)
    }
  }
}
