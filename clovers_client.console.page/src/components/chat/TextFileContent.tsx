import { fileName } from '@/lib/message';
import { Markdown } from './Markdown';

const CODE_LANGUAGES: Record<string, string> = {
    js: 'javascript', jsx: 'javascript', mjs: 'javascript', cjs: 'javascript',
    ts: 'typescript', tsx: 'typescript', mts: 'typescript', cts: 'typescript',
    py: 'python', pyw: 'python',
    c: 'c', h: 'c',
    cc: 'cpp', cpp: 'cpp', cxx: 'cpp', hh: 'cpp', hpp: 'cpp', hxx: 'cpp',
    cs: 'csharp', java: 'java', kt: 'kotlin', kts: 'kotlin',
    go: 'go', rs: 'rust', rb: 'ruby', php: 'php', lua: 'lua', swift: 'swift',
    css: 'css', scss: 'scss',
    vue: 'xml', svelte: 'xml', xml: 'xml', svg: 'xml',
    json: 'json', jsonc: 'json', jsonl: 'json',
    yaml: 'yaml', yml: 'yaml', toml: 'ini', ini: 'ini',
    sh: 'bash', bash: 'bash', zsh: 'bash', fish: 'shell',
    ps1: 'powershell', psm1: 'powershell', psd1: 'powershell',
    sql: 'sql', diff: 'diff', patch: 'diff',
    // 尚未注册语法的代码文件仍作为代码展示，保留缩进与复制按钮。
    bat: 'plaintext', cmd: 'plaintext', r: 'plaintext', dart: 'plaintext',
    ex: 'plaintext', exs: 'plaintext', erl: 'plaintext', hs: 'plaintext',
    pl: 'plaintext', pm: 'plaintext', scala: 'plaintext', groovy: 'plaintext',
    less: 'plaintext', sass: 'plaintext', graphql: 'plaintext', gql: 'plaintext',
};

/** 仅根据文件扩展名选择展示方式，忽略 URL 的查询参数及片段。 */
export function TextFileContent({ url, text }: { url: string; text: string }) {
    const name = fileName(url);
    const dot = name.lastIndexOf('.');
    const extension = dot > 0 ? name.slice(dot + 1).toLowerCase() : '';

    if (extension === 'md' || extension === 'markdown') return <Markdown text={text} />;
    if (extension === 'html' || extension === 'htm') return (
        <iframe
            title={`HTML 预览：${name}`}
            srcDoc={text}
            sandbox=""
            referrerPolicy="no-referrer"
            className="h-[60dvh] w-full rounded-[var(--r-xs)] border-0 bg-white"
        />
    );
    // 使用 own-property 检查，避免 constructor 等未知扩展名命中对象原型。
    if (Object.hasOwn(CODE_LANGUAGES, extension)) {
        return <Markdown text={text} codeLanguage={CODE_LANGUAGES[extension]} />;
    }
    return <pre className="whitespace-pre-wrap break-words font-mono text-sm leading-relaxed">{text}</pre>;
}
