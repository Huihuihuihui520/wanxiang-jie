// 对象池通用复用与 FIFO 优先回收辅助（纯函数，防止池满回收时漏出活跃队列导致永久僵死）

export interface PoolableSlot {
  active: boolean;
}

export interface PoolAcquireResult<T> {
  readonly slot: T | null;
  readonly evicted: boolean;
}

/**
 * 从对象池申请可用槽位：
 * 1) 优先找空闲槽并推入 activeList；
 * 2) 若池已满，优先挑选可优先回收的衍生对象，将其移至队尾（保序不丢队）并返回。
 */
export function acquirePoolSlot<T extends PoolableSlot>(
  pool: readonly T[],
  activeList: T[],
  preferEvict: (slot: T) => boolean,
): PoolAcquireResult<T> {
  const free = pool.find((s) => !s.active);
  if (free) {
    activeList.push(free);
    return { slot: free, evicted: false };
  }
  if (activeList.length === 0) return { slot: null, evicted: false };

  const preferredIdx = activeList.findIndex(preferEvict);
  const evictIdx = preferredIdx >= 0 ? preferredIdx : 0;
  const evicted = activeList.splice(evictIdx, 1)[0];
  if (!evicted) return { slot: null, evicted: false };
  activeList.push(evicted);
  return { slot: evicted, evicted: true };
}
