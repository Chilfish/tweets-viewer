import { describe, expect, it } from 'vitest'
import { proxyMedia } from '../utils'

describe('proxyMedia', () => {
  it('给远端媒体 URL 套上代理前缀', () => {
    expect(proxyMedia('https://pbs.twimg.com/media/a.jpg'))
      .toBe('https://proxy.chilfish.top/https://pbs.twimg.com/media/a.jpg')
  })

  it('头像/横幅同样代理', () => {
    expect(proxyMedia('https://pbs.twimg.com/profile_images/1/x.png'))
      .toBe('https://proxy.chilfish.top/https://pbs.twimg.com/profile_images/1/x.png')
    expect(proxyMedia('https://s3.chilfish.top/instagram/a/1.jpg'))
      .toBe('https://proxy.chilfish.top/https://s3.chilfish.top/instagram/a/1.jpg')
  })

  it('保留查询参数（带 size/format 的 twimg URL）', () => {
    expect(proxyMedia('https://pbs.twimg.com/media/a?format=jpg&name=small'))
      .toBe('https://proxy.chilfish.top/https://pbs.twimg.com/media/a?format=jpg&name=small')
  })

  it('已是代理地址时幂等，避免双重代理', () => {
    const url = 'https://proxy.chilfish.top/https://pbs.twimg.com/media/a.jpg'
    expect(proxyMedia(url)).toBe(url)
  })

  it('本地资源 / 本机地址不做远端代理', () => {
    expect(proxyMedia('/icon.jpg')).toBe('/icon.jpg')
    expect(proxyMedia('http://127.0.0.1:9000/tweets-viewer/a.jpg'))
      .toBe('http://127.0.0.1:9000/tweets-viewer/a.jpg')
    expect(proxyMedia('http://localhost:9000/a.jpg')).toBe('http://localhost:9000/a.jpg')
  })

  it('data / blob / 空字符串原样透传', () => {
    expect(proxyMedia('data:image/svg+xml,abc')).toBe('data:image/svg+xml,abc')
    expect(proxyMedia('blob:https://example.com/1')).toBe('blob:https://example.com/1')
    expect(proxyMedia('')).toBe('')
  })
})
