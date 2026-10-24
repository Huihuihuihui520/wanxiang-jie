import { describe, expect, it } from 'vitest';
import {
  addItem, addSocket, createLoadout, freeSocketHosts, hasFreeSlot, levelOf, mainArtifacts, replaceArtifact, socketArtifact,
  socketedIn, upgradeItem,
} from '../../src/systems/loadout';

describe('配装', () => {
  it('开局带 1 件 1 级法宝，无功法', () => {
    const l = createLoadout(4, 4, 'a1');
    expect(l.artifacts).toEqual([{ id: 'a1', level: 1 }]);
    expect(l.techniques).toEqual([]);
  });

  it('装入新项目为 1 级，且不修改原对象', () => {
    const l = createLoadout(4, 4, 'a1');
    const next = addItem(l, 'technique', 't1');
    expect(levelOf(next, 'technique', 't1')).toBe(1);
    expect(levelOf(l, 'technique', 't1')).toBe(0);
  });

  it('槽位满时不能再装入', () => {
    let l = createLoadout(2, 1, 'a1');
    l = addItem(l, 'artifact', 'a2');
    expect(hasFreeSlot(l, 'artifact')).toBe(false);
    expect(() => addItem(l, 'artifact', 'a3')).toThrow();
  });

  it('不能重复装入', () => {
    const l = createLoadout(4, 4, 'a1');
    expect(() => addItem(l, 'artifact', 'a1')).toThrow();
  });

  it('升级到上限后不能再升', () => {
    let l = createLoadout(4, 4, 'a1');
    l = upgradeItem(l, 'artifact', 'a1', 2);
    expect(levelOf(l, 'artifact', 'a1')).toBe(2);
    expect(() => upgradeItem(l, 'artifact', 'a1', 2)).toThrow();
  });

  it('替换法宝保留槽位位置', () => {
    let l = createLoadout(4, 4, 'a1');
    l = addItem(l, 'artifact', 'a2');
    l = replaceArtifact(l, 'a1', 'evo', 1);
    expect(l.artifacts.map((a) => a.id)).toEqual(['evo', 'a2']);
  });

  it('镶入辅孔：不占主位，宿主辅孔满后不能再镶', () => {
    let l = createLoadout(2, 2, 'a1', 1);
    expect(freeSocketHosts(l)).toEqual(['a1']);
    l = socketArtifact(l, 'a2', 'a1');
    expect(mainArtifacts(l).map((a) => a.id)).toEqual(['a1']);
    expect(socketedIn(l, 'a1').map((a) => a.id)).toEqual(['a2']);
    expect(hasFreeSlot(l, 'artifact')).toBe(true);
    expect(freeSocketHosts(l)).toEqual([]);
    expect(() => socketArtifact(l, 'a3', 'a1')).toThrow();
    expect(() => socketArtifact(l, 'a2', 'a1')).toThrow();
  });

  it('不能镶到辅孔里的法宝上，升级辅孔里的法宝保留位置', () => {
    let l = socketArtifact(createLoadout(2, 2, 'a1', 1), 'a2', 'a1');
    expect(() => socketArtifact(l, 'a3', 'a2')).toThrow();
    l = upgradeItem(l, 'artifact', 'a2', 5);
    expect(socketedIn(l, 'a1')).toEqual([{ id: 'a2', level: 2, host: 'a1' }]);
  });

  it('加辅孔不超过上限，只对主位有效', () => {
    let l = createLoadout(2, 2, 'a1', 1);
    l = addSocket(addSocket(addSocket(l, 'a1', 3), 'a1', 3), 'a1', 3);
    expect(mainArtifacts(l)[0].sockets).toBe(3);
    l = socketArtifact(l, 'a2', 'a1');
    expect(addSocket(l, 'a2', 3)).toEqual(l);
  });

  it('进化替换主法宝时，辅孔里的器灵跟随新 id', () => {
    let l = socketArtifact(createLoadout(2, 2, 'a1', 1), 'a2', 'a1');
    l = replaceArtifact(l, 'a1', 'evo', 1);
    expect(socketedIn(l, 'evo').map((a) => a.id)).toEqual(['a2']);
    expect(mainArtifacts(l)).toEqual([{ id: 'evo', level: 1 }]);
  });
});

