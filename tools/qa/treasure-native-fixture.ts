import { mkdirSync, writeFileSync } from 'node:fs';
import { treasureFixture } from '../../tests/fixtures/treasure-266';

mkdirSync('.recording/issue266', { recursive: true });
writeFileSync('.recording/issue266/native-fixture.json', JSON.stringify(treasureFixture()));
