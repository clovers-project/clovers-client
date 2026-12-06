import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, FileQuestion, FileText, LoaderCircle, Play, Video, Volume2 } from 'lucide-react';
import type { FileRecord } from '@/types/protocol';
import { Modal } from '@/components/ui/Modal';
import { downloadFile } from '@/lib/download';
import { fileName } from '@/lib/message';
import { toast } from '@/store/ui';
import { cn } from '@/lib/cn';
import { ChatImage } from './ChatImage';
import { TextFileContent } from './TextFileContent';

let activeMedia: HTMLMediaElement | null = null;

function useMedia<T extends HTMLMediaElement>() {
    const ref = useRef<T>(null);
    useEffect(() => {
        const media = ref.current;
        return () => {
            media?.pause();
            if (activeMedia === media) activeMedia = null;
        };
    }, []);
    const onPlay = () => {
        const media = ref.current;
        if (activeMedia && activeMedia !== media) activeMedia.pause();
        activeMedia = media;
    };
    const attach = useCallback((element: T | null) => { ref.current = element; }, []);
    return { ref: attach, onPlay };
}

function mediaTime(value: number): string {
    if (!Number.isFinite(value) || value < 0) return '--:--';
    const seconds = Math.floor(value);
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** 与预览入口独立，点击此按钮只触发下载。 */
function DownloadButton({ url, name, label = false }: { url: string; name: string; label?: boolean }) {
    const [busy, setBusy] = useState(false);
    return (
        <button
            type="button"
            disabled={busy}
            aria-label={`下载文件：${name}`}
            title="下载文件"
            onClick={async (event) => {
                event.stopPropagation();
                setBusy(true);
                try {
                    await downloadFile(url, name);
                } catch {
                    toast.error('下载失败', '请检查网络或文件链接后重试');
                } finally {
                    setBusy(false);
                }
            }}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-[var(--r-xs)] p-2 text-sm transition-colors hover:bg-current/10 disabled:opacity-50"
        >
            {busy ? <LoaderCircle size={16} className="animate-spin-slow" /> : <Download size={16} />}
            {label && <span>{busy ? '下载中…' : '下载文件'}</span>}
        </button>
    );
}

function AudioThumbnail({ url, onPreview }: { url: string; onPreview: () => void }) {
    const [duration, setDuration] = useState(NaN);
    return (
        <button type="button" aria-label="预览语音" onClick={onPreview}
            className="flex w-56 min-w-0 max-w-full items-center gap-3 py-1 text-left transition-opacity hover:opacity-75">
            <audio src={url} preload="metadata" onLoadedMetadata={(event) => setDuration(event.currentTarget.duration)} />
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-current/10">
                <Volume2 size={20} />
            </span>
            <span className="min-w-0 flex-1">
                <span className="flex h-5 items-center gap-1" aria-hidden="true">
                    {[8, 14, 20, 12, 18, 10, 16, 8].map((height, index) => (
                        <span key={index} className="w-0.5 rounded-full bg-current" style={{ height }} />
                    ))}
                </span>
                <span className="mt-1 block text-[11px] opacity-65">点击播放语音</span>
            </span>
            <span className="shrink-0 text-xs tabular-nums">{mediaTime(duration)}</span>
        </button>
    );
}

function VideoThumbnail({ url, onPreview }: { url: string; onPreview: () => void }) {
    const [duration, setDuration] = useState(NaN);
    return (
        <button type="button" aria-label={`预览视频：${fileName(url)}`} onClick={onPreview}
            className="group/video relative block aspect-video w-72 min-w-0 max-w-full overflow-hidden rounded-[var(--r-xs)] bg-black text-white">
            <Video size={42} className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-white/25" />
            <video src={url} preload="metadata" muted playsInline aria-hidden="true"
                onLoadedMetadata={(event) => setDuration(event.currentTarget.duration)}
                className="pointer-events-none absolute inset-0 size-full object-cover" />
            <span className="absolute inset-0 bg-black/20 transition-colors group-hover/video:bg-black/35" />
            <span className="absolute left-1/2 top-1/2 flex size-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/40 bg-black/40">
                <Play size={23} className="ml-0.5" />
            </span>
            <span className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-3 bg-gradient-to-t from-black/75 to-transparent px-3 pb-2 pt-6 text-xs">
                <span>点击预览视频</span>
                {Number.isFinite(duration) && <span className="tabular-nums">{mediaTime(duration)}</span>}
            </span>
        </button>
    );
}

function MediaPreview({ url, video }: { url: string; video: boolean }) {
    const { ref, onPlay } = useMedia<HTMLMediaElement>();
    const [failed, setFailed] = useState(false);
    const props = {
        src: url,
        controls: true,
        autoPlay: true,
        onPlay,
        onError: () => setFailed(true),
    };
    return (
        <div className={cn(!video && 'py-4')}>
            {video ? (
                <video {...props} ref={ref} playsInline
                    className="max-h-[65dvh] w-full rounded-[var(--r-xs)] bg-black" />
            ) : (
                <audio {...props} ref={ref} className="w-full" />
            )}
            {failed && <p role="alert" className="mt-3 text-sm text-muted">加载失败或浏览器不支持此格式，可以下载后播放。</p>}
        </div>
    );
}

function TextPreview({ url }: { url: string }) {
    const [text, setText] = useState<string | null>(null);
    const [failed, setFailed] = useState(false);
    const [attempt, setAttempt] = useState(0);
    useEffect(() => {
        const controller = new AbortController();
        setText(null);
        setFailed(false);
        void fetch(url, { signal: controller.signal })
            .then((response) => {
                if (!response.ok) throw new Error(`读取失败：${response.status}`);
                return response.text();
            })
            .then((value) => { if (!controller.signal.aborted) setText(value); })
            .catch(() => { if (!controller.signal.aborted) setFailed(true); });
        return () => controller.abort();
    }, [url, attempt]);
    if (failed) return (
        <div role="alert" className="flex flex-col items-center gap-3 py-8 text-sm text-muted">
            <p>文本加载失败，可以重试或下载后查看。</p>
            <button type="button" onClick={() => setAttempt((value) => value + 1)} className="rounded-[var(--r-xs)] border border-line px-3 py-1.5 hover:bg-hover">重试</button>
        </div>
    );
    if (text === null) return (
        <div role="status" className="flex items-center justify-center gap-2 py-8 text-sm text-muted">
            <LoaderCircle size={18} className="animate-spin-slow" /> 正在加载文本…
        </div>
    );
    return text ? <TextFileContent url={url} text={text} /> : <p className="py-8 text-center text-sm text-muted">文件内容为空</p>;
}

function ImagePreview({ url }: { url: string }) {
    const [failed, setFailed] = useState(false);
    return failed ? <p role="alert" className="py-8 text-center text-sm text-muted">图片加载失败，可以下载后查看。</p> : (
        <img src={url} alt="完整图片预览" onError={() => setFailed(true)} className="mx-auto max-h-[65dvh] max-w-full object-contain" />
    );
}

function FilePreview({ item }: { item: FileRecord }) {
    switch (item.mime) {
        case 'audio': return <MediaPreview url={item.url} video={false} />;
        case 'video': return <MediaPreview url={item.url} video />;
        case 'image': return <ImagePreview url={item.url} />;
        case 'text': return <TextPreview url={item.url} />;
        default: return (
            <div className="flex flex-col items-center gap-3 py-8 text-center">
                <FileQuestion size={40} className="text-subtle" />
                <p className="text-sm font-medium">此类型文件无法预览</p>
                <p className="text-sm text-muted">是否下载该文件？</p>
            </div>
        );
    }
}

export function FileMessage({ item }: { item: FileRecord }) {
    const [open, setOpen] = useState(false);
    const container = useRef<HTMLDivElement>(null);
    const name = fileName(item.url);
    const close = useCallback(() => {
        setOpen(false);
        container.current?.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true });
    }, []);
    const preview = () => setOpen(true);
    let thumbnail;
    switch (item.mime) {
        case 'audio': thumbnail = <AudioThumbnail url={item.url} onPreview={preview} />; break;
        case 'video': thumbnail = <VideoThumbnail url={item.url} onPreview={preview} />; break;
        case 'image': thumbnail = <ChatImage src={item.url} onPreview={preview} />; break;
        default: thumbnail = (
            <button type="button" aria-label={`预览文件：${name}`} onClick={preview}
                className="flex w-56 min-w-0 max-w-full items-center gap-3 py-1 text-left transition-opacity hover:opacity-75">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-[var(--r-xs)] bg-current/10"><FileText size={22} /></span>
                <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium" title={name}>{name}</span>
                    <span className="mt-1 block text-[11px] opacity-65">点击预览文件</span>
                </span>
            </button>
        );
    }
    return (
        <>
            <div ref={container} className="flex min-w-0 max-w-full items-center gap-2">
                {thumbnail}
                <DownloadButton url={item.url} name={name} />
            </div>
            <Modal open={open} onClose={close} title={name} width="lg"
                footer={<DownloadButton url={item.url} name={name} label />}>
                {open && <FilePreview item={item} />}
            </Modal>
        </>
    );
}
