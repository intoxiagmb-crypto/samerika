import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

const root=new URL('../',import.meta.url);
const read=path=>readFileSync(new URL(path,root));
const release=JSON.parse(read('public/downloads/latest.json'));
assert.match(release.version,/^\d+\.\d+\.\d+$/);
assert.equal(release.file,`Samerika-Power-${release.version}.apk`);
assert.ok(Number.isInteger(release.versionCode)&&release.versionCode>0);
const manifest=read('android/app/src/main/AndroidManifest.xml').toString();
assert.ok(manifest.includes(`android:versionName="${release.version}"`),'Build the APK before deploying a new app version.');
assert.ok(manifest.includes(`android:versionCode="${release.versionCode}"`),'APK versionCode and release metadata differ.');
for(const name of [release.file,'Samerika-Power.apk']){
 const bytes=read(`public/downloads/${name}`);
 assert.equal(bytes.subarray(0,2).toString(),'PK');
 assert.equal(bytes.length,release.size);
 assert.equal(createHash('sha256').update(bytes).digest('hex'),release.sha256,`${name} does not match the published release.`);
 assert.equal(read(`public/downloads/${name}.sha256`).toString(),`${release.sha256}  ${name}\n`);
}
console.log(`Verified website APK download: ${release.version} (${release.size} bytes).`);
