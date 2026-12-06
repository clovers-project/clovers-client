import type { FeedItem } from '@/types/protocol';
import { STORE_MESSAGES, enqueueWrite, getDB, type StoredFeedItem } from './db';

export const historyStore = {
    /** 读取某个会话的全部消息（按时间升序） */
    async load(groupId: string): Promise<FeedItem[]> {
        try {
            const db = await getDB();
            const rows = (await db.getAllFromIndex(
                STORE_MESSAGES,
                'by-group',
                groupId,
            )) as StoredFeedItem[];
            return rows.sort((a, b) => a.time - b.time);
        } catch (err) {
            console.error('[history] 读取失败', err);
            return [];
        }
    },

    /** 追加一条（写队列内串行执行） */
    append(item: FeedItem): Promise<void> {
        return enqueueWrite(item.groupId, async () => {
            try {
                const db = await getDB();
                await db.put(STORE_MESSAGES, item as StoredFeedItem);
            } catch (err) {
                console.error('[history] 写入失败', err);
            }
        });
    },

    /** 批量写入（迁移时用） */
    appendMany(groupId: string, items: FeedItem[]): Promise<void> {
        if (items.length === 0) return Promise.resolve();
        return enqueueWrite(groupId, async () => {
            try {
                const db = await getDB();
                const tx = db.transaction(STORE_MESSAGES, 'readwrite');
                await Promise.all([
                    ...items.map((item) => tx.store.put(item as StoredFeedItem)),
                    tx.done,
                ]);
            } catch (err) {
                console.error('[history] 批量写入失败', err);
            }
        });
    },

    async remove(groupId: string, id: string): Promise<void> {
        return enqueueWrite(groupId, async () => {
            try {
                const db = await getDB();
                await db.delete(STORE_MESSAGES, id);
            } catch (err) {
                console.error('[history] 删除失败', err);
            }
        });
    },

    async clear(groupId: string): Promise<void> {
        return enqueueWrite(groupId, async () => {
            try {
                const db = await getDB();
                const keys = await db.getAllKeysFromIndex(STORE_MESSAGES, 'by-group', groupId);
                const tx = db.transaction(STORE_MESSAGES, 'readwrite');
                await Promise.all([...keys.map((k) => tx.store.delete(k)), tx.done]);
            } catch (err) {
                console.error('[history] 清空失败', err);
            }
        });
    },

    async clearAll(): Promise<void> {
        try {
            const db = await getDB();
            await db.clear(STORE_MESSAGES);
        } catch (err) {
            console.error('[history] 全量清空失败', err);
        }
    },

    /** 列出所有存在历史记录的会话 ID（用于导出全部/统计） */
    async groups(): Promise<string[]> {
        try {
            const db = await getDB();
            const keys = await db.getAllKeysFromIndex(STORE_MESSAGES, 'by-group');
            return Array.from(new Set(keys as string[]));
        } catch {
            return [];
        }
    },
};
