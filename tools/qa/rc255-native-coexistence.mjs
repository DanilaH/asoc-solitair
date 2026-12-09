import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {adb,installNativeFixture,nativeStatePath} from './native-canonical-fixture.mjs';
const fixtures=JSON.parse(readFileSync('.recording/issue255/native-fixtures.json','utf8'));
installNativeFixture(fixtures.azur.packageId,fixtures.azur.save,(stage,details)=>process.stdout.write(JSON.stringify({stage,...details})+'\n'));
const raw=adb('shell',`run-as ${fixtures.azur.packageId} cat ${nativeStatePath}`);
writeFileSync('.recording/issue255/coexistence-before.json',JSON.stringify({packageId:fixtures.azur.packageId,sha256:createHash('sha256').update(raw).digest('hex'),source:'Installed separate A control with canonical active/parked save, before installing RC'},null,2));
