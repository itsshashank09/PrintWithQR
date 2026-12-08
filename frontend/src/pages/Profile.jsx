import { platform } from '../utils/platform';
import LoadingSpinner from '../components/LoadingSpinner';
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { User, Phone, MapPin, Printer, Lock, ChevronLeft, Landmark, AlertCircle, Save, Eye, EyeOff, ShieldCheck, Zap, Calendar, Clock, ArrowRight } from 'lucide-react';
import { supabase } from '../supabaseClient';
import { processSubscriptionPayment } from '../utils/payment';
import { FloatingDotsButton, GradientBeamButton } from '../components/RectangleButtons';
import { SkeuomorphicToggle } from '../components/SkeuomorphicToggle';
import WhatsAppSettings from '../components/WhatsAppSettings';
import { getSubscriptionPlan } from '../../api/_lib/subscription-plans.js';

const Profile = () => {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [printerModel, setPrinterModel] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [bwRate, setBWRate] = useState('5.0');
  const [colorRate, setColorRate] = useState('10.0');
  const [colorEnabled, setColorEnabled] = useState(true);
  
  // Subscription state
  const [subscriptionExpiresAt, setSubscriptionExpiresAt] = useState(null);
  const [subscriptionStatus, setSubscriptionStatus] = useState('active');
  const [subscriptionPlan, setSubscriptionPlan] = useState('free');
  const [isPaid, setIsPaid] = useState(1);
  const [freePrintsAllowed, setFreePrintsAllowed] = useState(10);
  const [freePrintsUsed, setFreePrintsUsed] = useState(0);
  const [upgradingPlan, setUpgradingPlan] = useState(false);

  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const shopId = localStorage.getItem('shopId');

  const fetchProfile = async () => {
    try {
      const token = localStorage.getItem('token');
      if (!token) {
        navigate('/login');
        return;
      }

      // Get currently authenticated Supabase user
      const { data: { user }, error: userErr } = await supabase.auth.getUser();
      if (userErr || !user) {
        navigate('/login');
        return;
      }

      const account = await platform('me', {}, true, 'GET');
      const shopData = account.shops.find(s => s.id === localStorage.getItem('shopId')) || account.shops[0];
      if (!shopData) throw new Error('Business registration is unavailable. Please contact support.');
      const activeShopId = shopData.id;
      const userPhone = shopData.phone || '';
      // Set state safely
      localStorage.setItem('shopId', activeShopId);
      setName(shopData.name || '');
      setPhone(shopData.phone || userPhone || '');
      setAddress(shopData.address === 'Not Provided' ? '' : (shopData.address || ''));
      setPrinterModel(shopData.printer_model || '');
      setBWRate((shopData.bw_rate ?? 5.0).toString());
      setColorRate((shopData.color_rate ?? 10.0).toString());
      setColorEnabled(shopData.color_enabled !== 0);

      setSubscriptionExpiresAt(shopData.subscription_expires_at || null);
      setSubscriptionStatus(shopData.subscription_status || 'active');
      setSubscriptionPlan(shopData.subscription_plan || 'free');
      setIsPaid(shopData.is_paid ?? 1);
      setFreePrintsAllowed(Number(shopData.free_prints_allowed ?? 10));
      setFreePrintsUsed(Number(shopData.free_prints_used ?? 0));
    } catch (err) {
      console.error('Profile fetch error:', err);
      setError(err.message || 'Could not load profile details.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProfile();
  }, [navigate]);

  const handleUpgradePlan = (planType = 'yearly') => {
    const activeShopId = localStorage.getItem('shopId') || shopId;
    processSubscriptionPayment({
      plan: planType,
      shopId: activeShopId,
      phone,
      name,
      setLoading: setUpgradingPlan,
      onSuccess: (newExpiry) => {
        setSubscriptionExpiresAt(newExpiry);
        setSubscriptionPlan(planType);
        setMessage(planType === 'lifetime' ? 'Lifetime plan activated. No expiry or renewal fee.' : `${getSubscriptionPlan(planType).name} plan activated successfully.`);
        fetchProfile();
      },
      onError: (errMsg) => {
        setError(errMsg);
      }
    });
  };

  const formatExpiryDate = (isoStr) => {
    if (!isoStr) return 'No active expiry set';
    const d = new Date(isoStr);
    return d.toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  };

  const getDaysRemaining = (isoStr) => {
    if (!isoStr) return null;
    const diff = new Date(isoStr) - new Date();
    return Math.ceil(diff / (1000 * 60 * 60 * 24));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);

    try {
      const { data: { user } } = await supabase.auth.getUser();
      const activeShopId = localStorage.getItem('shopId');

      if (!activeShopId) {
        navigate('/login');
        return;
      }

      // 1. Update password in Supabase Auth if provided
      if (password.trim() !== '') {
        if (password.length < 6) {
          throw new Error('New password must be at least 6 characters.');
        }
        if (password !== confirmPassword) {
          throw new Error('Passwords do not match. Please re-enter your new password.');
        }
        const { error: authError } = await supabase.auth.updateUser({
          password: password
        });
        if (authError) {
          throw new Error(authError.message || 'Failed to update password.');
        }
      }

      const cleanPhone = phone.replace(/\D/g, '');

      const { data: { session } } = await supabase.auth.getSession();
      const response = await fetch('/api/update-shop', { method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session.access_token },
        body: JSON.stringify({ shopId: activeShopId, shopDetails: { name, phone: cleanPhone, address: address.trim() || 'Not Provided', printer_model: printerModel.trim(), bw_rate: Number(bwRate), color_rate: Number(colorRate), color_enabled: colorEnabled ? 1 : 0 } }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Failed to update business details.');

      localStorage.setItem('shopName', name);
      localStorage.setItem('saved_phone', cleanPhone);
      setMessage('Profile settings saved successfully!');
      setPassword('');
      setConfirmPassword('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const daysLeft = getDaysRemaining(subscriptionExpiresAt);
  const isLifetime = subscriptionPlan === 'lifetime';

  return (
    <div className="neo-container" style={{ padding: '30px 20px', maxWidth: '820px' }}>
      <header style={{ display: 'flex', alignItems: 'center', gap: '15px', marginBottom: '30px' }}>
        <button className="neo-btn" onClick={() => navigate('/dashboard')} style={{ padding: '10px 15px', borderRadius: '12px' }}>
          <ChevronLeft size={18} /> Back
        </button>
        <h2>Shop Configuration & Plan</h2>
      </header>

      {loading ? (
        <LoadingSpinner label="Opening settings" />
      ) : (
        <div className="neo-card" style={{ padding: '35px 30px' }}>
          {error && (
            <div className="neo-card-inset" style={{ padding: '12px 15px', color: 'var(--danger-color)', display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '20px', borderRadius: '12px' }}>
              <AlertCircle size={18} style={{ flexShrink: 0 }} />
              <span style={{ fontSize: '0.9rem', fontWeight: 500 }}>{error}</span>
            </div>
          )}

          {message && (
            <div className="neo-card-inset" style={{ padding: '12px 15px', color: 'var(--success-color)', display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '20px', borderRadius: '12px' }}>
              <Save size={18} style={{ flexShrink: 0 }} />
              <span style={{ fontSize: '0.9rem', fontWeight: 500 }}>{message}</span>
            </div>
          )}

          {/* Subscription Plan & Expiry Display */}
          <div className="neo-card-inset" style={{ padding: '24px', borderRadius: '18px', marginBottom: '30px', border: '1px solid var(--border-color)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '18px' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
                  <ShieldCheck size={22} style={{ color: 'var(--accent-color)' }} />
                  <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800 }}>Subscription & Free Print Status</h3>
                  <span className={`neo-badge ${subscriptionStatus === 'free' ? 'status-warning' : subscriptionStatus !== 'active' || isPaid !== 1 || daysLeft !== null && daysLeft <= 3 ? 'status-cancelled' : 'status-completed'}`} style={{ fontSize: '0.78rem', padding: '4px 10px' }}>
                    {subscriptionStatus === 'free' ? 'Free Trial' : subscriptionStatus !== 'active' || isPaid !== 1 ? 'Inactive' : isLifetime ? 'Lifetime' : daysLeft !== null && daysLeft <= 0 ? 'Expired' : daysLeft !== null && daysLeft <= 3 ? 'Expiring Soon' : 'Active'}
                  </span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '10px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.92rem', color: 'var(--text-color)' }}>
                    <Calendar size={16} style={{ color: 'var(--text-secondary)', flexShrink: 0 }} />
                    <span><strong>{isLifetime ? 'Lifetime plan:' : 'Expiry Date:'}</strong> {isLifetime ? 'No expiry · No renewal fee' : formatExpiryDate(subscriptionExpiresAt)}</span>
                  </div>

                  {subscriptionStatus === 'free' ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
                      <Clock size={16} style={{ flexShrink: 0 }} />
                      <span>{freePrintsUsed}/{freePrintsAllowed} free prints used</span>
                    </div>
                  ) : subscriptionExpiresAt && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.88rem', color: daysLeft <= 3 ? 'var(--danger-color)' : 'var(--text-secondary)' }}>
                      <Clock size={16} style={{ flexShrink: 0 }} />
                      <span>
                        {daysLeft <= 0
                          ? 'Your subscription has expired'
                          : `${daysLeft} day${daysLeft === 1 ? '' : 's'} remaining until expiry`}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {!isLifetime && <div style={{ display: 'flex', gap: '15px', flexWrap: 'wrap' }}>
                <GradientBeamButton 
                  onClick={() => handleUpgradePlan('monthly')}
                  disabled={upgradingPlan}
                  style={{ flex: '1 1 180px', justifyContent: 'center', padding: '12px 24px' }}
                  icon={<ArrowRight size={16} className="btn-beam-icon" />}
                >
                  {upgradingPlan ? 'Connecting...' : 'Upgrade ₹99/mo'}
                </GradientBeamButton>
                <FloatingDotsButton 
                  onClick={() => handleUpgradePlan('yearly')}
                  disabled={upgradingPlan}
                  style={{ flex: '1 1 180px', justifyContent: 'center' }}
                  icon={<Zap size={18} />}
                >
                  {upgradingPlan ? 'Connecting...' : 'Upgrade ₹599/yr'}
                </FloatingDotsButton>
                <FloatingDotsButton
                  onClick={() => handleUpgradePlan('lifetime')}
                  disabled={upgradingPlan}
                  style={{ flex: '1 1 180px', justifyContent: 'center' }}
                  icon={<Zap size={18} />}
                >
                  {upgradingPlan ? 'Connecting...' : 'Lifetime ₹1,999 once'}
                </FloatingDotsButton>
              </div>}
              <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', textAlign: 'center', marginTop: '15px' }}>
                {isLifetime ? 'Your lifetime plan needs no renewal. Contact support if you need help with access.' : 'All plans include the same premium features. Pay ₹1,999 once for lifetime access with no renewal fee.'}
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit}>
            <div className="neo-grid" style={{ gap: '0 25px', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))' }}>
              
              <div className="neo-input-group">
                <label className="neo-label">Shop Owner Name</label>
                <div style={{ position: 'relative' }}>
                  <User size={18} style={{ position: 'absolute', left: '16px', top: '16px', color: 'var(--text-secondary)' }} />
                  <input
                    type="text"
                    className="neo-input"
                    style={{ paddingLeft: '45px' }}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
              </div>

              <div className="neo-input-group">
                <label className="neo-label">Phone Number</label>
                <div style={{ position: 'relative' }}>
                  <Phone size={18} style={{ position: 'absolute', left: '16px', top: '16px', color: 'var(--text-secondary)' }} />
                  <input
                    type="tel"
                    className="neo-input"
                    style={{ paddingLeft: '45px' }}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </div>
              </div>

              <div className="neo-input-group">
                <label className="neo-label">Printer Model</label>
                <div style={{ position: 'relative' }}>
                  <Printer size={18} style={{ position: 'absolute', left: '16px', top: '16px', color: 'var(--text-secondary)' }} />
                  <input
                    type="text"
                    className="neo-input"
                    style={{ paddingLeft: '45px' }}
                    value={printerModel}
                    onChange={(e) => setPrinterModel(e.target.value)}
                  />
                </div>
              </div>

              <div className="neo-input-group">
                <label className="neo-label">Change Password <span style={{ fontWeight: 400, color: 'var(--text-secondary)', fontSize: '0.82rem' }}>(Leave blank to keep current)</span></label>
                <div style={{ position: 'relative' }}>
                  <Lock size={18} style={{ position: 'absolute', left: '16px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-secondary)' }} />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    className="neo-input"
                    style={{ paddingLeft: '45px', paddingRight: '48px' }}
                    placeholder="Enter new password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    style={{ position: 'absolute', right: '14px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', padding: '4px', borderRadius: '6px' }}
                    onClick={() => setShowPassword(!showPassword)}
                    tabIndex={-1}
                    title={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              <div className="neo-input-group">
                <label className="neo-label">Confirm New Password</label>
                <div style={{ position: 'relative' }}>
                  <Lock size={18} style={{ position: 'absolute', left: '16px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-secondary)' }} />
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    className="neo-input"
                    style={{
                      paddingLeft: '45px',
                      paddingRight: '48px',
                      borderColor: confirmPassword && password !== confirmPassword ? 'var(--danger-color)' : ''
                    }}
                    placeholder="Re-enter new password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    style={{ position: 'absolute', right: '14px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', padding: '4px', borderRadius: '6px' }}
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    tabIndex={-1}
                    title={showConfirmPassword ? 'Hide password' : 'Show password'}
                  >
                    {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
                {confirmPassword && password !== confirmPassword && (
                  <p style={{ fontSize: '0.8rem', color: 'var(--danger-color)', marginTop: '6px', display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <AlertCircle size={13} /> Passwords do not match
                  </p>
                )}
                {confirmPassword && password === confirmPassword && password.length >= 6 && (
                  <p style={{ fontSize: '0.8rem', color: 'var(--success-color)', marginTop: '6px' }}>✓ Passwords match</p>
                )}
              </div>
            </div>

            <div className="neo-input-group">
              <label className="neo-label">Shop Address</label>
              <div style={{ position: 'relative' }}>
                <MapPin size={18} style={{ position: 'absolute', left: '16px', top: '16px', color: 'var(--text-secondary)' }} />
                <input
                  type="text"
                  className="neo-input"
                  style={{ paddingLeft: '45px' }}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                />
              </div>
            </div>

            {/* Print Rates configuration */}
            <div className="neo-card-inset" style={{ padding: '20px', borderRadius: '15px', marginBottom: '25px' }}>
              <h3 style={{ fontSize: '1.1rem', marginBottom: '15px', color: 'var(--accent-color)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Landmark size={18} /> Print Rates Configuration
              </h3>
              <div className="neo-grid" style={{ gap: '0 20px', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', marginBottom: '20px' }}>
                <div className="neo-input-group" style={{ marginBottom: 0 }}>
                  <label className="neo-label">Black &amp; White Rate (₹/page)</label>
                  <input
                    type="number"
                    step="0.1"
                    className="neo-input"
                    value={bwRate}
                    onChange={(e) => setBWRate(e.target.value)}
                  />
                </div>

                <div className="neo-input-group" style={{ marginBottom: 0 }}>
                  <label className="neo-label">Color Rate (₹/page)</label>
                  <input
                    type="number"
                    step="0.1"
                    className="neo-input"
                    value={colorRate}
                    onChange={(e) => setColorRate(e.target.value)}
                  />
                </div>
              </div>

              {/* Toggle Color Option */}
              <div className="neo-switch-container" style={{ margin: 0, paddingTop: '15px', borderTop: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ paddingRight: '15px' }}>
                  <span className="neo-switch-label" style={{ fontWeight: 600 }}>Enable Color Printing Option</span>
                  <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '4px', marginBottom: 0 }}>
                    If disabled, customers will only be able to place Black &amp; White print orders (Color toggle will be hidden).
                  </p>
                </div>
                <SkeuomorphicToggle 
                  checked={colorEnabled} 
                  onChange={(val) => setColorEnabled(val)}
                  size="md"
                  ariaLabel="Enable Color Printing Option"
                />
              </div>
            </div>

            <WhatsAppSettings shopId={shopId} />

            {/* Offline Payment Notice */}
            <div className="neo-card-inset" style={{ padding: '15px 20px', borderRadius: '12px', border: '1px solid var(--border-color)', marginBottom: '25px', display: 'flex', alignItems: 'center', gap: '15px' }}>
              <Landmark size={20} style={{ color: 'var(--text-secondary)', flexShrink: 0 }} />
              <div>
                <span style={{ fontWeight: 600, fontSize: '0.9rem' }}>Offline Counter Payment Only</span>
                <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', margin: 0 }}>
                  Customer interface only supports Counter Payment (Offline Cash). Online customer checkout is disabled.
                </p>
              </div>
            </div>

            <FloatingDotsButton 
              type="submit" 
              style={{ width: '100%', padding: '14px', borderRadius: '15px', justifyContent: 'center' }} 
              disabled={loading}
              icon={<Save size={18} />}
            >
              Save Settings &amp; Update Rates
            </FloatingDotsButton>
          </form>
        </div>
      )}
    </div>
  );
};

export default Profile;
