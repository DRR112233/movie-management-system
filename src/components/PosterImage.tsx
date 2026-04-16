import React from 'react';
import { Film } from 'lucide-react';
import { cn } from '@/lib/utils';

interface PosterImageProps {
  src?: string | null;
  alt?: string;
  className?: string;
  innerClassName?: string;
  aspectRatio?: '2/3' | '1/1';
  showPlaceholderIcon?: boolean;
}

/** 统一海报/占位图：比例 2:3、圆角、无图时渐变占位 + 图标 */
export default function PosterImage({
  src,
  alt = '',
  className,
  innerClassName,
  aspectRatio = '2/3',
  showPlaceholderIcon = true,
}: PosterImageProps) {
  const [loaded, setLoaded] = React.useState(false);
  const [error, setError] = React.useState(false);
  const hasImage = src && !error;

  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-xl bg-gradient-to-br from-white/40 to-white/20 border border-white/50 shadow-inner flex items-center justify-center',
        aspectRatio === '2/3' ? 'aspect-[2/3]' : 'aspect-square',
        className
      )}
    >
      {hasImage ? (
        <img
          src={src}
          alt={alt}
          className={cn('w-full h-full object-cover', !loaded && 'opacity-0', innerClassName)}
          loading="lazy"
          onLoad={() => setLoaded(true)}
          onError={() => setError(true)}
        />
      ) : null}
      {(!hasImage || !loaded) && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-[var(--color-text)]/50">
          {showPlaceholderIcon && <Film size={aspectRatio === '2/3' ? 28 : 24} strokeWidth={1.5} />}
          <span className="text-xs">暂无海报</span>
        </div>
      )}
    </div>
  );
}
