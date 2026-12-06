import { useState } from 'react';
import { ImageOff } from 'lucide-react';
import { cn } from '@/lib/cn';

/** 普通图片完整缩放；仅超出 1:3～3:1 的长图裁切成该边界比例。 */
export function ChatImage({ src, onPreview }: { src: string; onPreview: () => void }) {
    const [size, setSize] = useState<{ width: number; height: number } | null>(null);
    const [failed, setFailed] = useState(false);
    const ratio = size ? size.width / size.height : 1;
    const cropped = ratio > 3 || ratio < 1 / 3;
    const frameRatio = Math.max(1 / 3, Math.min(3, ratio));
    const width = size ? Math.min(size.width, 320, 320 * frameRatio) : 240;

    return (
        <button
            type="button"
            aria-label="查看图片"
            title={cropped ? '点击查看完整图片' : '查看图片'}
            onClick={onPreview}
            className="relative block min-w-0 max-w-full shrink overflow-hidden rounded-[var(--r-xs)] border border-black/10 transition-opacity hover:opacity-90"
            style={{ width, aspectRatio: frameRatio }}
        >
            <img
                src={src}
                alt="聊天图片"
                loading="lazy"
                onLoad={(event) => {
                    const image = event.currentTarget;
                    if (image.naturalWidth && image.naturalHeight) {
                        setSize({ width: image.naturalWidth, height: image.naturalHeight });
                    }
                    setFailed(false);
                }}
                onError={() => setFailed(true)}
                className={cn('absolute inset-0 size-full', cropped ? 'object-cover' : 'object-contain', failed && 'invisible')}
            />
            {failed && (
                <span className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-xs opacity-70">
                    <ImageOff size={24} />
                    图片加载失败
                </span>
            )}
        </button>
    );
}
