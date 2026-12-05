'use client';
import {CrmContent,CrmRaw} from '@/components/crm-language';


import { Building2, Mail, MapPin, Phone, Pencil, LogOut, LoaderCircle, ShieldCheck } from 'lucide-react';

type ProfileUser = {
  name: string;
  email: string;
  status: string;
  profile?: { company?: string; mobile?: string; city?: string; address?: string };
};

export default function ApkProfile({ user, roleLabel, busy, signingOut, onEdit, onSignOut }: {
  user: ProfileUser;
  roleLabel: string;
  busy: boolean;
  signingOut: boolean;
  onEdit: () => void;
  onSignOut: () => void;
}) {
  const profile = user.profile || {};
  const details = [
    { label: 'Email address', value: user.email, icon: Mail },
    { label: 'Mobile number', value: profile.mobile, icon: Phone },
    { label: 'Company', value: profile.company, icon: Building2 },
    { label: 'City', value: profile.city, icon: MapPin },
    { label: 'Address', value: profile.address, icon: MapPin },
  ];
  return <CrmContent><section className="apk-profile" aria-label="Your account">
    <div className="apk-profile-identity">
      <span className="apk-profile-avatar" aria-hidden="true"><CrmRaw>{user.name.slice(0, 2).toUpperCase()}</CrmRaw></span>
      <h2><CrmRaw>{user.name}</CrmRaw></h2>
      <p>{roleLabel}</p>
      <span className="apk-profile-status"><ShieldCheck size={15}/>{user.status}</span>
    </div>
    <div className="apk-profile-card">
      <div className="apk-profile-card-heading"><h3>Personal information</h3><button type="button" onClick={onEdit} disabled={busy}><Pencil size={16}/> Edit profile</button></div>
      <dl>{details.map(({ label, value, icon: Icon }) => <div className="apk-profile-row" key={label}>
        <Icon size={20} aria-hidden="true"/><div><dt>{label}</dt><dd>{value || 'Not added'}</dd></div>
      </div>)}</dl>
    </div>
    <div className="apk-profile-session">
      <button type="button" className="apk-profile-sign-out" onClick={onSignOut} disabled={busy}>
        {signingOut ? <LoaderCircle size={21} className="spin"/> : <LogOut size={21}/>}
        {signingOut ? 'Signing out…' : 'Sign out'}
      </button>
      <p>Sign out of your account on this device.</p>
    </div>
  </section></CrmContent>;
}
