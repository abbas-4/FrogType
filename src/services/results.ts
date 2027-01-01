import type { DailyChallenge } from '../domain/daily';
import type { Lesson } from '../domain/lessons';
import { recordResult, type RecordOutcome } from '../domain/recordResult';
import { authStore } from '../state/auth';
import { progressStore } from '../state/store';
import type { TestResult } from '../types';
import { announceLevel, announceUnlocks } from './achievements';
import { syncNow } from './sync';

/** Records a finished test locally (always), then syncs if signed in. */
export function saveResult(r: TestResult, ctx: { lesson?: Lesson; daily?: DailyChallenge } = {}): RecordOutcome {
  const before = progressStore.get();
  const out = recordResult(before, r, { now: new Date(), ...ctx });
  if (out.progress === before) return out;
  const signedIn = authStore.get().user !== null;
  progressStore.set(signedIn ? { ...out.progress, pendingSync: [...out.progress.pendingSync, r.id] } : out.progress);
  announceUnlocks(out.unlocked);
  announceLevel(before, out.progress);
  if (signedIn) void syncNow(true);
  return out;
}
