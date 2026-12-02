import React, { useState, useEffect } from 'react';
import {
  X,
  CheckCircle2,
  ShieldCheck,
  ShieldAlert,
  CreditCard,
  Lock,
  ArrowRight,
  XCircle,
  Award,
} from 'lucide-react';
import { createPaymentOrder, verifyPaymentSignature } from '../services/api';
import './PaymentCheckoutModal.css';

export default function PaymentCheckoutModal({
  isOpen,
  onClose,
  plan,
  currentUser,
  onSuccess,
  onOpenAuth,
  onOpenMemberPortal,
  onShowToast,
}) {
  const [duration, setDuration] = useState(plan?.defaultDuration || 'monthly');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [step, setStep] = useState('checkout'); // 'checkout' | 'mock_gateway' | 'success'
  const [pendingOrder, setPendingOrder] = useState(null);
  const [activationResult, setActivationResult] = useState(null);

  useEffect(() => {
    setDuration(plan?.defaultDuration || 'monthly');
    setStep('checkout');
    setPendingOrder(null);
    setActivationResult(null);
    setErrorMsg('');
  }, [plan, isOpen]);

  if (!isOpen || !plan) return null;

  if (!currentUser) {
    return (
      <div className="qnox-checkout-backdrop">
        <div className="qnox-checkout-dialog text-center py-12">
          <button
            onClick={onClose}
            className="absolute top-6 right-6 p-2 text-neutral-400 hover:text-white border border-white/10 rounded-full"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="w-14 h-14 mx-auto rounded-full bg-[#c5a880]/10 border border-[#c5a880] flex items-center justify-center mb-6">
            <Lock className="w-6 h-6 text-[#c5a880]" />
          </div>
          <h3 className="font-serif text-3xl text-white mb-3">Visitor Sign-In Required</h3>
          <p className="text-sm text-neutral-400 font-light max-w-md mx-auto mb-8">
            Sign in or create a free visitor account to purchase <strong>{plan.name}</strong>
            {plan.targetBranch?.name ? ` at ${plan.targetBranch.name}` : ''} (Test Payment enabled).
          </p>
          <button
            onClick={() => {
              onClose(true);
              onOpenAuth();
            }}
            className="qnox-checkout-pay-btn max-w-xs mx-auto"
          >
            <span>SIGN IN / REGISTER TO JOIN</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  const durationOptions = [
    { key: 'monthly', label: '1 MONTH', desc: 'Monthly Access' },
    { key: 'quarterly', label: '3 MONTHS', desc: 'Quarterly Plan' },
    { key: 'halfYearly', label: '6 MONTHS', desc: 'Half-Yearly Plan' },
    { key: 'yearly', label: '12 MONTHS', desc: 'Annual Plan' },
  ];

  const pricing = {
    monthly: plan.pricing?.monthly || 1200,
    quarterly: plan.pricing?.quarterly || 4500,
    halfYearly: plan.pricing?.halfYearly || 7500,
    yearly: plan.pricing?.yearly || 12500,
  };

  const selectedAmount = pricing[duration] || pricing.monthly;

  const completeSimulatedVerification = async (orderData) => {
    setLoading(true);
    setErrorMsg('');
    try {
      const paymentId = `pay_test_${Date.now()}`;
      const verifyRes = await verifyPaymentSignature({
        orderId: orderData.orderId,
        paymentId,
        signature: 'verified_test_sig',
        razorpay_order_id: orderData.orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: 'verified_test_sig',
        amount: orderData.amount,
        currency: orderData.currency,
        isSimulated: true,
      });

      const payload = verifyRes.data || {};
      setActivationResult({
        ...payload,
        orderId: orderData.orderId,
        paymentId,
        invoiceNumber: payload.invoiceNumber || orderData.invoiceNumber,
      });
      setStep('success');
      if (onShowToast) {
        onShowToast({
          type: 'success',
          message: `Test payment succeeded! ${plan.name} membership is now ACTIVE.`,
        });
      }
      if (onSuccess) onSuccess(payload);
    } catch (verErr) {
      setErrorMsg(verErr.message || 'Test payment verification failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleProcessPayment = async () => {
    setLoading(true);
    setErrorMsg('');

    try {
      const orderRes = await createPaymentOrder({
        planId: plan._id || 'plan_resident',
        duration,
        branchId: plan.targetBranch?._id || '',
        billingDetails: {
          name: currentUser.name,
          email: currentUser.email,
          phone: currentUser.phone,
        },
      });

      const orderData = orderRes.data;

      // In test/mock payment mode (or if Razorpay SDK is unavailable), open interactive Developer Test Payment step
      if (orderData.isSimulated || orderData.paymentMode === 'mock' || !window.Razorpay) {
        setPendingOrder(orderData);
        setStep('mock_gateway');
        setLoading(false);
        return;
      }

      const options = {
        key: orderData.key,
        amount: orderData.amount,
        currency: orderData.currency,
        name: plan.targetBranch?.name || 'QNOX GYM',
        description: `${plan.name} (${duration.toUpperCase()} MEMBERSHIP)`,
        order_id: orderData.orderId,
        handler: async (response) => {
          try {
            const verifyRes = await verifyPaymentSignature({
              orderId: response.razorpay_order_id || orderData.orderId,
              paymentId: response.razorpay_payment_id || `pay_${Date.now()}`,
              signature: response.razorpay_signature || 'sig_demo',
              razorpay_order_id: response.razorpay_order_id || orderData.orderId,
              razorpay_payment_id: response.razorpay_payment_id || `pay_${Date.now()}`,
              razorpay_signature: response.razorpay_signature || 'sig_demo',
              amount: orderData.amount,
              currency: orderData.currency,
              isSimulated: false,
            });
            const payload = verifyRes.data || {};
            setActivationResult({
              ...payload,
              orderId: response.razorpay_order_id || orderData.orderId,
              paymentId: response.razorpay_payment_id,
              invoiceNumber: payload.invoiceNumber || orderData.invoiceNumber,
            });
            setStep('success');
            if (onShowToast) onShowToast({ type: 'success', message: `Membership activated for ${plan.name}!` });
            if (onSuccess) onSuccess(payload);
          } catch (verErr) {
            setErrorMsg(verErr.message || 'Signature verification rejected by backend.');
          }
        },
        prefill: {
          name: currentUser.name,
          email: currentUser.email,
          contact: currentUser.phone || '9999999999',
        },
        theme: { color: '#c5a880' },
      };

      const rzp = new window.Razorpay(options);
      rzp.on('payment.failed', function (failResp) {
        setErrorMsg(failResp.error?.description || 'Payment was declined by payment gateway.');
      });
      rzp.open();
    } catch (err) {
      setErrorMsg(err.message || 'Payment initiation failed.');
    } finally {
      setLoading(false);
    }
  };

  if (step === 'mock_gateway' && pendingOrder) {
    return (
      <div className="qnox-checkout-backdrop">
        <div className="qnox-checkout-dialog">
          <button
            onClick={() => setStep('checkout')}
            className="absolute top-6 right-6 p-2 text-neutral-400 hover:text-white border border-white/10 rounded-full"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="mb-6 px-4 py-2.5 bg-amber-500/15 border border-amber-500/40 flex items-center justify-between text-amber-300 text-[11px] font-mono uppercase tracking-wider">
            <span className="flex items-center gap-2 font-bold">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>TEST PAYMENT MODE (DEVELOPER SANDBOX)</span>
            </span>
            <span className="px-2 py-0.5 bg-black/50 border border-amber-500/30 text-[10px]">MOCK GATEWAY</span>
          </div>

          <div className="mb-6 border-b border-white/10 pb-4">
            <span className="text-[10px] tracking-[0.25em] uppercase text-[#c5a880] font-semibold block mb-1">
              SIMULATE VISITOR MEMBERSHIP PAYMENT
            </span>
            <h3 className="font-serif text-2xl text-white">
              {plan.name} {plan.targetBranch?.name ? `• ${plan.targetBranch.name}` : ''}
            </h3>
          </div>

          {errorMsg && (
            <div className="mb-5 p-3 bg-rose-950/50 border border-rose-500/40 text-rose-200 text-xs flex items-center gap-2">
              <XCircle className="w-4 h-4 shrink-0 text-rose-400" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="bg-[#111] border border-white/10 p-5 mb-6 space-y-2.5 text-xs font-mono">
            <div className="flex justify-between text-neutral-400">
              <span>Test Order ID</span>
              <span className="text-white">{pendingOrder.orderId}</span>
            </div>
            <div className="flex justify-between text-neutral-400">
              <span>Visitor Account</span>
              <span className="text-white">{currentUser.email}</span>
            </div>
            <div className="flex justify-between text-neutral-400">
              <span>Duration</span>
              <span className="text-white uppercase">{duration}</span>
            </div>
            <div className="flex justify-between border-t border-white/10 pt-2.5 text-sm font-bold">
              <span className="text-neutral-300">Payable Amount (Test)</span>
              <span className="text-[#c5a880]">₹{selectedAmount.toLocaleString('en-IN')}</span>
            </div>
          </div>

          <div className="space-y-3">
            <button
              type="button"
              disabled={loading}
              onClick={() => completeSimulatedVerification(pendingOrder)}
              className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-500 text-white font-mono text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{loading ? 'ACTIVATING MEMBERSHIP...' : 'SIMULATE PAYMENT SUCCESS (ACTIVATE MEMBERSHIP)'}</span>
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={() =>
                setErrorMsg('Simulated test payment declined by mock bank. Click Success above to complete test purchase.')
              }
              className="w-full py-3 bg-[#141414] hover:bg-rose-950/40 border border-rose-500/40 text-rose-300 font-mono text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition"
            >
              <XCircle className="w-4 h-4" />
              <span>Simulate Payment Failed (Test)</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (step === 'success' && activationResult) {
    const membership = activationResult.membership || {};
    return (
      <div className="qnox-checkout-backdrop">
        <div className="qnox-checkout-dialog text-center py-8">
          <button
            onClick={() => onClose(false)}
            className="absolute top-6 right-6 p-2 text-neutral-400 hover:text-white border border-white/10 rounded-full"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="w-16 h-16 mx-auto rounded-full bg-emerald-500/15 border border-emerald-400/60 flex items-center justify-center mb-5">
            <CheckCircle2 className="w-8 h-8 text-emerald-400" />
          </div>

          <span className="text-[10px] font-mono uppercase tracking-[0.3em] text-emerald-400 block mb-1">
            TEST MEMBERSHIP PAYMENT SUCCESSFUL
          </span>
          <h3 className="font-serif text-3xl text-white mb-2">Membership Activated!</h3>
          <p className="text-xs text-neutral-400 max-w-md mx-auto mb-6">
            Welcome to <strong>{plan.targetBranch?.name || 'QNOX Gym'}</strong>. Your{' '}
            <strong className="text-[#c5a880]">{plan.name}</strong> membership is now active for testing and verification.
          </p>

          <div className="bg-[#111] border border-emerald-500/30 p-5 text-left text-xs font-mono space-y-2 mb-6">
            <div className="flex justify-between">
              <span className="text-neutral-400">Membership Status</span>
              <span className="text-emerald-400 font-bold uppercase">{membership.status || 'Active'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-400">Plan &amp; Term</span>
              <span className="text-white uppercase">
                {membership.planName || plan.name} ({membership.billingCycle || duration})
              </span>
            </div>
            {activationResult.memberId && (
              <div className="flex justify-between">
                <span className="text-neutral-400">Member Pass ID</span>
                <span className="text-[#c5a880] font-bold">{activationResult.memberId}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-neutral-400">Test Payment ID</span>
              <span className="text-white">{activationResult.paymentId}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-400">Invoice #</span>
              <span className="text-white">{activationResult.invoiceNumber || 'Generated'}</span>
            </div>
            {membership.endDate && (
              <div className="flex justify-between">
                <span className="text-neutral-400">Valid Until</span>
                <span className="text-white">{new Date(membership.endDate).toLocaleDateString()}</span>
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            {onOpenMemberPortal && (
              <button
                type="button"
                onClick={() => {
                  onClose(false);
                  onOpenMemberPortal();
                }}
                className="flex-1 py-3 bg-[#161616] hover:bg-neutral-800 border border-[#c5a880]/40 text-[#c5a880] font-mono text-xs uppercase font-bold tracking-wider flex items-center justify-center gap-2"
              >
                <Award className="w-4 h-4" />
                <span>View Member Pass</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onClose(false)}
              className="flex-1 py-3 bg-[#c5a880] hover:bg-white text-black font-mono text-xs uppercase font-bold tracking-wider"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="qnox-checkout-backdrop">
      <div className="qnox-checkout-dialog">
        <button
          onClick={() => onClose(false)}
          className="absolute top-6 right-6 p-2 text-neutral-400 hover:text-white border border-white/10 rounded-full"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Modal Header */}
        <div className="mb-8 border-b border-white/10 pb-6">
          <span className="text-[10px] tracking-[0.3em] uppercase text-[#c5a880] font-semibold block mb-1">
            GYM MEMBERSHIP CHECKOUT &bull; TEST PAYMENT READY
          </span>
          <h3 className="font-serif text-3xl text-white">{plan.name}</h3>
          <p className="text-xs text-neutral-400 font-light mt-1">{plan.subtitle || 'Gym Membership Tier'}</p>
        </div>

        {errorMsg && (
          <div className="mb-6 p-3 bg-rose-950/40 border border-rose-500/40 text-rose-200 text-xs">{errorMsg}</div>
        )}

        {/* Billing Duration Selector */}
        <div className="mb-8">
          <label className="text-[10px] tracking-widest uppercase text-neutral-400 block mb-3 font-medium">
            SELECT MEMBERSHIP TERM
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {durationOptions.map((opt) => (
              <div
                key={opt.key}
                onClick={() => setDuration(opt.key)}
                className={`qnox-duration-pill ${duration === opt.key ? 'active' : ''}`}
              >
                <div className="text-xs font-bold text-white tracking-wider">{opt.label}</div>
                <div className="text-[10px] text-[#c5a880] mt-1">₹{(pricing[opt.key] || 0).toLocaleString('en-IN')}</div>
                <div className="text-[9px] text-neutral-500 mt-0.5">{opt.desc}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Pricing Summary Box */}
        <div className="bg-[#111] border border-white/10 p-6 mb-8 space-y-3">
          <div className="flex items-center justify-between text-xs text-neutral-400">
            <span>Membership Tier</span>
            <span className="text-white font-medium">{plan.name}</span>
          </div>
          {plan.targetBranch && (
            <div className="flex items-center justify-between text-xs text-neutral-400">
              <span>Gym Branch</span>
              <span className="text-[#c5a880] font-bold">
                {plan.targetBranch.name} {plan.targetBranch.city ? `(${plan.targetBranch.city})` : ''}
              </span>
            </div>
          )}
          <div className="flex items-center justify-between text-xs text-neutral-400">
            <span>Billing Term</span>
            <span className="text-white font-medium uppercase">{duration}</span>
          </div>
          <div className="flex items-center justify-between text-xs text-neutral-400">
            <span>Applicable GST (18%)</span>
            <span className="text-emerald-400 font-mono">Included</span>
          </div>
          <div className="border-t border-white/10 pt-3 flex items-center justify-between">
            <span className="text-xs tracking-wider uppercase text-neutral-300 font-semibold">Total Payable</span>
            <span className="font-serif text-2xl text-[#c5a880] font-bold">
              ₹{selectedAmount.toLocaleString('en-IN')}
            </span>
          </div>
        </div>

        {/* Payment CTA */}
        <button onClick={handleProcessPayment} disabled={loading} className="qnox-checkout-pay-btn">
          <CreditCard className="w-4 h-4" />
          <span>{loading ? 'INITIATING CHECKOUT...' : `PROCEED TO PAY ₹${selectedAmount.toLocaleString('en-IN')}`}</span>
        </button>

        <div className="flex items-center justify-center space-x-2 text-[10px] text-neutral-500 pt-4">
          <ShieldCheck className="w-3.5 h-3.5 text-[#c5a880]" />
          <span>Developer Test Payment &amp; Razorpay Ready &bull; Automatic Invoice &amp; Pass Generated</span>
        </div>
      </div>
    </div>
  );
}
