import posthog from 'posthog-js';

export const identifyUser = (user: any) => {
  if (!user) return;
  
  const userId = user.id || user._id;
  if (!userId) return;

  try {
    const userProperties = {
      name: user.name,
      email: user.email,
      role: user.role || 'buyer',
      accountType: user.role || 'buyer',
      city: user.city || 'N/A',
      preferred_payment: user.preferredPayment || 'razorpay',
      fastag_enabled: !!user.fastagEnabled || false,
      registration_date: user.createdAt || new Date().toISOString(),
      vehicle_count: user.vehicles?.length || 0,
      vehicle_type: user.vehicles?.[0]?.vehicleType || 'none',
      seller_status: user.sellerStatus || 'N/A',
    };

    console.log('[PostHog Debug] identifyUser entry. user:', userId, userProperties);
    // Identify user to link event streams
    posthog.identify(String(userId), userProperties);
    
    console.log('[PostHog Debug] Identified user successfully:', userId);
  } catch (err) {
    console.error('[PostHog Debug] Failed to identify user:', err);
  }
};

export const resetUser = () => {
  try {
    posthog.reset();
    console.log('[PostHog] User session reset successfully.');
  } catch (err) {
    console.error('[PostHog] Failed to reset user session:', err);
  }
};
