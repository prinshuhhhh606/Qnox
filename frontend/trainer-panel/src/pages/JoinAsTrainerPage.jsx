import React, { useState, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  CheckCircle, ArrowRight, ArrowLeft, Dumbbell,
  RefreshCw, AlertCircle, Shield
} from 'lucide-react';
import { submitTrainerApplication } from '../services/api';
import { useNotifications } from '../hooks/useNotifications';

export default function JoinAsTrainerPage() {
  const navigate = useNavigate();
  const { showToast } = useNotifications();
  const formSectionRef = useRef(null);

  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [stepError, setStepError] = useState('');
  const [submittedData, setSubmittedData] = useState(null);

  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
    gender: 'Male',
    dateOfBirth: '',
    profilePhoto: '',

    experienceYears: '',
    specializations: ['Personal Training', 'Weight Training'],
    qualifications: '',
    certifications: '',
    bio: '',

    gymName: '',
    gymAddress: '',
    city: '',
    state: '',
    pincode: '',
    gymContactNumber: '',
    gymType: 'Independent Trainer',

    certificationDocument: '',
    identityProofDocument: '',
    experienceCertificateDocument: '',
    linkedinProfile: '',
    instagramProfile: '',
    confirmedAccuracy: false,
  });

  const specializationOptions = [
    'Weight Training',
    'Personal Training',
    'Yoga',
    'Cardio',
    'CrossFit',
    'Weight Loss',
    'Muscle Building',
    'Nutrition Coaching',
  ];

  const handleToggleSpecialization = (spec) => {
    setStepError('');
    setFormData((prev) => {
      const exists = prev.specializations.includes(spec);
      return {
        ...prev,
        specializations: exists
          ? prev.specializations.filter((s) => s !== spec)
          : [...prev.specializations, spec],
      };
    });
  };

  const handleInputChange = (e) => {
    setStepError('');
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
  };

  const handleFileUpload = (field, e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => {
      setFormData((prev) => ({
        ...prev,
        [field]: reader.result,
      }));
      showToast({ type: 'success', message: `${file.name} attached.` });
    };
    reader.readAsDataURL(file);
  };

  const failValidation = (message) => {
    setStepError(message);
    showToast({ type: 'error', message });
    return false;
  };

  const validateStep = (currentStep) => {
    setStepError('');
    if (currentStep === 1) {
      if (!formData.fullName.trim()) {
        return failValidation('Please provide your full name.');
      }
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(formData.email.trim())) {
        return failValidation('Please provide a valid email address.');
      }
      if (!formData.phone.trim() || formData.phone.trim().length < 8) {
        return failValidation('Please provide a valid mobile number.');
      }
      if (!formData.password || formData.password.length < 6) {
        return failValidation('Password must be at least 6 characters long.');
      }
      if (formData.password !== formData.confirmPassword) {
        return failValidation('Password and confirm password do not match.');
      }
    } else if (currentStep === 2) {
      if (formData.experienceYears === '' || Number(formData.experienceYears) < 0) {
        return failValidation('Please specify your trainer experience in years.');
      }
      if (formData.specializations.length === 0) {
        return failValidation('Please select at least one specialization.');
      }
      if (!formData.qualifications.trim()) {
        return failValidation('Please enter your professional qualifications.');
      }
      if (!formData.bio.trim()) {
        return failValidation('Please provide a short professional bio.');
      }
    } else if (currentStep === 3) {
      if (!formData.city.trim()) {
        return failValidation('Please specify your operational city.');
      }
    } else if (currentStep === 4) {
      if (!formData.confirmedAccuracy) {
        return failValidation('Please confirm the accuracy declaration before submitting.');
      }
    }
    return true;
  };

  const scrollToForm = () => {
    formSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleNextStep = () => {
    if (validateStep(step)) {
      setStep((prev) => Math.min(prev + 1, 4));
      scrollToForm();
    }
  };

  const handlePrevStep = () => {
    setStepError('');
    setStep((prev) => Math.max(prev - 1, 1));
    scrollToForm();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateStep(4)) return;

    try {
      setLoading(true);
      const res = await submitTrainerApplication(formData);
      if (res?.success) {
        try {
          if (res.data?.applicationId) {
            localStorage.setItem('qnox_last_trainer_app_id', res.data.applicationId);
          }
          if (res.data?.email) {
            localStorage.setItem('qnox_last_trainer_email', res.data.email);
          }
        } catch (err) {}
        setSubmittedData(res.data);
        showToast({
          type: 'success',
          message: `Application submitted! ID: ${res.data.applicationId}`,
        });
      }
    } catch (err) {
      failValidation(err.message || 'Submission failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const AppTopHeader = () => (
    <header
      className="sticky top-0 z-30 bg-[#08080a]/95 backdrop-blur-xl border-b border-white/10"
      style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
    >
      <div className="max-w-4xl mx-auto px-4 h-12 sm:h-14 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-neutral-300 hover:text-[#c5a880] py-1.5 pr-2 transition-colors"
        >
          <ArrowLeft className="w-4 h-4 text-[#c5a880]" />
          <span>Trainer Login</span>
        </button>

        <div className="text-center min-w-0">
          <p className="text-[9px] font-mono uppercase tracking-[0.22em] text-[#c5a880] truncate">
            QNOX TRAINER
          </p>
          <p className="text-xs font-serif text-white truncate">Accreditation</p>
        </div>

        <Link
          to="/application-status"
          className="px-2.5 py-1.5 rounded-lg border border-[#c5a880]/40 bg-[#c5a880]/10 text-[#c5a880] text-[10px] font-mono uppercase tracking-wider hover:bg-[#c5a880] hover:text-black transition-colors whitespace-nowrap"
        >
          Track Status
        </Link>
      </div>
    </header>
  );

  if (submittedData) {
    return (
      <div
        className="min-h-screen bg-[#050505] text-[#ededed] flex flex-col overflow-x-hidden"
        style={{ paddingBottom: 'calc(24px + env(safe-area-inset-bottom, 0px))' }}
      >
        <AppTopHeader />
        <div className="flex-1 flex items-center justify-center p-4 sm:p-6">
          <div className="w-full max-w-xl bg-[#0b0b0b] border border-[#c5a880]/30 rounded-2xl p-6 sm:p-10 text-center shadow-2xl">
            <div className="w-16 h-16 rounded-full bg-[#c5a880]/10 border border-[#c5a880] flex items-center justify-center mx-auto mb-5">
              <CheckCircle className="w-8 h-8 text-[#c5a880]" />
            </div>

            <span className="text-[11px] uppercase tracking-[0.22em] text-[#c5a880] font-semibold block">
              APPLICATION SUBMITTED SUCCESSFULLY
            </span>
            <h1 className="text-2xl sm:text-3xl font-serif text-white mt-2 mb-4">
              Welcome to the Candidate Queue
            </h1>

            <div className="bg-[#121212] border border-neutral-800 rounded-xl p-4 my-5">
              <div className="text-[10px] uppercase tracking-wider text-neutral-400 font-mono">
                Official Application ID
              </div>
              <div className="text-xl sm:text-2xl font-mono text-[#c5a880] font-bold tracking-widest mt-1 break-all">
                {submittedData.applicationId}
              </div>
              <div className="text-[11px] text-neutral-500 mt-1.5">
                Save this ID to check approval progress anytime.
              </div>
            </div>

            <p className="text-xs sm:text-sm text-neutral-400 leading-relaxed">
              Our accreditation team will review your experience and documents. Once approved, you can sign in directly inside QNOX Trainer.
            </p>

            <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
              <Link
                to={`/application-status?appId=${encodeURIComponent(submittedData.applicationId)}`}
                className="px-5 py-3 bg-[#c5a880] text-black font-semibold text-xs uppercase tracking-wider rounded-xl hover:bg-[#d8bf9b] transition"
              >
                Track Application Status
              </Link>
              <Link
                to="/"
                className="px-5 py-3 bg-neutral-900 border border-neutral-800 text-neutral-200 font-semibold text-xs uppercase tracking-wider rounded-xl hover:text-white transition"
              >
                Back to Trainer Login
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="min-h-screen bg-[#050505] text-[#e5e5e5] overflow-x-hidden"
      style={{ paddingBottom: 'calc(28px + env(safe-area-inset-bottom, 0px))' }}
    >
      <AppTopHeader />

      {/* Compact Native Mobile Hero */}
      <section className="relative py-8 sm:py-14 border-b border-white/10 overflow-hidden">
        <div className="absolute inset-0 z-0">
          <img
            src="https://linkspaces.co.uk/wp-content/uploads/2024/05/gb-botanica-gym-link-spaces-slough.jpg"
            alt="Join QNOX Trainer Network"
            className="w-full h-full object-cover opacity-40"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#050505] via-[#050505]/75 to-black/60" />
        </div>

        <div className="max-w-4xl mx-auto px-4 sm:px-6 relative z-10 space-y-4">
          <span className="inline-flex items-center gap-1.5 text-[10px] tracking-[0.26em] uppercase text-[#c5a880] font-bold">
            <Shield className="w-3.5 h-3.5" />
            <span>MASTER PRACTITIONERS • RECRUITMENT</span>
          </span>
          <h1 className="font-serif text-3xl sm:text-4xl font-light text-white tracking-tight leading-tight">
            Turn Your Fitness Passion Into a Profession.
          </h1>
          <p className="text-neutral-300 text-xs sm:text-sm font-light leading-relaxed max-w-xl">
            Apply to join QNOX’s accredited coaching network, manage assigned athletes, and build bespoke workout protocols.
          </p>

          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <button
              type="button"
              onClick={scrollToForm}
              className="px-5 py-3 bg-gradient-to-r from-[#c5a880] to-[#9b7e52] text-black font-semibold text-xs uppercase tracking-widest rounded-xl flex items-center justify-center gap-2"
            >
              <span>Apply as Trainer</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => navigate('/')}
                className="px-4 py-3 bg-[#c5a880]/15 border border-[#c5a880]/50 text-[#c5a880] font-semibold text-[11px] uppercase tracking-wider rounded-xl flex items-center justify-center gap-1.5"
              >
                <Dumbbell className="w-3.5 h-3.5" />
                <span>Login</span>
              </button>
              <Link
                to="/application-status"
                className="px-4 py-3 bg-[#121212] border border-white/20 text-neutral-200 font-semibold text-[11px] uppercase tracking-wider rounded-xl flex items-center justify-center text-center"
              >
                Check Status
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Multi-Step Form */}
      <section ref={formSectionRef} id="apply-form" className="py-6 sm:py-10 px-4 max-w-4xl mx-auto scroll-mt-16">
        <div className="bg-[#0b0b0b] border border-[#c5a880]/20 rounded-2xl p-4 sm:p-8 shadow-2xl">
          {/* Progress Indicator */}
          <div className="mb-6 pb-5 border-b border-neutral-800">
            <div className="grid grid-cols-4 gap-1.5 text-center text-xs">
              {[
                { s: 1, label: 'Personal' },
                { s: 2, label: 'Skills' },
                { s: 3, label: 'Gym' },
                { s: 4, label: 'Verify' },
              ].map((item) => (
                <div key={item.s} className="flex flex-col items-center">
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs transition-all ${
                      step === item.s
                        ? 'bg-[#c5a880] text-black shadow-lg shadow-[#c5a880]/40'
                        : step > item.s
                        ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                        : 'bg-neutral-900 text-neutral-500 border border-neutral-800'
                    }`}
                  >
                    {step > item.s ? <CheckCircle className="w-4 h-4" /> : item.s}
                  </div>
                  <span
                    className={`mt-1.5 text-[10px] uppercase tracking-wider font-medium ${
                      step === item.s ? 'text-[#c5a880]' : 'text-neutral-500'
                    }`}
                  >
                    {item.label}
                  </span>
                </div>
              ))}
            </div>
            <div className="w-full bg-neutral-900 h-1.5 rounded-full mt-3.5 overflow-hidden">
              <div
                className="bg-gradient-to-r from-[#c5a880] to-[#9b7e52] h-full transition-all duration-300"
                style={{ width: `${(step / 4) * 100}%` }}
              />
            </div>
          </div>

          {stepError && (
            <div className="mb-5 p-3 rounded-xl bg-rose-950/50 border border-rose-500/40 text-rose-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{stepError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            {step === 1 && (
              <div className="space-y-4">
                <div className="border-b border-neutral-800 pb-2.5">
                  <h3 className="font-serif text-lg sm:text-xl text-white">Step 1: Personal Information</h3>
                  <p className="text-xs text-neutral-400 mt-0.5">Provide your verified contact & login details.</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-neutral-400 mb-1">Full Name *</label>
                    <input
                      type="text"
                      name="fullName"
                      placeholder="e.g. Marcus Vance"
                      value={formData.fullName}
                      onChange={handleInputChange}
                      className="w-full bg-[#121212] border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm sm:text-xs text-white focus:outline-none focus:border-[#c5a880]"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-neutral-400 mb-1">Email Address *</label>
                    <input
                      type="email"
                      name="email"
                      placeholder="trainer@example.com"
                      value={formData.email}
                      onChange={handleInputChange}
                      className="w-full bg-[#121212] border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm sm:text-xs text-white focus:outline-none focus:border-[#c5a880]"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-neutral-400 mb-1">Mobile Number *</label>
                    <input
                      type="tel"
                      name="phone"
                      placeholder="+91 98765 43210"
                      value={formData.phone}
                      onChange={handleInputChange}
                      className="w-full bg-[#121212] border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm sm:text-xs text-white focus:outline-none focus:border-[#c5a880]"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-neutral-400 mb-1">Gender</label>
                    <select
                      name="gender"
                      value={formData.gender}
                      onChange={handleInputChange}
                      className="w-full bg-[#121212] border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm sm:text-xs text-neutral-200 focus:outline-none focus:border-[#c5a880]"
                    >
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Non-Binary">Non-Binary</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-neutral-400 mb-1">Password *</label>
                    <input
                      type="password"
                      name="password"
                      placeholder="Min. 6 characters"
                      value={formData.password}
                      onChange={handleInputChange}
                      className="w-full bg-[#121212] border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm sm:text-xs text-white focus:outline-none focus:border-[#c5a880]"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-neutral-400 mb-1">Confirm Password *</label>
                    <input
                      type="password"
                      name="confirmPassword"
                      placeholder="Re-enter password"
                      value={formData.confirmPassword}
                      onChange={handleInputChange}
                      className="w-full bg-[#121212] border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm sm:text-xs text-white focus:outline-none focus:border-[#c5a880]"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-neutral-400 mb-1">Date of Birth</label>
                    <input
                      type="date"
                      name="dateOfBirth"
                      value={formData.dateOfBirth}
                      onChange={handleInputChange}
                      className="w-full bg-[#121212] border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm sm:text-xs text-neutral-200 focus:outline-none focus:border-[#c5a880]"
                    />
                  </div>

                  <div className="min-w-0">
                    <label className="block text-[11px] uppercase tracking-wider text-neutral-400 mb-1">Profile Photo</label>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleFileUpload('profilePhoto', e)}
                      className="w-full max-w-full overflow-hidden text-xs text-neutral-400 file:mr-2.5 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:bg-[#1a1a1a] file:text-[#c5a880]"
                    />
                  </div>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-4">
                <div className="border-b border-neutral-800 pb-2.5">
                  <h3 className="font-serif text-lg sm:text-xl text-white">Step 2: Professional Profile</h3>
                  <p className="text-xs text-neutral-400 mt-0.5">Specify your coaching background & credentials.</p>
                </div>

                <div className="space-y-3.5">
                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-neutral-400 mb-1">
                      Experience (Years) *
                    </label>
                    <input
                      type="number"
                      name="experienceYears"
                      min="0"
                      max="40"
                      placeholder="e.g. 5"
                      value={formData.experienceYears}
                      onChange={handleInputChange}
                      className="w-full bg-[#121212] border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm sm:text-xs text-white focus:outline-none focus:border-[#c5a880]"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-neutral-400 mb-2">
                      Specializations *
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {specializationOptions.map((spec) => {
                        const selected = formData.specializations.includes(spec);
                        return (
                          <button
                            type="button"
                            key={spec}
                            onClick={() => handleToggleSpecialization(spec)}
                            className={`p-2.5 rounded-xl text-xs font-medium border text-left transition ${
                              selected
                                ? 'bg-[#c5a880]/15 border-[#c5a880] text-[#c5a880]'
                                : 'bg-[#121212] border-neutral-800 text-neutral-400'
                            }`}
                          >
                            {spec}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-neutral-400 mb-1">
                      Professional Qualifications *
                    </label>
                    <input
                      type="text"
                      name="qualifications"
                      placeholder="e.g. BSc Sports Science, NASM-CPT, CSCS"
                      value={formData.qualifications}
                      onChange={handleInputChange}
                      className="w-full bg-[#121212] border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm sm:text-xs text-white focus:outline-none focus:border-[#c5a880]"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-neutral-400 mb-1">
                      Certifications & Accreditations
                    </label>
                    <input
                      type="text"
                      name="certifications"
                      placeholder="e.g. Olympic Weightlifting, Nutrition Coaching"
                      value={formData.certifications}
                      onChange={handleInputChange}
                      className="w-full bg-[#121212] border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm sm:text-xs text-white focus:outline-none focus:border-[#c5a880]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-neutral-400 mb-1">
                      Short Professional Bio *
                    </label>
                    <textarea
                      rows={3}
                      name="bio"
                      placeholder="Describe your training philosophy and client focus..."
                      value={formData.bio}
                      onChange={handleInputChange}
                      className="w-full bg-[#121212] border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm sm:text-xs text-white focus:outline-none focus:border-[#c5a880]"
                      required
                    />
                  </div>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-4">
                <div className="border-b border-neutral-800 pb-2.5">
                  <h3 className="font-serif text-lg sm:text-xl text-white">Step 3: Gym & Location</h3>
                  <p className="text-xs text-neutral-400 mt-0.5">Specify your current gym or training city.</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-neutral-400 mb-1">Gym / Studio Name</label>
                    <input
                      type="text"
                      name="gymName"
                      placeholder="e.g. Independent / QNOX Partner Gym"
                      value={formData.gymName}
                      onChange={handleInputChange}
                      className="w-full bg-[#121212] border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm sm:text-xs text-white focus:outline-none focus:border-[#c5a880]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-neutral-400 mb-1">Gym Type</label>
                    <select
                      name="gymType"
                      value={formData.gymType}
                      onChange={handleInputChange}
                      className="w-full bg-[#121212] border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm sm:text-xs text-neutral-200 focus:outline-none focus:border-[#c5a880]"
                    >
                      <option value="Commercial Gym">Commercial Gym</option>
                      <option value="Personal Studio">Personal Studio</option>
                      <option value="Fitness Center">Fitness Center</option>
                      <option value="Independent Trainer">Independent Trainer</option>
                    </select>
                  </div>

                  <div className="md:col-span-2">
                    <label className="block text-[11px] uppercase tracking-wider text-neutral-400 mb-1">Gym Address</label>
                    <input
                      type="text"
                      name="gymAddress"
                      placeholder="Street address or locality"
                      value={formData.gymAddress}
                      onChange={handleInputChange}
                      className="w-full bg-[#121212] border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm sm:text-xs text-white focus:outline-none focus:border-[#c5a880]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-neutral-400 mb-1">City *</label>
                    <input
                      type="text"
                      name="city"
                      placeholder="e.g. Mumbai / London"
                      value={formData.city}
                      onChange={handleInputChange}
                      className="w-full bg-[#121212] border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm sm:text-xs text-white focus:outline-none focus:border-[#c5a880]"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-neutral-400 mb-1">State / Region</label>
                    <input
                      type="text"
                      name="state"
                      placeholder="e.g. Maharashtra"
                      value={formData.state}
                      onChange={handleInputChange}
                      className="w-full bg-[#121212] border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm sm:text-xs text-white focus:outline-none focus:border-[#c5a880]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-neutral-400 mb-1">Pincode / Postal</label>
                    <input
                      type="text"
                      name="pincode"
                      placeholder="e.g. 400001"
                      value={formData.pincode}
                      onChange={handleInputChange}
                      className="w-full bg-[#121212] border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm sm:text-xs text-white focus:outline-none focus:border-[#c5a880]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-neutral-400 mb-1">Gym Contact Number</label>
                    <input
                      type="tel"
                      name="gymContactNumber"
                      placeholder="+91 22 4000 0000"
                      value={formData.gymContactNumber}
                      onChange={handleInputChange}
                      className="w-full bg-[#121212] border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm sm:text-xs text-white focus:outline-none focus:border-[#c5a880]"
                    />
                  </div>
                </div>
              </div>
            )}

            {step === 4 && (
              <div className="space-y-4">
                <div className="border-b border-neutral-800 pb-2.5">
                  <h3 className="font-serif text-lg sm:text-xl text-white">Step 4: Documents & Verification</h3>
                  <p className="text-xs text-neutral-400 mt-0.5">Upload supporting credentials for admin review.</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div className="min-w-0">
                    <label className="block text-[11px] uppercase tracking-wider text-neutral-400 mb-1">
                      Fitness Certification (PDF/Image)
                    </label>
                    <input
                      type="file"
                      onChange={(e) => handleFileUpload('certificationDocument', e)}
                      className="w-full max-w-full overflow-hidden text-xs text-neutral-400 file:mr-2.5 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:bg-[#1a1a1a] file:text-[#c5a880]"
                    />
                  </div>

                  <div className="min-w-0">
                    <label className="block text-[11px] uppercase tracking-wider text-neutral-400 mb-1">
                      Identity Proof (Passport / ID)
                    </label>
                    <input
                      type="file"
                      onChange={(e) => handleFileUpload('identityProofDocument', e)}
                      className="w-full max-w-full overflow-hidden text-xs text-neutral-400 file:mr-2.5 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:bg-[#1a1a1a] file:text-[#c5a880]"
                    />
                  </div>

                  <div className="min-w-0">
                    <label className="block text-[11px] uppercase tracking-wider text-neutral-400 mb-1">
                      Experience Certificate (Optional)
                    </label>
                    <input
                      type="file"
                      onChange={(e) => handleFileUpload('experienceCertificateDocument', e)}
                      className="w-full max-w-full overflow-hidden text-xs text-neutral-400 file:mr-2.5 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:bg-[#1a1a1a] file:text-[#c5a880]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-neutral-400 mb-1">
                      LinkedIn Profile (Optional)
                    </label>
                    <input
                      type="url"
                      name="linkedinProfile"
                      placeholder="https://linkedin.com/in/..."
                      value={formData.linkedinProfile}
                      onChange={handleInputChange}
                      className="w-full bg-[#121212] border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm sm:text-xs text-white focus:outline-none focus:border-[#c5a880]"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="block text-[11px] uppercase tracking-wider text-neutral-400 mb-1">
                      Instagram Portfolio (Optional)
                    </label>
                    <input
                      type="text"
                      name="instagramProfile"
                      placeholder="@yourhandle"
                      value={formData.instagramProfile}
                      onChange={handleInputChange}
                      className="w-full bg-[#121212] border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm sm:text-xs text-white focus:outline-none focus:border-[#c5a880]"
                    />
                  </div>

                  <div className="md:col-span-2 pt-1">
                    <label className="flex items-start gap-3 p-3.5 rounded-xl bg-[#141414] border border-neutral-800 cursor-pointer">
                      <input
                        type="checkbox"
                        name="confirmedAccuracy"
                        checked={formData.confirmedAccuracy}
                        onChange={handleInputChange}
                        className="mt-0.5 accent-[#c5a880]"
                        required
                      />
                      <span className="text-xs text-neutral-300 leading-relaxed">
                        I confirm that all details and documents provided are authentic and subject to QNOX administrative verification.
                      </span>
                    </label>
                  </div>
                </div>
              </div>
            )}

            <div className="pt-5 border-t border-neutral-800 flex items-center justify-between gap-3">
              {step > 1 ? (
                <button
                  type="button"
                  onClick={handlePrevStep}
                  className="px-4 py-2.5 bg-neutral-900 border border-neutral-800 text-neutral-300 rounded-xl text-xs uppercase tracking-wider font-semibold hover:bg-neutral-800 transition flex items-center gap-1.5"
                >
                  <ArrowLeft className="w-4 h-4" /> Back
                </button>
              ) : (
                <div />
              )}

              {step < 4 ? (
                <button
                  type="button"
                  onClick={handleNextStep}
                  className="px-6 py-2.5 bg-[#c5a880] text-black rounded-xl text-xs uppercase tracking-wider font-semibold hover:bg-[#d8bf9b] transition flex items-center gap-1.5"
                >
                  Continue <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={loading}
                  className="px-6 py-3 bg-gradient-to-r from-[#c5a880] to-[#9b7e52] text-black rounded-xl text-xs uppercase tracking-widest font-bold hover:opacity-95 transition flex items-center gap-2 disabled:opacity-50"
                >
                  {loading ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" /> Submitting...
                    </>
                  ) : (
                    <>
                      Submit Application <CheckCircle className="w-4 h-4" />
                    </>
                  )}
                </button>
              )}
            </div>
          </form>
        </div>
      </section>
    </div>
  );
}
