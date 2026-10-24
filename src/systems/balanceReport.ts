// 生成数值检查表（Markdown），CI 中写入 Job Summary

import type { ArtifactDef } from '../data/artifacts/types';
import { enemyHpAt, estimatePerf, type BalanceAssumptions } from './balance';

export interface ReportOptions {
  artifacts: readonly ArtifactDef[];
  enemyBaseHp: number;
  hpGrowthPerMin: number;
  hpGrowthQuadPerMin2: number;
  levels: readonly number[];
  minutes: readonly number[];
  assumptions: BalanceAssumptions;
}

const SCHOOL_LABEL: Record<string, string> = { sword: '剑修', body: '体修', poison: '毒修', array: '阵修', general: '通用' };

export function buildBalanceReport(o: ReportOptions): string {
  const lines: string[] = [];
  lines.push('## 数值检查表');
  lines.push('');
  lines.push(
    `假设：怪群密度 ${(o.assumptions.crowdDensity * 1e4).toFixed(2)} 只/万平方像素，无功法加成。` +
      '“击”= 杀死一只杂兵所需命中次数；“清怪/秒”= 密集怪群中每秒击杀估计。',
  );
  for (const minute of o.minutes) {
    const hp = enemyHpAt(o.enemyBaseHp, o.hpGrowthPerMin, minute, o.hpGrowthQuadPerMin2);
    lines.push('');
    lines.push(`### 第 ${minute} 分钟（杂兵 ${hp.toFixed(1)} 血）`);
    lines.push('');
    const header = ['流派', '法宝', ...o.levels.flatMap((lv) => [`${lv}级 击`, `${lv}级 单体秒伤`, `${lv}级 清怪/秒`])];
    lines.push(`| ${header.join(' | ')} |`);
    lines.push(`|${header.map(() => '---').join('|')}|`);
    for (const a of o.artifacts) {
      if (a.evolved) continue;
      const cells = o.levels.flatMap((lv) => {
        const perf = estimatePerf(a.levels[Math.min(lv, a.levels.length) - 1], hp, 1, o.assumptions);
        return perf ? [String(perf.hitsToKill), perf.singleDps.toFixed(1), perf.killsPerSec.toFixed(2)] : ['—', '—', '—'];
      });
      lines.push(`| ${SCHOOL_LABEL[a.school] ?? a.school} | ${a.name} | ${cells.join(' | ')} |`);
    }
    const evolved = o.artifacts.filter((a) => a.evolved);
    if (evolved.length === 0) continue;
    lines.push('');
    lines.push('| 流派 | 本命仙器 | 击 | 单体秒伤 | 清怪/秒 |');
    lines.push('|---|---|---|---|---|');
    for (const a of evolved) {
      const perf = estimatePerf(a.levels[0], hp, 1, o.assumptions);
      const cells = perf ? [String(perf.hitsToKill), perf.singleDps.toFixed(1), perf.killsPerSec.toFixed(2)] : ['—', '—', '—'];
      lines.push(`| ${SCHOOL_LABEL[a.school] ?? a.school} | ${a.name} | ${cells.join(' | ')} |`);
    }
  }
  return lines.join('\n') + '\n';
}
