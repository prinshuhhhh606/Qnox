import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, useOutletContext } from 'react-router-dom';
import {
  MapPin, Clock, Phone, Mail, ShieldCheck, Check, ArrowRight,
  Share2, Sparkles, Building2, Calendar, Award, Dumbbell, Zap, QrCode, X,
  UserCheck, ExternalLink, Compass, Shield
} from 'lucide-react';
import { fetchGymPublicProfile } from '../services/api';
import { useNotifications } from '../hooks/useNotifications';
import { getTenantSubdomain } from '../utils/tenantDomain';

export default function PublicGymPage({ identifierOverride = null }) {
  const { identifier } = useParams();
  const resolvedIdentifier = identifierOverride || identifier || getTenantSubdomain();
  const isPreview = typeof window !== 'undefined' && window.location.search.includes('preview=true');
  const navigate = useNavigate();
  const { showToast } = useNotifications();
  const outletContext = useOutletContext() || {};
  const { onOpenTourModal, onSelectPlanForCheckout } = outletContext;

  const [loading, setLoading] = useState(true);
  const [gym, setGym] = useState(null);
  const [plans, setPlans] = useState([]);
  const [trainers, setTrainers] = useState([]);
  const [sisterBranches, setSisterBranches] = useState([]);
  const [accessStatus, setAccessStatus] = useState(null);
  const [duration, setDuration] = useState('monthly');
  const [showQrModal, setShowQrModal] = useState(false);

  useEffect(() => {
    const loadGym = async () => {
      setLoading(true);
      try {
        const data = await fetchGymPublicProfile(resolvedIdentifier, isPreview);
        if (data && data.gym) {
          setGym(data.gym);
          setPlans(data.plans || []);
          setTrainers(data.trainers || []);
          setSisterBranches(data.sisterBranches || []);
          setAccessStatus(data.accessStatus || null);
        } else {
          setGym(null);
        }
      } catch (err) {
        console.error('Failed to load gym profile:', err);
        setGym(null);
      } finally {
        setLoading(false);
      }
    };
    if (resolvedIdentifier) {
      loadGym();
    } else {
      setLoading(false);
    }
  }, [resolvedIdentifier, isPreview]);

  const durationOptions = [
    { key: 'monthly', label: 'MONTHLY', discount: null },
    { key: 'quarterly', label: 'QUARTERLY (3 MO)', discount: 'SAVE 6%' },
    { key: 'halfYearly', label: 'HALF-YEARLY (6 MO)', discount: 'SAVE 10%' },
    { key: 'yearly', label: 'YEARLY (12 MO)', discount: 'SAVE 15%' },
  ];

  const getTierPrice = (tier) => {
    if (tier.pricing && tier.pricing[duration]) {
      return `₹${tier.pricing[duration].toLocaleString('en-IN')}`;
    }
    return duration === 'monthly' ? '₹1,500' : '₹4,000';
  };

  const getPeriodLabel = () => {
    if (duration === 'monthly') return 'per month';
    if (duration === 'quarterly') return 'per quarter (3 months)';
    if (duration === 'halfYearly') return 'per 6 months';
    if (duration === 'yearly') return 'per year (12 months)';
    return 'per billing cycle';
  };

  const handleShareLink = () => {
    const url = window.location.href;
    navigator.clipboard?.writeText(url);
    showToast({ type: 'success', message: 'Direct Gym Link copied to clipboard!' });
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#050505] flex flex-col items-center justify-center text-white py-32 space-y-4">
        <div className="w-12 h-12 border-2 border-[#c5a880] border-t-transparent rounded-full animate-spin" />
        <span className="font-mono text-xs uppercase tracking-widest text-[#c5a880]">
          Loading Sanctuary Profile...
        </span>
      </div>
    );
  }

  if (!gym) {
    return (
      <div className="min-h-screen bg-[#050505] text-white flex flex-col items-center justify-center px-6 py-32 text-center space-y-6">
        <div className="w-16 h-16 rounded-full bg-red-950/40 border border-red-500/40 flex items-center justify-center text-red-400">
          <Building2 className="w-8 h-8" />
        </div>
        <h1 className="font-serif text-3xl sm:text-4xl">Gym Sanctuary Not Found</h1>
        <p className="text-neutral-400 text-sm max-w-md mx-auto">
          The branch or gym profile you requested could not be located in the active network.
        </p>
        <button
          onClick={() => navigate('/')}
          className="px-6 py-3 bg-[#c5a880] text-black font-mono text-xs font-bold uppercase tracking-wider hover:bg-white transition"
        >
          RETURN TO HOME
        </button>
      </div>
    );
  }

  const gymImage =
    gym.heroImage ||
    gym.imageUrl ||
    'https://images.unsplash.com/photo-1540497077202-7c8a3999166f?q=80&w=1470&auto=format&fit=crop';

  const isApproved = gym.isCompanyOwned || gym.verificationStatus === 'APPROVED' || gym.verificationStatus === 'ACTIVE';
  const isFullyUnlocked = gym.isCompanyOwned || (accessStatus ? accessStatus.isFullyUnlocked : isApproved);

  return (
    <div className="min-h-screen bg-[#050505] text-[#e5e5e5] pt-20 pb-24 selection:bg-[#c5a880] selection:text-black">
      {/* 1. HERO SECTION */}
      <section id="hero" className="relative overflow-hidden border-b border-white/10">
        <div className="absolute inset-0 z-0">
          <img
            src={gymImage}
            alt={gym.name}
            className="w-full h-full object-cover opacity-35 filter brightness-75 scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#050505] via-[#050505]/70 to-black/50" />
        </div>

        <div className="max-w-6xl mx-auto px-6 py-16 sm:py-24 relative z-10 space-y-6">
          {/* Badges Bar */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <span className="px-3 py-1 bg-emerald-950/80 border border-emerald-500/60 text-emerald-400 font-mono text-[10px] font-bold tracking-widest uppercase flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                {gym.status || 'OPEN NOW'}
              </span>

              {gym.isCompanyOwned ? (
                <span className="px-3 py-1 bg-[#c5a880]/20 border border-[#c5a880]/60 text-[#c5a880] font-mono text-[10px] font-bold tracking-widest uppercase flex items-center gap-1.5">
                  <Award className="w-3.5 h-3.5" /> QNOX COMPANY FLAGSHIP
                </span>
              ) : isFullyUnlocked ? (
                <span className="px-3 py-1 bg-cyan-950/80 border border-cyan-500/50 text-cyan-300 font-mono text-[10px] font-bold tracking-widest uppercase flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5" /> VERIFIED SAAS PARTNER GYM
                </span>
              ) : (
                <span className="px-3 py-1 bg-amber-950/80 border border-amber-500/60 text-amber-300 font-mono text-[10px] font-bold tracking-widest uppercase flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" /> AWAITING SUPER ADMIN APPROVAL / SAAS LICENSE
                </span>
              )}

              <button
                onClick={handleShareLink}
                className="ml-auto px-3.5 py-1.5 bg-white/5 hover:bg-white/15 border border-white/10 text-neutral-300 hover:text-white font-mono text-[11px] tracking-wider uppercase transition flex items-center gap-1.5 cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5 text-[#c5a880]" />
                <span>Share Page</span>
              </button>

              <button
                onClick={() => setShowQrModal(true)}
                className="px-3.5 py-1.5 bg-[#c5a880]/10 hover:bg-[#c5a880]/25 border border-[#c5a880]/40 text-[#c5a880] font-mono text-[11px] tracking-wider uppercase transition flex items-center gap-1.5 cursor-pointer"
              >
                <QrCode className="w-3.5 h-3.5" />
                <span>QR Code</span>
              </button>
            </div>

            {!isFullyUnlocked && (
              <div className="p-4 bg-amber-950/40 border border-amber-500/40 rounded-sm font-mono text-xs text-amber-200 flex items-start space-x-3">
                <Clock className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
                <div>
                  <strong className="text-amber-300 block uppercase font-bold tracking-wider mb-0.5">
                    SUPER ADMIN CERTIFICATION & SAAS LICENSE PENDING
                  </strong>
                  <p className="text-[11px] text-neutral-300 leading-relaxed font-light">
                    {accessStatus?.gatingReason || 'This gym sanctuary has been submitted to QNOX and is awaiting Super Admin verification and active SaaS platform license. Public residency passes and automated check-ins will unlock as soon as certification is completed.'}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Title, Logo & Tagline */}
          <div className="space-y-3">
            {gym.logo && (
              <img
                src={gym.logo}
                alt={`${gym.name} Logo`}
                className="h-14 w-auto max-w-[180px] object-contain bg-black/70 p-2 border border-[#c5a880]/40 mb-2"
              />
            )}
            <h1 className="font-serif text-4xl sm:text-5xl md:text-6xl text-white font-light tracking-tight leading-[1.1]">
              {gym.name}
            </h1>
            <p className="text-[#c5a880] text-sm sm:text-base font-mono tracking-wider uppercase">
              {gym.tagline || 'Ultra-Modern Strength Training, Cardio Conditioning & Athletic Performance'}
            </p>
          </div>

          <p className="text-neutral-300 text-sm sm:text-base font-light max-w-2xl leading-relaxed">
            {gym.description ||
              `Welcome to ${gym.name}. Experience elite biomechanical strength equipment, dynamic functional training, and high-impact coaching in a world-class environment.`}
          </p>

          {/* Location & Quick Info Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 pt-4 border-t border-white/10 font-mono text-xs text-neutral-300">
            <div className="flex items-start gap-2.5">
              <MapPin className="w-4 h-4 text-[#c5a880] shrink-0 mt-0.5" />
              <div>
                <span className="text-[10px] uppercase text-neutral-500 block">SANCTUARY LOCATION</span>
                <span>{gym.address || gym.location || 'Indore, MP'}</span>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <Clock className="w-4 h-4 text-[#c5a880] shrink-0 mt-0.5" />
              <div>
                <span className="text-[10px] uppercase text-neutral-500 block">OPERATING HOURS</span>
                <span>
                  Mon – Sat: {gym.openingHours?.weekdays || '05:30 – 22:30'}
                  <br />
                  Sun: {gym.openingHours?.weekends || '07:00 – 20:00'}
                </span>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <Phone className="w-4 h-4 text-[#c5a880] shrink-0 mt-0.5" />
              <div>
                <span className="text-[10px] uppercase text-neutral-500 block">DIRECT ENQUIRIES</span>
                <span>{gym.contactPhone || gym.phone || '+91 (0) 731 409 8812'}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. GYM AMENITIES & HIGHLIGHTS */}
      <section id="facilities" className="max-w-6xl mx-auto px-6 py-14 border-b border-white/10">
        <div className="mb-8">
          <span className="text-[10px] font-mono tracking-widest text-[#c5a880] uppercase block mb-1">
            FACILITIES & EXPERIENCES
          </span>
          <h2 className="font-serif text-2xl sm:text-3xl text-white">
            Equipped for Serious Athletic Mastery
          </h2>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
          {[
            { icon: Dumbbell, title: 'Pin & Plate Loaded Machines', desc: 'Custom biomechanics' },
            { icon: Zap, title: 'Cardio Endurance Deck', desc: 'Treadmills, rowers & assault bikes' },
            { icon: Award, title: 'Certified Personal Trainers', desc: '1-on-1 progressive coaching' },
            { icon: ShieldCheck, title: 'Digital QR Express Entry', desc: 'Seamless biometric check-in' },
            { icon: Sparkles, title: 'Spacious Locker Rooms', desc: 'Private lockers & steam showers' },
            { icon: Building2, title: 'Dedicated Stretching Zone', desc: 'Foam rollers & recovery turf' },
          ].map((item, idx) => (
            <div
              key={idx}
              className="p-5 bg-[#0a0a0a] border border-white/10 hover:border-[#c5a880]/50 transition group"
            >
              <item.icon className="w-5 h-5 text-[#c5a880] mb-3 group-hover:scale-110 transition-transform" />
              <h4 className="text-white text-xs font-mono font-bold uppercase mb-1">{item.title}</h4>
              <p className="text-[11px] text-neutral-400 font-light">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 3. DEDICATED COACHES & TRAINERS (KHUD KE TRAINERS) */}
      <section id="trainers" className="max-w-6xl mx-auto px-6 py-14 border-b border-white/10">
        <div className="mb-8">
          <span className="text-[10px] font-mono tracking-widest text-[#c5a880] uppercase block mb-1">
            ELITE PERFORMANCE COACHING
          </span>
          <h2 className="font-serif text-2xl sm:text-3xl text-white">
            Resident Coaches at {gym.name}
          </h2>
          <p className="text-xs text-neutral-400 font-light max-w-xl mt-1">
            Certified 1-on-1 progressive strength coaching, biomechanics analysis, and tailored sports nutrition directly from this sanctuary's resident master trainers.
          </p>
        </div>

        {trainers.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {trainers.map((t) => (
              <div
                key={t._id || t.name}
                className="p-6 bg-[#090909] border border-white/10 hover:border-[#c5a880]/60 transition-all space-y-4 group"
              >
                <div className="flex items-center space-x-4">
                  <div className="w-16 h-16 rounded-full bg-neutral-800 border-2 border-[#c5a880]/40 overflow-hidden flex-shrink-0 group-hover:scale-105 transition-transform">
                    {t.photo ? (
                      <img src={t.photo} alt={t.name} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center font-serif text-xl text-[#c5a880] bg-[#121212]">
                        {t.name?.charAt(0) || 'C'}
                      </div>
                    )}
                  </div>
                  <div>
                    <span className="text-[9px] font-mono tracking-widest uppercase text-[#c5a880] block font-bold">
                      {t.role || 'RESIDENT COACH'}
                    </span>
                    <h3 className="font-serif text-lg text-white font-medium group-hover:text-[#c5a880] transition-colors">
                      {t.name}
                    </h3>
                    <p className="text-[11px] text-neutral-400 font-mono">
                      {t.title || 'Master Performance Coach'}
                    </p>
                  </div>
                </div>

                {t.bio && (
                  <p className="text-xs text-neutral-300 font-light leading-relaxed line-clamp-3">
                    {t.bio}
                  </p>
                )}

                <div className="pt-3 border-t border-white/10 space-y-1.5 font-mono text-[10px] text-neutral-400">
                  {t.specialties && (
                    <div className="flex items-center justify-between">
                      <span className="text-neutral-500 uppercase">Specialties:</span>
                      <span className="text-neutral-300 text-right truncate max-w-[180px]">
                        {Array.isArray(t.specialties) ? t.specialties.join(', ') : t.specialties}
                      </span>
                    </div>
                  )}
                  {t.certifications && (
                    <div className="flex items-center justify-between">
                      <span className="text-neutral-500 uppercase">Certifications:</span>
                      <span className="text-[#c5a880] text-right truncate max-w-[180px]">
                        {Array.isArray(t.certifications) ? t.certifications.join(', ') : t.certifications}
                      </span>
                    </div>
                  )}
                  {t.experienceYears && (
                    <div className="flex items-center justify-between">
                      <span className="text-neutral-500 uppercase">Experience:</span>
                      <span className="text-neutral-200">{t.experienceYears} Years</span>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onOpenTourModal && onOpenTourModal(gym.name, `Coaching Consultation with ${t.name}`)}
                  className="w-full py-2 bg-white/5 hover:bg-[#c5a880] hover:text-black text-neutral-200 font-mono text-[10px] uppercase tracking-wider font-semibold transition-colors flex items-center justify-center space-x-1 cursor-pointer"
                >
                  <span>Book Consultation with {t.name.split(' ')[0]}</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-8 bg-[#0a0a0a] border border-white/10 text-center space-y-3 font-mono">
            <Award className="w-8 h-8 text-[#c5a880] mx-auto" />
            <h4 className="text-white text-sm uppercase tracking-wider font-bold">
              1-on-1 Certified Personal Coaching On Site
            </h4>
            <p className="text-neutral-400 text-xs max-w-md mx-auto font-light">
              Resident master coaches are available daily for custom strength progression, fat loss protocols, and sports nutrition at {gym.name}.
            </p>
            <button
              type="button"
              onClick={() => onOpenTourModal && onOpenTourModal(gym.name, 'Personal Coaching Enquiry')}
              className="px-4 py-2 bg-[#c5a880] hover:bg-white text-black text-xs font-bold uppercase tracking-wider transition cursor-pointer"
            >
              Enquire for Personal Coaching
            </button>
          </div>
        )}
      </section>

      {/* 4. MEMBERSHIP TIERS FOR THIS GYM (KHUD KI MEMBERSHIP) */}
      <section id="residency-plans" className="max-w-6xl mx-auto px-6 py-16">
        <div className="text-center max-w-2xl mx-auto mb-10 space-y-3">
          <span className="text-[10px] font-mono tracking-widest text-[#c5a880] uppercase block">
            OFFICIAL RESIDENCY PASSES
          </span>
          <h2 className="font-serif text-3xl sm:text-4xl text-white">
            Join {gym.name}
          </h2>
          <p className="text-xs sm:text-sm text-neutral-400 font-light">
            Select your membership term below. All passes grant unrestricted daily access directly to this sanctuary.
          </p>

          {/* Billing Selector */}
          <div className="pt-4 inline-flex p-1 bg-[#111] border border-white/10 rounded-sm flex-wrap justify-center gap-1">
            {durationOptions.map((opt) => (
              <button
                key={opt.key}
                onClick={() => setDuration(opt.key)}
                className={`px-4 py-2 text-xs font-mono uppercase tracking-wider transition ${
                  duration === opt.key
                    ? 'bg-[#c5a880] text-black font-bold shadow-md'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                <span>{opt.label}</span>
                {opt.discount && (
                  <span className="ml-1.5 text-[9px] px-1 py-0.2 bg-black/40 text-black font-bold rounded">
                    {opt.discount}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Pricing Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-4xl mx-auto items-stretch">
          {plans.map((tier) => {
            const isHighlight = tier.isPopular || tier.code === 'PARTNER_STANDARD';
            return (
              <div
                key={tier.code || tier.name}
                className={`relative flex flex-col justify-between p-8 sm:p-10 bg-[#090909] transition-all duration-300 group hover:-translate-y-1.5 ${
                  isHighlight
                    ? 'border-2 border-[#c5a880] shadow-[0_0_35px_rgba(197,168,128,0.2)]'
                    : 'border border-white/10 hover:border-[#c5a880]'
                }`}
              >
                {isHighlight && (
                  <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 bg-[#c5a880] text-black px-4 py-1 text-[9px] font-mono font-bold tracking-[0.25em] uppercase shadow-lg whitespace-nowrap">
                    {tier.tag || 'MOST POPULAR PASS'}
                  </div>
                )}

                <div>
                  <span className="text-[10px] tracking-[0.25em] font-mono uppercase text-[#c5a880] block mb-2">
                    {tier.subtitle || `Dedicated Pass for ${gym.name}`}
                  </span>
                  <h3 className="font-serif text-2xl text-white font-normal mb-3">
                    {tier.name}
                  </h3>
                  <p className="text-xs text-neutral-400 font-light leading-relaxed mb-6">
                    {tier.description || `Full daily facility access and workout privileges at ${gym.name}.`}
                  </p>

                  <div className="pb-6 mb-6 border-b border-white/10">
                    <div className="font-serif text-4xl sm:text-5xl text-white font-light mb-1">
                      {getTierPrice(tier)}
                    </div>
                    <span className="text-[11px] font-mono uppercase text-neutral-500 tracking-wider">
                      {getPeriodLabel()}
                    </span>
                  </div>

                  <div className="space-y-2.5 mb-8">
                    <span className="text-[10px] font-mono tracking-widest uppercase text-[#c5a880] block">
                      PRIVILEGES INCLUDED
                    </span>
                    {tier.benefits?.map((b, idx) => (
                      <div key={idx} className="flex items-start space-x-2 text-xs text-neutral-300 font-light">
                        <Check className="w-3.5 h-3.5 text-[#c5a880] shrink-0 mt-0.5" />
                        <span>{b}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-4 border-t border-white/10 space-y-2">
                  <button
                    disabled={!isFullyUnlocked}
                    onClick={() => {
                      if (!isFullyUnlocked) return;
                      if (onSelectPlanForCheckout) {
                        onSelectPlanForCheckout(
                          {
                            ...tier,
                            targetBranch: gym,
                            isPartnerGym: !gym.isCompanyOwned,
                          },
                          duration
                        );
                      }
                    }}
                    className={`w-full py-4 text-xs font-bold uppercase tracking-[0.2em] transition-all flex items-center justify-center space-x-2 ${
                      !isFullyUnlocked
                        ? 'bg-neutral-800 text-neutral-500 cursor-not-allowed border border-white/10'
                        : isHighlight
                        ? 'bg-[#c5a880] hover:bg-white text-black shadow-lg cursor-pointer'
                        : 'border border-white/20 hover:bg-[#c5a880] hover:text-black text-white cursor-pointer'
                    }`}
                  >
                    <span>{isFullyUnlocked ? `JOIN ${gym.name.toUpperCase()} NOW` : 'CERTIFICATION PENDING'}</span>
                    {isFullyUnlocked && <ArrowRight className="w-3.5 h-3.5" />}
                  </button>

                  <button
                    onClick={() => onOpenTourModal && onOpenTourModal(gym.name, tier.name)}
                    className="w-full py-2 text-[10px] text-neutral-500 hover:text-neutral-300 uppercase tracking-widest font-mono text-center transition cursor-pointer"
                  >
                    Request Walkthrough / Free Tour First
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 5. LOCATION & SISTER BRANCHES SECTION (KHUD KI BRANCH) */}
      <section id="location" className="max-w-6xl mx-auto px-6 py-16 border-t border-white/10">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-10 items-start">
          <div className="space-y-6">
            <div>
              <span className="text-[10px] font-mono tracking-widest text-[#c5a880] uppercase block mb-1">
                SANCTUARY ADDRESS & CONTACT
              </span>
              <h2 className="font-serif text-3xl text-white font-light">
                Find {gym.name}
              </h2>
            </div>

            <div className="space-y-4 font-mono text-xs">
              <div className="p-4 bg-[#0a0a0a] border border-white/10 space-y-2">
                <div className="flex items-start space-x-3 text-neutral-300">
                  <MapPin className="w-4 h-4 text-[#c5a880] shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-white block uppercase text-[11px] mb-0.5">Facility Location</strong>
                    <span>{gym.address || gym.location}</span>
                    {gym.landmark && <span className="block text-neutral-500 mt-0.5">Landmark: {gym.landmark}</span>}
                    {gym.city && <span className="block text-neutral-400">{gym.city}, {gym.state || 'MP'} {gym.postalCode ? `- ${gym.postalCode}` : ''}</span>}
                  </div>
                </div>
              </div>

              <div className="p-4 bg-[#0a0a0a] border border-white/10 space-y-2">
                <div className="flex items-start space-x-3 text-neutral-300">
                  <Clock className="w-4 h-4 text-[#c5a880] shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-white block uppercase text-[11px] mb-0.5">Operating Hours</strong>
                    <span>Weekdays: {gym.openingHours?.weekdays || '05:30 – 22:30'}</span>
                    <span className="block mt-0.5">Weekends: {gym.openingHours?.weekends || '07:00 – 20:00'}</span>
                  </div>
                </div>
              </div>

              <div className="p-4 bg-[#0a0a0a] border border-white/10 space-y-2">
                <div className="flex items-start space-x-3 text-neutral-300">
                  <Phone className="w-4 h-4 text-[#c5a880] shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-white block uppercase text-[11px] mb-0.5">Direct Enquiries</strong>
                    <span>Phone: {gym.contactPhone || gym.phone || '+91 (0) 731 409 8812'}</span>
                    {gym.email && <span className="block text-neutral-400 mt-0.5">Email: {gym.email}</span>}
                  </div>
                </div>
              </div>

              {gym.mapsLink && (
                <a
                  href={gym.mapsLink}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center space-x-2 px-5 py-2.5 bg-neutral-800 hover:bg-[#c5a880] hover:text-black text-white uppercase tracking-wider text-[11px] font-bold transition cursor-pointer"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  <span>OPEN ON GOOGLE MAPS</span>
                </a>
              )}
            </div>
          </div>

          {/* Sister Branches by this Gym Owner (If Any) */}
          <div className="space-y-6">
            <div>
              <span className="text-[10px] font-mono tracking-widest text-[#c5a880] uppercase block mb-1">
                FACILITY NETWORK
              </span>
              <h3 className="font-serif text-2xl text-white font-light">
                {sisterBranches.length > 0 ? 'Other Sanctuaries By This Owner' : 'Exclusive Single Facility Residency'}
              </h3>
            </div>

            {sisterBranches.length > 0 ? (
              <div className="space-y-3">
                <p className="text-xs text-neutral-400 font-light">
                  This gym owner operates multiple verified sanctuaries in our network. Select a branch below to view its dedicated visitor page:
                </p>
                <div className="space-y-2.5">
                  {sisterBranches.map((sb) => (
                    <a
                      key={sb._id}
                      href={`/gym/${sb.slug || sb._id}`}
                      className="p-4 bg-[#0a0a0a] border border-white/10 hover:border-[#c5a880] transition flex items-center justify-between group cursor-pointer"
                    >
                      <div>
                        <h4 className="text-sm font-serif text-white group-hover:text-[#c5a880] transition-colors">
                          {sb.name}
                        </h4>
                        <p className="text-[10px] font-mono text-neutral-400 mt-0.5">
                          {sb.address || sb.city}
                        </p>
                      </div>
                      <span className="px-3 py-1 bg-white/5 group-hover:bg-[#c5a880] group-hover:text-black font-mono text-[10px] font-bold uppercase transition flex items-center space-x-1">
                        <span>Visit</span>
                        <ArrowRight className="w-3 h-3" />
                      </span>
                    </a>
                  ))}
                </div>
              </div>
            ) : (
              <div className="p-6 bg-[#0a0a0a] border border-white/10 space-y-3 font-mono text-xs text-neutral-400">
                <Building2 className="w-6 h-6 text-[#c5a880]" />
                <p className="text-white font-bold uppercase text-[11px]">
                  100% Dedicated to {gym.name}
                </p>
                <p className="font-light leading-relaxed">
                  All memberships purchased here grant unrestricted daily access exclusively to this facility. No cross-club confusion, no generic corporate rules — direct affiliation with your local gym.
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 6. FOOTER NOTE */}
      <footer className="max-w-6xl mx-auto px-6 pt-12 border-t border-white/10 text-center font-mono text-xs text-neutral-500 space-y-2">
        <p>📍 {gym.name} &bull; {gym.address || gym.location}</p>
        <p className="text-[11px] text-[#c5a880]/80">
          POWERED BY QNOX GYM MANAGEMENT SAAS &bull; SECURE ONLINE CHECKOUT
        </p>
      </footer>

      {/* QR CODE MODAL FOR IN-GYM COUNTER SCAN */}
      {showQrModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#111] border border-[#c5a880]/50 p-6 sm:p-8 max-w-sm w-full text-center relative shadow-2xl space-y-4">
            <button
              onClick={() => setShowQrModal(false)}
              className="absolute top-4 right-4 p-1 text-neutral-400 hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <span className="text-[10px] font-mono tracking-widest text-[#c5a880] uppercase block">
              INSTANT VISITOR SCAN
            </span>
            <h3 className="font-serif text-2xl text-white">{gym.name}</h3>
            <p className="text-xs text-neutral-400">
              Scan this QR code from any smartphone to open this gym's direct joining page.
            </p>

            <div className="p-4 bg-white rounded-md inline-block my-2 shadow-inner">
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(
                  window.location.href
                )}`}
                alt={`QR Code for ${gym.name}`}
                className="w-44 h-44 object-contain"
              />
            </div>

            <button
              onClick={handleShareLink}
              className="w-full py-2.5 bg-[#c5a880] hover:bg-white text-black font-mono text-xs font-bold uppercase tracking-wider transition cursor-pointer"
            >
              COPY DIRECT LINK
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
