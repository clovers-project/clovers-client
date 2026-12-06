import type { FileRecord } from '@/types/protocol';
import { summarize } from './format';

/** 协议没有单独的文件名字段，从 URL 路径取名，忽略查询参数。 */
export function fileName(url: string): string {
    try {
        const path = new URL(url, 'http://clovers.local').pathname;
        return decodeURIComponent(path.split('/').filter(Boolean).at(-1) ?? '') || '文件';
    } catch {
        return '文件';
    }
}

export function fileLabel(mime: string): string {
    switch (mime) {
        case 'image': return '图片';
        case 'audio': return '语音';
        case 'video': return '视频';
        default: return '文件';
    }
}

/** 会话摘要、通知和引用统一使用同一套消息文案。 */
export function messagePreview(
    message: { text: string; images?: string[] } | Pick<FileRecord, 'mime' | 'url'>,
    limit = 60,
): string {
    if ('url' in message) {
        const label = `[${fileLabel(message.mime)}]`;
        return summarize(message.mime === 'text' || message.mime === 'application'
            ? `${label} ${fileName(message.url)}` : label, limit);
    }
    return summarize(message.text || (message.images?.length ? '[图片]' : ''), limit);
}
