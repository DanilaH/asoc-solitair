import { observeTreasureSave } from '../../src/domain/events/treasure-settlement';
import { mkdirSync, writeFileSync } from 'node:fs';
import { treasureFixture } from '../../tests/fixtures/treasure-266';

mkdirSync('.recording/issue266', { recursive: true });
writeFileSync('.recording/issue266/native-fixture.json', JSON.stringify(treasureFixture()));


const notification = treasureFixture();
const progress = observeTreasureSave(notification, Date.UTC(2026, 11, 13, 11, 58));
if (!progress?.current) throw Error('No Treasure occurrence for native notification evidence');
progress.introSeen = true;
progress.reminders = true;
writeFileSync('.recording/issue266/notification-treasure.json', JSON.stringify(notification));
