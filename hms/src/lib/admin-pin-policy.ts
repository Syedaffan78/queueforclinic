export const isValidAdminPin = (pin: string) => /^\d{4,6}$/.test(pin);
export const canTenantSetAdminPin = (o: { hasPin: boolean; unlocked: boolean; otpVerified: boolean }) => o.otpVerified || (o.hasPin && o.unlocked);
