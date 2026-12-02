"""Stage one verified APK as the website's latest download; deployment publishes it."""
import hashlib
import json
from pathlib import Path
import re
import shutil
import xml.etree.ElementTree as ET

ANDROID_NS = '{http://schemas.android.com/apk/res/android}'

def publish_release(apk, manifest, destination):
    apk, manifest, destination = map(Path, (apk, manifest, destination))
    app = ET.parse(manifest).getroot()
    version = app.attrib[ANDROID_NS + 'versionName']
    code = int(app.attrib[ANDROID_NS + 'versionCode'])
    if not re.fullmatch(r'\d+\.\d+\.\d+', version) or code < 1:
        raise ValueError('Use a numeric major.minor.patch version and a positive versionCode.')
    content = apk.read_bytes()
    if not content.startswith(b'PK'):
        raise ValueError('Expected a signed APK archive.')
    digest = hashlib.sha256(content).hexdigest()
    destination.mkdir(parents=True, exist_ok=True)
    metadata = destination / 'latest.json'
    if metadata.exists():
        previous = json.loads(metadata.read_text())
        if code < previous['versionCode'] or (code == previous['versionCode'] and (version != previous['version'] or digest != previous['sha256'])):
            raise ValueError('Increment versionCode and versionName before publishing a changed APK. The current download was not changed.')
    filename = f'Samerika-Power-{version}.apk'
    versioned = destination / filename
    if versioned.exists() and hashlib.sha256(versioned.read_bytes()).hexdigest() != digest:
        raise ValueError('This version already exists with different bytes. Increment versionName before building a new release.')
    for target in (versioned, destination / 'Samerika-Power.apk'):
        temporary = target.with_suffix('.apk.tmp')
        shutil.copyfile(apk, temporary)
        temporary.replace(target)
        target.with_suffix('.apk.sha256').write_text(f'{digest}  {target.name}\n')
    release = {'version': version, 'versionCode': code, 'file': filename, 'size': len(content), 'sha256': digest}
    temporary = metadata.with_suffix('.json.tmp')
    temporary.write_text(json.dumps(release, indent=2) + '\n')
    temporary.replace(metadata)
    return release
