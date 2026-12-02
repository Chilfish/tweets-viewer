import type { VariantProps } from 'class-variance-authority'
import { cva } from 'class-variance-authority'
import { forwardRef, useCallback, useLayoutEffect, useRef, useState } from 'react'
import { Skeleton } from '~/components/ui/skeleton'
import { cn, proxyMedia } from '~/lib/utils'

// --- Types & Constants ---

type MediaStatus = 'loading' | 'error' | 'success'

// --- 1. Media Loading (Primitive) ---

const mediaLoadingVariants = cva(
  'absolute inset-0 z-10 flex size-full items-center justify-center bg-secondary/50',
)

interface MediaLoadingProps extends React.HTMLAttributes<HTMLDivElement>, VariantProps<typeof mediaLoadingVariants> {}

const MediaLoading = forwardRef<HTMLDivElement, MediaLoadingProps>(
  ({ className, children, ...props }, ref) => {
    if (children) {
      return (
        <div ref={ref} className={cn(mediaLoadingVariants({ className }))} {...props}>
          {children}
        </div>
      )
    }

    return (
      <Skeleton
        ref={ref}
        className={cn('absolute inset-0 size-full', className)}
        {...props}
      />
    )
  },
)
MediaLoading.displayName = 'MediaLoading'

// --- 2. Media Fallback (Primitive) ---

const mediaFallbackVariants = cva(
  'absolute inset-0 z-10 flex size-full items-center justify-center bg-muted text-muted-foreground',
)

interface MediaFallbackProps extends React.HTMLAttributes<HTMLDivElement>, VariantProps<typeof mediaFallbackVariants> {}

const MediaFallback = forwardRef<HTMLDivElement, MediaFallbackProps>(
  ({ className, ...props }, ref) => {
    return (
      <div
        ref={ref}
        className={cn(mediaFallbackVariants({ className }))}
        {...props}
      />
    )
  },
)
MediaFallback.displayName = 'MediaFallback'

// --- 3. Media Image (Smart Particle) ---

const mediaContainerVariants = cva('relative overflow-hidden', {
  variants: {
    isLoaded: {
      true: 'bg-transparent',
      false: 'bg-muted/10',
    },
  },
  defaultVariants: {
    isLoaded: false,
  },
})

export interface MediaImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  loadingFallback?: React.ReactNode
  errorFallback?: React.ReactNode
  containerClassName?: string
}

const MediaImage = forwardRef<HTMLImageElement, MediaImageProps>(
  ({ src, className, containerClassName, loadingFallback, errorFallback, onLoad, onError, alt, ...props }, ref) => {
    const [status, setStatus] = useState<MediaStatus>('loading')
    const imgRef = useRef<HTMLImageElement>(null)

    const handleLoad = useCallback((e: React.SyntheticEvent<HTMLImageElement, Event>) => {
      setStatus('success')
      onLoad?.(e)
    }, [onLoad])

    const handleError = useCallback((e: React.SyntheticEvent<HTMLImageElement, Event>) => {
      setStatus('error')
      onError?.(e)
    }, [onError])

    const mergedRef = useCallback((node: HTMLImageElement | null) => {
      imgRef.current = node
      if (typeof ref === 'function') {
        ref(node)
      }
      else if (ref) {
        ref.current = node
      }
    }, [ref])

    useLayoutEffect(() => {
      if (imgRef.current?.complete && imgRef.current.naturalWidth > 0) {
        Promise.resolve().then(() => setStatus('success'))
      }
    }, [])

    const isLoading = status === 'loading'
    const isError = status === 'error'
    const isSuccess = status === 'success'
    const resolvedSrc = typeof src === 'string'
      ? proxyMedia(src)
      : src

    return (
      <div className={cn(
        mediaContainerVariants({ isLoaded: isSuccess }),
        containerClassName,
        'w-full h-full',
      )}
      >
        <img
          ref={mergedRef}
          src={resolvedSrc}
          onLoad={handleLoad}
          onError={handleError}
          alt={alt}
          data-status={status}
          referrerPolicy="no-referrer"
          loading="lazy"
          className={cn(
            'size-full object-cover transition-opacity duration-300',
            isSuccess ? 'opacity-100' : 'opacity-0',
            className,
          )}
          {...props}
        />

        {isLoading && (loadingFallback ?? <MediaLoading />)}
        {isError && (errorFallback ?? <MediaFallback />)}
      </div>
    )
  },
)
MediaImage.displayName = 'MediaImage'

// --- 4. Media Video (Smart Particle) ---

export interface MediaVideoProps extends React.VideoHTMLAttributes<HTMLVideoElement> {
  loadingFallback?: React.ReactNode
  errorFallback?: React.ReactNode
  containerClassName?: string
}

const MediaVideo = forwardRef<HTMLVideoElement, MediaVideoProps>(
  ({
    src,
    poster,
    className,
    containerClassName,
    loadingFallback,
    errorFallback,
    onLoadedData,
    onError,
    preload = 'metadata',
    ...props
  }, ref) => {
    const [status, setStatus] = useState<MediaStatus>('loading')
    const videoRef = useRef<HTMLVideoElement>(null)

    const handleLoadedData = (e: React.SyntheticEvent<HTMLVideoElement, Event>) => {
      setStatus('success')
      onLoadedData?.(e)
    }

    const handleError = (e: React.SyntheticEvent<HTMLVideoElement, Event>) => {
      setStatus('error')
      onError?.(e)
    }

    const mergedRef = (node: HTMLVideoElement | null) => {
      videoRef.current = node
      if (typeof ref === 'function') {
        ref(node)
      }
      else if (ref) {
        ref.current = node
      }
    }

    // 客户端检查视频是否已加载
    useLayoutEffect(() => {
      const video = videoRef.current
      if (video && video.readyState >= 2) { // HAVE_CURRENT_DATA
        Promise.resolve().then(() => setStatus('success'))
      }
    }, [])

    const isLoading = status === 'loading' && preload !== 'none'
    const isError = status === 'error'
    const isSuccess = status === 'success'
    const resolvedSrc = typeof src === 'string'
      ? proxyMedia(src)
      : src
    const resolvedPoster = typeof poster === 'string'
      ? proxyMedia(poster)
      : poster

    return (
      <div
        className={cn(
          mediaContainerVariants({ isLoaded: isSuccess }),
          'w-full h-full',
          containerClassName,
        )}
        data-status={status}
      >
        <video
          ref={mergedRef}
          src={resolvedSrc}
          poster={resolvedPoster}
          onLoadedData={handleLoadedData}
          onError={handleError}
          data-status={status}
          preload={preload}
          className={cn(
            'size-full object-cover transition-opacity duration-300',
            isSuccess ? 'opacity-100' : 'opacity-0',
            className,
          )}
          {...props}
        />

        {isLoading && (loadingFallback ?? <MediaLoading />)}
        {isError && (errorFallback ?? <MediaFallback />)}
      </div>
    )
  },
)
MediaVideo.displayName = 'MediaVideo'

export { MediaFallback, MediaImage, MediaLoading, MediaVideo }
