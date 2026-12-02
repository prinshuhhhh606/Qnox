const mongoose = require('mongoose');

/**
 * Dedicated QNOX B2B SaaS Subscription Transaction Ledger
 * Strictly isolated from Partner Gym customer membership payments (Payment model).
 */
const SaaSTransactionSchema = new mongoose.Schema(
  {
    organization: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    subscription: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'OrganizationSubscription',
    },
    plan: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SaaSSubscriptionPlan',
      required: true,
    },
    planCode: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    planName: {
      type: String,
      required: true,
      trim: true,
    },
    billingCycle: {
      type: String,
      enum: ['monthly', 'yearly'],
      default: 'monthly',
    },
    actionType: {
      type: String,
      enum: ['Activation', 'Renewal', 'Upgrade', 'Downgrade'],
      default: 'Activation',
    },
    // Authoritative server-calculated amounts (NEVER trusted from frontend)
    baseAmount: {
      type: Number,
      required: true,
      min: 0,
    },
    taxAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    currency: {
      type: String,
      default: 'INR',
    },
    razorpayOrderId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    razorpayPaymentId: {
      type: String,
      default: undefined,
      sparse: true,
      unique: true,
      index: true,
    },
    razorpaySignature: {
      type: String,
      default: '',
    },
    idempotencyKey: {
      type: String,
      sparse: true,
      unique: true,
    },
    paymentMethod: {
      type: String,
      enum: ['RAZORPAY', 'MOCK'],
      default: 'RAZORPAY',
      index: true,
    },
    isMockPayment: {
      type: Boolean,
      default: false,
      index: true,
    },
    paymentGatewayLabel: {
      type: String,
      default: '',
    },
    status: {
      type: String,
      enum: ['PENDING', 'PAID', 'MOCK_SUCCESS', 'FAILED', 'CANCELLED', 'REFUNDED'],
      default: 'PENDING',
      index: true,
    },
    failureReason: {
      type: String,
      default: '',
    },
    webhookVerified: {
      type: Boolean,
      default: false,
    },
    webhookEventId: {
      type: String,
      default: '',
    },
    invoiceNumber: {
      type: String,
      default: '',
      index: true,
    },
    verifiedAt: {
      type: Date,
    },
    isLiveGatewayOrder: {
      type: Boolean,
      default: false,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  { timestamps: true }
);

SaaSTransactionSchema.index({ organization: 1, createdAt: -1 });
SaaSTransactionSchema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.model('SaaSTransaction', SaaSTransactionSchema);
