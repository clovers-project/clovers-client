import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, FileText, LoaderCircle, Pause, Play, Video, Volume2 } from 'lucide-react';
import type { FileRecord } from '@/types/protocol';
import { Modal } from '@/components/ui/Modal';
import { downloadFile } from '@/lib/download';
import { fileName } from '@/lib/message';
import { useUi, toast } from '@/store/ui';
import { cn } from '@/lib/cn';

// 语音与视频共用播放所有权，开始播放下一条时暂停上一条。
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
    return { ref, onPlay };
}

function mediaTime(value: number): string {
    if (!Number.isFinite(value) || value < 0) return '--:--';
    const seconds = Math.floor(value);
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

function DownloadButton({ url, name, compact = false }: { url: string; name: string; compact?: boolean }) {
    const [busy, setBusy] = useState(false);
    return (
        <button
            type="button"
            disabled={busy}
            aria-label={`下载文件：${name}`}
            onClick={async () => {
                setBusy(true);
                try {
                    await downloadFile(url, name);
                } catch {
                    toast.error('下载失败', '请检查网络或文件链接后重试');
                } finally {
                    setBusy(false);
                }
            }}
            className={cn(
                'flex min-w-0 max-w-full items-center gap-3 rounded-[var(--r-xs)] text-left transition-opacity hover:opacity-75 disabled:opacity-50',
                compact ? 'text-xs' : 'w-64 py-1',
            )}
        >
            {compact ? null : (
                <span className="flex size-10 shrink-0 items-center justify-center rounded-[var(--r-xs)] bg-current/10">
                    <FileText size={22} />
                </span>
            )}
            <span className="min-w-0 flex-1">
                <span className="block truncate font-medium" title={name}>{name}</span>
                {!compact && <span className="mt-1 block text-[11px] opacity-65">{busy ? '下载中…' : '点击下载文件'}</span>}
            </span>
            {busy ? <LoaderCircle size={16} className="shrink-0 animate-spin-slow" /> : <Download size={16} className="shrink-0" />}
        </button>
    );
}

function AudioMessage({ url }: { url: string }) {
    const { ref, onPlay } = useMedia<HTMLAudioElement>();
    const [playing, setPlaying] = useState(false);
    const [loading, setLoading] = useState(false);
    const [failed, setFailed] = useState(false);
    const [duration, setDuration] = useState(NaN);
    const [elapsed, setElapsed] = useState(0);

    const toggle = async () => {
        const audio = ref.current;
        if (!audio) return;
        if (!audio.paused) {
            audio.pause();
            setLoading(false);
            return;
        }
        if (loading) return;
        if (failed) audio.load();
        setFailed(false);
        setLoading(true);
        try {
            await audio.play();
        } catch (error) {
            // 切换会话或暂停时中断 play() 不属于文件损坏。
            if (!(error instanceof DOMException && error.name === 'AbortError')) setFailed(true);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="w-56 max-w-full">
            <audio
                ref={ref}
                src={url}
                preload="metadata"
                onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
                onDurationChange={(e) => setDuration(e.currentTarget.duration)}
                onTimeUpdate={(e) => setElapsed(e.currentTarget.currentTime)}
                onPlay={() => { onPlay(); setPlaying(true); }}
                onPause={() => setPlaying(false)}
                onEnded={() => { setPlaying(false); setElapsed(0); }}
                onWaiting={() => setLoading(true)}
                onPlaying={() => setLoading(false)}
                onError={() => { setFailed(true); setPlaying(false); setLoading(false); }}
            />
            <button
                type="button"
                aria-label={failed ? '语音加载失败，点击重试' : playing ? '暂停语音' : '播放语音'}
                aria-pressed={playing}
                aria-busy={loading}
                onClick={() => void toggle()}
                className="flex w-full items-center gap-3 py-1 text-left transition-opacity hover:opacity-75"
            >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-current/10">
                    {loading ? <LoaderCircle size={19} className="animate-spin-slow" /> : playing ? <Pause size={19} /> : <Play size={19} />}
                </span>
                <span className="min-w-0 flex-1">
                    <span className="flex h-5 items-center gap-1" aria-hidden="true">
                        <Volume2 size={16} className="mr-1 shrink-0" />
                        {[8, 14, 20, 12, 18, 10, 16, 8].map((height, index) => (
                            <span
                                key={index}
                                className={cn('voice-bar w-0.5 rounded-full bg-current', playing && !loading && 'is-playing')}
                                style={{ height, animationDelay: `${index * 90}ms` }}
                            />
                        ))}
                    </span>
                    <span className="mt-1 block text-[11px] opacity-65" role="status">
                        {failed ? '加载失败，点击重试' : loading ? '加载中…' : playing ? '正在播放' : elapsed > 0 ? '点击继续播放' : '语音消息'}
                    </span>
                </span>
                <span className="shrink-0 text-xs tabular-nums">{mediaTime(playing || elapsed > 0 ? elapsed : duration)}</span>
            </button>
        </div>
    );
}

function VideoPlayer({ url }: { url: string }) {
    const { ref, onPlay } = useMedia<HTMLVideoElement>();
    const [failed, setFailed] = useState(false);
    return (
        <div>
            <video
                ref={ref}
                src={url}
                controls
                autoPlay
                playsInline
                onPlay={onPlay}
                onError={() => setFailed(true)}
                className="max-h-[65dvh] w-full rounded-[var(--r-xs)] bg-black"
            />
            {failed && <p role="alert" className="mt-3 text-sm text-muted">视频加载失败或浏览器不支持此格式，可以下载后播放。</p>}
        </div>
    );
}

function VideoMessage({ url }: { url: string }) {
    const [open, setOpen] = useState(false);
    const [duration, setDuration] = useState(NaN);
    const button = useRef<HTMLButtonElement>(null);
    const name = fileName(url);
    const close = useCallback(() => {
        setOpen(false);
        button.current?.focus({ preventScroll: true });
    }, []);
    return (
        <>
            <button
                ref={button}
                type="button"
                aria-label={`预览视频：${name}`}
                onClick={() => setOpen(true)}
                className="group/video relative block aspect-video w-72 max-w-full overflow-hidden rounded-[var(--r-xs)] bg-black text-white"
            >
                <Video size={42} className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-white/25" />
                <video
                    src={url}
                    preload="metadata"
                    muted
                    playsInline
                    aria-hidden="true"
                    onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
                    className="pointer-events-none absolute inset-0 size-full object-cover"
                />
                <span className="absolute inset-0 bg-black/20 transition-colors group-hover/video:bg-black/35" />
                <span className="absolute left-1/2 top-1/2 flex size-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/40 bg-black/40">
                    <Play size={23} className="ml-0.5" />
                </span>
                <span className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-3 bg-gradient-to-t from-black/75 to-transparent px-3 pb-2 pt-6 text-xs">
                    <span>点击预览视频</span>
                    {Number.isFinite(duration) && <span className="tabular-nums">{mediaTime(duration)}</span>}
                </span>
            </button>
            <Modal open={open} onClose={close} title={name} width="lg"
                footer={<DownloadButton url={url} name={name} compact />}>
                {open && <VideoPlayer url={url} />}
            </Modal>
        </>
    );
}

export function FileMessage({ item }: { item: FileRecord }) {
    const openLightbox = useUi((s) => s.openLightbox);
    switch (item.mime) {
        case 'audio': return <AudioMessage url={item.url} />;
        case 'video': return <VideoMessage url={item.url} />;
        case 'image': return (
            <button type="button" aria-label="查看图片" onClick={() => openLightbox([item.url], 0)}
                className="block max-w-full overflow-hidden rounded-[var(--r-xs)]">
                <img src={item.url} alt="聊天图片" loading="lazy" className="max-h-64 max-w-full object-contain" />
            </button>
        );
        default: return <DownloadButton url={item.url} name={fileName(item.url)} />;
    }
}
