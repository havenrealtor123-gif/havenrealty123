import { FEATURES } from '../../core/listing-search';

/** Optional features, used by the search of the public micropage. */
export function FeatureFields({ value = [] }: { value?: string[] }) {
  return (
    <fieldset className="form-field full feature-fields">
      <legend>Caractéristiques (facultatif)</legend>
      <div>
        {FEATURES.map(({ code, label }) => (
          <label key={code}><input type="checkbox" name="features" value={code} defaultChecked={value.includes(code)} />{label}</label>
        ))}
      </div>
      <p className="tiny muted">Un visiteur qui filtre sur une caractéristique ne voit que les biens où elle est cochée.</p>
    </fieldset>
  );
}
