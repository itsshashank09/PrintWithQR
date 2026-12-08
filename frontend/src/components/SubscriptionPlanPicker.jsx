import { SUBSCRIPTION_PLANS } from '../../api/_lib/subscription-plans.js';

export default function SubscriptionPlanPicker({ value, onChange, disabled = false }) {
  return (
    <fieldset disabled={disabled} style={{ border: 0, padding: 0, margin: '0 0 24px', minWidth: 0 }}>
      <legend className="neo-label" style={{ marginBottom: 14 }}>Choose your access period</legend>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 16 }}>
        {Object.values(SUBSCRIPTION_PLANS).map(plan => (
          <label key={plan.id} className={value === plan.id ? 'neo-card' : 'neo-card-inset'} style={{ padding: 18, margin: 0, cursor: disabled ? 'wait' : 'pointer', border: `1px solid ${value === plan.id ? 'var(--accent)' : 'transparent'}`, borderRadius: 16 }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
              <input type="radio" name="subscription-plan" value={plan.id} checked={value === plan.id} onChange={() => onChange(plan.id)} style={{ accentColor: 'var(--accent)', width: 18, height: 18 }} />
              {plan.name}
            </span>
            <strong style={{ display: 'block', fontSize: '1.8rem', margin: '12px 0 6px' }}>{plan.price}</strong>
            <span style={{ display: 'block', fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>{plan.billing}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
