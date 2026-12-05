'use client';

import {useEffect, useState} from 'react';
import {Check, LockKeyhole, PencilLine, Save, X} from 'lucide-react';
import {CrmContent} from '@/components/crm-language';
import {MATERIAL_ITEMS, materialSelectionCount} from '@/lib/installation-workflow.mjs';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;
type Items = Record<string, boolean>;
type Props = {
  project: Row;
  editable: boolean;
  saving: boolean;
  onUpdate?: (action: string, values: Row, message?: string) => Promise<unknown>;
  onEditingChange: (editing: boolean) => void;
};
const initial = (saved: Row): Items => Object.fromEntries(MATERIAL_ITEMS.map(item => [item.id, saved.items?.[item.id] === true]));

export default function ProjectMaterialDetails({project, editable, saving, onUpdate, onEditingChange}: Props) {
  const saved = project.data.materialDispatch || {};
  const [committed, setCommitted] = useState(() => initial(saved));
  const [hasSaved, setHasSaved] = useState(() => Object.keys(saved).length > 0);
  const [items, setItems] = useState(() => initial(saved));
  const [editing, setEditing] = useState(() => editable && Object.keys(saved).length === 0);
  const [error, setError] = useState('');
  const editingAllowed = editing && editable;
  useEffect(() => {onEditingChange(editingAllowed);}, [editingAllowed, onEditingChange]);

  return <CrmContent><form className="project-material-form" onSubmit={async event => {
    event.preventDefault();
    if (!editingAllowed || saving || !onUpdate) return;
    setError('');
    try {
      const result = await onUpdate('project.materials', {id: project.id, version: project.version, items}, 'Material checklist saved');
      if (result) {setCommitted(items); setHasSaved(true); setEditing(false);}
    } catch {setError('Unable to save materials. Please try again.');}
  }}>
    <p className="project-material-count">{`${materialSelectionCount({items})} of ${MATERIAL_ITEMS.length} items selected. Tick the materials included in this dispatch.`}</p>
    {editable && !editingAllowed && <div className="project-material-lock">{hasSaved && <span><LockKeyhole size={15} aria-hidden="true"/>Material checklist saved</span>}<button type="button" className="button button-secondary" disabled={saving || !onUpdate} onClick={() => {setItems(committed); setError(''); setEditing(true);}}><PencilLine size={15} aria-hidden="true"/>{hasSaved ? 'Edit materials' : 'Select materials'}</button></div>}
    <div className="project-material-checklist">{MATERIAL_ITEMS.map(item => editingAllowed
      ? <label className="project-material-item" key={item.id}><input type="checkbox" aria-label={item.label} checked={items[item.id]} disabled={saving} onChange={event => setItems(current => ({...current, [item.id]: event.target.checked}))}/><span>{item.label}</span></label>
      : <div className="project-material-item" key={item.id}><span className={`project-material-mark ${items[item.id] ? 'is-checked' : ''}`} aria-label={`${item.label}: ${items[item.id] ? 'selected' : 'unselected'}`}>{items[item.id] && <Check size={16}/>}</span><span>{item.label}</span></div>
    )}</div>
    {error && <p role="alert">{error}</p>}
    {editingAllowed && <div className="project-material-actions"><button type="button" className="button button-secondary" disabled={saving} onClick={() => {setItems(committed); setError(''); setEditing(false);}}><X size={15} aria-hidden="true"/>Cancel</button><button type="submit" className="button button-secondary" disabled={saving || !onUpdate}><Save size={15} aria-hidden="true"/>{saving ? 'Saving…' : 'Save materials'}</button></div>}
  </form></CrmContent>;
}
