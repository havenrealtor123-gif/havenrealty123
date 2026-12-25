'use client';

import Form from 'next/form';
import Link from 'next/link';
import { FormProgress } from '../../components/form-controls';
import { compact } from '../../lib/ui/format';
import { Ico } from '../../lib/ui/icons';
import { STATUSES, TYPES } from './constants';

/**
 * Properties filter toolbar, reproducing the prototype's behaviour: the filters
 * apply on selection (no "Filtrer" button). Each <select> submits the GET form
 * on change; the search field applies on Enter or when it loses focus. A single
 * "Effacer" link resets everything. The form is plain method="get", so a submit
 * is an ordinary navigation the server page re-renders with the new params.
 */
export function PropertiesToolbar({
  q,
  city,
  cities,
  price,
  type,
  status,
  transaction,
  published,
  view,
  tableHref,
  gridHref,
  filtered,
  currency,
}: {
  q: string;
  city: string;
  cities: string[];
  price: string;
  type: string;
  status: string;
  transaction: string;
  published: string;
  view: 'grid' | 'table';
  tableHref: string;
  gridHref: string;
  filtered: boolean;
  currency: string;
}) {
  const submit = (e: { currentTarget: { form: HTMLFormElement | null } }) => e.currentTarget.form?.requestSubmit();

  return (
    <Form action="/properties" scroll={false} className="toolbar" key={[q, city, price, type, status, transaction, published, view].join('|')}>
      {/* Keep the active view (Liste / Cartes) across a filter change. */}
      <input type="hidden" name="view" value={view === 'grid' ? 'grid' : ''} />
      <div className="search-box">
        <Ico name="search" sm />
        <input
          name="q"
          defaultValue={q}
          placeholder="Rechercher une adresse..."
          aria-label="Rechercher un bien"
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
          onBlur={(e) => {
            if (e.currentTarget.value !== q) e.currentTarget.form?.requestSubmit();
          }}
        />
      </div>
      <select name="city" defaultValue={city} aria-label="Ville" onChange={submit}>
        <option value="">Toutes les villes</option>
        {cities.map((c) => (
          <option key={c} value={c}>
            {c}
          </option>
        ))}
      </select>
      <select name="price" defaultValue={price} aria-label="Prix" onChange={submit}>
        <option value="">Tous les prix</option>
        <option value="low">Moins de {compact(200000, currency)}</option>
        <option value="mid">{compact(200000, currency)} – {compact(500000, currency)}</option>
        <option value="high">{compact(500000, currency)} et +</option>
      </select>
      <select name="type" defaultValue={type} aria-label="Type de bien" onChange={submit}>
        <option value="">Tous les types</option>
        {TYPES.map((t) => (
          <option key={t} value={t}>
            {t}
          </option>
        ))}
      </select>
      <select name="status" defaultValue={status} aria-label="Statut" onChange={submit}>
        <option value="">Tous les statuts</option>
        {STATUSES.map((s) => (
          <option key={s} value={s}>
            {s}
          </option>
        ))}
      </select>
      <select name="transaction" defaultValue={transaction} aria-label="Transaction" onChange={submit}>
        <option value="">Vente / location</option>
        <option value="Vente">Vente</option>
        <option value="Location">Location</option>
      </select>
      <select name="published" defaultValue={published} aria-label="Visibilité" onChange={submit}>
        <option value="">Visibilité</option>
        <option value="true">Publié</option>
        <option value="false">Non publié</option>
      </select>
      {filtered ? (
        <Link scroll={false} className="btn ghost" href="/properties">
          <Ico name="x" />
          Effacer
        </Link>
      ) : null}
      <div className="grow" />
      <div className="seg">
        <Link scroll={false} className={`btn ${view !== 'grid' ? 'active' : ''}`} href={tableHref}>
          <Ico name="list" />
          Liste
        </Link>
        <Link scroll={false} className={`btn ${view === 'grid' ? 'active' : ''}`} href={gridHref}>
          <Ico name="grid" />
          Cartes
        </Link>
      </div>
      <FormProgress />
    </Form>
  );
}
