import { achievementXpKey, type Achievement } from '../domain/achievements';
import { levelFromXp, totalXp } from '../domain/progression';
import { reconcileAchievements } from '../domain/recordResult';
import { progressStore } from '../state/store';
import { pushToast } from '../state/toasts';
import type { Progress, XpTransaction } from '../types';

const MAX_CARDS = 3;

/** Unlock cards (secrets and legendaries linger a little longer), collapsed into one summary when many land at once. */
export function announceUnlocks(unlocked: Achievement[]) {
  if (unlocked.length > MAX_CARDS) {
    pushToast(`${unlocked.length} achievements unlocked`, unlocked.map((a) => a.title).join(' · '), 7000);
    return;
  }
  for (const a of unlocked) pushToast(a.secret ? 'Secret discovered' : 'Achievement unlocked', a.title, a.secret || a.tier === 'legendary' ? 8000 : 6000, a.id);
}

/**
 * Re-checks achievements against what this device already knows (new rules, merged cloud history) without a new test.
 * Rewards are keyed in the XP ledger, so calling this any number of times pays each achievement once.
 */
export function refreshAchievements(now = new Date()): void {
  const before = progressStore.get();
  const out = reconcileAchievements(before, now);
  if (out.progress === before) return;
  progressStore.set(out.progress);
  announceUnlocks(out.unlocked);
  const fresh = new Set(out.unlocked.map((a) => achievementXpKey(a.id)));
  const backPay = sumXp(out.xpAdded.filter((x) => !fresh.has(x.key)));
  if (backPay > 0) pushToast('Achievement rewards', `+${backPay} XP for achievements you had already earned.`, 6000);
  announceLevel(before, out.progress);
}

export function announceLevel(before: Progress, after: Progress) {
  const [a, b] = [levelFromXp(totalXp(before.xp)).level, levelFromXp(totalXp(after.xp)).level];
  if (b > a) pushToast(`Level ${b}`, 'Keep it up.');
}

const sumXp = (xs: XpTransaction[]) => xs.reduce((s, x) => s + x.amount, 0);
