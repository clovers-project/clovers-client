/**
 * download.ts —— 把内存里的内容存成文件（导出功能用）
 */

export function downloadBlob(filename: string, blob: Blob): void {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    // 给浏览器一点时间开始下载再回收
    setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function downloadText(filename: string, text: string, mime = 'text/plain;charset=utf-8'): void {
    downloadBlob(filename, new Blob([text], { type: mime }));
}

/** 同源直接下载；跨域先转 Blob，避免 download 属性被浏览器忽略而跳走。 */
export async function downloadFile(url: string, filename: string): Promise<void> {
    const target = new URL(url, window.location.href);
    if (!['http:', 'https:', 'blob:'].includes(target.protocol)) throw new Error('无效的文件链接');
    if (target.origin !== window.location.origin) {
        const response = await fetch(target.href);
        if (!response.ok) throw new Error(`下载失败：${response.status}`);
        downloadBlob(filename, await response.blob());
        return;
    }
    const link = document.createElement('a');
    link.href = target.href;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
}

export async function copyText(text: string): Promise<boolean> {
    try {
        if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(text);
            return true;
        }
    } catch {
        /* 回退到 execCommand */
    }
    try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        return ok;
    } catch {
        return false;
    }
}
