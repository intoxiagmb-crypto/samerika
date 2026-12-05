import {CrmContent,CrmRaw} from './crm-language';

export default function RequirementBadge({capacity,tone=0}:{capacity:unknown;tone?:number}) {
  const amount=typeof capacity==='number'||typeof capacity==='string'?Number(capacity):NaN;
  const known=Number.isFinite(amount)&&amount>0;
  const value=known?String(amount):'—';
  return <CrmContent><span className={`projects-avatar requirement-badge tone-${tone}`} aria-hidden="true" title={known?`${value} kW`:'Size to be assessed'}>
    <strong style={{fontSize:Math.min(24,80/value.length)}}><CrmRaw>{value}</CrmRaw></strong>
    <span>kW</span>
  </span></CrmContent>;
}
