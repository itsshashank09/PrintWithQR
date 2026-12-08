// Public plan information only. Safe to share with checkout and marketing pages.
export const SUBSCRIPTION_PLANS = Object.freeze({
  monthly: Object.freeze({ id: 'monthly', name: 'Monthly', amount: 9900, days: 30, price: '₹99', period: '30 days', billing: '30 days of access', description: 'Monthly PrintWithQR plan (₹99 for 30 days)' }),
  yearly: Object.freeze({ id: 'yearly', name: 'Annual', amount: 59900, days: 365, price: '₹599', period: '365 days', billing: '365 days of access', description: 'Annual PrintWithQR plan (₹599 for 365 days)' }),
  lifetime: Object.freeze({ id: 'lifetime', name: 'Lifetime', amount: 199900, days: null, price: '₹1,999', period: 'Lifetime access', billing: 'One-time payment · No renewal fee', description: 'Lifetime PrintWithQR plan (₹1,999 once, no renewal fee)' })
});

export const getSubscriptionPlan = id => typeof id === 'string' && Object.hasOwn(SUBSCRIPTION_PLANS, id) ? SUBSCRIPTION_PLANS[id] : null;
export const subscriptionExpiry = (plan, now = Date.now()) => plan.days === null ? null : new Date(now + plan.days * 86400000).toISOString();
export const hasLifetimePlan = shop => shop?.subscription_plan === 'lifetime';

export function verifiedOrderPlan(order) {
  if (order?.currency !== 'INR') return null;
  const plan = Object.values(SUBSCRIPTION_PLANS).find(item => item.amount === order.amount);
  if (!plan || (order.notes?.plan && order.notes.plan !== plan.id) || (plan.id === 'lifetime' && order.notes?.plan !== 'lifetime')) return null;
  return plan;
}
