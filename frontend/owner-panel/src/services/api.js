// QNOX Partner Suite (owner-panel) Multi-Tenant API Client
// Connects standalone Gym Owner app to QNOX Multi-Tenant Backend
import { Capacitor } from '@capacitor/core';
import { resolveMediaUrl } from '../utils/mediaUrl';

const getApiBase = () => {
  if (import.meta.env.VITE_API_URL) {
    return import.meta.env.VITE_API_URL.replace(/\/+$/, '');
  }
  if (Capacitor.isNativePlatform() && import.meta.env.DEV) {
    return '/api';
  }
  if (
    !Capacitor.isNativePlatform() &&
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1' ||
      window.location.hostname.endsWith('.localhost') ||
      window.location.hostname.endsWith('.127.0.0.1'))
  ) {
    return 'http://127.0.0.1:5000/api';
  }
  if (import.meta.env.DEV) {
    return '/api';
  }
  return 'https://qnox.onrender.com/api';
};

const API_BASE = getApiBase();

export const getAuthToken = () => localStorage.getItem('qnox_auth_token');
export const setAuthToken = (token) => localStorage.setItem('qnox_auth_token', token);
export const removeAuthToken = () => {
  localStorage.removeItem('qnox_auth_token');
  localStorage.removeItem('qnox_user_data');
};
export const getStoredUser = () => {
  try {
    const data = localStorage.getItem('qnox_user_data');
    if (!data || data === 'undefined' || data === 'null') return null;
    return JSON.parse(data);
  } catch {
    localStorage.removeItem('qnox_user_data');
    return null;
  }
};
export const setStoredUser = (user) => {
  localStorage.setItem('qnox_user_data', JSON.stringify(user));
};

const authHeaders = () => {
  const token = getAuthToken();
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
};

/* ================= AUTHENTICATION ================= */
export const registerUser = async (userData) => {
  const res = await fetch(`${API_BASE}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(userData),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || 'Registration failed');
  if (data.token) {
    setAuthToken(data.token);
    setStoredUser(data.user);
  }
  return data;
};

export const loginUser = async (credentials) => {
  const res = await fetch(`${API_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(credentials),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || 'Authentication failed');
  }
  if (data.token) {
    setAuthToken(data.token);
    setStoredUser(data.user);
  }
  return data;
};

export const fetchCurrentUser = async () => {
  const token = getAuthToken();
  if (!token) return null;
  try {
    const res = await fetch(`${API_BASE}/auth/me`, {
      headers: authHeaders(),
    });
    if (res.ok) {
      const data = await res.json();
      setStoredUser(data.data);
      return data.data;
    }
    if (res.status === 401 || res.status === 403) {
      removeAuthToken();
      return null;
    }
  } catch (err) {
    console.warn('[Owner API] Auth check using stored session.');
  }
  return getStoredUser();
};

export const logoutUser = () => {
  removeAuthToken();
};

/* ================= PARTNER ONBOARDING & SAAS PLANS ================= */
export const fetchSaaSPlans = async () => {
  const res = await fetch(`${API_BASE}/saas/plans`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to fetch SaaS plans');
  return data.data;
};

export const applyGymOwner = async (payload) => {
  const res = await fetch(`${API_BASE}/saas/apply`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  let data = {};
  try {
    data = await res.json();
  } catch {
    throw new Error(`Server returned status ${res.status}: ${res.statusText || 'Internal Server Error'}`);
  }
  if (!res.ok) throw new Error(data.message || 'Failed to submit gym owner application');
  return data;
};

export const applyGymOwnerPartner = applyGymOwner;

export const verifyGymOwnerInvitation = async (token) => {
  const res = await fetch(`${API_BASE}/saas/verify-invitation/${encodeURIComponent(token)}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Invalid or expired invitation link');
  return data.data;
};

export const registerApprovedGymOwner = async (payload) => {
  const res = await fetch(`${API_BASE}/saas/register-approved`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to complete registration');
  return data;
};

export const registerGymOwnerOnboarding = async (payload) => {
  const res = await fetch(`${API_BASE}/saas/register-owner`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Gym owner onboarding failed');
  return data;
};

export const initiateSaaSCheckout = async (payload) => {
  const res = await fetch(`${API_BASE}/saas/initiate-checkout`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to initiate SaaS checkout');
  return data.data;
};

export const verifySaaSPayment = async (payload) => {
  const res = await fetch(`${API_BASE}/saas/verify-payment`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to verify SaaS subscription payment');
  return data;
};

export const recordFailedSaaSPayment = async (payload) => {
  const res = await fetch(`${API_BASE}/saas/payment-failed`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  return data;
};

export const createSaaSOrder = async (payload) => {
  const res = await fetch(`${API_BASE}/saas/create-order`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to create subscription order');
  return data.data;
};

export const fetchSaaSPaymentMode = async () => {
  const res = await fetch(`${API_BASE}/saas/payment-mode`, {
    headers: authHeaders(),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to check payment mode');
  return data.data;
};

export const processMockSaaSPayment = async (payload) => {
  const res = await fetch(`${API_BASE}/saas/mock/complete`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to process mock payment');
  return data;
};

export const fetchMySaaSSubscription = async () => {
  const res = await fetch(`${API_BASE}/saas/my-subscription`, {
    headers: authHeaders(),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to fetch SaaS subscription');
  return data.data;
};

export const fetchMySaaSTransactions = async () => {
  const res = await fetch(`${API_BASE}/saas/my-transactions`, {
    headers: authHeaders(),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to fetch SaaS payment transactions');
  return data.data;
};

export const submitInitialGymBranch = async (payload) => {
  const res = await fetch(`${API_BASE}/saas/branches/submit-initial`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to submit gym branch');
  return data;
};

export const fetchOnboardingStatus = async () => {
  const res = await fetch(`${API_BASE}/saas/onboarding-status`, {
    headers: authHeaders(),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to fetch onboarding status');
  return data.data;
};

/* ================= TENANT ORGANIZATION & ANALYTICS ================= */
export const fetchMyOrganization = async () => {
  const res = await fetch(`${API_BASE}/saas/my-organization`, {
    headers: authHeaders(),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to fetch gym organization');
  return data.data;
};

export const updateMyOrganization = async (payload) => {
  const res = await fetch(`${API_BASE}/saas/my-organization`, {
    method: 'PUT',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to update organization');
  return data.data;
};

export const fetchTenantAnalytics = async () => {
  const res = await fetch(`${API_BASE}/saas/analytics`, {
    headers: authHeaders(),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to fetch tenant analytics');
  return data.data;
};

/* ================= TENANT BRANCHES MANAGEMENT ================= */
export const fetchMyTenantBranches = async () => {
  const res = await fetch(`${API_BASE}/saas/my-branches`, {
    headers: authHeaders(),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to fetch branches');
  return data.data;
};

export const createTenantBranch = async (payload) => {
  const res = await fetch(`${API_BASE}/saas/branches`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to create branch');
  return data;
};

export const updateTenantBranch = async (id, payload) => {
  const res = await fetch(`${API_BASE}/saas/branches/${id}`, {
    method: 'PUT',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to update branch');
  return data.data;
};

export const deleteTenantBranch = async (id) => {
  const res = await fetch(`${API_BASE}/saas/branches/${id}`, {
    method: 'DELETE',
    headers: authHeaders(),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to delete branch');
  return data;
};

export const toggleTenantBranchStatus = async (id) => {
  const res = await fetch(`${API_BASE}/saas/branches/${id}/toggle-status`, {
    method: 'PUT',
    headers: authHeaders(),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to toggle branch status');
  return data.data;
};

export const completeBranchSetup = async (id, payload) => {
  const res = await fetch(`${API_BASE}/saas/branches/${id}/setup`, {
    method: 'PUT',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to complete branch setup');
  return data;
};

export const publishTenantBranch = async (id) => {
  const res = await fetch(`${API_BASE}/saas/branches/${id}/publish`, {
    method: 'PUT',
    headers: authHeaders(),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to publish branch');
  return data;
};

export const unpublishTenantBranch = async (id) => {
  const res = await fetch(`${API_BASE}/saas/branches/${id}/unpublish`, {
    method: 'PUT',
    headers: authHeaders(),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to unpublish branch');
  return data;
};

/* ================= TENANT TRAINERS MANAGEMENT ================= */
export const fetchMyTenantTrainers = async () => {
  const res = await fetch(`${API_BASE}/saas/my-trainers`, {
    headers: authHeaders(),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to fetch trainers');
  return data.data;
};

export const createTenantTrainer = async (payload) => {
  const res = await fetch(`${API_BASE}/saas/trainers`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to add coach');
  return data.data;
};

export const updateTenantTrainer = async (id, payload) => {
  const res = await fetch(`${API_BASE}/saas/trainers/${id}`, {
    method: 'PUT',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to update coach');
  return data.data;
};

export const toggleTenantTrainerStatus = async (id) => {
  const res = await fetch(`${API_BASE}/saas/trainers/${id}/toggle-status`, {
    method: 'PUT',
    headers: authHeaders(),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to toggle coach status');
  return data.data;
};

export const deleteTenantTrainer = async (id) => {
  const res = await fetch(`${API_BASE}/saas/trainers/${id}`, {
    method: 'DELETE',
    headers: authHeaders(),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to remove coach');
  return data;
};

/* ================= TENANT MEMBERS & CHECK-INS ================= */
export const fetchMyTenantMembers = async (params = {}) => {
  const query = new URLSearchParams(params).toString();
  const res = await fetch(`${API_BASE}/saas/my-members${query ? `?${query}` : ''}`, {
    headers: authHeaders(),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to fetch members');
  return data.data;
};

export const fetchTenantMemberDossier = async (id) => {
  const res = await fetch(`${API_BASE}/saas/members/${id}`, {
    headers: authHeaders(),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to fetch member dossier');
  return data.data;
};

export const createTenantMember = async (payload) => {
  const res = await fetch(`${API_BASE}/saas/members`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to register member');
  return data.data;
};

export const updateTenantMember = async (id, payload) => {
  const res = await fetch(`${API_BASE}/saas/members/${id}`, {
    method: 'PUT',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to update member');
  return data.data;
};

export const toggleTenantMemberStatus = async (id) => {
  const res = await fetch(`${API_BASE}/saas/members/${id}/toggle-status`, {
    method: 'PUT',
    headers: authHeaders(),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to toggle member status');
  return data.data;
};

export const verifyMemberCheckIn = async (payload) => {
  const res = await fetch(`${API_BASE}/all-access/verify-check-in`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Check-in verification rejected');
  return data;
};

/* ================= BILLING, INVOICES & SECURITY ================= */
export const fetchMyTenantInvoices = async () => {
  const res = await fetch(`${API_BASE}/saas/my-invoices`, {
    headers: authHeaders(),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to fetch invoices');
  return data.data;
};

export const fetchTenantInvoiceByNumber = async (invoiceNumber) => {
  const res = await fetch(`${API_BASE}/saas/invoices/${encodeURIComponent(invoiceNumber)}`, {
    headers: authHeaders(),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to fetch invoice details');
  return data.data;
};

export const upgradeSaaSSubscription = async (payload) => {
  const res = await fetch(`${API_BASE}/saas/upgrade-subscription`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to initiate plan upgrade');
  return data.data;
};

export const changeOwnerPassword = async (payload) => {
  const res = await fetch(`${API_BASE}/saas/change-password`, {
    method: 'PUT',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to change password');
  return data;
};

export const updateOwnerProfile = async (payload) => {
  const res = await fetch(`${API_BASE}/saas/owner-profile`, {
    method: 'PUT',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to update owner profile');
  return data.data;
};

/* ================= WEBSITE CUSTOMIZATION & TENANT PLANS ================= */
export const customizeBranchWebsite = async (branchId, payload) => {
  const res = await fetch(`${API_BASE}/saas/branches/${branchId}/customize`, {
    method: 'PUT',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to update visitor website');
  return data;
};

export const fetchMyTenantPlans = async () => {
  const res = await fetch(`${API_BASE}/saas/my-plans`, {
    headers: authHeaders(),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to fetch tenant membership plans');
  return data.data;
};

export const createTenantPlan = async (payload) => {
  const res = await fetch(`${API_BASE}/saas/plans`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to create membership plan');
  return data.data;
};

export const updateTenantPlan = async (id, payload) => {
  const res = await fetch(`${API_BASE}/saas/plans/${id}`, {
    method: 'PUT',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to update membership plan');
  return data.data;
};

export const deleteTenantPlan = async (id) => {
  const res = await fetch(`${API_BASE}/saas/plans/${id}`, {
    method: 'DELETE',
    headers: authHeaders(),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to delete membership plan');
  return data;
};

/* ================= IMAGE UPLOAD ================= */
export const uploadImageFile = async (file) => {
  const formData = new FormData();
  formData.append('image', file);

  const token = getAuthToken();
  const res = await fetch(`${API_BASE}/upload`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Image upload failed');
  if (data.data?.url) {
    data.data.url = resolveMediaUrl(data.data.url);
  }
  return data.data;
};
