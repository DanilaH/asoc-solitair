import { notificationState } from '../../src/domain/notifications/state';
import { observeTreasureSave } from '../../src/domain/events/treasure-settlement';
import { mkdirSync, writeFileSync } from 'node:fs';
import { treasureFixture } from '../../tests/fixtures/treasure-266';
import { claimTask, claimTaskMilestone, recordTaskSignal, scheduleTasks } from '../../src/domain/events/daily-tasks';
import { grantShuffleIntro } from '../../src/domain/shuffle-progression';
import { dailyTasksAvailable, RELEASE_UNLOCK } from '../../src/domain/progression';

mkdirSync('.recording/issue266', { recursive: true });
writeFileSync('.recording/issue266/native-fixture.json', JSON.stringify(treasureFixture()));

const fontScale = treasureFixture(RELEASE_UNLOCK.tasks);
if (!dailyTasksAvailable(fontScale)) throw Error('The font-scale fixture needs the actual Tasks unlock');
fontScale.events = { schema: 1, events: [], clocks: {}, treasure: { archive: [], introSeen: true } };
writeFileSync('.recording/issue266/font-scale-277.json', JSON.stringify(fontScale));

const notification = treasureFixture();
const progress = observeTreasureSave(notification, Date.UTC(2026, 11, 13, 11, 58));
if (!progress?.current) throw Error('No Treasure occurrence for native notification evidence');
progress.introSeen = true;
progress.reminders = true;
writeFileSync('.recording/issue266/notification-treasure.json', JSON.stringify(notification));

const rollover = treasureFixture();
const earned = observeTreasureSave(rollover, Date.UTC(2026, 11, 13, 16, 8))!;
const helpers = earned.current!;
if (helpers.config.id !== 'helpers') throw Error('Unexpected Treasure occurrence');
helpers.step = 3;
helpers.progress = helpers.config.gifts[0].target;
earned.introSeen = true;
earned.reminders = true;
const rolloverNotifications = notificationState(rollover);
rolloverNotifications.enabled = rolloverNotifications.categories.timed = true;
writeFileSync('.recording/issue266/notification-rollover.json', JSON.stringify(rollover));

const reward = treasureFixture();
const rewardTime = Date.UTC(2026, 11, 8, 16, 10);
scheduleTasks(reward, rewardTime, [{ id: 'login', kind: 'DailyLogin', target: 1, prize: { kind: 'Medals', quantity: 1 } }],
  [{ id: 'earned-chest', medals: 1, prize: { kind: 'Coins', quantity: 1 }, chest: { kind: 'Undo', quantity: 1 } }]);
const week = reward.dailyTasks?.weeks[0];
if (!week) throw Error('Missing task week');
recordTaskSignal(reward, rewardTime, { id: 'login:2026-12-08', kind: 'DailyLogin', amount: 1, channel: 'login' });
if (!claimTask(reward, '2026-12-08', 'login') || !claimTaskMilestone(reward, week.startUtc, 'earned-chest'))
  throw Error('Missing earned chest');
// The previous session already earned the one-time helper intro. A cold tap must not rerun that migration.
if (!grantShuffleIntro(reward)) throw Error('Missing canonical helper intro');
writeFileSync('.recording/issue266/notification-reward.json', JSON.stringify(reward));
