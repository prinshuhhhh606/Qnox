import React, { useState } from 'react';
import {
  ShieldAlert, CheckCircle2, XCircle, RefreshCw, CreditCard, Lock, ArrowRight, Sparkles, X
} from 'lucide-react';
import { processMockSaaSPayment } from '../services/api';

/**
 * QNOX Premium Black-and-Gold Mock Checkout Gateway (Development-Only)
 * Strictly enabled only when backend enforces NODE_ENV=development & PAYMENT_MODE=mock.
 */
export default function QnoxMockCheckoutModal({
  checkoutData,
  organizationName = '',
  onSuccess,
  onFailed,
  onCancelled,
  onRetry,
  successCtaLabel = 'Unlock Initial Branch Setup',
}) {
  const [step, setStep] = useState('ready'); // 'ready' | 'success' | 'failed'
  const [processingAction, setProcessingAction] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [resultData, setResultData] = useState(null);

  if (!checkoutData) return null;

  const { razorpayOrder, plan, invoice, transaction, billingCycle, actionType } = checkoutData;
  const orderId = razorpayOrder?.id || transaction?.razorpayOrderId || '';
  const totalPayable =
    transaction?.amount ?? invoice?.pricing?.totalPayable ?? (razorpayOrder?.amount ? razorpayOrder.amount / 100 : 0);
  const baseAmount = transaction?.baseAmount ?? invoice?.pricing?.baseAmount ?? totalPayable;
  const taxAmount = transaction?.taxAmount ?? invoice?.pricing?.taxAmount ?? 0;

  const handleAction = async (outcome) => {
    if (processingAction) return;
    setProcessingAction(outcome);
    setErrorMsg('');

    try {
      const res = await processMockSaaSPayment({
        orderId,
        outcome,
      });

      if (outcome === 'SUCCESS') {
        setResultData(res.data || res);
        setStep('success');
      } else if (outcome === 'FAILED') {
        setResultData(res.data || res);
        setStep('failed');
        setErrorMsg('Simulated payment declined by mock bank gateway. Your subscription remains inactive.');
        if (onFailed) onFailed(res);
      } else if (outcome === 'CANCELLED') {
        if (onCancelled) onCancelled(res);
      }
    } catch (err) {
      setErrorMsg(err.message || 'Mock payment request rejected by server.');
      setStep('failed');
    } finally {
      setProcessingAction('');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-[#080808] border border-[#c5a880]/40 rounded-2xl shadow-2xl shadow-[#c5a880]/10 overflow-hidden">
        {/* Mandatory Visible Development Mock Banner */}
        <div className="px-4 py-2.5 bg-amber-500/15 border-b border-amber-500/40 flex items-center justify-between">
          <div className="flex items-center gap-2 text-amber-300 text-[11px] font-mono font-bold uppercase tracking-wider">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>DEVELOPMENT MODE – MOCK PAYMENT</span>
          </div>
          <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-black/50 text-amber-200 border border-amber-500/30">
            TEST / MOCK PAYMENT
          </span>
        </div>

        {/* Luxury Header */}
        <div className="px-6 py-5 border-b border-white/10 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-[#c5a880] block">
              QNOX SANCTUARY SAAS CHECKOUT
            </span>
            <h3 className="text-lg font-serif text-white mt-0.5">
              {organizationName || 'Partner Gym'} &bull; {actionType || 'Subscription'}
            </h3>
          </div>
          {step === 'ready' && (
            <button
              type="button"
              onClick={() => handleAction('CANCELLED')}
              disabled={Boolean(processingAction)}
              className="p-1.5 text-neutral-400 hover:text-white transition"
              title="Cancel Payment"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        <div className="p-6 space-y-5">
          {/* Summary Card */}
          <div className="p-4 bg-[#101010] border border-white/10 rounded-xl space-y-2.5 text-xs font-mono">
            <div className="flex justify-between text-neutral-400">
              <span>Selected Plan</span>
              <span className="text-[#c5a880] font-bold uppercase">{plan?.name || transaction?.planName}</span>
            </div>
            <div className="flex justify-between text-neutral-400">
              <span>Billing Cycle</span>
              <span className="text-white uppercase">{billingCycle || transaction?.billingCycle || 'Monthly'}</span>
            </div>
            <div className="flex justify-between text-neutral-400">
              <span>Transaction Ref</span>
              <span className="text-white break-all text-right">{orderId}</span>
            </div>
            {invoice?.invoiceNumber && (
              <div className="flex justify-between text-neutral-400">
                <span>Invoice Reference</span>
                <span className="text-neutral-200">{invoice.invoiceNumber}</span>
              </div>
            )}
            <div className="flex justify-between text-neutral-400">
              <span>Payment Method</span>
              <span className="text-amber-300 font-bold">MOCK (SIMULATED)</span>
            </div>
            <div className="border-t border-white/10 pt-2.5 flex justify-between text-neutral-400">
              <span>Base + GST (18%)</span>
              <span>
                ₹{Number(baseAmount).toLocaleString('en-IN')} + ₹{Number(taxAmount).toLocaleString('en-IN')}
              </span>
            </div>
            <div className="flex justify-between items-baseline text-sm font-bold pt-1">
              <span className="text-neutral-200">Total Payable (Test)</span>
              <span className="text-xl text-[#c5a880]">₹{Number(totalPayable).toLocaleString('en-IN')}</span>
            </div>
          </div>

          {step === 'ready' && (
            <>
              <div className="text-[11px] font-mono text-neutral-400 bg-black/50 border border-white/5 rounded-lg p-3 leading-relaxed">
                No real money will be charged. Choose a test gateway outcome below to validate backend activation, failure recovery, or cancellation flows.
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={Boolean(processingAction)}
                  onClick={() => handleAction('SUCCESS')}
                  className="w-full py-3.5 px-4 rounded-xl bg-[#c5a880] hover:bg-white text-black font-extrabold text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition disabled:opacity-50"
                >
                  {processingAction === 'SUCCESS' ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Processing Mock Activation...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Simulate Successful Payment</span>
                    </>
                  )}
                </button>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={Boolean(processingAction)}
                    onClick={() => handleAction('FAILED')}
                    className="py-3 px-4 rounded-xl bg-rose-950/40 hover:bg-rose-950/70 border border-rose-500/40 text-rose-300 font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 transition disabled:opacity-50"
                  >
                    <XCircle className="w-4 h-4" />
                    <span>{processingAction === 'FAILED' ? 'Logging Fail...' : 'Simulate Failed Payment'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={Boolean(processingAction)}
                    onClick={() => handleAction('CANCELLED')}
                    className="py-3 px-4 rounded-xl bg-[#141414] hover:bg-white/5 border border-white/15 text-neutral-300 font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 transition disabled:opacity-50"
                  >
                    <span>{processingAction === 'CANCELLED' ? 'Cancelling...' : 'Cancel Payment'}</span>
                  </button>
                </div>
              </div>
            </>
          )}

          {step === 'success' && (
            <div className="space-y-4 text-center py-2">
              <div className="inline-flex p-3 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-400">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <div>
                <span className="text-[10px] font-mono uppercase tracking-widest px-2.5 py-0.5 bg-amber-500/15 border border-amber-500/30 text-amber-300 rounded-full">
                  TEST / MOCK PAYMENT &bull; MOCK_SUCCESS
                </span>
                <h4 className="text-lg font-serif text-white mt-2">
                  Subscription Activated Successfully
                </h4>
                <p className="text-xs font-mono text-neutral-400 mt-1">
                  Payment Ref: <span className="text-emerald-300">{resultData?.transaction?.razorpayPaymentId}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => onSuccess && onSuccess(resultData)}
                className="w-full py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition"
              >
                <span>{successCtaLabel}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {step === 'failed' && (
            <div className="space-y-4 text-center py-2">
              <div className="inline-flex p-3 rounded-full bg-rose-500/15 border border-rose-500/40 text-rose-400">
                <XCircle className="w-8 h-8" />
              </div>
              <div>
                <h4 className="text-base font-serif text-white">Mock Payment Failed</h4>
                <p className="text-xs font-mono text-rose-300 mt-1">{errorMsg}</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    if (onRetry) {
                      onRetry();
                    } else {
                      setStep('ready');
                    }
                  }}
                  className="py-3 px-4 rounded-xl bg-[#c5a880] hover:bg-white text-black font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 transition"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Retry Payment</span>
                </button>
                <button
                  type="button"
                  onClick={() => onCancelled && onCancelled({ outcome: 'CANCELLED' })}
                  className="py-3 px-4 rounded-xl bg-[#141414] border border-white/15 text-neutral-300 font-bold text-xs uppercase tracking-wider transition"
                >
                  Return to Plans
                </button>
              </div>
            </div>
          )}

          <div className="flex items-center justify-center gap-2 text-[10px] font-mono text-neutral-500 pt-1">
            <Lock className="w-3 h-3" />
            <span>Strictly isolated dev mock ledger &bull; Zero real money processed</span>
          </div>
        </div>
      </div>
    </div>
  );
}
