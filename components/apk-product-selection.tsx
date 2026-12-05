'use client';
import {CrmContent} from '@/components/crm-language';


import { useId } from 'react';
import styles from './apk-product-selection.module.css';

type SelectionField = {
  name: string;
  value?: string | number;
  min?: number;
  max?: number;
  step?: string;
  options?: { value: string; label: string }[];
};

/** APK-only controls; field names match the existing product create/update API. */
export default function ApkProductSelection({ fields, brands, saving }: {
  fields: SelectionField[];
  brands: string[];
  saving: boolean;
}) {
  const brandListId = useId();
  const brand = fields.find(field => field.name === 'brand');
  const capacity = fields.find(field => field.name === 'capacity');
  const system = fields.find(field => field.name === 'system');
  const brandOptions = [...new Map(brands.map(value => [value.trim().toLowerCase(), value.trim()]))
    .values()].filter(Boolean).sort((a, b) => a.localeCompare(b));

  return <CrmContent><section className={styles.selection} aria-label="Product selection">
    <h3>Product selection</h3>
    <p>Choose the brand, size and system type for this product.</p>
    <label className={styles.field}>
      <span><b>1</b> Brand <i>*</i></span>
      <input name="brand" type="text" list={brandListId} defaultValue={brand?.value ?? ''}
        placeholder="Select or enter brand" required maxLength={100} disabled={saving}/>
      <datalist id={brandListId}>{brandOptions.map(value => <option key={value} value={value}/>)}</datalist>
      <small>Choose an existing brand or type a new one.</small>
    </label>
    <label className={styles.field}>
      <span><b>2</b> Size (kW) <i>*</i></span>
      <input name="capacity" type="number" inputMode="decimal" defaultValue={capacity?.value ?? 3}
        min={capacity?.min ?? 0.1} max={capacity?.max ?? 10000} step={capacity?.step ?? '0.1'}
        required disabled={saving}/>
    </label>
    <label className={styles.field}>
      <span><b>3</b> System type <i>*</i></span>
      <select name="system" defaultValue={system?.value ?? system?.options?.[0]?.value ?? ''} required disabled={saving}>
        {system?.options?.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </label>
  </section></CrmContent>;
}
