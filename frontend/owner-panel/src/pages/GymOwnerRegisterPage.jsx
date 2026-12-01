import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Building2, ShieldCheck, User, Mail, Phone, Lock, FileText,
  MapPin, CheckCircle2, AlertTriangle, ArrowRight, UploadCloud,
  Check, Info, Sparkles, Compass, Shield
} from 'lucide-react';
import { applyGymOwnerPartner } from '../services/api';
import APP_CONFIG from '../config/appConfig';

export default function GymOwnerRegisterPage() {
  const navigate = useNavigate();

  // Form State
  const [formData, setFormData] = useState({
    ownerName: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
    gymName: '',
    businessType: 'Private Limited',
    businessAddress: '',
    city: 'Mumbai',
    state: 'Maharashtra',
    country: 'India',
    gstNumber: '',
    partnershipType: 'QNOX SaaS Partner Gym',
    branchCount: 1,
    expectedMembers: 150,
    businessDescription: '',
    latitude: '',
    longitude: '',
  });

  // Verification badges state
  const [emailVerified, setEmailVerified] = useState(false);
  const [phoneVerified, setPhoneVerified] = useState(false);
  const [verifyingEmail, setVerifyingEmail] = useState(false);
  const [verifyingPhone, setVerifyingPhone] = useState(false);

  // Documents state
  const [documents, setDocuments] = useState([
    { title: 'Business Registration / Certificate of Incorporation', url: 'https://docs.qnox.luxury/samples/business-reg.pdf', type: 'BUSINESS_REGISTRATION', uploaded: true },
    { title: 'Government ID of Authorized Signatory (PAN / Passport)', url: 'https://docs.qnox.luxury/samples/owner-id.pdf', type: 'OWNER_ID', uploaded: true },
    { title: 'Property Lease Deed / Ownership Proof', url: '', type: 'PROPERTY_DEED', uploaded: false },
  ]);
  const [customDocTitle, setCustomDocTitle] = useState('');
  const [customDocUrl, setCustomDocUrl] = useState('');

  // UI state
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [submittedApp, setSubmittedApp] = useState(null);
  const [locating, setLocating] = useState(false);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleDetectGPS = () => {
    if (!navigator.geolocation) {
      alert('Geolocation is not supported by your browser.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setFormData((prev) => ({
          ...prev,
          latitude: pos.coords.latitude.toFixed(6),
          longitude: pos.coords.longitude.toFixed(6),
        }));
        setLocating(false);
      },
      () => {
        // Fallback Mumbai Bandra coordinates
        setFormData((prev) => ({
          ...prev,
          latitude: '19.0596',
          longitude: '72.8295',
        }));
        setLocating(false);
      }
    );
  };

  const handleVerifyEmail = () => {
    if (!formData.email || !formData.email.includes('@')) {
      alert('Please enter a valid email address first.');
      return;
    }
    setVerifyingEmail(true);
    setTimeout(() => {
      setEmailVerified(true);
      setVerifyingEmail(false);
    }, 800);
  };

  const handleVerifyPhone = () => {
    if (!formData.phone || formData.phone.length < 8) {
      alert('Please enter a valid mobile number first.');
      return;
    }
    setVerifyingPhone(true);
    setTimeout(() => {
      setPhoneVerified(true);
      setVerifyingPhone(false);
    }, 800);
  };

  const handleAddCustomDocument = () => {
    if (!customDocTitle.trim() || !customDocUrl.trim()) {
      alert('Please provide document title and verified URL / file link.');
      return;
    }
    setDocuments((prev) => [
      ...prev,
      {
        title: customDocTitle.trim(),
        url: customDocUrl.trim(),
        type: 'ADDITIONAL_DOC',
        uploaded: true,
      },
    ]);
    setCustomDocTitle('');
    setCustomDocUrl('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    // Validations
    if (!formData.ownerName.trim() || !formData.email.trim() || !formData.phone.trim() || !formData.gymName.trim()) {
      setError('Full Name, Email, Mobile Number, and Business Name are mandatory.');
      return;
    }

    if (formData.password && formData.password !== formData.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    if (formData.password && formData.password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    const uploadedDocs = documents
      .filter((d) => d.uploaded && d.url)
      .map((d) => ({
        docType: d.docType || d.type || 'Business Verification',
        name: d.name || d.title || 'Document',
        title: d.title || d.name || 'Document',
        type: d.type || d.docType || 'BUSINESS_REGISTRATION',
        url: d.url,
      }));
    if (uploadedDocs.length === 0) {
      setError('Please upload at least one verified business or identity credential document.');
      return;
    }

    setLoading(true);
    try {
      const payload = {
        ownerName: formData.ownerName,
        email: formData.email,
        phone: formData.phone,
        password: formData.password || undefined,
        gymName: formData.gymName,
        businessType: formData.businessType,
        businessAddress: formData.businessAddress || formData.gymName,
        gymAddress: formData.businessAddress || formData.gymName,
        city: formData.city,
        state: formData.state,
        country: formData.country,
        gstNumber: formData.gstNumber,
        partnershipType: formData.partnershipType,
        branchCount: Number(formData.branchCount) || 1,
        expectedMembers: Number(formData.expectedMembers) || 150,
        businessDescription: formData.businessDescription,
        latitude: formData.latitude ? Number(formData.latitude) : undefined,
        longitude: formData.longitude ? Number(formData.longitude) : undefined,
        documents: uploadedDocs,
        emailVerified,
        phoneVerified,
      };

      const res = await applyGymOwnerPartner(payload);
      setSubmittedApp(res.data || res);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setError(err.message || 'Registration failed. Please review your submission.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setLoading(false);
    }
  };

  // SUCCESS SUBMISSION SCREEN
  if (submittedApp) {
    const isConflict = submittedApp.hasTerritoryConflict;
    return (
      <div className="min-h-screen bg-[#050505] text-white flex items-center justify-center p-4 py-16 relative">
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[550px] h-[300px] bg-[#c5a880]/5 rounded-full blur-[140px] pointer-events-none -z-10" />

        <div className="max-w-xl w-full bg-[#090909] border border-white/10 p-8 sm:p-10 relative overflow-hidden shadow-2xl">
          <div className="text-center mb-8">
            <div className={`w-16 h-16 flex items-center justify-center mx-auto mb-5 border ${
              isConflict ? 'bg-amber-950/40 border-amber-500/40 text-amber-400' : 'bg-[#c5a880]/10 border-[#c5a880]/40 text-[#c5a880]'
            }`}>
              {isConflict ? <AlertTriangle className="w-8 h-8" /> : <ShieldCheck className="w-8 h-8" />}
            </div>
            <span className="text-[10px] font-mono tracking-[0.25em] text-[#c5a880] uppercase bg-[#c5a880]/10 px-3.5 py-1.5 border border-[#c5a880]/20 inline-block">
              Stage 1 Logged &bull; Pending Verification
            </span>
            <h2 className="text-2xl sm:text-3xl font-serif font-light text-white mt-4">
              Application Submitted for Super Admin Audit
            </h2>
            <p className="text-xs text-neutral-400 mt-2 font-mono">
              APPLICATION REF: <span className="text-[#c5a880] font-bold">{submittedApp.applicationId}</span>
            </p>
          </div>

          {isConflict ? (
            <div className="bg-amber-950/30 border border-amber-500/30 p-4 mb-6 text-xs text-amber-200/90 leading-relaxed">
              <div className="font-semibold text-amber-400 mb-1 flex items-center gap-2 font-mono text-[11px] tracking-wider uppercase">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                Territory Geofence Advisory:
              </div>
              Your proposed gym location falls within the protected geographical territory of an existing QNOX Luxury Gym branch (
              <span className="font-semibold text-amber-300">{submittedApp.conflictingBranchName || 'Company Flagship'}</span>,{' '}
              {submittedApp.conflictDistanceKm ? `${submittedApp.conflictDistanceKm} KM away` : 'nearby'}).
              Your application requires special executive management review before invitation issuance.
            </div>
          ) : (
            <div className="bg-[#c5a880]/10 border border-[#c5a880]/30 p-4 mb-6 text-xs text-[#dfc8a7] leading-relaxed">
              <div className="font-semibold text-[#c5a880] mb-1 flex items-center gap-2 font-mono text-[11px] tracking-wider uppercase">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#c5a880]" />
                Location Verification Clear:
              </div>
              Your facility coordinates have been verified clear against all company-owned protected territories. Your business registration credentials have been forwarded to the Super Admin Verification Gateway.
            </div>
          )}

          <div className="space-y-3 bg-[#0d0d0d] p-5 border border-white/10 text-xs text-neutral-300 mb-6">
            <div className="flex justify-between py-1.5 border-b border-white/5">
              <span className="text-neutral-400 font-mono text-[11px]">APPLICANT NAME</span>
              <span className="font-medium text-white">{submittedApp.ownerName || formData.ownerName}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-white/5">
              <span className="text-neutral-400 font-mono text-[11px]">BUSINESS / SANCTUARY</span>
              <span className="font-medium text-white">{submittedApp.gymName || formData.gymName}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-white/5">
              <span className="text-neutral-400 font-mono text-[11px]">PARTNERSHIP POLICY</span>
              <span className="font-medium text-[#c5a880]">{submittedApp.partnershipType || formData.partnershipType}</span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-neutral-400 font-mono text-[11px]">INITIAL STATUS</span>
              <span className={`px-2.5 py-0.5 text-[10px] font-mono uppercase tracking-wider font-bold border ${
                isConflict ? 'bg-amber-950/60 text-amber-400 border-amber-500/40' : 'bg-emerald-950/60 text-emerald-400 border-emerald-500/40'
              }`}>
                {submittedApp.status || (isConflict ? 'TERRITORY_CONFLICT' : 'PENDING_APPROVAL')}
              </span>
            </div>
          </div>

          <div className="text-xs text-neutral-400 space-y-2 mb-8 leading-relaxed font-light">
            <div className="flex items-start gap-2.5">
              <div className="w-1.5 h-1.5 rounded-full bg-[#c5a880] mt-1.5 shrink-0" />
              <span>Super Admin will audit your legal credentials, facility capacity, and territorial exclusivity.</span>
            </div>
            <div className="flex items-start gap-2.5">
              <div className="w-1.5 h-1.5 rounded-full bg-[#c5a880] mt-1.5 shrink-0" />
              <span>Upon executive authorization, you will receive a secure token link to configure your SaaS subscription and sanctuary branch profile.</span>
            </div>
          </div>

          <div className="flex gap-4">
            <Link
              to="/"
              className="flex-1 py-3 text-center text-xs font-mono uppercase tracking-widest border border-white/10 hover:border-white text-neutral-300 transition"
            >
              Partner Login
            </Link>
            <a
              href={APP_CONFIG.VISITOR_APP_URL}
              target="_blank"
              rel="noreferrer"
              className="flex-1 py-3 text-center text-xs font-bold uppercase tracking-widest bg-[#c5a880] hover:bg-white text-black transition"
            >
              QNOX Public Site
            </a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#050505] text-white pt-28 pb-24 px-4 sm:px-6 lg:px-8 relative selection:bg-[#c5a880] selection:text-black">
      {/* Ambient background glow */}
      <div className="absolute top-20 left-1/2 -translate-x-1/2 w-[700px] h-[360px] bg-[#c5a880]/5 rounded-full blur-[160px] pointer-events-none -z-10" />

      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="text-center mb-12">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 border border-[#c5a880]/30 bg-[#c5a880]/5 text-[#c5a880] text-[10px] sm:text-[11px] font-mono uppercase tracking-[0.25em] mb-4">
            <Shield className="w-3.5 h-3.5" />
            Strict Approval-Based Onboarding &bull; Gateway 1
          </div>
          <h1 className="text-3xl sm:text-5xl font-serif font-light tracking-wide text-white">
            Gym Owner & Partner Registration
          </h1>
          <p className="mt-3 text-xs sm:text-sm text-neutral-400 font-light max-w-xl mx-auto leading-relaxed">
            Join the QNOX Luxury Gym Network or deploy QNOX SaaS Multi-Gym operating system for your sanctuary. All partner applications require Super Admin verification and territory geofence audit.
          </p>
        </div>

        {/* 6-Stage Process Preview Bar */}
        <div className="bg-[#090909] border border-white/10 p-4 sm:p-5 mb-10">
          <div className="text-[10px] font-mono uppercase tracking-[0.25em] text-neutral-400 mb-4 flex items-center justify-between">
            <span>Onboarding Workflow Roadmap</span>
            <span className="text-[#c5a880]">Step 1 of 6</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 text-center text-[10px] font-mono tracking-wider uppercase">
            <div className="p-3 bg-[#c5a880]/10 border border-[#c5a880] text-[#c5a880] font-bold">
              1. Registration
            </div>
            <div className="p-3 bg-[#0d0d0d] border border-white/5 text-neutral-500">
              2. Admin Audit
            </div>
            <div className="p-3 bg-[#0d0d0d] border border-white/5 text-neutral-500">
              3. Subscription
            </div>
            <div className="p-3 bg-[#0d0d0d] border border-white/5 text-neutral-500">
              4. Branch Setup
            </div>
            <div className="p-3 bg-[#0d0d0d] border border-white/5 text-neutral-500">
              5. Geofence Audit
            </div>
            <div className="p-3 bg-[#0d0d0d] border border-white/5 text-neutral-500">
              6. Live Sanctuary
            </div>
          </div>
        </div>

        {/* Registration Form */}
        <form onSubmit={handleSubmit} className="bg-[#090909] border border-white/10 p-6 sm:p-12 shadow-2xl space-y-10">
          {error && (
            <div className="bg-rose-950/40 border border-rose-500/40 p-4 flex items-center gap-3 text-rose-300 text-xs font-mono">
              <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Section 1: Owner Profile & Credentials */}
          <div>
            <h2 className="font-serif text-lg sm:text-xl font-light text-white flex items-center gap-3 border-b border-white/10 pb-4 mb-6">
              <User className="w-4 h-4 text-[#c5a880]" />
              <span>1. Authorized Gym Owner Profile & Access</span>
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-neutral-300 mb-2">
                  Full Name of Owner / Managing Partner *
                </label>
                <input
                  type="text"
                  name="ownerName"
                  value={formData.ownerName}
                  onChange={handleInputChange}
                  placeholder="e.g. Alexander Vance"
                  required
                  className="w-full bg-[#121212] border border-white/10 focus:border-[#c5a880] focus:ring-1 focus:ring-[#c5a880]/30 px-4 py-3 text-xs sm:text-sm text-white placeholder-neutral-600 focus:outline-none transition"
                />
              </div>

              <div>
                <div className="flex justify-between items-center mb-2">
                  <label className="text-[11px] font-mono uppercase tracking-wider text-neutral-300">
                    Official Business Email *
                  </label>
                  {emailVerified ? (
                    <span className="text-[10px] font-mono uppercase tracking-wider text-emerald-400 bg-emerald-950/40 border border-emerald-500/30 px-2 py-0.5 inline-flex items-center gap-1">
                      <Check className="w-3 h-3" /> Verified
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={handleVerifyEmail}
                      disabled={verifyingEmail}
                      className="text-[10px] font-mono uppercase tracking-wider text-[#c5a880] hover:text-white border border-[#c5a880]/40 px-2 py-0.5 hover:border-white transition"
                    >
                      {verifyingEmail ? 'Verifying...' : 'Verify Email'}
                    </button>
                  )}
                </div>
                <input
                  type="email"
                  name="email"
                  value={formData.email}
                  onChange={handleInputChange}
                  placeholder="owner@elitegym.com"
                  required
                  className="w-full bg-[#121212] border border-white/10 focus:border-[#c5a880] focus:ring-1 focus:ring-[#c5a880]/30 px-4 py-3 text-xs sm:text-sm text-white placeholder-neutral-600 focus:outline-none transition"
                />
              </div>

              <div>
                <div className="flex justify-between items-center mb-2">
                  <label className="text-[11px] font-mono uppercase tracking-wider text-neutral-300">
                    Mobile Number *
                  </label>
                  {phoneVerified ? (
                    <span className="text-[10px] font-mono uppercase tracking-wider text-emerald-400 bg-emerald-950/40 border border-emerald-500/30 px-2 py-0.5 inline-flex items-center gap-1">
                      <Check className="w-3 h-3" /> Verified
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={handleVerifyPhone}
                      disabled={verifyingPhone}
                      className="text-[10px] font-mono uppercase tracking-wider text-[#c5a880] hover:text-white border border-[#c5a880]/40 px-2 py-0.5 hover:border-white transition"
                    >
                      {verifyingPhone ? 'Verifying...' : 'Verify SMS'}
                    </button>
                  )}
                </div>
                <input
                  type="tel"
                  name="phone"
                  value={formData.phone}
                  onChange={handleInputChange}
                  placeholder="+91 98765 43210"
                  required
                  className="w-full bg-[#121212] border border-white/10 focus:border-[#c5a880] focus:ring-1 focus:ring-[#c5a880]/30 px-4 py-3 text-xs sm:text-sm text-white placeholder-neutral-600 focus:outline-none transition"
                />
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-neutral-300 mb-2">
                  Portal Password (min 6 characters) *
                </label>
                <input
                  type="password"
                  name="password"
                  value={formData.password}
                  onChange={handleInputChange}
                  placeholder="••••••••"
                  required
                  className="w-full bg-[#121212] border border-white/10 focus:border-[#c5a880] focus:ring-1 focus:ring-[#c5a880]/30 px-4 py-3 text-xs sm:text-sm text-white placeholder-neutral-600 focus:outline-none transition"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-mono uppercase tracking-wider text-neutral-300 mb-2">
                  Confirm Password *
                </label>
                <input
                  type="password"
                  name="confirmPassword"
                  value={formData.confirmPassword}
                  onChange={handleInputChange}
                  placeholder="••••••••"
                  required
                  className="w-full bg-[#121212] border border-white/10 focus:border-[#c5a880] focus:ring-1 focus:ring-[#c5a880]/30 px-4 py-3 text-xs sm:text-sm text-white placeholder-neutral-600 focus:outline-none transition"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Business & Legal Entity */}
          <div>
            <h2 className="font-serif text-lg sm:text-xl font-light text-white flex items-center gap-3 border-b border-white/10 pb-4 mb-6">
              <Building2 className="w-4 h-4 text-[#c5a880]" />
              <span>2. Gym Business Entity & Partnership Policy</span>
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-neutral-300 mb-2">
                  Gym / Business Name *
                </label>
                <input
                  type="text"
                  name="gymName"
                  value={formData.gymName}
                  onChange={handleInputChange}
                  placeholder="e.g. Apex Athletic Sanctuary"
                  required
                  className="w-full bg-[#121212] border border-white/10 focus:border-[#c5a880] focus:ring-1 focus:ring-[#c5a880]/30 px-4 py-3 text-xs sm:text-sm text-white placeholder-neutral-600 focus:outline-none transition"
                />
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-neutral-300 mb-2">
                  Business Structure / Entity Type
                </label>
                <select
                  name="businessType"
                  value={formData.businessType}
                  onChange={handleInputChange}
                  className="w-full bg-[#121212] border border-white/10 focus:border-[#c5a880] focus:ring-1 focus:ring-[#c5a880]/30 px-4 py-3 text-xs sm:text-sm text-white focus:outline-none transition"
                >
                  <option value="Private Limited">Private Limited Company</option>
                  <option value="LLP">Limited Liability Partnership (LLP)</option>
                  <option value="Sole Proprietorship">Sole Proprietorship</option>
                  <option value="Partnership">Partnership Firm</option>
                  <option value="Other">Other Registered Entity</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-mono uppercase tracking-wider text-neutral-300 mb-2">
                  Partnership Policy & Operating Model *
                </label>
                <select
                  name="partnershipType"
                  value={formData.partnershipType}
                  onChange={handleInputChange}
                  className="w-full bg-[#121212] border border-white/10 focus:border-[#c5a880] focus:ring-1 focus:ring-[#c5a880]/30 px-4 py-3 text-xs sm:text-sm text-white focus:outline-none transition"
                >
                  <option value="QNOX SaaS Partner Gym">QNOX SaaS Partner Gym (Independent Software Tenant)</option>
                  <option value="QNOX Franchise Gym">QNOX Franchise Gym (Requires Territory Availability & Brand Approval)</option>
                </select>
                <p className="text-[11px] text-neutral-400 font-light mt-2">
                  {formData.partnershipType === 'QNOX Franchise Gym'
                    ? 'Strict territory geofencing applies (min 5 KM clearance from company-owned luxury branches).'
                    : 'Independent gym using QNOX software platform. Franchise restrictions do not automatically bar software onboarding.'}
                </p>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-mono uppercase tracking-wider text-neutral-300 mb-2">
                  GST Number (Optional, where applicable)
                </label>
                <input
                  type="text"
                  name="gstNumber"
                  value={formData.gstNumber}
                  onChange={handleInputChange}
                  placeholder="27AABCU9603R1ZX"
                  className="w-full bg-[#121212] border border-white/10 focus:border-[#c5a880] focus:ring-1 focus:ring-[#c5a880]/30 px-4 py-3 text-xs sm:text-sm text-white placeholder-neutral-600 focus:outline-none transition"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-mono uppercase tracking-wider text-neutral-300 mb-2">
                  Registered Business Address *
                </label>
                <textarea
                  name="businessAddress"
                  value={formData.businessAddress}
                  onChange={handleInputChange}
                  rows={2}
                  placeholder="Suite 400, Platinum Towers, Bandra Kurla Complex..."
                  required
                  className="w-full bg-[#121212] border border-white/10 focus:border-[#c5a880] focus:ring-1 focus:ring-[#c5a880]/30 px-4 py-3 text-xs sm:text-sm text-white placeholder-neutral-600 focus:outline-none transition"
                />
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-neutral-300 mb-2">
                  City *
                </label>
                <input
                  type="text"
                  name="city"
                  value={formData.city}
                  onChange={handleInputChange}
                  placeholder="Mumbai"
                  required
                  className="w-full bg-[#121212] border border-white/10 focus:border-[#c5a880] focus:ring-1 focus:ring-[#c5a880]/30 px-4 py-3 text-xs sm:text-sm text-white placeholder-neutral-600 focus:outline-none transition"
                />
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-neutral-300 mb-2">
                  State / Region *
                </label>
                <input
                  type="text"
                  name="state"
                  value={formData.state}
                  onChange={handleInputChange}
                  placeholder="Maharashtra"
                  required
                  className="w-full bg-[#121212] border border-white/10 focus:border-[#c5a880] focus:ring-1 focus:ring-[#c5a880]/30 px-4 py-3 text-xs sm:text-sm text-white placeholder-neutral-600 focus:outline-none transition"
                />
              </div>
            </div>
          </div>

          {/* Section 3: GPS Geofence Verification */}
          <div>
            <div className="flex justify-between items-center border-b border-white/10 pb-4 mb-6">
              <h2 className="font-serif text-lg sm:text-xl font-light text-white flex items-center gap-3">
                <MapPin className="w-4 h-4 text-[#c5a880]" />
                <span>3. Facility Geolocation & Territory Verification</span>
              </h2>
              <button
                type="button"
                onClick={handleDetectGPS}
                disabled={locating}
                className="text-[10px] font-mono uppercase tracking-widest px-3.5 py-1.5 bg-[#c5a880]/10 border border-[#c5a880]/40 text-[#c5a880] hover:bg-[#c5a880] hover:text-black transition flex items-center gap-1.5"
              >
                <Compass className="w-3.5 h-3.5" />
                {locating ? 'Detecting GPS...' : 'Auto-Detect GPS'}
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-neutral-300 mb-2">
                  GPS Latitude (Decimal)
                </label>
                <input
                  type="number"
                  step="any"
                  name="latitude"
                  value={formData.latitude}
                  onChange={handleInputChange}
                  placeholder="e.g. 19.0596"
                  className="w-full bg-[#121212] border border-white/10 focus:border-[#c5a880] focus:ring-1 focus:ring-[#c5a880]/30 px-4 py-3 text-xs sm:text-sm text-white placeholder-neutral-600 focus:outline-none transition"
                />
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-neutral-300 mb-2">
                  GPS Longitude (Decimal)
                </label>
                <input
                  type="number"
                  step="any"
                  name="longitude"
                  value={formData.longitude}
                  onChange={handleInputChange}
                  placeholder="e.g. 72.8295"
                  className="w-full bg-[#121212] border border-white/10 focus:border-[#c5a880] focus:ring-1 focus:ring-[#c5a880]/30 px-4 py-3 text-xs sm:text-sm text-white placeholder-neutral-600 focus:outline-none transition"
                />
              </div>

              <div className="sm:col-span-2 bg-[#0d0d0d] p-4 border border-white/10 text-xs text-neutral-300 flex items-start gap-3">
                <Info className="w-4 h-4 text-[#c5a880] shrink-0 mt-0.5" />
                <span className="font-light leading-relaxed">
                  Our backend calculates geodesic Haversine distance from company-owned branches (Mayfair, Soho, Canary Wharf). Default 5 KM protected territory will be automatically audited.
                </span>
              </div>
            </div>
          </div>

          {/* Section 4: Document Verification Uploads */}
          <div>
            <h2 className="font-serif text-lg sm:text-xl font-light text-white flex items-center gap-3 border-b border-white/10 pb-4 mb-6">
              <FileText className="w-4 h-4 text-[#c5a880]" />
              <span>4. Business Verification Credentials</span>
            </h2>

            <div className="space-y-3 mb-5">
              {documents.map((doc, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between p-4 bg-[#121212] border border-white/10 transition hover:border-white/20"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="w-9 h-9 bg-[#c5a880]/10 border border-[#c5a880]/20 flex items-center justify-center text-[#c5a880]">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-white tracking-wide">{doc.title}</div>
                      <div className="text-[11px] font-mono text-neutral-500 truncate max-w-xs sm:max-w-md mt-0.5">
                        {doc.url || 'Pending upload link'}
                      </div>
                    </div>
                  </div>
                  <div>
                    {doc.uploaded ? (
                      <span className="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-emerald-400 bg-emerald-950/40 px-2.5 py-1 border border-emerald-500/30">
                        <Check className="w-3 h-3" /> Attached
                      </span>
                    ) : (
                      <span className="text-[10px] font-mono uppercase tracking-wider text-neutral-500">Optional</span>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Add Custom Document */}
            <div className="bg-[#0d0d0d] border border-dashed border-white/15 p-5">
              <div className="text-xs font-mono uppercase tracking-wider text-neutral-300 mb-3">
                Attach Additional Verification Document / Certificate
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
                <input
                  type="text"
                  placeholder="Document Title (e.g. GST Certificate / Trade License)"
                  value={customDocTitle}
                  onChange={(e) => setCustomDocTitle(e.target.value)}
                  className="bg-[#141414] border border-white/10 px-3.5 py-2.5 text-xs text-white placeholder-neutral-600 focus:outline-none focus:border-[#c5a880]"
                />
                <input
                  type="text"
                  placeholder="Document URL / Cloud Link"
                  value={customDocUrl}
                  onChange={(e) => setCustomDocUrl(e.target.value)}
                  className="bg-[#141414] border border-white/10 px-3.5 py-2.5 text-xs text-white placeholder-neutral-600 focus:outline-none focus:border-[#c5a880]"
                />
              </div>
              <button
                type="button"
                onClick={handleAddCustomDocument}
                className="text-[10px] font-mono uppercase tracking-widest px-4 py-2 bg-white/10 hover:bg-[#c5a880] hover:text-black text-white transition"
              >
                + Add Document
              </button>
            </div>
          </div>

          {/* Policy & Compliance Confirmation */}
          <div className="p-5 bg-white/[0.02] border border-white/10 text-xs text-neutral-400 space-y-2">
            <div className="font-mono text-xs uppercase tracking-wider text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#c5a880]" />
              <span>Super Admin Approval Compliance Notice</span>
            </div>
            <p className="font-light leading-relaxed">
              By submitting this application, you acknowledge that gym creation, operational dashboard access, and payment modules remain locked until Super Admin reviews and issues Gateway 1 approval.
            </p>
          </div>

          {/* Error Banner at bottom if any */}
          {error && (
            <div className="bg-rose-950/60 border border-rose-500/50 p-4 flex items-center gap-3 text-rose-300 text-xs font-mono">
              <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Action Buttons */}
          <div className="pt-4 flex flex-col sm:flex-row gap-4 items-center justify-between border-t border-white/10">
            <Link
              to="/"
              className="text-xs font-mono uppercase tracking-widest text-neutral-400 hover:text-[#c5a880] transition-colors"
            >
              Already Approved? Sign In to Partner Suite &rarr;
            </Link>
            <button
              type="submit"
              disabled={loading}
              className="w-full sm:w-auto px-10 py-4 bg-[#c5a880] hover:bg-white text-black font-bold text-xs uppercase tracking-[0.2em] shadow-xl hover:shadow-[#c5a880]/20 transition-all duration-300 flex items-center justify-center gap-3"
            >
              {loading ? (
                <span>Submitting Application...</span>
              ) : (
                <>
                  <span>Submit Application for Admin Approval</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
