'use client';
import {CrmContent} from '@/components/crm-language';


import ProjectPaymentDetails from './project-payment-details';
import { MATERIAL_ITEMS, isOffGrid, offGridPhase, applicablePhases, materialSelectionCount } from '@/lib/installation-workflow.mjs';
import DocumentPreviewLink from './document-preview-link';
import ProjectHistory from './project-history';
import { Fragment, useId, useState } from 'react';
import { Check, Clock3, LoaderCircle, AlertCircle, Upload } from 'lucide-react';
import { requiredProjectDocuments, documentationStatus } from '@/lib/documentation.mjs';
import { installationPhaseLabel } from '@/lib/project-progress.mjs';
import { trackingSteps } from '@/lib/application-tracking.mjs';

// The portal snapshot contains versioned JSON records shared with the business service.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;
type Props = {
  project: Row; records: Row[]; requiredDocuments: string[]; role: string;
  saving?: boolean; error?: string; readOnly?: boolean;
  onUpdate?: (action: string, values: Row, message?: string) => Promise<unknown>;
  onUpload?: (file: File, documentType: string) => Promise<void>;
};
const statuses = ['Pending', 'Processing', 'Completed'];
const displayStatus = (status: string) => status === 'In Progress' ? 'Processing' : status;

export default function ProjectTimeline({ project, records, requiredDocuments, role, saving = false, error = '', readOnly = false, onUpdate, onUpload }: Props) {
  const titleId = useId();
  const [documentType, setDocumentType] = useState(requiredDocuments[0] || 'Other');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const steps = trackingSteps(project.data.tracking);
  const offGrid = isOffGrid(project.data);
  const admin = !readOnly && role === 'ADMIN';
  const live = project.status !== 'Cancelled' && (admin || project.status !== 'Completed');
  const manage = !readOnly && ['ADMIN', 'MANAGER'].includes(role);
  const tracking = !readOnly && ['ADMIN', 'MANAGER', 'SALES'].includes(role);
  const technical = !readOnly && ['ADMIN', 'MANAGER', 'TECHNICAL'].includes(role);
  const reviewer = !readOnly && ['ADMIN', 'VERIFIER'].includes(role);
  const upload = !readOnly && ['ADMIN', 'MANAGER', 'TECHNICAL', 'VERIFIER', 'FINANCE', 'CUSTOMER', 'PARTNER'].includes(role);
  const projectRecords = records.filter(record => record.project_id === project.id);
  const extra = { id: project.id, version: project.version };
  const draft = (id: string, saved = '') => notes[id] ?? saved;
  const input = (id: string, label: string, saved = '') => <CrmContent><input aria-label={label} placeholder={label} value={draft(id, saved)} disabled={saving || !live} onChange={event => setNotes(current => ({ ...current, [id]: event.target.value }))}/></CrmContent>;
  function selector(label: string, status: string, editable: boolean, change: (value: string) => void, blocked = false, choices = statuses) {
    return editable && live ? <CrmContent><select aria-label={`${label} status`} value={displayStatus(status)} disabled={saving || (!admin && blocked)} onChange={event => change(event.target.value)}>
      {![...choices, 'Approved'].includes(displayStatus(status)) && <option value={displayStatus(status)}>{status}</option>}
      {choices.map(value => <option key={value} value={value}>{value}</option>)}
    </select></CrmContent> : <CrmContent><span className="project-step-status">{displayStatus(status)}</span></CrmContent>;
  }
  function row(id: string, label: string, status: string, control: React.ReactNode, content?: React.ReactNode, hint?: string) {
    const done = status === 'Completed' || status === 'Cash';
    const processing = ['Processing', 'In Progress', 'Under Review'].includes(status);
    const held = ['Hold / Rejected', 'Rejected', 'Correction Required', 'Failed'].includes(status);
    const tone = done ? 'is-done' : held ? 'is-held' : processing ? 'is-processing' : 'is-pending';
    return <CrmContent key={id}><li className={`project-step ${tone}`} key={id}>
      <span className="project-step-dot" aria-hidden="true">{done ? <Check size={18} strokeWidth={3}/> : held ? <AlertCircle size={18}/> : processing ? <LoaderCircle size={18}/> : <Clock3 size={17}/>}</span>
      <div className="project-step-body"><div className="project-step-heading"><strong>{label}</strong>{control}</div>{hint && <small>{hint}</small>}{content}</div>
    </li></CrmContent>;
  }
  function milestone(step: Row, index: number) {
    if(offGrid&&step.id==='registration')return null;
    const unlocked = steps.slice(0, index).every((item: Row) => item.status === 'Completed');
    return row(step.id, step.label, step.status,
      selector(step.label, step.status, tracking, status => { void onUpdate?.('project.tracking', { ...extra, quick: true, stepId: step.id, status: status === 'Processing' ? 'In Progress' : status, note: draft(step.id, step.note || ''), reference: step.reference || '' }, `${step.label}: ${status}`); }, !unlocked),
      tracking && live && <CrmContent><details className="project-step-notes"><summary>Notes / reference</summary>{input(step.id, `${step.label} note`, step.note || '')}{step.reference && <small>{step.reference}</small>}</details></CrmContent>,
      !admin && !unlocked && tracking && live ? 'Complete earlier tracking steps first.' : step.updatedBy ? `Updated by ${step.updatedBy} · ${step.eventDate}` : undefined);
  }
  const requiredUploads = requiredProjectDocuments(requiredDocuments, projectRecords);
  const documentation = documentationStatus(requiredUploads, project.data.documentation);
  const documents = offGrid ? null : row('documentation', 'Documentation', documentation,
    selector('Documentation', documentation, reviewer, status => { void onUpdate?.('project.documentation', { ...extra, status, documents: requiredUploads.filter(Boolean).map((document: Row) => ({ id: document.id, version: document.version })) }, `Documentation: ${status}`); }),
    <CrmContent><details className="project-documentation-files"><summary>{readOnly ? 'View documents' : 'Upload / view documents'}</summary>
      {upload && live && <div className="project-documentation-upload"><select aria-label="Documentation document type" value={documentType} disabled={saving} onChange={event => setDocumentType(event.target.value)}>{requiredDocuments.map(name => <option key={name} value={name}>{name}</option>)}</select><label className="project-upload"><Upload size={14}/>Upload document<input aria-label="Upload documentation" type="file" accept="application/pdf,image/jpeg,image/png" disabled={saving} onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; if (file) void onUpload?.(file, documentType); }}/></label></div>}
      {requiredDocuments.map((name, index) => { const document = requiredUploads[index]; return <div className="project-documentation-file" key={name}><strong>{name}</strong>{document ? <>{role !== 'PARTNER' ? <div className="document-file-actions"><a href={`/api/files?id=${encodeURIComponent(document.id)}`}>{document.data.name}</a><DocumentPreviewLink id={document.id} name={document.data.name}/></div> : <span>{document.data.name}</span>}<small>{document.status}</small></> : <small>Not uploaded</small>}</div>; })}
      <small>PDF, JPEG or PNG · up to 2 MB per file</small>
    </details></CrmContent>, `${requiredUploads.filter(Boolean).length} of ${requiredDocuments.length} documents uploaded`);
  const approvalNames = Array.from(new Set([...(project.data.requiredApprovals || []), 'Bank approval']));
  const approvals = approvalNames.map((name: string) => {
    const approval = projectRecords.find(record => record.kind === 'approval' && record.data.name === name);
    const cash = name === 'Bank approval' && project.data.finance === 'Cash';
    const status = cash ? 'Cash' : !approval || approval.status === 'Submitted' ? 'Pending' : approval.status === 'Approved' ? 'Completed' : approval.status;
    return row(`approval-${name}`, name, status,
      selector(name, status, manage, value => { void onUpdate?.('project.approval', { ...extra, name, status: value === 'Completed' ? 'Approved' : value === 'Pending' ? 'Submitted' : value === 'Cash' ? 'Cash' : 'Processing', reference: draft(`approval-${name}`, approval?.data.reference || '') }, `${name}: ${value}`); }, false, name === 'Bank approval' ? [...statuses, 'Cash'] : statuses),
      <CrmContent><>{cash ? <small>Cash payment · bank approval is not required.</small> : manage && live ? input(`approval-${name}`, `${name} reference (${admin ? 'optional' : 'required to complete'})`, approval?.data.reference || '') : approval?.data.reference && <small>{approval.data.reference}</small>}{name==='Bank approval'&&<ProjectPaymentDetails key={`${project.id}-${project.data.paymentSchedule?.changeId||'initial'}`} project={project} editable={!readOnly&&project.status!=='Cancelled'&&['ADMIN','MANAGER','FINANCE'].includes(role)} saving={saving} onUpdate={onUpdate}/>}</></CrmContent>);
  });
  const subsidy = project.data.subsidy || { status: 'Pending' };
  const handoverIndex = project.data.phases.findIndex((phase: Row) => phase.name === 'Customer handover');
  const subsidyUnlocked = handoverIndex >= 0 && applicablePhases({...project.data,phases:project.data.phases.slice(0,handoverIndex)}).every((phase: Row) => phase.status === 'Completed');
  const subsidyRow = offGrid ? null : row('subsidy', 'Subsidy', subsidy.status,
    selector('Subsidy', subsidy.status, technical, status => { void onUpdate?.('project.update', { ...extra, subsidyStatus: status, subsidyNote: draft('subsidy', subsidy.note || '') }, `Subsidy: ${status}`); }, !subsidyUnlocked),
    technical && live && <CrmContent><details className="project-step-notes"><summary>Notes / reference (optional)</summary>{input('subsidy', 'Subsidy note / reference', subsidy.note || '')}</details></CrmContent>,
    !admin && !subsidyUnlocked && technical && live ? 'Complete the previous installation phases first.' : subsidy.updatedBy ? `Updated by ${subsidy.updatedBy}` : undefined);
  const dispatch = project.data.materialDispatch || {status:'Pending',items:{}};
  const dispatchRow = row('material-dispatch','Material Dispatch',dispatch.status,
    selector('Material Dispatch',dispatch.status,technical,status=>{void onUpdate?.('project.materials',{...extra,status},`Material Dispatch: ${status}`);}),
    <CrmContent><div className="project-material-checklist">{MATERIAL_ITEMS.map((item:{id:string;label:string})=>{
      const checked=dispatch.items?.[item.id]===true;
      return technical&&live?<label className="project-material-item" key={item.id}><input type="checkbox" aria-label={item.label} checked={checked} disabled={saving} onChange={event=>{void onUpdate?.('project.materials',{...extra,itemId:item.id,checked:event.target.checked},`${item.label}: ${event.target.checked?'selected':'unselected'}`);}}/><span>{item.label}</span></label>:<div className="project-material-item" key={item.id}><span className={`project-material-mark ${checked?'is-checked':''}`} aria-label={`${item.label}: ${checked?'selected':'unselected'}`}>{checked&&<Check size={16}/>}</span><span>{item.label}</span></div>;
    })}</div></CrmContent>,`${materialSelectionCount(dispatch)} of ${MATERIAL_ITEMS.length} items selected. Tick the materials included in this dispatch.`);
  const phases = project.data.phases.map((phase: Row, index: number) => {
    if (phase.name === 'Quality inspection') return null;
    const handover = phase.name === 'Customer handover';
    const name = installationPhaseLabel(phase.name);
    if(offGrid&&offGridPhase(phase.name))return null;
    const unlocked = applicablePhases({...project.data,phases:project.data.phases.slice(0,index)}).every((item: Row) => item.status === 'Completed');
    const editable = handover ? manage : technical;
    const phaseRow = row(`phase-${index}`, name, phase.status,
      selector(name, phase.status, editable, status => { void onUpdate?.('project.update', { ...extra, phase: index, phaseStatus: status, evidence: draft(`phase-${index}`, phase.evidence || '') }, `${name}: ${status}`); }, !unlocked),
      editable && live && (handover ? input(`phase-${index}`, `Customer acknowledgement (${admin ? 'optional' : 'required to complete'})`, phase.evidence || '') : <CrmContent><details className="project-step-notes"><summary>Notes / evidence (optional)</summary>{input(`phase-${index}`, `${name} evidence`, phase.evidence || '')}</details></CrmContent>),
      !admin && !unlocked && editable && live ? 'Complete the previous installation phase first.' : phase.updatedBy ? `Updated by ${phase.updatedBy}` : undefined);
    return <CrmContent key={`phase-${index}`}><Fragment key={`phase-${index}`}>{handover&&subsidyRow}{phaseRow}{phase.name==='Site preparation'&&dispatchRow}</Fragment></CrmContent>;
  });
  return <CrmContent><section className="project-timeline" aria-labelledby={titleId} aria-busy={saving}>
    <h3 id={titleId}>Installation timeline</h3><p>{readOnly ? 'Project updates are shown here.' : 'Change the status on each row — changes save automatically.'}</p>
    {!readOnly && <div className="project-timeline-feedback" role={error ? 'alert' : 'status'}>{error || (saving ? 'Saving…' : 'Pending → Processing → Completed')}</div>}
    <ol>{steps.slice(0, 3).map(milestone)}{documents}{milestone(steps[3], 3)}{approvals}{phases}</ol>
    <ProjectHistory project={project} records={projectRecords}/>
    {manage && live && project.status !== 'Completed' && <button className="button button-secondary" disabled={saving} onClick={() => { void onUpdate?.('project.update', { ...extra, status: 'Completed' }, 'Project completed'); }}>Complete project</button>}
  </section></CrmContent>;
}
