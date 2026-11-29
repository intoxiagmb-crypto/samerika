'use client';

import { useMemo, useState } from 'react';
import { ArrowRight, Download, Package, Pencil, Plus, RefreshCw, Search, Trash2 } from 'lucide-react';
import { priceTaxLabel } from '@/lib/quotation.mjs';
import styles from './apk-product-catalogue.module.css';

type Row = Record<string, any>;
type Props = {
  records: Row[];
  search: string;
  status: string;
  admin: boolean;
  saving: boolean;
  onSearch: (value: string) => void;
  onStatus: (value: string) => void;
  onDetails: (row: Row) => void;
  onAdd: () => void;
  onEdit: (row: Row) => void;
  onDelete: (row: Row) => void;
  onExport: (rows: Row[]) => void;
  onRefresh: () => Promise<unknown>;
};

const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const normalize = (value: unknown) => String(value ?? '').trim().toLowerCase();
const capacityOf = (row: Row) => {
  const value = Number(row.data?.capacity);
  return Number.isFinite(value) && value > 0 ? String(value) : '';
};

function FilterRow({ label, values, value, onChange }: {
  label: string; values: string[]; value: string; onChange: (value: string) => void;
}) {
  return <fieldset className={styles.filterGroup}>
    <legend>{label}</legend>
    <div className={styles.pills}>
      {['', ...values].map(option => <button key={option} type="button"
        aria-pressed={normalize(value) === normalize(option)}
        className={normalize(value) === normalize(option) ? styles.selected : undefined}
        onClick={() => onChange(option)}>{option || 'All'}</button>)}
    </div>
  </fieldset>;
}

export default function ApkProductCatalogue(props: Props) {
  const [system, setSystem] = useState('');
  const [capacity, setCapacity] = useState('');
  const [brand, setBrand] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const products = useMemo(() => props.records.filter(row => row.kind === 'product'), [props.records]);
  const options = useMemo(() => {
    const unique = (values: unknown[]) => [...new Map(values.map(value => {
      const label = String(value ?? '').trim();
      return [normalize(label), label] as const;
    }).filter(([key]) => key)).values()].sort((a, b) => a.localeCompare(b));
    return {
      systems: unique(products.map(row => row.data?.system)),
      brands: unique(products.map(row => row.data?.brand)),
      capacities: [...new Set(products.map(capacityOf).filter(Boolean))].sort((a, b) => Number(a) - Number(b)),
      statuses: unique(products.map(row => row.status)),
    };
  }, [products]);
  const rows = useMemo(() => products.filter(row =>
    (!system || normalize(row.data?.system) === normalize(system)) &&
    (!capacity || capacityOf(row) === capacity) &&
    (!brand || normalize(row.data?.brand) === normalize(brand)) &&
    (props.status === 'All statuses' || row.status === props.status) &&
    (!props.search.trim() || normalize(JSON.stringify(row)).includes(normalize(props.search)))
  ), [products, system, capacity, brand, props.status, props.search]);
  const hasFilters = Boolean(system || capacity || brand || props.search || props.status !== 'All statuses');
  const reset = () => { setSystem(''); setCapacity(''); setBrand(''); props.onSearch(''); props.onStatus('All statuses'); };
  const refresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try { await props.onRefresh(); } finally { setRefreshing(false); }
  };

  return <section className={styles.catalogue} aria-label="Products and solar kits">
    <div className={styles.toolbar}>
      <label className={styles.search}>
        <Search size={18} aria-hidden="true"/>
        <input type="search" aria-label="Search products and kits" placeholder="Search products & kits" value={props.search} onChange={event => props.onSearch(event.target.value)}/>
      </label>
      <button type="button" className={styles.iconButton} disabled={refreshing || props.saving} onClick={refresh} aria-label={refreshing ? 'Refreshing catalogue' : 'Refresh catalogue'}>
        <RefreshCw size={19}/>
      </button>
    </div>
    <div className={styles.actions}>
      <select aria-label="Product status" value={props.status} onChange={event => props.onStatus(event.target.value)}>
        <option>All statuses</option>
        {options.statuses.map(status => <option key={status}>{status}</option>)}
      </select>
      <button type="button" disabled={!rows.length || props.saving} onClick={() => props.onExport(rows)}><Download size={16}/> Export CSV</button>
      {props.admin && <button type="button" className={styles.add} disabled={props.saving} onClick={props.onAdd}><Plus size={16}/> Add product</button>}
    </div>
    <div className={styles.filters}>
      <FilterRow label="System type" values={options.systems} value={system} onChange={setSystem}/>
      <FilterRow label="Capacity (kW)" values={options.capacities} value={capacity} onChange={setCapacity}/>
      <FilterRow label="Brand" values={options.brands} value={brand} onChange={setBrand}/>
    </div>
    <div className={styles.results}>
      <span role="status">{refreshing ? 'Refreshing catalogue…' : `${rows.length} catalogue item${rows.length === 1 ? '' : 's'} found`}</span>
      {hasFilters && <button type="button" onClick={reset}>Reset filters</button>}
    </div>
    <div className={styles.list}>
      {rows.map(row => <article className={styles.card} key={row.id}>
        <button type="button" className={styles.product} onClick={() => props.onDetails(row)} aria-label={`View details: ${row.data?.name}`}>
          <span className={styles.capacity}>{capacityOf(row) ? <><strong>{capacityOf(row)}</strong><small>kW</small></> : <Package size={24}/>}</span>
          <span className={styles.description}>
            <strong>{row.data?.name}</strong>
            <span>{[row.data?.brand, row.data?.category].filter(Boolean).join(' · ')}</span>
            <span>{[row.data?.system, row.status !== 'Active' ? row.status : null].filter(Boolean).join(' · ')}</span>
          </span>
          <span className={styles.price}>
            <strong>{currency.format((row.amount || 0) / 100)}</strong>
            <small>{priceTaxLabel(row.data?.priceTaxMode)}</small>
            <span className={styles.details}>Details <ArrowRight size={16}/></span>
          </span>
        </button>
        {props.admin && <div className={styles.rowActions}>
          <button type="button" disabled={props.saving} onClick={() => props.onEdit(row)} aria-label={`Edit ${row.data?.name}`}><Pencil size={15}/> Edit</button>
          <button type="button" disabled={props.saving} onClick={() => props.onDelete(row)} aria-label={`Delete ${row.data?.name}`}><Trash2 size={15}/> Delete</button>
        </div>}
      </article>)}
      {!rows.length && <div className={styles.empty}>
        <Package size={32}/>
        <h2>{hasFilters ? 'No matching products' : 'No products yet'}</h2>
        <p>{hasFilters ? 'Try another filter or search to find your solar kit.' : 'Products and solar kits will appear here when added to your catalogue.'}</p>
        {hasFilters && <button type="button" onClick={reset}>Reset filters</button>}
      </div>}
    </div>
  </section>;
}
