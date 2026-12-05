import React, { useState, useEffect } from 'react';
import { Outlet, useNavigate, Link } from 'react-router-dom';
import { Building2, Lock, ArrowRight, ShieldAlert, CreditCard, LogOut, RefreshCw, Sparkles, MapPin, Clock } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useNotifications } from '../hooks/useNotifications';
import { loginUser, logoutUser, fetchMyOrganization, verifySaaSPayment } from '../services/api';
import APP_CONFIG from '../config/appConfig';

export default function GymOwnerRoute({ children }) {
  const { currentUser, setCurrentUser, logout, loading, isGymOwner, isAdmin } = useAuth();
  const { showToast } = useNotifications();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Organization subscription & onboarding stage validation state (fail-closed until verified)
  const [orgChecked, setOrgChecked] = useState(false);
  const [tenantOrg, setTenantOrg] = useState(null);
  const [onboardingStage, setOnboardingStage] = useState('PAYMENT_PENDING');
  const [subscriptionValid, setSubscriptionValid] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (currentUser && isGymOwner && !isAdmin) {
      setOrgChecked(false);
      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Verification timed out. Please retry.')), 10000)
      );
      Promise.race([fetchMyOrganization(), timeoutPromise])
        .then((data) => {
          if (cancelled) return;
          if (data && data.organization) {
            setTenantOrg(data.organization);
            const stage = data.organization.onboardingStage || 'PAYMENT_PENDING';
            setOnboardingStage(stage);

            const status = data.organization.status;
            const subStatus = data.organization.subscriptionStatus;
            const subObjStatus = data.subscription?.status;

            const hasPaidBefore = Boolean(data.subscription);
            const isExpired = subStatus === 'EXPIRED' || subObjStatus === 'Expired' || status === 'Expired';
            const isActiveSub = (subStatus === 'ACTIVE' || status === 'Active') && stage !== 'PAYMENT_PENDING';

            if (isActiveSub || (hasPaidBefore && isExpired)) {
              setSubscriptionValid(true);
            } else {
              setSubscriptionValid(false);
            }
          } else {
            setSubscriptionValid(false);
          }
        })
        .catch((err) => {
          if (cancelled) return;
          console.warn('[GymOwnerRoute] Org check:', err.message);
          setSubscriptionValid(false);
        })
        .finally(() => {
          if (!cancelled) setOrgChecked(true);
        });
    } else {
      setOrgChecked(true);
    }
    return () => {
      cancelled = true;
    };
  }, [currentUser, isGymOwner, isAdmin]);

  if (loading || (currentUser && isGymOwner && !isAdmin && !orgChecked)) {
    return (
      <div className="min-h-screen bg-[#050505] flex flex-col items-center justify-center p-6 text-center space-y-5 text-[#c5a880]">
        <div className="w-8 h-8 border-2 border-[#c5a880] border-t-transparent rounded-full animate-spin" />
        <span className="text-xs font-mono uppercase tracking-widest text-neutral-400">
          VERIFYING ONBOARDING STAGE & ACCREDITATION GATEWAYS...
        </span>
        <div className="flex gap-3 pt-2">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-4 py-2 border border-white/15 text-neutral-300 text-[11px] font-mono uppercase tracking-wider hover:border-[#c5a880]"
          >
            Retry
          </button>
          <button
            type="button"
            onClick={() => {
              logout();
              navigate('/', { replace: true });
            }}
            className="px-4 py-2 border border-rose-500/40 text-rose-300 text-[11px] font-mono uppercase tracking-wider"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  // If authenticated as Gym Owner but has NOT completed all onboarding stages, render stage gate modal
  if (currentUser && isGymOwner && !isAdmin && !subscriptionValid && tenantOrg) {
    const isPaymentPending =
      onboardingStage === 'PAYMENT_PENDING' ||
      tenantOrg.subscriptionStatus === 'PENDING_PAYMENT' ||
      tenantOrg.subscriptionStatus === 'PAYMENT_FAILED' ||
      tenantOrg.status === 'Pending-Payment';
    const isBranchSetupPending =
      onboardingStage === 'SUBSCRIPTION_ACTIVE' || onboardingStage === 'SUBSCRIPTION_PAID';
    const isVerificationPending = onboardingStage === 'GYM_VERIFICATION' || onboardingStage === 'TERRITORY_REVIEW';
    const isRejected = onboardingStage === 'GYM_REJECTED';

    const handleContinueOnboarding = () => {
      const basePath =
        typeof window !== 'undefined' && window.location.pathname.startsWith('/gym-owner')
          ? '/gym-owner/onboard'
          : '/onboard';
      navigate(isPaymentPending ? `${basePath}?step=select-plan` : basePath);
    };

    return (
      <div className="min-h-screen bg-[#080808] text-[#f5f5f5] flex items-center justify-center p-4">
        <div className="w-full max-w-lg bg-[#090909] border border-white/10 rounded-2xl p-8 space-y-6 text-center relative shadow-2xl overflow-hidden">
          <div className="absolute top-0 right-0 w-48 h-48 bg-[#c5a880]/5 rounded-full blur-3xl -z-10 pointer-events-none" />

          <div className="inline-flex p-3 rounded-full bg-[#c5a880]/10 border border-[#c5a880]/25 text-[#c5a880] mb-1">
            {isPaymentPending ? (
              <CreditCard className="w-8 h-8" />
            ) : isBranchSetupPending ? (
              <Building2 className="w-8 h-8" />
            ) : isVerificationPending ? (
              <Clock className="w-8 h-8" />
            ) : (
              <ShieldAlert className="w-8 h-8" />
            )}
          </div>

          <div>
            <span className="px-3 py-1 bg-[#121212] border border-[#333] text-[#c5a880] text-xs font-mono uppercase tracking-widest rounded-full">
              ONBOARDING STAGE: {onboardingStage.replace('_', ' ')}
            </span>
            <h2 className="text-2xl font-bold text-white mt-4 tracking-tight">
              {isPaymentPending && 'Subscription Activation Required'}
              {isBranchSetupPending && 'Initial Sanctuary Branch Setup Pending'}
              {isVerificationPending && 'Gateway 2 Branch Verification in Progress'}
              {isRejected && 'Branch Verification Needs Revision'}
              {!isPaymentPending && !isBranchSetupPending && !isVerificationPending && !isRejected && 'Account Under Verification'}
            </h2>
            <p className="text-xs text-neutral-400 font-mono mt-2 leading-relaxed">
              {isPaymentPending && 'Your gym owner account is provisioned. Please complete your SaaS plan subscription payment to unlock branch setup.'}
              {isBranchSetupPending && 'Your SaaS subscription is active! Please complete your initial gym branch address, GPS coordinates, and documents.'}
              {isVerificationPending && 'Your facility setup has been submitted. Super Admin is verifying your property deeds and territory geofence before live activation.'}
              {isRejected && 'Your gym branch submission was not approved during Gateway 2 review. Please update your facility details.'}
            </p>
          </div>

          <div className="p-4 bg-[#121212] border border-white/10 rounded-xl text-left text-xs font-mono space-y-1.5">
            <div className="flex justify-between text-neutral-400">
              <span>Organization:</span>
              <span className="text-white font-bold">{tenantOrg.name}</span>
            </div>
            <div className="flex justify-between text-neutral-400">
              <span>Owner Email:</span>
              <span className="text-white">{tenantOrg.ownerEmail || currentUser.email}</span>
            </div>
            <div className="flex justify-between text-neutral-400">
              <span>Onboarding Stage:</span>
              <span className="text-[#c5a880] font-bold">{onboardingStage}</span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              onClick={handleContinueOnboarding}
              className="flex-1 py-3.5 rounded-xl bg-[#c5a880] hover:bg-white text-black font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg shadow-[#c5a880]/15 transition-all"
            >
              <span>{isPaymentPending ? 'SELECT SAAS PLAN & PAY' : 'CONTINUE ONBOARDING WIZARD'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              onClick={logout}
              className="px-4 py-3.5 rounded-xl border border-[#333] hover:border-[#555] text-neutral-400 hover:text-white text-xs uppercase tracking-wider font-semibold flex items-center justify-center gap-1.5 transition-all"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>LOGOUT</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // If already authenticated as Gym Owner (with Active completed onboarding) or Super Admin
  if (currentUser && (isGymOwner || isAdmin)) {
    return children ? children : <Outlet />;
  }

  const handleOwnerLogin = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);
    try {
      const res = await loginUser({ email, password });
      if (res && res.user) {
        if (!['Gym Owner', 'Company Admin'].includes(res.user.role)) {
          logoutUser();
          setCurrentUser(null);
          setErrorMsg('Access denied: This app is strictly restricted to Partner Gym Owner accounts.');
          return;
        }
        setCurrentUser(res.user);
        sessionStorage.setItem('qnox_view_mode', 'gym-owner');
        showToast({
          type: 'success',
          message: `Welcome, ${res.user.name}. Gym Owner Command initialized.`,
        });
      }
    } catch (err) {
      setErrorMsg(err.message || 'Authentication failed. Please verify credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#050505] text-[#f5f5f5] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#090909] border border-white/10 rounded-2xl shadow-2xl p-8 space-y-6 relative overflow-hidden">
        {/* Architectural Glow */}
        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-[#c5a880] to-transparent" />
        
        <div className="text-center space-y-2">
          <div className="inline-flex p-3 rounded-full bg-[#c5a880]/10 border border-[#c5a880]/20 text-[#c5a880] mb-2">
            <Building2 className="w-6 h-6" />
          </div>
          <h2 className="text-2xl font-bold text-[#f5f5f5] tracking-tight">
            GYM OWNER PORTAL
          </h2>
          <p className="text-xs font-mono uppercase tracking-widest text-neutral-400">
            B2B Multi-Gym SaaS Command Suite
          </p>
        </div>

        {errorMsg && (
          <div className="p-3 bg-red-950/40 border border-red-800/50 rounded-xl text-red-300 text-xs text-center font-mono">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleOwnerLogin} className="space-y-4">
          <div>
            <label className="block text-xs font-mono uppercase tracking-widest text-neutral-400 mb-1">
              Owner Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="owner@yourgym.com"
              className="w-full bg-[#121212] border border-[#333] rounded-lg px-4 py-2.5 text-sm text-[#f5f5f5] focus:outline-none focus:border-[#c5a880] transition-colors"
            />
          </div>

          <div>
            <label className="block text-xs font-mono uppercase tracking-widest text-neutral-400 mb-1">
              Secret Key (Password)
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••••"
              className="w-full bg-[#121212] border border-[#333] rounded-lg px-4 py-2.5 text-sm text-[#f5f5f5] focus:outline-none focus:border-[#c5a880] transition-colors"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3.5 bg-[#c5a880] hover:bg-white text-black font-mono text-xs uppercase tracking-widest font-bold rounded-xl flex items-center justify-center gap-2 transition-all disabled:opacity-50 mt-6"
          >
            {submitting ? (
              <span>VERIFYING ACCREDITATION...</span>
            ) : (
              <>
                <span>ENTER COMMAND SUITE</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        <div className="pt-4 border-t border-white/10 text-center space-y-2">
          <p className="text-[11px] text-neutral-400 font-mono">
            Not registered as a QNOX Partner yet?
          </p>
          <Link
            to="/register"
            className="text-xs text-[#c5a880] hover:underline font-bold inline-block"
          >
            Apply for Gym Owner & Partner Registration &rarr;
          </Link>
          <div className="pt-2">
            <a
              href={APP_CONFIG.VISITOR_APP_URL}
              target="_blank"
              rel="noreferrer"
              className="text-[10px] font-mono text-neutral-500 hover:text-neutral-300 uppercase tracking-widest transition-colors"
            >
              Visit QNOX Official Public Site &nearr;
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
