import PublicHeader from '@/components/public-header';
import '../home.css';
import './partner.css';

export default function PartnerLayout({ children }: { children: React.ReactNode }) {
  return <div className="samerika-home b2b-site"><a className="sh-skip" href="#b2b-content">Skip to content</a><PublicHeader/><main id="b2b-content" lang="hi">{children}</main></div>;
}
