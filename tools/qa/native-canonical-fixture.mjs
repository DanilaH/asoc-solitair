import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
export const nativeStatePath='no_backup/solitaire-state-v1/asoc-solitaire.save.v1.json';
export const adb=(...args)=>execFileSync('adb',args,{encoding:'utf8',maxBuffer:32*1024*1024,timeout:30000}).trim();
/** Emulator-only offline canonical fixture transport, never shipped/public navigation. */
export function installNativeFixture(pkg,save,record){
 if(!/^com\.danilah\.asocsolitair\.debug(?:\.(?:azur|hybrid|rc))?$/.test(pkg)||adb('shell','getprop','ro.kernel.qemu')!=='1')throw Error('Canonical fixture transport requires a CI emulator and a test package');
 const raw=JSON.stringify(save);adb('shell','am','force-stop',pkg);
 adb('shell',`run-as ${pkg} mkdir -p no_backup/solitaire-state-v1`);
 adb('shell',`run-as ${pkg} rm -f ${nativeStatePath}.bak ${nativeStatePath}.new`);
 execFileSync('adb',['shell',`run-as ${pkg} sh -c 'cat > ${nativeStatePath}'`],{input:raw,encoding:'utf8',maxBuffer:32*1024*1024,timeout:30000});
 const stored=adb('shell',`run-as ${pkg} cat ${nativeStatePath}`);if(stored!==raw)throw Error('Native fixture bytes not durable');
 record('canonical-native-fixture',{packageId:pkg,dealId:save.attempt.dealId,attempt:save.attempt.id,sha256:createHash('sha256').update(raw).digest('hex'),authority:'EMULATOR_ONLY_CANONICAL_SAVE_NOT_SHIPPED'});
}
