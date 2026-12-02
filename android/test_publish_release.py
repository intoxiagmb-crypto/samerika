import hashlib
import json
from pathlib import Path
import tempfile
import unittest
from publish_release import publish_release

class ReleaseTests(unittest.TestCase):
    def test_latest_alias_updates_and_rejects_reused_or_older_versions(self):
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder); apk=root/'built.apk'; manifest=root/'manifest.xml'; public=root/'public'
            def stage(version,code,content):
                apk.write_bytes(content)
                manifest.write_text(f'<manifest xmlns:android="http://schemas.android.com/apk/res/android" android:versionName="{version}" android:versionCode="{code}"/>')
                return publish_release(apk,manifest,public)
            first=stage('1.0.4',5,b'PK-first-release')
            second=stage('1.0.5',6,b'PK-second-release')
            self.assertEqual((public/'Samerika-Power.apk').read_bytes(),b'PK-second-release')
            self.assertEqual((public/'Samerika-Power-1.0.4.apk').read_bytes(),b'PK-first-release')
            self.assertEqual(json.loads((public/'latest.json').read_text()),second)
            self.assertEqual(second['sha256'],hashlib.sha256(b'PK-second-release').hexdigest())
            self.assertNotEqual(first['sha256'],second['sha256'])
            with self.assertRaises(ValueError): stage('1.0.5',6,b'PK-changed-same-version')
            with self.assertRaises(ValueError): stage('1.0.3',4,b'PK-old-release')
            self.assertEqual((public/'Samerika-Power.apk').read_bytes(),b'PK-second-release')
            self.assertEqual(json.loads((public/'latest.json').read_text()),second)
            self.assertEqual(stage('1.0.5',6,b'PK-second-release'),second)

if __name__=='__main__': unittest.main()
