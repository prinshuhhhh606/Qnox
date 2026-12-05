import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, useOutletContext } from 'react-router-dom';
import {
  MapPin, Clock, Phone, Mail, ShieldCheck, Check, ArrowRight,
  Share2, Sparkles, Building2, Calendar, Award, Dumbbell, Zap, QrCode, X,
  Lock, Send, CheckCircle2, Image as ImageIcon
} from 'lucide-react';
import { fetchGymPublicProfile, submitTourInquiry } from '../services/api';
import { useNotifications } from '../hooks/useNotifications';
import { getTenantSubdomain } from '../utils/tenantDomain';
import { resolveMediaUrl, handleMediaError, DEFAULT_GYM_HERO_FALLBACK } from '../utils/mediaUrl';

export default function PublicGymPage({ identifierOverride = null, page = null }) {
  const { identifier, section } = useParams();
  const resolvedIdentifier = identifierOverride || identifier || getTenantSubdomain();
  const searchParams =
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams();
  const isPreview = searchParams.get('preview') === 'true';
  const previewToken = searchParams.get('pt') || '';

  const navigate = useNavigate();
  const { showToast } = useNotifications();
  const outletContext = useOutletContext() || {};
  const { onOpenTourModal, onSelectPlanForCheckout } = outletContext;
  const activePage = page || section || 'all';
  const isPageVisible = (pageName) => activePage === 'all' || activePage === pageName;

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [activePage]);

  const [loading, setLoading] = useState(true);
  const [gym, setGym] = useState(null);
  const [blockedInfo, setBlockedInfo] = useState(null);
  const [plans, setPlans] = useState([]);
  const [trainers, setTrainers] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [sisterBranches, setSisterBranches] = useState([]);
  const [accessStatus, setAccessStatus] = useState(null);
  const [duration, setDuration] = useState('monthly');
  const [showQrModal, setShowQrModal] = useState(false);

  // Enquiry / Contact form state
  const [enquiryForm, setEnquiryForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    membershipTier: 'UNSURE / TOUR ONLY',
    preferredTime: 'Morning (08:00 - 12:00)',
    notes: '',
  });
  const [submittingEnquiry, setSubmittingEnquiry] = useState(false);
  const [enquirySuccess, setEnquirySuccess] = useState('');

  useEffect(() => {
    const loadGym = async () => {
      setLoading(true);
      setBlockedInfo(null);
      try {
        const data = await fetchGymPublicProfile(resolvedIdentifier, isPreview, previewToken);
        if (data && data.blocked) {
          setGym(null);
          setBlockedInfo(data);
        } else if (data && data.gym) {
          const tenantIdentifier = getTenantSubdomain()?.toLowerCase();
          const currentHost = window.location.hostname.toLowerCase();
          let websiteHost = '';
          try {
            websiteHost = data.gym.websiteUrl ? new URL(data.gym.websiteUrl).hostname.toLowerCase() : '';
          } catch {
            websiteHost = '';
          }
          const ownerWebsiteIdentifiers = [data.gym.subdomain, data.gym.slug]
            .filter(Boolean)
            .map((value) => String(value).toLowerCase());
          const isOwnerBranch =
            data.gym.slug === 'marylebone-mews' ||
            data.gym.isCompanyOwned === false ||
            data.gym.gymType !== 'Company-Owned';
          const isOwnerWebsite =
            Boolean(tenantIdentifier) &&
            (ownerWebsiteIdentifiers.includes(tenantIdentifier) || currentHost === websiteHost);
          if (isOwnerBranch && !isOwnerWebsite && !data.accessStatus?.isPreviewMode) {
            setGym(null);
            setBlockedInfo({
              message: 'This Gym Owner branch is available only through its dedicated website.',
              accessStatus: {
                gymName: data.gym.name,
                publicationStatus: 'OWNER WEBSITE ONLY',
              },
            });
            return;
          }
          setGym(data.gym);
          setPlans(data.plans || []);
          setTrainers(data.trainers || []);
          setSchedules(data.schedules || []);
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
  }, [resolvedIdentifier, isPreview, previewToken]);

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

  const handleEnquirySubmit = async (e) => {
    e.preventDefault();
    if (!gym) return;
    setSubmittingEnquiry(true);
    setEnquirySuccess('');
    try {
      const res = await submitTourInquiry({
        fullName: enquiryForm.fullName,
        email: enquiryForm.email,
        phone: enquiryForm.phone,
        preferredClub: gym.name,
        clubId: gym._id,
        organizationId: gym.organization?._id || gym.organization,
        membershipTier: enquiryForm.membershipTier,
        preferredTime: enquiryForm.preferredTime,
        notes: enquiryForm.notes,
      });
      setEnquirySuccess(res?.message || `Your enquiry for ${gym.name} has been received!`);
      setEnquiryForm({
        fullName: '',
        email: '',
        phone: '',
        membershipTier: 'UNSURE / TOUR ONLY',
        preferredTime: 'Morning (08:00 - 12:00)',
        notes: '',
      });
      showToast({ type: 'success', message: 'Enquiry sent to the gym concierge team!' });
    } catch (err) {
      showToast({ type: 'error', message: err.message || 'Failed to submit enquiry' });
    } finally {
      setSubmittingEnquiry(false);
    }
  };

  const scrollToSection = (id) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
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

  if (blockedInfo) {
    const blockedTitle = blockedInfo.accessStatus?.gymName
      ? `${blockedInfo.accessStatus.gymName} Is Currently Unavailable`
      : 'Website Currently Unavailable';
    return (
      <div className="min-h-screen bg-[#050505] text-white flex flex-col items-center justify-center px-6 py-32 text-center space-y-6">
        <div className="w-16 h-16 rounded-full bg-amber-950/50 border border-amber-500/40 flex items-center justify-center text-amber-400">
          <Lock className="w-8 h-8" />
        </div>
        <span className="px-3 py-1 bg-amber-950/50 border border-amber-500/30 text-amber-300 font-mono text-[10px] uppercase tracking-widest">
          {blockedInfo.accessStatus?.isSuspended
            ? 'SUSPENDED'
            : blockedInfo.accessStatus?.publicationStatus || 'PRIVATE / UNPUBLISHED'}
        </span>
        <h1 className="font-serif text-3xl sm:text-4xl">{blockedTitle}</h1>
        <p className="text-neutral-400 text-sm max-w-md mx-auto leading-relaxed">
          {blockedInfo.message || 'This gym website is currently unpublished, awaiting verification, or temporarily unavailable.'}
        </p>
        <button
          onClick={() => navigate('/')}
          className="px-6 py-3 bg-[#c5a880] text-black font-mono text-xs font-bold uppercase tracking-wider hover:bg-white transition"
        >
          RETURN TO QNOX HOME
        </button>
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

  const accentColor = gym.websiteTheme?.accentColor || '#c5a880';
  const pageBgColor = gym.websiteTheme?.backgroundColor || '#050505';
  const showFacilities = gym.websiteTheme?.showFacilities !== false;
  const showGallery = gym.websiteTheme?.showGallery !== false;
  const showTrainers = gym.websiteTheme?.showTrainers !== false;
  const showTimetable = gym.websiteTheme?.showTimetable !== false;
  const showPlans = gym.websiteTheme?.showPlans !== false;

  const gymImage = resolveMediaUrl(
    gym.heroImage || gym.media?.heroImage || gym.imageUrl,
    DEFAULT_GYM_HERO_FALLBACK
  );

  const gymLogo = resolveMediaUrl(gym.logo);

  const galleryImages = Array.from(
    new Set(
      [
        ...(Array.isArray(gym.gallery) ? gym.gallery : []),
        ...(Array.isArray(gym.media?.interiorGallery) ? gym.media.interiorGallery : []),
        ...(Array.isArray(gym.media?.equipmentImages) ? gym.media.equipmentImages : []),
        ...(Array.isArray(gym.media?.exteriorImages) ? gym.media.exteriorImages : []),
      ]
        .filter(Boolean)
        .map((url) => resolveMediaUrl(url))
        .filter(Boolean)
    )
  );

  const dynamicFacilities = [
    ...(gym.facilitiesBreakdown?.weightTraining !== false
      ? [{ icon: Dumbbell, title: 'Strength & Weight Floor', desc: 'Biomechanical pin & plate-loaded equipment' }]
      : []),
    ...(gym.facilitiesBreakdown?.cardioEquipment !== false
      ? [{ icon: Zap, title: 'Cardio Endurance Suite', desc: 'Performance treadmills, rowers & assault bikes' }]
      : []),
    ...(gym.facilitiesBreakdown?.personalTraining !== false
      ? [{ icon: Award, title: 'Personal Coaching', desc: '1-on-1 progressive coaching & programming' }]
      : []),
    ...(gym.facilitiesBreakdown?.swimmingPool
      ? [{ icon: Sparkles, title: 'Olympic / Lap Pool', desc: 'Temperature-controlled athletic aquatic lane' }]
      : []),
    ...(gym.facilitiesBreakdown?.steamAndSauna
      ? [{ icon: Sparkles, title: 'Steam & Sauna', desc: 'Thermal recovery & detoxification rooms' }]
      : []),
    ...(gym.facilitiesBreakdown?.lockerRoom !== false
      ? [{ icon: ShieldCheck, title: 'Private Locker Suites', desc: 'Digital locks & secure personal storage' }]
      : []),
    ...(gym.facilitiesBreakdown?.showerFacilities !== false
      ? [{ icon: Building2, title: 'Rain Shower Suites', desc: 'Luxury changing & grooming suites' }]
      : []),
    ...(gym.facilitiesBreakdown?.parking !== false
      ? [{ icon: Building2, title: 'Valet & Member Parking', desc: 'Dedicated convenient arrival bay' }]
      : []),
    ...(Array.isArray(gym.amenities)
      ? gym.amenities.slice(0, 4).map((am) => ({ icon: CheckCircle2, title: am, desc: 'Included member amenity' }))
      : []),
  ];

  const isApproved = gym.isCompanyOwned || gym.verificationStatus === 'APPROVED' || gym.verificationStatus === 'ACTIVE';
  const isFullyUnlocked = gym.isCompanyOwned || Boolean(accessStatus?.isFullyUnlocked);

  return (
    <div
      className="min-h-screen text-[#e5e5e5] pt-20 pb-24 selection:text-black"
      style={{ backgroundColor: pageBgColor }}
    >
      {/* DRAFT PREVIEW BANNER */}
      {accessStatus?.isPreviewMode && (
        <div className="bg-amber-950/90 border-y border-amber-500/50 px-6 py-2.5 text-center font-mono text-xs text-amber-200">
          <strong>DRAFT PREVIEW MODE:</strong> Viewing unpublished/draft website configuration for <strong>{gym.name}</strong>. Public visitors cannot see drafts until you click Publish Website.
        </div>
      )}

      {activePage === 'all' && (
        <nav className="sticky top-16 z-30 bg-black/90 backdrop-blur-md border-b border-white/10">
          <div className="max-w-6xl mx-auto px-6 py-3 flex items-center justify-between gap-4 overflow-x-auto font-mono text-[11px] uppercase tracking-wider">
            <div className="flex items-center space-x-5 shrink-0">
              {showGallery && galleryImages.length > 0 && (
                <button onClick={() => scrollToSection('gallery')} className="hover:text-white text-neutral-300 transition cursor-pointer">Gallery</button>
              )}
            </div>
          </div>
        </nav>
      )}

      {/* 1. HOME / HERO SECTION */}
      {isPageVisible('sanctuary') && (
        <>
      <section id="home" className="relative overflow-x-clip border-b border-white/10">
        <div className="absolute inset-0 z-0 overflow-hidden">
          <img
            src={gymImage}
            alt={gym.displayName || gym.name}
            onError={(e) => handleMediaError(e, DEFAULT_GYM_HERO_FALLBACK)}
            className="w-full h-full object-cover opacity-35 filter brightness-75 scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#050505] via-[#050505]/70 to-black/50" />
        </div>

        <div className="max-w-6xl mx-auto px-6 py-16 sm:py-24 relative z-10 space-y-6">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <span className="px-3 py-1 bg-emerald-950/80 border border-emerald-500/60 text-emerald-400 font-mono text-[10px] font-bold tracking-widest uppercase flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                {gym.liveStatus || gym.status || 'OPEN NOW'}
              </span>

              {gym.isCompanyOwned ? (
                <span
                  className="px-3 py-1 font-mono text-[10px] font-bold tracking-widest uppercase flex items-center gap-1.5 border"
                  style={{ backgroundColor: `${accentColor}22`, borderColor: `${accentColor}99`, color: accentColor }}
                >
                  <Award className="w-3.5 h-3.5" /> QNOX COMPANY FLAGSHIP
                </span>
              ) : isApproved ? (
                <span className="px-3 py-1 bg-cyan-950/80 border border-cyan-500/50 text-cyan-300 font-mono text-[10px] font-bold tracking-widest uppercase flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5" /> VERIFIED PARTNER SANCTUARY
                </span>
              ) : (
                <span className="px-3 py-1 bg-amber-950/80 border border-amber-500/60 text-amber-300 font-mono text-[10px] font-bold tracking-widest uppercase flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" /> VERIFICATION IN PROGRESS (PREVIEW)
                </span>
              )}

              <button
                onClick={handleShareLink}
                className="ml-auto px-3.5 py-1.5 bg-white/5 hover:bg-white/15 border border-white/10 text-neutral-300 hover:text-white font-mono text-[11px] tracking-wider uppercase transition flex items-center gap-1.5 cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" style={{ color: accentColor }} />
                <span>Share Page</span>
              </button>

              <button
                onClick={() => setShowQrModal(true)}
                className="px-3.5 py-1.5 border font-mono text-[11px] tracking-wider uppercase transition flex items-center gap-1.5 cursor-pointer"
                style={{ backgroundColor: `${accentColor}1a`, borderColor: `${accentColor}66`, color: accentColor }}
              >
                <QrCode className="w-3.5 h-3.5" />
                <span>QR Code</span>
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {gymLogo && (
              <img
                src={gymLogo}
                alt={`${gym.displayName || gym.name} Logo`}
                onError={(e) => handleMediaError(e)}
                className="h-14 w-auto max-w-[180px] object-contain bg-black/70 p-2 border mb-2"
                style={{ borderColor: `${accentColor}66` }}
              />
            )}
            <h1 className="font-serif text-4xl sm:text-5xl md:text-6xl text-white font-light tracking-tight leading-[1.1]">
              {gym.displayName || gym.name}
            </h1>
            <p className="text-sm sm:text-base font-mono tracking-wider uppercase" style={{ color: accentColor }}>
              {gym.tagline || 'Ultra-Modern Strength Training, Cardio Conditioning & Athletic Performance'}
            </p>
          </div>

          <p className="text-neutral-300 text-sm sm:text-base font-light max-w-2xl leading-relaxed">
            {gym.description ||
              `Welcome to ${gym.displayName || gym.name}. Experience elite biomechanical strength equipment, dynamic functional training, and high-impact coaching.`}
          </p>

          <div className="flex flex-wrap gap-3 pt-2">
            <button
              onClick={() => scrollToSection('residency-plans')}
              className="px-6 py-3 text-black font-mono text-xs font-bold uppercase tracking-widest transition hover:opacity-90 cursor-pointer flex items-center gap-2"
              style={{ backgroundColor: accentColor }}
            >
              <span>Join Membership</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              onClick={() => scrollToSection('contact')}
              className="px-6 py-3 border border-white/20 hover:border-white text-white font-mono text-xs uppercase tracking-widest transition cursor-pointer"
            >
              Book Free Tour / Enquire
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 pt-6 border-t border-white/10 font-mono text-xs text-neutral-300">
            <div className="flex items-start gap-2.5">
              <MapPin className="w-4 h-4 shrink-0 mt-0.5" style={{ color: accentColor }} />
              <div>
                <span className="text-[10px] uppercase text-neutral-500 block">LOCATION</span>
                <span>{gym.address || gym.location}</span>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <Clock className="w-4 h-4 shrink-0 mt-0.5" style={{ color: accentColor }} />
              <div>
                <span className="text-[10px] uppercase text-neutral-500 block">OPERATING HOURS</span>
                <span>
                  Weekdays: {gym.openingHours?.weekdays || '06:00 – 22:30'}
                  <br />
                  Weekends: {gym.openingHours?.weekends || '07:30 – 20:00'}
                </span>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <Phone className="w-4 h-4 shrink-0 mt-0.5" style={{ color: accentColor }} />
              <div>
                <span className="text-[10px] uppercase text-neutral-500 block">DIRECT CONTACT</span>
                <span>{gym.contactPhone || gym.phone}</span>
                {gym.email && <span className="block text-neutral-400 text-[11px]">{gym.email}</span>}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. ABOUT US SECTION */}
      <section id="about" className="max-w-6xl mx-auto px-6 py-14 border-b border-white/10">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-center">
          <div className="md:col-span-2 space-y-4">
            <span className="text-[10px] font-mono tracking-widest uppercase block" style={{ color: accentColor }}>
              ABOUT OUR SANCTUARY
            </span>
            <h2 className="font-serif text-2xl sm:text-3xl text-white">
              Inside {gym.displayName || gym.name}
            </h2>
            <p className="text-sm text-neutral-300 font-light leading-relaxed">
              {gym.description ||
                `${gym.displayName || gym.name} combines precision training zones, dedicated coaches, and tailored residency plans in ${gym.city || 'your city'}.`}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 font-mono text-xs">
            <div className="p-4 bg-[#0a0a0a] border border-white/10">
              <span className="text-2xl font-serif block" style={{ color: accentColor }}>{plans.length}</span>
              <span className="text-[10px] text-neutral-400 uppercase">Active Plans</span>
            </div>
            <div className="p-4 bg-[#0a0a0a] border border-white/10">
              <span className="text-2xl font-serif block" style={{ color: accentColor }}>{trainers.length || 'Pro'}</span>
              <span className="text-[10px] text-neutral-400 uppercase">Coaches</span>
            </div>
            <div className="p-4 bg-[#0a0a0a] border border-white/10 col-span-2">
              <span className="text-white font-bold block uppercase text-[11px]">{gym.city || 'Local City'}{gym.state ? `, ${gym.state}` : ''}</span>
              <span className="text-[10px] text-neutral-400">Open {(gym.operatingDays || ['Mon - Sun']).length} Days / Week</span>
            </div>
          </div>
        </div>
      </section>
        </>
      )}

      {/* 3. FACILITIES SECTION */}
      {showFacilities && isPageVisible('facilities') && (
        <section id="facilities" className="max-w-6xl mx-auto px-6 py-14 border-b border-white/10">
          <div className="mb-8">
            <span className="text-[10px] font-mono tracking-widest uppercase block mb-1" style={{ color: accentColor }}>
              FACILITIES & EXPERIENCES
            </span>
            <h2 className="font-serif text-2xl sm:text-3xl text-white">
              Equipped for Serious Athletic Mastery
            </h2>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
            {dynamicFacilities.map((item, idx) => (
              <div
                key={idx}
                className="p-5 bg-[#0a0a0a] border border-white/10 hover:border-white/30 transition group"
              >
                <item.icon className="w-5 h-5 mb-3 group-hover:scale-110 transition-transform" style={{ color: accentColor }} />
                <h4 className="text-white text-xs font-mono font-bold uppercase mb-1">{item.title}</h4>
                <p className="text-[11px] text-neutral-400 font-light">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 4. GALLERY SECTION */}
      {showGallery && galleryImages.length > 0 && isPageVisible('gallery') && (
        <section id="gallery" className="max-w-6xl mx-auto px-6 py-14 border-b border-white/10">
          <div className="mb-8 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-mono tracking-widest uppercase block mb-1" style={{ color: accentColor }}>
                FACILITY GALLERY
              </span>
              <h2 className="font-serif text-2xl sm:text-3xl text-white">Architectural Spaces &amp; Training Floor</h2>
            </div>
            <ImageIcon className="w-5 h-5 text-neutral-500" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            {galleryImages.map((imgUrl, idx) => (
              <div key={idx} className="h-56 bg-[#0a0a0a] border border-white/10 overflow-hidden group">
                <img
                  src={imgUrl}
                  alt={`${gym.name} Gallery ${idx + 1}`}
                  onError={(e) => handleMediaError(e, DEFAULT_GYM_HERO_FALLBACK)}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 5. COACHES & TRAINERS SECTION */}
      {showTrainers && isPageVisible('trainers') && (
        <section id="trainers" className="max-w-6xl mx-auto px-6 py-14 border-b border-white/10">
          <div className="mb-8">
            <span className="text-[10px] font-mono tracking-widest uppercase block mb-1" style={{ color: accentColor }}>
              ELITE PERFORMANCE COACHING
            </span>
            <h2 className="font-serif text-2xl sm:text-3xl text-white">
              Resident Coaches at {gym.displayName || gym.name}
            </h2>
          </div>

          {trainers.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {trainers.map((t) => (
                <div
                  key={t._id || t.name}
                  className="p-6 bg-[#090909] border border-white/10 hover:border-white/30 transition-all space-y-4 group"
                >
                  <div className="flex items-center space-x-4">
                    <div
                      className="w-16 h-16 rounded-full bg-neutral-800 border-2 overflow-hidden flex-shrink-0"
                      style={{ borderColor: `${accentColor}66` }}
                    >
                      {t.photo ? (
                        <img
                          src={resolveMediaUrl(t.photo)}
                          alt={t.name}
                          onError={(e) => handleMediaError(e)}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center font-serif text-xl bg-[#121212]" style={{ color: accentColor }}>
                          {t.name?.charAt(0) || 'C'}
                        </div>
                      )}
                    </div>
                    <div>
                      <span className="text-[9px] font-mono tracking-widest uppercase block font-bold" style={{ color: accentColor }}>
                        {t.role || 'RESIDENT COACH'}
                      </span>
                      <h3 className="font-serif text-lg text-white font-medium">{t.name}</h3>
                      <p className="text-[11px] text-neutral-400 font-mono">{t.title || 'Master Performance Coach'}</p>
                    </div>
                  </div>
                  {t.bio && <p className="text-xs text-neutral-300 font-light leading-relaxed line-clamp-3">{t.bio}</p>}
                  <button
                    type="button"
                    onClick={() => scrollToSection('contact')}
                    className="w-full py-2 bg-white/5 hover:bg-white/15 text-neutral-200 font-mono text-[10px] uppercase tracking-wider font-semibold transition-colors flex items-center justify-center space-x-1 cursor-pointer"
                  >
                    <span>Book Consultation with {t.name.split(' ')[0]}</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-8 bg-[#0a0a0a] border border-white/10 text-center space-y-3 font-mono">
              <Award className="w-8 h-8 mx-auto" style={{ color: accentColor }} />
              <h4 className="text-white text-sm uppercase tracking-wider font-bold">
                1-on-1 Certified Personal Coaching On Site
              </h4>
              <p className="text-neutral-400 text-xs max-w-md mx-auto font-light">
                Resident master coaches are available daily for custom strength progression and nutrition guidance at {gym.name}.
              </p>
            </div>
          )}
        </section>
      )}

      {/* 6. TIMETABLE / SCHEDULE SECTION */}
      {showTimetable && isPageVisible('timetable') && (
        <section id="timetable" className="max-w-6xl mx-auto px-6 py-14 border-b border-white/10">
          <div className="mb-8 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-mono tracking-widest uppercase block mb-1" style={{ color: accentColor }}>
                WEEKLY SESSIONS & ACCESS HOURS
              </span>
              <h2 className="font-serif text-2xl sm:text-3xl text-white">Training Timetable</h2>
            </div>
            <Calendar className="w-5 h-5 text-neutral-500" />
          </div>

          {schedules.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 font-mono text-xs">
              {schedules.map((sc) => (
                <div key={sc._id} className="p-4 bg-[#0a0a0a] border border-white/10 space-y-1.5">
                  <div className="flex justify-between items-center">
                    <span className="text-[10px] uppercase font-bold" style={{ color: accentColor }}>{sc.day}</span>
                    <span className="text-[10px] text-neutral-400">{sc.startTime} ({sc.durationMinutes || 50}m)</span>
                  </div>
                  <h4 className="font-serif text-base text-white">{sc.title}</h4>
                  <p className="text-[11px] text-neutral-400">{sc.category} &bull; {sc.trainer?.name || 'Resident Coach'}</p>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 font-mono text-xs">
              <div className="p-5 bg-[#0a0a0a] border border-white/10">
                <span className="text-[10px] uppercase font-bold block mb-1" style={{ color: accentColor }}>MONDAY – FRIDAY</span>
                <p className="text-lg font-serif text-white">{gym.openingHours?.weekdays || '06:00 - 22:30'}</p>
                <p className="text-[11px] text-neutral-400 mt-1">Open Training Floor, Guided Mobility &amp; Strength Coaching</p>
              </div>
              <div className="p-5 bg-[#0a0a0a] border border-white/10">
                <span className="text-[10px] uppercase font-bold block mb-1" style={{ color: accentColor }}>SATURDAY – SUNDAY</span>
                <p className="text-lg font-serif text-white">{gym.openingHours?.weekends || '07:30 - 20:00'}</p>
                <p className="text-[11px] text-neutral-400 mt-1">Weekend Recovery, Conditioning &amp; Open Gym Floor</p>
              </div>
            </div>
          )}
        </section>
      )}

      {/* 7. MEMBERSHIP TIERS SECTION */}
      {showPlans && isPageVisible('membership') && (
        <section id="residency-plans" className="max-w-6xl mx-auto px-6 py-16">
          <div className="text-center max-w-2xl mx-auto mb-10 space-y-3">
            <span className="text-[10px] font-mono tracking-widest uppercase block" style={{ color: accentColor }}>
              OFFICIAL MEMBERSHIP PLANS
            </span>
            <h2 className="font-serif text-3xl sm:text-4xl text-white">
              Join {gym.displayName || gym.name}
            </h2>
            <p className="text-xs sm:text-sm text-neutral-400 font-light">
              Select your membership term below. Active plans grant direct access and privileges at this facility.
            </p>

            <div className="pt-4 inline-flex p-1 bg-[#111] border border-white/10 rounded-sm flex-wrap justify-center gap-1">
              {durationOptions.map((opt) => (
                <button
                  key={opt.key}
                  onClick={() => setDuration(opt.key)}
                  style={duration === opt.key ? { backgroundColor: accentColor, color: '#000' } : undefined}
                  className={`px-4 py-2 text-xs font-mono uppercase tracking-wider transition ${
                    duration === opt.key ? 'font-bold shadow-md' : 'text-neutral-400 hover:text-white'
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

          {plans.length === 0 ? (
            <div className="p-10 bg-[#090909] border border-white/10 text-center font-mono text-xs text-neutral-400 max-w-2xl mx-auto">
              Custom membership tiers are currently being updated by {gym.name}. Submit an enquiry below for immediate assistance.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 max-w-5xl mx-auto items-stretch">
              {plans.map((tier) => {
                const isHighlight = tier.isPopular;
                return (
                  <div
                    key={tier._id || tier.code || tier.name}
                    style={isHighlight ? { borderColor: accentColor } : undefined}
                    className={`relative flex flex-col justify-between p-8 bg-[#090909] transition-all duration-300 ${
                      isHighlight ? 'border-2 shadow-2xl' : 'border border-white/10'
                    }`}
                  >
                    {isHighlight && (
                      <div
                        className="absolute -top-3.5 left-1/2 -translate-x-1/2 text-black px-4 py-1 text-[9px] font-mono font-bold tracking-[0.25em] uppercase whitespace-nowrap"
                        style={{ backgroundColor: accentColor }}
                      >
                        {tier.tag || 'MOST POPULAR'}
                      </div>
                    )}

                    <div>
                      {tier.image && (
                        <div className="mb-5 h-40 w-full overflow-hidden border border-white/10 bg-black">
                          <img
                            src={resolveMediaUrl(tier.image)}
                            alt={tier.name}
                            onError={(e) => handleMediaError(e)}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      )}
                      <span className="text-[10px] tracking-[0.25em] font-mono uppercase block mb-2" style={{ color: accentColor }}>
                        {tier.subtitle || `Pass for ${gym.name}`}
                      </span>
                      <h3 className="font-serif text-2xl text-white font-normal mb-3">{tier.name}</h3>
                      <p className="text-xs text-neutral-400 font-light leading-relaxed mb-6">{tier.description}</p>

                      <div className="pb-6 mb-6 border-b border-white/10">
                        <div className="font-serif text-4xl text-white font-light mb-1">{getTierPrice(tier)}</div>
                        <span className="text-[11px] font-mono uppercase text-neutral-500 tracking-wider">{getPeriodLabel()}</span>
                      </div>

                      <div className="space-y-2.5 mb-8">
                        <span className="text-[10px] font-mono tracking-widest uppercase block" style={{ color: accentColor }}>
                          PRIVILEGES INCLUDED
                        </span>
                        {tier.benefits?.map((b, idx) => (
                          <div key={idx} className="flex items-start space-x-2 text-xs text-neutral-300 font-light">
                            <Check className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: accentColor }} />
                            <span>{b}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="pt-4 border-t border-white/10 space-y-2">
                      <button
                        disabled={!isFullyUnlocked}
                        style={isFullyUnlocked && isHighlight ? { backgroundColor: accentColor, color: '#000' } : undefined}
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
                          } else {
                            scrollToSection('contact');
                          }
                        }}
                        className={`w-full py-3.5 text-xs font-bold uppercase tracking-[0.2em] transition-all flex items-center justify-center space-x-2 ${
                          !isFullyUnlocked
                            ? 'bg-neutral-800 text-neutral-500 cursor-not-allowed border border-white/10'
                            : isHighlight
                            ? 'shadow-lg cursor-pointer hover:opacity-90'
                            : 'border border-white/20 hover:bg-white hover:text-black text-white cursor-pointer'
                        }`}
                      >
                        <span>{isFullyUnlocked ? `JOIN NOW` : 'PREVIEW ONLY'}</span>
                        {isFullyUnlocked && <ArrowRight className="w-3.5 h-3.5" />}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setEnquiryForm((prev) => ({ ...prev, membershipTier: tier.name }));
                          if (onOpenTourModal) onOpenTourModal(gym.name, tier.name);
                          else scrollToSection('contact');
                        }}
                        className="w-full py-2 text-[10px] text-neutral-500 hover:text-neutral-300 uppercase tracking-widest font-mono text-center transition cursor-pointer"
                      >
                        Enquire About This Plan
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* 8. CONTACT US & ENQUIRY SECTION */}
      {isPageVisible('location') && (
        <section id="contact" className="max-w-6xl mx-auto px-6 py-16 border-t border-white/10">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 items-start">
          <div className="space-y-6">
            <div>
              <span className="text-[10px] font-mono tracking-widest uppercase block mb-1" style={{ color: accentColor }}>
                CONTACT US &amp; LOCATION
              </span>
              <h2 className="font-serif text-3xl text-white font-light">Find {gym.displayName || gym.name}</h2>
            </div>

            <div className="space-y-4 font-mono text-xs">
              <div className="p-4 bg-[#0a0a0a] border border-white/10 flex items-start space-x-3 text-neutral-300">
                <MapPin className="w-4 h-4 shrink-0 mt-0.5" style={{ color: accentColor }} />
                <div>
                  <strong className="text-white block uppercase text-[11px] mb-0.5">Facility Address</strong>
                  <span>{gym.address || gym.location}</span>
                  {gym.city && <span className="block text-neutral-400">{gym.city}{gym.state ? `, ${gym.state}` : ''}</span>}
                </div>
              </div>

              <div className="p-4 bg-[#0a0a0a] border border-white/10 flex items-start space-x-3 text-neutral-300">
                <Clock className="w-4 h-4 shrink-0 mt-0.5" style={{ color: accentColor }} />
                <div>
                  <strong className="text-white block uppercase text-[11px] mb-0.5">Operating Hours</strong>
                  <span>Weekdays: {gym.openingHours?.weekdays || '06:00 – 22:30'}</span>
                  <span className="block mt-0.5">Weekends: {gym.openingHours?.weekends || '07:30 – 20:00'}</span>
                </div>
              </div>

              <div className="p-4 bg-[#0a0a0a] border border-white/10 flex items-start space-x-3 text-neutral-300">
                <Phone className="w-4 h-4 shrink-0 mt-0.5" style={{ color: accentColor }} />
                <div>
                  <strong className="text-white block uppercase text-[11px] mb-0.5">Direct Enquiries</strong>
                  <span>Phone: {gym.contactPhone || gym.phone}</span>
                  {gym.email && <span className="block text-neutral-400 mt-0.5">Email: {gym.email}</span>}
                </div>
              </div>

              {gym.mapsLink && (
                <a
                  href={gym.mapsLink}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center space-x-2 px-5 py-2.5 bg-neutral-800 hover:bg-white hover:text-black text-white uppercase tracking-wider text-[11px] font-bold transition cursor-pointer"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  <span>OPEN ON GOOGLE MAPS</span>
                </a>
              )}
            </div>

            {sisterBranches.length > 0 && (
              <div className="pt-4 space-y-2.5">
                <span className="text-[10px] font-mono uppercase tracking-wider block" style={{ color: accentColor }}>
                  Other Published Branches
                </span>
                {sisterBranches.map((sb) => (
                  <a
                    key={sb._id}
                    href={`/gym/${sb.subdomain || sb.slug || sb._id}`}
                    className="p-3 bg-[#0a0a0a] border border-white/10 hover:border-white/40 transition flex items-center justify-between text-xs font-mono"
                  >
                    <span>{sb.name} — {sb.city}</span>
                    <ArrowRight className="w-3.5 h-3.5" style={{ color: accentColor }} />
                  </a>
                ))}
              </div>
            )}
          </div>

          {/* Interactive Contact / Enquiry Form */}
          <div className="bg-[#0a0a0a] border border-white/10 p-6 sm:p-8 space-y-5 font-mono text-xs">
            <div>
              <span className="text-[10px] uppercase tracking-widest block" style={{ color: accentColor }}>
                MEMBERSHIP &amp; TOUR ENQUIRY
              </span>
              <h3 className="font-serif text-2xl text-white mt-1">Message {gym.displayName || gym.name}</h3>
            </div>

            {enquirySuccess && (
              <div className="p-4 bg-emerald-950/50 border border-emerald-500/40 text-emerald-300 flex items-start space-x-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{enquirySuccess}</span>
              </div>
            )}

            <form onSubmit={handleEnquirySubmit} className="space-y-4">
              <div>
                <label className="block uppercase text-neutral-400 mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={enquiryForm.fullName}
                  onChange={(e) => setEnquiryForm({ ...enquiryForm, fullName: e.target.value })}
                  placeholder="Enter your name"
                  className="w-full bg-[#121212] border border-white/10 px-3 py-2.5 text-white focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block uppercase text-neutral-400 mb-1">Email *</label>
                  <input
                    type="email"
                    required
                    value={enquiryForm.email}
                    onChange={(e) => setEnquiryForm({ ...enquiryForm, email: e.target.value })}
                    placeholder="you@email.com"
                    className="w-full bg-[#121212] border border-white/10 px-3 py-2.5 text-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block uppercase text-neutral-400 mb-1">Phone *</label>
                  <input
                    type="tel"
                    required
                    value={enquiryForm.phone}
                    onChange={(e) => setEnquiryForm({ ...enquiryForm, phone: e.target.value })}
                    placeholder="+91 98765 43210"
                    className="w-full bg-[#121212] border border-white/10 px-3 py-2.5 text-white focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block uppercase text-neutral-400 mb-1">Interested Membership Plan</label>
                <select
                  value={enquiryForm.membershipTier}
                  onChange={(e) => setEnquiryForm({ ...enquiryForm, membershipTier: e.target.value })}
                  className="w-full bg-[#121212] border border-white/10 px-3 py-2.5 text-white focus:outline-none"
                >
                  <option value="UNSURE / TOUR ONLY">Schedule a Facility Tour First</option>
                  {plans.map((p) => (
                    <option key={p._id || p.name} value={p.name}>{p.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block uppercase text-neutral-400 mb-1">Message / Fitness Goals</label>
                <textarea
                  rows={3}
                  value={enquiryForm.notes}
                  onChange={(e) => setEnquiryForm({ ...enquiryForm, notes: e.target.value })}
                  placeholder="Tell us what goals or questions you have..."
                  className="w-full bg-[#121212] border border-white/10 px-3 py-2.5 text-white focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={submittingEnquiry}
                style={{ backgroundColor: accentColor }}
                className="w-full py-3 text-black font-bold uppercase tracking-widest flex items-center justify-center space-x-2 hover:opacity-90 transition disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{submittingEnquiry ? 'Sending Enquiry...' : 'Submit Enquiry'}</span>
              </button>
            </form>
          </div>
        </div>
        </section>
      )}

      <footer className="max-w-6xl mx-auto px-6 pt-12 border-t border-white/10 text-center font-mono text-xs text-neutral-500 space-y-2">
        <p>{gym.displayName || gym.name} &bull; {gym.address || gym.location}</p>
        <p className="text-[11px]" style={{ color: `${accentColor}cc` }}>
          POWERED BY QNOX GYM MANAGEMENT SAAS &bull; SECURE ONLINE CHECKOUT
        </p>
      </footer>

      {/* QR CODE MODAL */}
      {showQrModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#111] border p-6 sm:p-8 max-w-sm w-full text-center relative shadow-2xl space-y-4" style={{ borderColor: `${accentColor}80` }}>
            <button
              onClick={() => setShowQrModal(false)}
              className="absolute top-4 right-4 p-1 text-neutral-400 hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <span className="text-[10px] font-mono tracking-widest uppercase block" style={{ color: accentColor }}>
              INSTANT VISITOR SCAN
            </span>
            <h3 className="font-serif text-2xl text-white">{gym.displayName || gym.name}</h3>
            <p className="text-xs text-neutral-400">Scan this QR code to open this gym's public website.</p>
            <div className="p-4 bg-white rounded-md inline-block my-2 shadow-inner">
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(window.location.href)}`}
                alt={`QR Code for ${gym.name}`}
                className="w-44 h-44 object-contain"
              />
            </div>
            <button
              onClick={handleShareLink}
              style={{ backgroundColor: accentColor }}
              className="w-full py-2.5 text-black font-mono text-xs font-bold uppercase tracking-wider transition cursor-pointer hover:opacity-90"
            >
              COPY DIRECT LINK
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
