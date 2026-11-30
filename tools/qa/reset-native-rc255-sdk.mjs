import {readFileSync} from 'node:fs';
import {adb,installNativeFixture} from './native-canonical-fixture.mjs';
const data=JSON.parse(readFileSync('.recording/issue255/native-fixtures.json','utf8'));
installNativeFixture('com.danilah.asocsolitair.debug.rc',data.sdk.save,(stage,row)=>process.stdout.write(JSON.stringify({stage,...row})+'\n'));
adb('shell','monkey','-p','com.danilah.asocsolitair.debug.rc','-c','android.intent.category.LAUNCHER','1');
