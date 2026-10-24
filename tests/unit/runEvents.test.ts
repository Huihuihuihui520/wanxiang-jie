import { describe, expect, it } from 'vitest';
import { MAX_EVENT_DEPTH, RunEvents } from '../../src/game/RunEvents';

// 局内事件总线：订阅、退订、嵌套派发上限

const hurt = { amount: 1, hpLost: 1, contact: false };

describe('RunEvents', () => {
  it('订阅后收到事件，退订后不再收到', () => {
    const events = new RunEvents();
    const got: number[] = [];
    const off = events.on('hurt', (e) => got.push(e.amount));
    events.emit('hurt', hurt);
    off();
    events.emit('hurt', hurt);
    expect(got).toEqual([1]);
  });

  it('回调里再派发事件时，嵌套层数不超过上限（防止效果互相回调）', () => {
    const events = new RunEvents();
    let calls = 0;
    events.on('hurt', () => { calls += 1; events.emit('hurt', hurt); });
    events.emit('hurt', hurt);
    expect(calls).toBe(MAX_EVENT_DEPTH);
  });

  it('回调里退订不影响本次派发的其他订阅者', () => {
    const events = new RunEvents();
    const got: string[] = [];
    const offA = events.on('hurt', () => { got.push('a'); offA(); });
    events.on('hurt', () => got.push('b'));
    events.emit('hurt', hurt);
    events.emit('hurt', hurt);
    expect(got).toEqual(['a', 'b', 'b']);
  });
});
