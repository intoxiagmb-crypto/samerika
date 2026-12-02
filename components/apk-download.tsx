import {Download, Smartphone} from 'lucide-react';
import release from '@/public/downloads/latest.json';
import styles from './apk-download.module.css';

export default function ApkDownload(){
 return <section className={styles.section} id="download-app" aria-labelledby="download-app-heading">
  <div className={styles.icon}><Smartphone size={34} aria-hidden="true"/></div>
  <div className={styles.copy}>
   <span className={styles.eyebrow}>SAMERIKA POWER · ANDROID APP</span>
   <h2 id="download-app-heading">Your workspace, on your phone.</h2>
   <p>Manage leads, quotations, documents and projects from the Samerika Power app.</p>
   <small>Version {release.version} · Android 10 or newer · Internet connection required</small>
  </div>
  <div className={styles.action}>
   <a href="/downloads/Samerika-Power.apk" download><Download size={20} aria-hidden="true"/> Download APK</a>
   <span>Latest version · Open the downloaded file to install.</span>
   <small>Already installed? Choose Update; keep your existing app.</small>
  </div>
 </section>;
}
