import { useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { CheckCircle, AlertCircle, CreditCard } from 'lucide-react';
import { FloatingDotsButton } from '../components/RectangleButtons';
import SubscriptionPlanPicker from '../components/SubscriptionPlanPicker';
import { processSubscriptionPayment } from '../utils/payment';
import { getSubscriptionPlan } from '../../api/_lib/subscription-plans.js';

export default function Payment() {
  const { shopId } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [selectedPlan, setSelectedPlan] = useState(() => getSubscriptionPlan(searchParams.get('plan'))?.id || 'monthly');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const paying = useRef(false);
  const plan = getSubscriptionPlan(selectedPlan);

  const handlePay = () => {
    if (paying.current) return;
    setError('');
    processSubscriptionPayment({
      plan: selectedPlan,
      shopId,
      setLoading: value => { paying.current = value; setLoading(value); },
      onError: setError,
      onSuccess: () => navigate('/dashboard')
    });
  };

  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '90vh', padding: '24px 16px' }}>
      <main className="neo-card" style={{ width: '100%', maxWidth: 720, padding: '32px 24px' }}>
        <h1 style={{ fontSize: '1.65rem', textAlign: 'center', marginBottom: 10 }}>Choose your business plan</h1>
        <p style={{ color: 'var(--text-secondary)', textAlign: 'center', marginBottom: 28 }}>All paid plans include the same QR upload page, order dashboard and unlimited print orders.</p>
        {error && <div role="alert" className="neo-card-inset" style={{ padding: 16, display: 'flex', gap: 10, color: 'var(--danger-color)', marginBottom: 24 }}><AlertCircle size={20} style={{ flexShrink: 0 }} /><span>{error}</span></div>}
        <SubscriptionPlanPicker value={selectedPlan} onChange={setSelectedPlan} disabled={loading} />
        <div className="neo-card-inset" style={{ padding: 22, borderRadius: 16, marginBottom: 24 }}>
          <h2 style={{ fontSize: '1.1rem', marginBottom: 16 }}>{plan.name} plan · {plan.period}</h2>
          <ul style={{ listStyle: 'none', padding: 0, display: 'grid', gap: 12 }}>
            {['Your business QR code and customer upload page', 'Live order dashboard and existing printing tools', 'Unlimited orders with no PrintWithQR commission', ...(plan.id === 'lifetime' ? ['Pay ₹1,999 once. Lifetime platform access with no expiry or renewal fee.'] : [])].map(text => <li key={text} style={{ display: 'flex', gap: 10 }}><CheckCircle size={18} style={{ color: 'var(--success-color)', flexShrink: 0 }} /><span>{text}</span></li>)}
          </ul>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: 18 }}>Customers pay your business directly for printing. Paper, ink and customer printing charges are separate from this plan.</p>
        </div>
        <FloatingDotsButton onClick={handlePay} disabled={loading} icon={<CreditCard size={18} />} style={{ width: '100%', justifyContent: 'center', padding: 16 }}>
          {loading ? 'Connecting to Razorpay…' : `Pay ${plan.price}${plan.id === 'lifetime' ? ' once' : ''} via Razorpay`}
        </FloatingDotsButton>
      </main>
    </div>
  );
}
