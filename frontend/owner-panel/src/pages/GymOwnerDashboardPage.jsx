import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Building2, Users, Dumbbell, Shield, Award, CreditCard,
  Plus, Trash2, Edit3, CheckCircle, AlertTriangle, ArrowUpRight,
  TrendingUp, Calendar, FileText, RefreshCw, MapPin, ExternalLink,
  ChevronRight, Sparkles, Check, Zap, DollarSign, Search, Filter,
  Eye, Lock, Phone, Mail, UserCheck, X, ChevronDown, LogOut,
  Sliders, Settings, Clock, AlertCircle, Menu, QrCode, Share2, Copy,
  Monitor, Tablet, Smartphone, Palette, Save
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useNotifications } from '../hooks/useNotifications';
import {
  fetchMyOrganization,
  updateMyOrganization,
  fetchMyTenantBranches,
  createTenantBranch,
  updateTenantBranch,
  toggleTenantBranchStatus,
  deleteTenantBranch,
  completeBranchSetup,
  customizeBranchWebsite,
  publishTenantBranch,
  unpublishTenantBranch,
  fetchMyTenantPlans,
  createTenantPlan,
  updateTenantPlan,
  deleteTenantPlan,
  fetchMyTenantTrainers,
  createTenantTrainer,
  updateTenantTrainer,
  toggleTenantTrainerStatus,
  deleteTenantTrainer,
  fetchMyTenantMembers,
  createTenantMember,
  updateTenantMember,
  toggleTenantMemberStatus,
  fetchTenantMemberDossier,
  fetchMyTenantInvoices,
  createSaaSOrder,
  fetchMySaaSSubscription,
  fetchSaaSPaymentMode,
  upgradeSaaSSubscription,
  verifySaaSPayment,
  recordFailedSaaSPayment,
  fetchMySaaSTransactions,
  fetchSaaSPlans,
  changeOwnerPassword,
  updateOwnerProfile,
} from '../services/api';
import InvoiceModal from '../components/InvoiceModal';
import QnoxMockCheckoutModal from '../components/QnoxMockCheckoutModal';
import ImageUploadField from '../components/ImageUploadField';
import MultiImageUploadField, { parseImageUrlList } from '../components/MultiImageUploadField';
import APP_CONFIG from '../config/appConfig';
import { resolveMediaUrl, handleMediaError, DEFAULT_GYM_HERO_FALLBACK } from '../utils/mediaUrl';

export default function GymOwnerDashboardPage() {
  const { currentUser, logout } = useAuth();
  const { showToast } = useNotifications();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    if (showToast) showToast({ type: 'info', message: 'Signed out of Gym Owner Command Suite.' });
    navigate('/');
  };

  // Active Tab: 'overview' | 'branches' | 'trainers' | 'members' | 'billing' | 'settings'
  const [activeTab, setActiveTab] = useState('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Core Data States
  const [loading, setLoading] = useState(true);
  const [orgData, setOrgData] = useState(null);
  const [branches, setBranches] = useState([]);
  const [trainers, setTrainers] = useState([]);
  const [members, setMembers] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [saasTransactions, setSaasTransactions] = useState([]);
  const [plans, setPlans] = useState([]);
  const [upgradeBillingCycle, setUpgradeBillingCycle] = useState('monthly');
  const [tenantPlans, setTenantPlans] = useState([]);
  const [analytics, setAnalytics] = useState(null);

  // Website Studio & Custom Plan Forms
  const [selectedWebsiteBranchId, setSelectedWebsiteBranchId] = useState('');
  const [websitePreviewDevice, setWebsitePreviewDevice] = useState('desktop'); // 'desktop' | 'tablet' | 'mobile'
  const [websiteForm, setWebsiteForm] = useState({
    displayName: '',
    logo: '',
    heroImage: '',
    galleryText: '',
    tagline: '',
    description: '',
    phone: '',
    email: '',
    address: '',
    city: '',
    state: '',
    weekdaysHours: '06:00 - 22:30',
    weekendsHours: '07:30 - 20:00',
    amenitiesText: '',
    websiteTemplate: 'luxury-obsidian',
    accentColor: '#c5a880',
    backgroundColor: '#050505',
    showTrainers: true,
    showPlans: true,
    showFacilities: true,
    showGallery: true,
    showTimetable: true,
    cardioEquipment: true,
    weightTraining: true,
    personalTraining: true,
    swimmingPool: false,
    steamAndSauna: false,
    lockerRoom: true,
    showerFacilities: true,
    parking: true,
  });

  const buildWebsiteFormFromBranch = (b) => {
    const src = b?.effectiveWebsite || b || {};
    const galleryArr = Array.isArray(src.gallery)
      ? src.gallery
      : Array.isArray(src.media?.interiorGallery)
      ? src.media.interiorGallery
      : [];
    return {
      displayName: src.displayName || src.name || b?.name || '',
      logo: src.logo || '',
      heroImage: src.heroImage || src.media?.heroImage || '',
      galleryText: galleryArr.join(', '),
      tagline: src.tagline || '',
      description: src.description || '',
      phone: src.phone || '',
      email: src.email || '',
      address: src.address || '',
      city: src.city || '',
      state: src.state || '',
      weekdaysHours: src.openingHours?.weekdays || '06:00 - 22:30',
      weekendsHours: src.openingHours?.weekends || '07:30 - 20:00',
      amenitiesText: Array.isArray(src.amenities) ? src.amenities.join(', ') : '',
      websiteTemplate: src.websiteTemplate || b?.websiteTemplate || 'luxury-obsidian',
      accentColor: src.websiteTheme?.accentColor || '#c5a880',
      backgroundColor: src.websiteTheme?.backgroundColor || '#050505',
      showTrainers: src.websiteTheme?.showTrainers ?? true,
      showPlans: src.websiteTheme?.showPlans ?? true,
      showFacilities: src.websiteTheme?.showFacilities ?? true,
      showGallery: src.websiteTheme?.showGallery ?? true,
      showTimetable: src.websiteTheme?.showTimetable ?? true,
      cardioEquipment: src.facilitiesBreakdown?.cardioEquipment ?? true,
      weightTraining: src.facilitiesBreakdown?.weightTraining ?? true,
      personalTraining: src.facilitiesBreakdown?.personalTraining ?? true,
      swimmingPool: src.facilitiesBreakdown?.swimmingPool ?? false,
      steamAndSauna: src.facilitiesBreakdown?.steamAndSauna ?? false,
      lockerRoom: src.facilitiesBreakdown?.lockerRoom ?? true,
      showerFacilities: src.facilitiesBreakdown?.showerFacilities ?? true,
      parking: src.facilitiesBreakdown?.parking ?? true,
    };
  };
  const [showPlanModal, setShowPlanModal] = useState(false);
  const [editingTenantPlan, setEditingTenantPlan] = useState(null);
  const [planFormError, setPlanFormError] = useState('');
  const [tenantPlanForm, setTenantPlanForm] = useState({
    name: '',
    subtitle: '',
    description: '',
    monthlyPrice: '1500',
    quarterlyPrice: '4000',
    halfYearlyPrice: '7500',
    yearlyPrice: '13000',
    benefitsText: 'Full Strength & Cardio Access, Locker & Shower Suite, Biometric QR Check-in',
    tag: '',
    image: '',
    branch: '',
    isPopular: false,
  });

  // Member Search & Filter States
  const [memberSearch, setMemberSearch] = useState('');
  const [memberBranchFilter, setMemberBranchFilter] = useState('');
  const [memberStatusFilter, setMemberStatusFilter] = useState('');

  // Modals
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [showAddBranchModal, setShowAddBranchModal] = useState(false);
  const [editingBranch, setEditingBranch] = useState(null);
  const [showSetupWizardModal, setShowSetupWizardModal] = useState(false);
  const [setupWizardBranch, setSetupWizardBranch] = useState(null);
  const [showPublishPreviewModal, setShowPublishPreviewModal] = useState(false);
  const [publishPreviewBranch, setPublishPreviewBranch] = useState(null);
  const [qrModalBranch, setQrModalBranch] = useState(null);
  const [activeBranchFormSection, setActiveBranchFormSection] = useState('basic');
  const [showAddTrainerModal, setShowAddTrainerModal] = useState(false);
  const [editingTrainer, setEditingTrainer] = useState(null);
  const [showAddMemberModal, setShowAddMemberModal] = useState(false);
  const [editingMember, setEditingMember] = useState(null);
  const [viewingMemberDossier, setViewingMemberDossier] = useState(null);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);

  // Forms
  const defaultBranchForm = {
    name: '',
    branchCode: '',
    branchType: 'Standard',
    assignedManagerName: '',
    phone: '',
    email: '',
    address: '',
    landmark: '',
    city: '',
    state: '',
    country: 'India',
    postalCode: '',
    propertyLeaseDeedUrl: '',
    businessRegistrationUrl: '',
    operatingLicenseUrl: '',
    emergencyContact: { name: '', phone: '', relation: 'General Manager' },
    facilitiesBreakdown: {
      cardioEquipment: true,
      weightTraining: true,
      personalTraining: true,
      swimmingPool: false,
      steamAndSauna: false,
      lockerRoom: true,
      showerFacilities: true,
      parking: true,
    },
    openingHours: { weekdays: '06:00 - 22:30', weekends: '07:30 - 20:00' },
    operatingDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
    capacity: 150,
    description: '',
    heroImage: '',
    interiorGallery: '',
    equipmentImages: '',
    exteriorImages: '',
  };

  const [branchForm, setBranchForm] = useState(defaultBranchForm);

  const [wizardForm, setWizardForm] = useState({
    assignedManagerName: '',
    assignedManagerEmail: '',
    assignedTrainerIds: [],
    openingHours: { weekdays: '06:00 - 22:30', weekends: '07:30 - 20:00' },
    operatingDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
    facilitiesBreakdown: {
      cardioEquipment: true,
      weightTraining: true,
      personalTraining: true,
      swimmingPool: false,
      steamAndSauna: false,
      lockerRoom: true,
      showerFacilities: true,
      parking: true,
    },
    capacity: 150,
    settlementRatePerVisit: 250,
    heroImage: '',
    interiorGallery: '',
    emergencyContact: { name: '', phone: '', relation: 'Branch Manager' },
  });

  const [trainerForm, setTrainerForm] = useState({
    name: '',
    title: 'Master Performance Coach',
    role: 'Coach',
    email: '',
    phone: '',
    branchId: '',
    workingHours: '06:00 AM - 02:00 PM',
    specialties: 'Strength & Conditioning, Functional Hypertrophy',
    certifications: 'CSCS, NASM-CPT',
  });

  const [memberForm, setMemberForm] = useState({
    name: '',
    email: '',
    phone: '',
    branchId: '',
    gender: 'Not Specified',
    dateOfBirth: '',
    planName: 'Sanctuary Standard Residency',
    durationMonths: 1,
    avatar: '',
  });

  const [settingsForm, setSettingsForm] = useState({
    name: '',
    phone: '',
    address: '',
    city: '',
    state: '',
    contactEmail: '',
    logo: '',
  });

  const [ownerProfileForm, setOwnerProfileForm] = useState({
    name: '',
    phone: '',
  });

  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });

  const [actionLoading, setActionLoading] = useState(false);
  const [paymentStatusNotice, setPaymentStatusNotice] = useState(null);
  const [paymentModeInfo, setPaymentModeInfo] = useState({ paymentMode: 'razorpay', isMockEnabled: false, banner: '' });
  const [mockCheckoutData, setMockCheckoutData] = useState(null);
  const [pendingMockArgs, setPendingMockArgs] = useState(null);

  const loadAllTenantData = async () => {
    setLoading(true);
    try {
      // Load non-gated organization, billing & branch overview endpoints first (safe when Expired/Pending)
      const [orgRes, branchesRes, invoicesRes, plansRes, txRes, modeRes] = await Promise.allSettled([
        fetchMySaaSSubscription().catch(() => fetchMyOrganization()),
        fetchMyTenantBranches(),
        fetchMyTenantInvoices(),
        fetchSaaSPlans(),
        fetchMySaaSTransactions(),
        fetchSaaSPaymentMode(),
      ]);

      let loadedOrg = null;
      let loadedSub = null;
      if (orgRes.status === 'fulfilled' && orgRes.value) {
        setOrgData(orgRes.value);
        loadedOrg = orgRes.value.organization || {};
        loadedSub = orgRes.value.subscription || {};
        setSettingsForm({
          name: loadedOrg.name || '',
          phone: loadedOrg.phone || '',
          address: loadedOrg.address || '',
          city: loadedOrg.city || '',
          state: loadedOrg.state || '',
          contactEmail: loadedOrg.contactEmail || '',
          logo: loadedOrg.logo || '',
        });
        setOwnerProfileForm({
          name: loadedOrg.ownerName || currentUser?.name || '',
          phone: currentUser?.phone || loadedOrg.phone || '',
        });
      }
      if (branchesRes.status === 'fulfilled') {
        const bList = branchesRes.value || [];
        setBranches(bList);
        if (bList.length > 0) {
          const activeBranch = bList.find((b) => b._id === selectedWebsiteBranchId) || bList[0];
          if (activeBranch._id !== selectedWebsiteBranchId) {
            setSelectedWebsiteBranchId(activeBranch._id);
          }
          setWebsiteForm(buildWebsiteFormFromBranch(activeBranch));
        } else {
          setSelectedWebsiteBranchId('');
        }
      }
      if (invoicesRes.status === 'fulfilled') setInvoices(invoicesRes.value || []);
      if (plansRes.status === 'fulfilled') {
        const rawPlans = plansRes.value;
        setPlans(Array.isArray(rawPlans) ? rawPlans : (Array.isArray(rawPlans?.data) ? rawPlans.data : []));
      }
      if (txRes.status === 'fulfilled') setSaasTransactions(txRes.value || []);
      if (modeRes.status === 'fulfilled' && modeRes.value) setPaymentModeInfo(modeRes.value);

      // Only fetch paid operational modules when SaaS subscription is actively paid & unlocked (avoids 402 console errors)
      const isActiveSub =
        loadedOrg &&
        ((loadedOrg.type !== 'SaaS-Partner' && loadedOrg.status !== 'Suspended') ||
          (loadedOrg.subscriptionStatus === 'ACTIVE' &&
            loadedOrg.status === 'Active' &&
            loadedSub?.status !== 'Expired'));

      if (isActiveSub) {
        const [trainersRes, membersRes, tenantPlansRes] = await Promise.allSettled([
          fetchMyTenantTrainers(),
          fetchMyTenantMembers({ search: memberSearch, branchId: memberBranchFilter, status: memberStatusFilter }),
          fetchMyTenantPlans(),
        ]);
        if (trainersRes.status === 'fulfilled') setTrainers(trainersRes.value || []);
        if (membersRes.status === 'fulfilled') setMembers(membersRes.value || []);
        if (tenantPlansRes.status === 'fulfilled') setTenantPlans(tenantPlansRes.value || []);
      } else {
        setTrainers([]);
        setMembers([]);
        setTenantPlans([]);
      }
    } catch (e) {
      console.warn('Tenant data load error:', e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAllTenantData();
  }, [currentUser?._id, currentUser?.organization]);

  // Filter members on change (only when active paid SaaS subscription is active)
  useEffect(() => {
    const o = orgData?.organization;
    const s = orgData?.subscription;
    const isSubActive = o && o.subscriptionStatus === 'ACTIVE' && o.status === 'Active' && s?.status !== 'Expired';
    if (loading || !isSubActive) return;

    fetchMyTenantMembers({ search: memberSearch, branchId: memberBranchFilter, status: memberStatusFilter })
      .then((data) => setMembers(data || []))
      .catch((e) => console.warn('Filter members error:', e.message));
  }, [memberSearch, memberBranchFilter, memberStatusFilter]);

  const org = orgData?.organization || {};
  const subscription = orgData?.subscription || {};
  const isSubscriptionExpired =
    org?.subscriptionStatus === 'EXPIRED' ||
    subscription?.status === 'Expired' ||
    org?.status === 'Expired' ||
    org?.subscriptionStatus === 'SUSPENDED' ||
    org?.status === 'Suspended' ||
    org?.subscriptionStatus === 'PENDING_PAYMENT' ||
    org?.subscriptionStatus === 'PAYMENT_FAILED';
  const quotas = orgData?.quotas || {
    branches: { current: branches.length, max: org.branchesLimit || 1 },
    trainers: { current: trainers.length, max: org.trainersLimit || 5 },
    members: { current: members.length, max: org.membersLimit || 100 },
  };

  useEffect(() => {
    if (!loading && isSubscriptionExpired && activeTab !== 'billing') {
      setActiveTab('billing');
    }
  }, [loading, isSubscriptionExpired, activeTab]);

  // Branch Handlers
  const handleSaveBranch = async (actionType = 'SUBMIT') => {
    setActionLoading(true);
    try {
      const payload = {
        name: branchForm.name,
        branchCode: branchForm.branchCode || undefined,
        branchType: branchForm.branchType || 'Standard',
        assignedManagerName: branchForm.assignedManagerName,
        phone: branchForm.phone,
        email: branchForm.email,
        location: `${branchForm.address}, ${branchForm.city}`,
        address: branchForm.address,
        landmark: branchForm.landmark,
        city: branchForm.city,
        state: branchForm.state,
        country: branchForm.country || 'India',
        postalCode: branchForm.postalCode,
        capacity: Number(branchForm.capacity) || 150,
        description: branchForm.description || `${branchForm.name} luxury wellness facilities.`,
        openingHours: branchForm.openingHours,
        operatingDays: branchForm.operatingDays,
        facilitiesBreakdown: branchForm.facilitiesBreakdown,
        documents: {
          propertyLeaseDeed: { url: branchForm.propertyLeaseDeedUrl || 'https://qnox.luxury/docs/sample-lease.pdf' },
          businessRegistration: { url: branchForm.businessRegistrationUrl || 'https://qnox.luxury/docs/sample-reg.pdf' },
          operatingLicense: { url: branchForm.operatingLicenseUrl || 'https://qnox.luxury/docs/sample-license.pdf' },
          emergencyContact: branchForm.emergencyContact,
        },
        locationDocuments: [
          {
            title: 'Property Lease Agreement',
            url: branchForm.propertyLeaseDeedUrl || 'https://qnox.luxury/docs/sample-lease.pdf',
            type: 'LEASE_OR_OWNERSHIP',
          },
        ],
        heroImage: branchForm.heroImage || 'https://images.unsplash.com/photo-1540497077202-7c8a3999166f?auto=format&fit=crop&w=1600&q=80',
        media: {
          heroImage: branchForm.heroImage || 'https://images.unsplash.com/photo-1540497077202-7c8a3999166f?auto=format&fit=crop&w=1600&q=80',
          interiorGallery: parseImageUrlList(branchForm.interiorGallery),
          equipmentImages: parseImageUrlList(branchForm.equipmentImages),
          exteriorImages: parseImageUrlList(branchForm.exteriorImages),
        },
        action: actionType,
        isDraft: actionType === 'DRAFT',
      };

      await createTenantBranch(payload);
      showToast({
        type: 'success',
        message: actionType === 'DRAFT'
          ? 'Branch saved as draft! You can submit for verification anytime.'
          : 'Branch application submitted for verification. Super Admin will audit compliance.',
      });
      setShowAddBranchModal(false);
      setBranchForm(defaultBranchForm);
      loadAllTenantData();
    } catch (err) {
      showToast({ type: 'error', message: err.message });
    } finally {
      setActionLoading(false);
    }
  };

  const handleOpenSetupWizard = (branch) => {
    setSetupWizardBranch(branch);
    setWizardForm({
      assignedManagerName: branch.assignedManagerName || '',
      assignedManagerEmail: branch.assignedManagerEmail || '',
      assignedTrainerIds: trainers
        .filter((t) => String(t.branch?._id || t.branch) === String(branch._id))
        .map((t) => t._id),
      openingHours: branch.openingHours || { weekdays: '06:00 - 22:30', weekends: '07:30 - 20:00' },
      operatingDays: branch.operatingDays || ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
      facilitiesBreakdown: branch.facilitiesBreakdown || {
        cardioEquipment: true,
        weightTraining: true,
        personalTraining: true,
        swimmingPool: false,
        steamAndSauna: false,
        lockerRoom: true,
        showerFacilities: true,
        parking: true,
      },
      capacity: branch.capacity || 150,
      settlementRatePerVisit: branch.settlementRatePerVisit || 250,
      heroImage: branch.heroImage || '',
      interiorGallery: branch.gallery ? branch.gallery.join(', ') : '',
      emergencyContact: branch.documents?.emergencyContact || { name: '', phone: '', relation: 'Branch Manager' },
    });
    setShowSetupWizardModal(true);
  };

  const handleCompleteSetup = async (e) => {
    e.preventDefault();
    if (!setupWizardBranch) return;
    setActionLoading(true);
    try {
      const payload = {
        ...wizardForm,
        interiorGallery: parseImageUrlList(wizardForm.interiorGallery),
        gallery: parseImageUrlList(wizardForm.interiorGallery),
      };
      await completeBranchSetup(setupWizardBranch._id, payload);
      showToast({ type: 'success', message: 'Operational setup completed! Branch is now Ready to Publish.' });
      setShowSetupWizardModal(false);
      loadAllTenantData();
    } catch (err) {
      showToast({ type: 'error', message: err.message });
    } finally {
      setActionLoading(false);
    }
  };

  const handleOpenPublishPreview = (branch) => {
    setPublishPreviewBranch(branch);
    setShowPublishPreviewModal(true);
  };

  const handlePublishBranch = async (id) => {
    setActionLoading(true);
    try {
      await publishTenantBranch(id);
      showToast({ type: 'success', message: 'Branch published! It is now live on the public website.' });
      setShowPublishPreviewModal(false);
      loadAllTenantData();
    } catch (err) {
      showToast({ type: 'error', message: err.message });
    } finally {
      setActionLoading(false);
    }
  };

  const handleUnpublishBranch = async (id) => {
    if (!window.confirm('Are you sure you want to unpublish this branch? It will be hidden from the public website, but members and staff remain active.')) return;
    setActionLoading(true);
    try {
      await unpublishTenantBranch(id);
      showToast({ type: 'info', message: 'Branch unpublished from public listing.' });
      loadAllTenantData();
    } catch (err) {
      showToast({ type: 'error', message: err.message });
    } finally {
      setActionLoading(false);
    }
  };

  const handleUpdateBranch = async (e) => {
    e.preventDefault();
    if (!editingBranch) return;
    setActionLoading(true);
    try {
      await updateTenantBranch(editingBranch._id, editingBranch);
      showToast({ type: 'success', message: 'Branch information updated successfully!' });
      setEditingBranch(null);
      loadAllTenantData();
    } catch (err) {
      showToast({ type: 'error', message: err.message });
    } finally {
      setActionLoading(false);
    }
  };

  const handleToggleBranchStatus = async (id) => {
    try {
      const res = await toggleTenantBranchStatus(id);
      showToast({ type: 'success', message: res.message || 'Branch status toggled.' });
      loadAllTenantData();
    } catch (err) {
      showToast({ type: 'error', message: err.message });
    }
  };

  const handleDeleteBranch = async (id) => {
    if (!window.confirm('Are you sure you want to decommission this branch? This action cannot be undone.')) return;
    try {
      await deleteTenantBranch(id);
      showToast({ type: 'info', message: 'Branch decommissioned.' });
      loadAllTenantData();
    } catch (err) {
      showToast({ type: 'error', message: err.message });
    }
  };

  // Trainer Handlers
  const handleCreateTrainer = async (e) => {
    e.preventDefault();
    setActionLoading(true);
    try {
      await createTenantTrainer(trainerForm);
      showToast({ type: 'success', message: 'Coach added to sanctuary roster!' });
      setShowAddTrainerModal(false);
      setTrainerForm({
        name: '',
        title: 'Master Performance Coach',
        role: 'Coach',
        email: '',
        phone: '',
        branchId: '',
        workingHours: '06:00 AM - 02:00 PM',
        specialties: 'Strength & Conditioning, Functional Hypertrophy',
        certifications: 'CSCS, NASM-CPT',
      });
      loadAllTenantData();
    } catch (err) {
      showToast({ type: 'error', message: err.message });
    } finally {
      setActionLoading(false);
    }
  };

  const handleUpdateTrainer = async (e) => {
    e.preventDefault();
    if (!editingTrainer) return;
    setActionLoading(true);
    try {
      await updateTenantTrainer(editingTrainer._id, editingTrainer);
      showToast({ type: 'success', message: 'Coach profile updated successfully!' });
      setEditingTrainer(null);
      loadAllTenantData();
    } catch (err) {
      showToast({ type: 'error', message: err.message });
    } finally {
      setActionLoading(false);
    }
  };

  const handleToggleTrainerStatus = async (id) => {
    try {
      const res = await toggleTenantTrainerStatus(id);
      showToast({ type: 'success', message: res.message || 'Coach status toggled.' });
      loadAllTenantData();
    } catch (err) {
      showToast({ type: 'error', message: err.message });
    }
  };

  const handleDeleteTrainer = async (id) => {
    if (!window.confirm('Remove this coach from your sanctuary roster?')) return;
    try {
      await deleteTenantTrainer(id);
      showToast({ type: 'info', message: 'Coach removed.' });
      loadAllTenantData();
    } catch (err) {
      showToast({ type: 'error', message: err.message });
    }
  };

  // Member Handlers
  const handleCreateMember = async (e) => {
    e.preventDefault();
    setActionLoading(true);
    try {
      const res = await createTenantMember(memberForm);
      showToast({ type: 'success', message: `Member registered! Pass ID: ${res.data?.memberId || 'Created'}` });
      setShowAddMemberModal(false);
      setMemberForm({
        name: '',
        email: '',
        phone: '',
        branchId: '',
        gender: 'Not Specified',
        dateOfBirth: '',
        planName: 'Sanctuary Standard Residency',
        durationMonths: 1,
        avatar: '',
      });
      loadAllTenantData();
    } catch (err) {
      showToast({ type: 'error', message: err.message });
    } finally {
      setActionLoading(false);
    }
  };

  const handleUpdateMember = async (e) => {
    e.preventDefault();
    if (!editingMember) return;
    setActionLoading(true);
    try {
      await updateTenantMember(editingMember._id, editingMember);
      showToast({ type: 'success', message: 'Member updated successfully!' });
      setEditingMember(null);
      loadAllTenantData();
    } catch (err) {
      showToast({ type: 'error', message: err.message });
    } finally {
      setActionLoading(false);
    }
  };

  const handleToggleMemberStatus = async (id) => {
    try {
      const res = await toggleTenantMemberStatus(id);
      showToast({ type: 'success', message: res.message || 'Member status updated.' });
      loadAllTenantData();
    } catch (err) {
      showToast({ type: 'error', message: err.message });
    }
  };

  const handleViewDossier = async (id) => {
    try {
      const dossier = await fetchTenantMemberDossier(id);
      setViewingMemberDossier(dossier);
    } catch (err) {
      showToast({ type: 'error', message: err.message });
    }
  };

  // Settings Handlers
  const handleUpdateSettings = async (e) => {
    e.preventDefault();
    setActionLoading(true);
    try {
      await updateMyOrganization(settingsForm);
      showToast({ type: 'success', message: 'Gym brand details updated!' });
      loadAllTenantData();
    } catch (err) {
      showToast({ type: 'error', message: err.message });
    } finally {
      setActionLoading(false);
    }
  };

  const handleUpdateOwnerProfile = async (e) => {
    e.preventDefault();
    setActionLoading(true);
    try {
      await updateOwnerProfile(ownerProfileForm);
      showToast({ type: 'success', message: 'Owner profile updated!' });
      loadAllTenantData();
    } catch (err) {
      showToast({ type: 'error', message: err.message });
    } finally {
      setActionLoading(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      showToast({ type: 'error', message: 'New passwords do not match.' });
      return;
    }
    setActionLoading(true);
    try {
      await changeOwnerPassword({
        currentPassword: passwordForm.currentPassword,
        newPassword: passwordForm.newPassword,
      });
      showToast({ type: 'success', message: 'Password updated securely!' });
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
    } catch (err) {
      showToast({ type: 'error', message: err.message });
    } finally {
      setActionLoading(false);
    }
  };

  // Website Studio & Custom Plan Handlers
  const handleSelectWebsiteBranch = (branchId) => {
    setSelectedWebsiteBranchId(branchId);
    const b = branches.find((item) => item._id === branchId);
    if (b) {
      setWebsiteForm(buildWebsiteFormFromBranch(b));
    }
  };

  const handleSaveWebsiteCustomization = async (e, saveAsDraft = false) => {
    if (e && e.preventDefault) e.preventDefault();
    const targetBranch = branches.find((b) => b._id === selectedWebsiteBranchId) || branches[0];
    if (!targetBranch?._id) {
      showToast({ type: 'error', message: 'Please create or select an active branch for your gym first.' });
      return;
    }
    if (targetBranch._id !== selectedWebsiteBranchId) {
      setSelectedWebsiteBranchId(targetBranch._id);
    }
    if (!saveAsDraft && !websiteForm.heroImage?.trim()) {
      showToast({ type: 'error', message: 'Please upload or enter a Hero Banner Image before saving final changes (or use Save as Draft).' });
      return;
    }
    setActionLoading(true);
    try {
      const amenities = websiteForm.amenitiesText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const gallery = parseImageUrlList(websiteForm.galleryText);
      const res = await customizeBranchWebsite(targetBranch._id, {
        displayName: websiteForm.displayName,
        logo: websiteForm.logo,
        heroImage: websiteForm.heroImage,
        gallery,
        tagline: websiteForm.tagline,
        description: websiteForm.description,
        phone: websiteForm.phone,
        email: websiteForm.email,
        address: websiteForm.address,
        city: websiteForm.city,
        state: websiteForm.state,
        openingHours: {
          weekdays: websiteForm.weekdaysHours,
          weekends: websiteForm.weekendsHours,
        },
        amenities,
        facilitiesBreakdown: {
          cardioEquipment: websiteForm.cardioEquipment,
          weightTraining: websiteForm.weightTraining,
          personalTraining: websiteForm.personalTraining,
          swimmingPool: websiteForm.swimmingPool,
          steamAndSauna: websiteForm.steamAndSauna,
          lockerRoom: websiteForm.lockerRoom,
          showerFacilities: websiteForm.showerFacilities,
          parking: websiteForm.parking,
        },
        websiteTemplate: websiteForm.websiteTemplate,
        websiteTheme: {
          accentColor: websiteForm.accentColor,
          backgroundColor: websiteForm.backgroundColor,
          showTrainers: websiteForm.showTrainers,
          showPlans: websiteForm.showPlans,
          showFacilities: websiteForm.showFacilities,
          showGallery: websiteForm.showGallery,
          showTimetable: websiteForm.showTimetable,
        },
        saveAsDraft,
      });
      showToast({
        type: 'success',
        message: res?.message || (saveAsDraft ? 'Draft saved safely!' : 'Visitor website customization saved & checked!'),
      });
      await loadAllTenantData();
    } catch (err) {
      showToast({ type: 'error', message: err.message });
    } finally {
      setActionLoading(false);
    }
  };

  const handleSaveTenantPlan = async (e) => {
    e.preventDefault();
    setPlanFormError('');
    const cleanName = String(tenantPlanForm.name || '').trim();
    const monthly = Number(tenantPlanForm.monthlyPrice);
    if (!cleanName) {
      setPlanFormError('Please enter a membership plan name.');
      return;
    }
    if (!Number.isFinite(monthly) || monthly <= 0) {
      setPlanFormError('Monthly price must be greater than 0.');
      return;
    }
    setActionLoading(true);
    try {
      const benefits = tenantPlanForm.benefitsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const payload = {
        name: cleanName,
        subtitle: tenantPlanForm.subtitle,
        description: tenantPlanForm.description,
        monthlyPrice: monthly,
        quarterlyPrice: Number(tenantPlanForm.quarterlyPrice) || undefined,
        halfYearlyPrice: Number(tenantPlanForm.halfYearlyPrice) || undefined,
        yearlyPrice: Number(tenantPlanForm.yearlyPrice) || undefined,
        benefits,
        tag: tenantPlanForm.tag,
        image: tenantPlanForm.image,
        branch: tenantPlanForm.branch || selectedWebsiteBranchId || undefined,
        isPopular: tenantPlanForm.isPopular,
      };
      if (editingTenantPlan) {
        const updated = await updateTenantPlan(editingTenantPlan._id, payload);
        if (updated?._id) {
          setTenantPlans((prev) => prev.map((p) => (p._id === updated._id ? updated : p)));
        }
        showToast({ type: 'success', message: 'Membership plan updated!' });
      } else {
        const created = await createTenantPlan(payload);
        if (created?._id) {
          setTenantPlans((prev) => [...prev, created]);
        }
        showToast({ type: 'success', message: 'Custom membership plan created for your visitor website!' });
      }
      setShowPlanModal(false);
      setEditingTenantPlan(null);
      await loadAllTenantData();
    } catch (err) {
      setPlanFormError(err.message || 'Failed to save membership plan.');
      showToast({ type: 'error', message: err.message });
    } finally {
      setActionLoading(false);
    }
  };

  const handleToggleTenantPlan = async (plan) => {
    try {
      await updateTenantPlan(plan._id, { isActive: !plan.isActive });
      showToast({ type: 'info', message: `Plan ${!plan.isActive ? 'activated' : 'hidden'}.` });
      loadAllTenantData();
    } catch (err) {
      showToast({ type: 'error', message: err.message });
    }
  };

  const handleDeleteTenantPlan = async (planId) => {
    if (!window.confirm('Delete this membership plan?')) return;
    try {
      await deleteTenantPlan(planId);
      showToast({ type: 'info', message: 'Membership plan deleted.' });
      loadAllTenantData();
    } catch (err) {
      showToast({ type: 'error', message: err.message });
    }
  };

  // Plan Purchase / Upgrade / Downgrade / Renewal Handler (Authoritative Razorpay Order + HMAC Verify)
  const handleUpgradePlan = async (planCode, billingCycle = 'monthly', actionType = 'Upgrade') => {
    if (actionLoading) return;
    setActionLoading(true);
    setPaymentStatusNotice(null);
    let modalOpened = false;
    try {
      const idempotencyKey = `${actionType.toLowerCase()}_${planCode}_${billingCycle}_${Date.now()}`;
      const orderRes = await createSaaSOrder({
        planCode,
        billingCycle,
        actionType,
        idempotencyKey,
      });

      // Development-Only Mock Payment Checkout (strictly enabled only when backend confirms mock mode)
      if (orderRes?.paymentMode === 'mock' && orderRes?.isMockEnabled) {
        setPendingMockArgs({ planCode, billingCycle, actionType });
        setMockCheckoutData(orderRes);
        modalOpened = true;
        return;
      }

      const order = orderRes?.razorpayOrder;
      const key = orderRes?.key;

      if (!orderRes?.isLiveGatewayOrder || !key || key.includes('luxury_key') || key.includes('placeholder') || String(order?.id || '').startsWith('order_saas_')) {
        throw new Error('Razorpay Merchant Keys (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET) are not configured on the backend server. Add valid Razorpay Test or Live keys to process checkout.');
      }

      if (!window.Razorpay || !order) {
        throw new Error('Razorpay payment gateway failed to load. Please refresh and ensure online connectivity.');
      }

      const options = {
        key,
        amount: order.amount,
        currency: order.currency || 'INR',
        name: 'QNOX SANCTUARY NETWORKS',
        description: `SaaS ${actionType}: ${planCode.toUpperCase()} (${billingCycle.toUpperCase()})`,
        order_id: order.id,
        handler: async (response) => {
          setActionLoading(true);
          try {
            await verifySaaSPayment({
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
            });
            const successMsg = `${actionType} verified! Your ${planCode.toUpperCase()} Plan is now ACTIVE — Members, Trainers & Plans unlocked.`;
            setPaymentStatusNotice({ type: 'success', message: successMsg });
            showToast({
              type: 'success',
              message: successMsg,
            });
            setShowUpgradeModal(false);
            await loadAllTenantData();
          } catch (vErr) {
            const failMsg = 'Payment verification failed: ' + vErr.message;
            setPaymentStatusNotice({ type: 'error', message: failMsg });
            showToast({ type: 'error', message: failMsg });
          } finally {
            setActionLoading(false);
          }
        },
        modal: {
          ondismiss: async () => {
            setActionLoading(false);
            await recordFailedSaaSPayment({
              razorpayOrderId: order.id,
              reason: 'Checkout dismissed before payment completion.',
            }).catch(() => {});
            loadAllTenantData();
          },
        },
        prefill: {
          name: org.ownerName || currentUser?.name,
          email: org.contactEmail || currentUser?.email,
          contact: org.phone || currentUser?.phone,
        },
        theme: { color: '#c5a880' },
      };

      const rzp = new window.Razorpay(options);
      rzp.on('payment.failed', async (resp) => {
        setActionLoading(false);
        const desc = resp?.error?.description || 'Transaction declined at Razorpay.';
        await recordFailedSaaSPayment({
          razorpayOrderId: order.id,
          razorpayPaymentId: resp?.error?.metadata?.payment_id || '',
          reason: desc,
        }).catch(() => {});
        const errMsg = `Payment failed: ${desc}`;
        setPaymentStatusNotice({ type: 'error', message: errMsg });
        showToast({ type: 'error', message: errMsg });
        loadAllTenantData();
      });
      modalOpened = true;
      rzp.open();
    } catch (err) {
      setPaymentStatusNotice({ type: 'error', message: err.message });
      showToast({ type: 'error', message: err.message });
    } finally {
      if (!modalOpened) {
        setActionLoading(false);
      }
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#070707] flex flex-col items-center justify-center space-y-4 text-[#c5a880]">
        <div className="w-8 h-8 border-2 border-[#c5a880] border-t-transparent rounded-full animate-spin" />
        <span className="text-xs font-mono uppercase tracking-widest text-neutral-400">
          LOADING GYM COMMAND SUITE...
        </span>
      </div>
    );
  }

  const navItems = [
    { id: 'overview', label: 'Overview', icon: TrendingUp },
    { id: 'branches', label: 'Branch Setup & Status', count: branches.length, icon: Building2 },
    { id: 'website', label: 'Visitor Website Studio', icon: Sparkles },
    { id: 'plans', label: 'Membership Plans', count: tenantPlans.length, icon: Award },
    { id: 'trainers', label: 'Coaches & Staff', count: trainers.length, icon: Dumbbell },
    { id: 'members', label: 'Member Registry', count: members.length, icon: Users },
    { id: 'billing', label: 'Billing & Invoices', count: invoices.length, icon: FileText },
    { id: 'settings', label: 'Gym Profile & Security', icon: Settings },
  ];

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-[#050505] text-[#f5f5f5] flex selection:bg-[#c5a880] selection:text-black">
      
      {/* 1. PROFESSIONAL FIXED / COLLAPSIBLE SIDEBAR */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-[#090909] border-r border-neutral-800/80 flex flex-col justify-between transition-transform duration-300 md:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div>
          {/* Brand Emblem */}
          <div className="p-6 border-b border-neutral-800/80">
            <div className="flex items-center space-x-2.5">
              <div className="w-7 h-7 bg-[#c5a880] text-black font-serif font-black flex items-center justify-center text-sm shadow-[0_0_15px_rgba(197,168,128,0.3)]">
                Q
              </div>
              <div>
                <span className="font-serif tracking-[0.2em] text-sm text-white font-bold block">
                  QNOX SAAS
                </span>
                <span className="text-[9px] font-mono tracking-widest text-[#c5a880] uppercase block">
                  COMMAND SUITE
                </span>
              </div>
            </div>
            
            {/* Gym Brand Identity Badge */}
            <div className="mt-4 p-2.5 bg-[#111111] border border-neutral-800 rounded text-xs font-mono">
              <span className="text-[9px] text-neutral-500 uppercase tracking-widest block">SANCTUARY TENANT</span>
              <p className="font-semibold text-white truncate mt-0.5">{org.name || 'Your Gym Brand'}</p>
              <div className="flex items-center space-x-1.5 mt-1 text-[10px]">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                <span className="text-emerald-400 font-bold uppercase">{org.status || 'Active'}</span>
                <span className="text-neutral-500">•</span>
                <span className="text-[#c5a880] uppercase">{subscription?.planName || 'STARTER'}</span>
              </div>
            </div>
          </div>

          {/* Navigation Links */}
          <nav className="p-3 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              const isLockedForExpiry = isSubscriptionExpired && item.id !== 'billing';
              return (
                <button
                  key={item.id}
                  disabled={isLockedForExpiry}
                  onClick={() => {
                    if (isLockedForExpiry) return;
                    setActiveTab(item.id);
                    setSidebarOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 text-xs font-mono tracking-wider uppercase transition-all rounded ${
                    isLockedForExpiry
                      ? 'text-neutral-600 opacity-50 cursor-not-allowed'
                      : isActive
                      ? 'bg-[#c5a880] text-black font-semibold shadow-lg shadow-[#c5a880]/10'
                      : 'text-neutral-400 hover:text-white hover:bg-neutral-900/60'
                  }`}
                >
                  <div className="flex items-center space-x-3">
                    {isLockedForExpiry ? <Lock className="w-4 h-4 shrink-0" /> : <Icon className="w-4 h-4 shrink-0" />}
                    <span>{item.label}</span>
                  </div>
                  {item.count !== undefined && (
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                        isActive ? 'bg-black text-[#c5a880]' : 'bg-neutral-800 text-neutral-400'
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Sidebar Footer */}
        <div className="p-4 border-t border-neutral-800/80 space-y-3">
          <div className="p-3 bg-[#111111] border border-neutral-800/60 rounded text-[11px] font-mono">
            <div className="flex justify-between items-center text-neutral-400 mb-1">
              <span>Branch Quota:</span>
              <span className="font-bold text-white">{quotas.branches.current} / {quotas.branches.max}</span>
            </div>
            <div className="w-full bg-neutral-900 h-1 rounded-full overflow-hidden">
              <div
                className={`h-full ${quotas.branches.current >= quotas.branches.max ? 'bg-amber-500' : 'bg-[#c5a880]'}`}
                style={{ width: `${Math.min(100, (quotas.branches.current / quotas.branches.max) * 100)}%` }}
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-1">
            <div className="flex items-center space-x-2">
              <div className="w-7 h-7 rounded-full bg-neutral-800 border border-neutral-700 flex items-center justify-center text-xs font-serif text-[#c5a880]">
                {org.ownerName?.[0] || currentUser?.name?.[0] || 'O'}
              </div>
              <div className="truncate max-w-[110px]">
                <p className="text-xs font-semibold text-white truncate">{org.ownerName || currentUser?.name}</p>
                <p className="text-[10px] text-neutral-500 font-mono">{currentUser?.role || 'Gym Owner'}</p>
              </div>
            </div>
            <button
              onClick={handleLogout}
              className="p-1.5 text-neutral-400 hover:text-rose-400 transition-colors"
              title="Logout"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Backdrop for mobile sidebar */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-black/80 md:hidden backdrop-blur-sm"
        />
      )}

      {/* 2. MAIN CONTENT AREA */}
      <div className="flex-1 min-w-0 w-full md:pl-64 flex flex-col min-h-screen">
        
        {/* Top Navbar */}
        <header className="sticky top-0 z-20 h-16 bg-[#090909]/95 backdrop-blur-md border-b border-neutral-800/80 px-3 sm:px-8 flex items-center justify-between gap-2">
          <div className="flex items-center space-x-2 sm:space-x-3 min-w-0">
            <button
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="p-2 text-neutral-400 hover:text-white md:hidden shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-lg font-serif text-white tracking-wide flex items-center space-x-2 min-w-0">
                <span className="truncate max-w-[125px] sm:max-w-none">{org.name || 'Private Sanctuary'}</span>
                <span className="hidden sm:inline-block shrink-0 px-2 py-0.5 text-[9px] font-mono tracking-widest uppercase bg-[#c5a880]/10 border border-[#c5a880]/30 text-[#c5a880]">
                  {subscription?.planName || 'STARTER'} TIER
                </span>
              </h2>
            </div>
          </div>

          <div className="flex items-center space-x-1.5 sm:space-x-4 shrink-0">
            <button
              onClick={() => setShowUpgradeModal(true)}
              className="px-2.5 sm:px-3.5 py-1.5 bg-[#c5a880] hover:bg-[#d8be98] text-black font-mono text-[10px] sm:text-[11px] uppercase tracking-wider font-semibold flex items-center space-x-1 sm:space-x-1.5 transition-all shadow-md shadow-[#c5a880]/10 whitespace-nowrap"
            >
              <Zap className="w-3.5 h-3.5 shrink-0" />
              <span>UPGRADE PLAN</span>
            </button>
            <button
              onClick={loadAllTenantData}
              className="p-2 bg-[#121212] hover:bg-neutral-800 border border-neutral-800 text-neutral-300 transition-colors shrink-0"
              title="Refresh Dashboard"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
            <a
              href={APP_CONFIG.VISITOR_APP_URL}
              target="_blank"
              rel="noreferrer"
              className="hidden sm:inline-flex px-3 py-1.5 border border-neutral-800 hover:border-neutral-700 text-neutral-400 hover:text-white text-[11px] font-mono uppercase tracking-wider transition-colors"
            >
              PUBLIC SITE
            </a>
            <button
              onClick={handleLogout}
              className="px-2.5 sm:px-3 py-1.5 border border-rose-500/40 bg-rose-950/20 hover:bg-rose-900/40 text-rose-300 hover:text-white text-[10px] sm:text-[11px] font-mono uppercase tracking-wider transition-all flex items-center space-x-1 sm:space-x-1.5 shadow-sm whitespace-nowrap"
              title="Sign Out of Gym Owner Portal"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span>LOGOUT</span>
            </button>
          </div>
        </header>

        {/* Dashboard Content Container */}
        <main className="p-4 sm:p-8 flex-1 min-w-0 space-y-8 max-w-7xl w-full mx-auto">

          {/* TAB 1: OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-8">
              
              {/* High-Level SaaS Metrics Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-[#0b0b0b] border border-neutral-800 p-5 space-y-1 relative overflow-hidden">
                  <span className="text-[10px] font-mono text-neutral-500 uppercase tracking-widest block">
                    ACTIVE BRANCHES
                  </span>
                  <div className="flex items-baseline justify-between">
                    <p className="text-3xl font-serif text-white">{branches.filter(b => b.isActive !== false).length}</p>
                    <span className="text-xs font-mono text-neutral-400">Quota: {quotas.branches.max}</span>
                  </div>
                  <div className="text-[11px] text-neutral-400 font-mono flex items-center space-x-1 pt-1">
                    <Building2 className="w-3 h-3 text-[#c5a880]" />
                    <span>{quotas.branches.max - branches.length} slots available</span>
                  </div>
                </div>

                <div className="bg-[#0b0b0b] border border-neutral-800 p-5 space-y-1 relative overflow-hidden">
                  <span className="text-[10px] font-mono text-neutral-500 uppercase tracking-widest block">
                    COACHES & TRAINERS
                  </span>
                  <div className="flex items-baseline justify-between">
                    <p className="text-3xl font-serif text-[#c5a880]">{trainers.length}</p>
                    <span className="text-xs font-mono text-neutral-400">Limit: {quotas.trainers.max}</span>
                  </div>
                  <div className="text-[11px] text-neutral-400 font-mono flex items-center space-x-1 pt-1">
                    <Dumbbell className="w-3 h-3 text-[#c5a880]" />
                    <span>{trainers.filter(t => t.isActive).length} active on floor</span>
                  </div>
                </div>

                <div className="bg-[#0b0b0b] border border-neutral-800 p-5 space-y-1 relative overflow-hidden">
                  <span className="text-[10px] font-mono text-neutral-500 uppercase tracking-widest block">
                    REGISTERED CLIENTELE
                  </span>
                  <div className="flex items-baseline justify-between">
                    <p className="text-3xl font-serif text-white">{members.length}</p>
                    <span className="text-xs font-mono text-neutral-400">Cap: {quotas.members.max}</span>
                  </div>
                  <div className="text-[11px] text-emerald-400 font-mono flex items-center space-x-1 pt-1">
                    <Users className="w-3 h-3" />
                    <span>{members.filter(m => m.membership?.status === 'Active').length} active memberships</span>
                  </div>
                </div>

                <div className="bg-[#0b0b0b] border border-neutral-800 p-5 space-y-1 relative overflow-hidden">
                  <span className="text-[10px] font-mono text-neutral-500 uppercase tracking-widest block">
                    MONTHLY ESTIMATED INFLOW
                  </span>
                  <div className="flex items-baseline justify-between">
                    <p className="text-3xl font-serif text-emerald-400">₹{(members.length * 2500).toLocaleString('en-IN')}</p>
                    <span className="text-[10px] font-mono text-neutral-500 uppercase">RUN-RATE</span>
                  </div>
                  <div className="text-[11px] text-neutral-400 font-mono pt-1">
                    Based on ₹2,500 standard client dues
                  </div>
                </div>
              </div>

              {/* Branch Performance Overview Table */}
              <div className="bg-[#0b0b0b] border border-neutral-800 p-4 sm:p-6 space-y-4">
                <div className="flex justify-between items-center gap-3 border-b border-neutral-800 pb-3">
                  <div className="min-w-0">
                    <h3 className="font-serif text-lg text-white">Branch-Wise Operational Footprint</h3>
                    <p className="text-xs text-neutral-400 font-mono">Performance across physical facilities</p>
                  </div>
                  <button
                    onClick={() => setActiveTab('branches')}
                    className="text-xs font-mono text-[#c5a880] hover:underline flex items-center space-x-1 shrink-0 whitespace-nowrap"
                  >
                    <span>MANAGE ALL</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Mobile Card View */}
                <div className="md:hidden space-y-3">
                  {branches.length === 0 ? (
                    <p className="py-6 text-center text-xs font-mono text-neutral-500">
                      No branches commissioned yet. Commission your first branch in Branch Management.
                    </p>
                  ) : (
                    branches.map((b) => (
                      <div key={b._id} className="bg-[#111] border border-neutral-800 p-3.5 space-y-2 text-xs font-mono">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <span className="text-[#c5a880] font-bold block">{b.branchCode || 'BR-MAIN'}</span>
                            <span className="text-white font-sans font-semibold text-sm block truncate">{b.name}</span>
                            <span className="text-neutral-400 text-[11px] block truncate">{b.address || b.location}</span>
                          </div>
                          <span
                            className={`px-2 py-0.5 text-[9px] uppercase font-bold shrink-0 ${
                              b.isActive !== false
                                ? 'bg-emerald-950/60 text-emerald-400 border border-emerald-800/40'
                                : 'bg-amber-950/60 text-amber-400 border border-amber-800/40'
                            }`}
                          >
                            {b.isActive !== false ? 'ACTIVE' : 'MAINTENANCE'}
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-2 pt-2 border-t border-neutral-800/80 text-center">
                          <div>
                            <span className="text-[9px] text-neutral-500 block">COACHES</span>
                            <span className="text-white font-bold">
                              {b.trainersCount ?? trainers.filter(t => String(t.branch?._id || t.branch) === String(b._id)).length}
                            </span>
                          </div>
                          <div>
                            <span className="text-[9px] text-neutral-500 block">MEMBERS</span>
                            <span className="text-white font-bold">
                              {b.membersCount ?? members.filter(m => String(m.assignedBranch?._id || m.assignedBranch) === String(b._id)).length}
                            </span>
                          </div>
                          <div>
                            <span className="text-[9px] text-neutral-500 block">CAPACITY</span>
                            <span className="text-neutral-300">{b.capacity || 150}</span>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Desktop Table View */}
                <div className="hidden md:block overflow-x-auto w-full">
                  <table className="w-full min-w-[640px] text-left text-xs font-mono">
                    <thead className="bg-[#121212] uppercase text-neutral-400 text-[10px] tracking-wider border-b border-neutral-800 whitespace-nowrap">
                      <tr>
                        <th className="py-2.5 px-3">Code / Branch Name</th>
                        <th className="py-2.5 px-3">Location</th>
                        <th className="py-2.5 px-3 text-center">Coaches</th>
                        <th className="py-2.5 px-3 text-center">Members</th>
                        <th className="py-2.5 px-3 text-center">Capacity</th>
                        <th className="py-2.5 px-3 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-900">
                      {branches.length === 0 ? (
                        <tr>
                          <td colSpan="6" className="py-8 text-center text-neutral-500">
                            No branches commissioned yet. Commission your first branch in Branch Management.
                          </td>
                        </tr>
                      ) : (
                        branches.map((b) => (
                          <tr key={b._id} className="hover:bg-neutral-900/40">
                            <td className="py-3 px-3">
                              <span className="text-[#c5a880] font-bold block">{b.branchCode || 'BR-MAIN'}</span>
                              <span className="text-white font-sans font-semibold">{b.name}</span>
                            </td>
                            <td className="py-3 px-3 text-neutral-400 truncate max-w-xs">
                              {b.address || b.location}
                            </td>
                            <td className="py-3 px-3 text-center text-neutral-300">
                              {b.trainersCount ?? trainers.filter(t => String(t.branch?._id || t.branch) === String(b._id)).length}
                            </td>
                            <td className="py-3 px-3 text-center text-neutral-300">
                              {b.membersCount ?? members.filter(m => String(m.assignedBranch?._id || m.assignedBranch) === String(b._id)).length}
                            </td>
                            <td className="py-3 px-3 text-center text-neutral-400">
                              {b.capacity || 150}
                            </td>
                            <td className="py-3 px-3 text-center">
                              <span
                                className={`px-2 py-0.5 text-[9px] uppercase font-bold ${
                                  b.isActive !== false
                                    ? 'bg-emerald-950/60 text-emerald-400 border border-emerald-800/40'
                                    : 'bg-amber-950/60 text-amber-400 border border-amber-800/40'
                                }`}
                              >
                                {b.isActive !== false ? 'ACTIVE' : 'MAINTENANCE'}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Recent Activity Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Recent Member Registrations */}
                <div className="bg-[#0b0b0b] border border-neutral-800 p-6 space-y-4">
                  <div className="flex justify-between items-center border-b border-neutral-800 pb-3">
                    <h4 className="font-serif text-base text-white">Recent Member Admissions</h4>
                    <button onClick={() => setActiveTab('members')} className="text-xs text-[#c5a880] font-mono hover:underline">
                      VIEW ALL
                    </button>
                  </div>
                  <div className="space-y-3 font-mono text-xs">
                    {members.slice(0, 5).map((m) => (
                      <div key={m._id} className="flex justify-between items-center p-2.5 bg-[#101010] border border-neutral-800/60 rounded">
                        <div>
                          <p className="font-sans font-semibold text-white">{m.name}</p>
                          <p className="text-[10px] text-neutral-400">{m.memberId || 'QNX-MEM'} • {m.email}</p>
                        </div>
                        <span className="px-2 py-0.5 text-[9px] bg-emerald-950/60 text-emerald-400 border border-emerald-800/40">
                          {m.membership?.status || 'Active'}
                        </span>
                      </div>
                    ))}
                    {members.length === 0 && <p className="text-neutral-500 py-4 text-center">No member records yet.</p>}
                  </div>
                </div>

                {/* SaaS Subscription Ledger Summary */}
                <div className="bg-[#0b0b0b] border border-neutral-800 p-6 space-y-4">
                  <div className="flex justify-between items-center border-b border-neutral-800 pb-3">
                    <h4 className="font-serif text-base text-white">SaaS Subscription & Invoices</h4>
                    <button onClick={() => setActiveTab('billing')} className="text-xs text-[#c5a880] font-mono hover:underline">
                      LEDGER
                    </button>
                  </div>
                  <div className="space-y-3 font-mono text-xs">
                    {invoices.slice(0, 5).map((inv) => (
                      <div key={inv._id} className="flex justify-between items-center p-2.5 bg-[#101010] border border-neutral-800/60 rounded">
                        <div>
                          <p className="font-bold text-[#c5a880]">{inv.invoiceNumber}</p>
                          <p className="text-[10px] text-neutral-400">{new Date(inv.createdAt).toLocaleDateString()} • {inv.subscriptionDetails?.planName}</p>
                        </div>
                        <div className="text-right">
                          <p className="font-bold text-white">₹{inv.pricing?.totalPayable?.toLocaleString('en-IN')}</p>
                          <span className="text-[9px] text-emerald-400 uppercase font-bold">{inv.status}</span>
                        </div>
                      </div>
                    ))}
                    {invoices.length === 0 && <p className="text-neutral-500 py-4 text-center">No invoices accrued yet.</p>}
                  </div>
                </div>
              </div>

            </div>
          )}

          {/* TAB 2: BRANCH MANAGEMENT */}
          {activeTab === 'branches' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-neutral-800 pb-4">
                <div>
                  <h3 className="text-xl font-serif text-white">Sanctuary Branches</h3>
                  <p className="text-xs font-mono text-neutral-400">
                    Using {quotas.branches.current} of {quotas.branches.max} permitted branches.
                  </p>
                </div>
                <div className="flex items-center space-x-3">
                  {quotas.branches.current >= quotas.branches.max && (
                    <button
                      onClick={() => setShowUpgradeModal(true)}
                      className="px-3.5 py-2 bg-amber-500/10 border border-amber-500/40 text-amber-400 text-xs font-mono uppercase tracking-wider flex items-center space-x-1.5"
                    >
                      <Zap className="w-3.5 h-3.5" />
                      <span>UPGRADE TO ADD MORE</span>
                    </button>
                  )}
                  <button
                    onClick={() => setShowAddBranchModal(true)}
                    disabled={quotas.branches.current >= quotas.branches.max}
                    className="px-4 py-2 bg-[#c5a880] hover:bg-[#d8be98] text-black font-mono text-xs uppercase tracking-widest font-semibold flex items-center space-x-1.5 transition-colors disabled:opacity-40"
                  >
                    <Plus className="w-4 h-4" />
                    <span>COMMISSION BRANCH</span>
                  </button>
                </div>
              </div>

              {/* TWO PREREQUISITES BANNER: 1. SUPER ADMIN APPROVAL + 2. SAAS SUBSCRIPTION */}
              {(() => {
                const isOrgSubActive = subscription?.status === 'Active' || org?.subscriptionStatus === 'ACTIVE' || org?.status === 'Active';
                const hasApprovedBranch = branches.some((b) => b.verificationStatus === 'APPROVED' || b.verificationStatus === 'ACTIVE');
                const isFullyCertified = isOrgSubActive && hasApprovedBranch;

                return (
                  <div className="p-5 bg-[#0e0e0e] border border-white/10 rounded-sm shadow-xl space-y-4 font-mono">
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 border-b border-white/10 pb-3">
                      <div>
                        <div className="flex items-center space-x-2 text-white">
                          <Shield className="w-4 h-4 text-[#c5a880]" />
                          <span className="text-xs uppercase font-bold tracking-wider">
                            PLATFORM ACTIVATION & CERTIFICATION STATUS
                          </span>
                        </div>
                        <p className="text-[11px] text-neutral-400 mt-0.5 font-light">
                          Your dedicated gym visitor website and front-counter QR codes require both Super Admin approval and an active SaaS platform subscription.
                        </p>
                      </div>
                      <span
                        className={`px-3 py-1 text-[10px] uppercase font-bold tracking-widest rounded-full border ${
                          isFullyCertified
                            ? 'bg-emerald-950/80 border-emerald-500/50 text-emerald-400'
                            : 'bg-amber-950/80 border-amber-500/50 text-amber-300'
                        }`}
                      >
                        {isFullyCertified ? '● FULLY CERTIFIED & LIVE' : '○ ACTIVATION IN PROGRESS'}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* Prerequisite 1: Super Admin Approval */}
                      <div className="p-4 bg-[#141414] border border-white/5 rounded space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] text-neutral-400 uppercase tracking-widest">
                            STEP 1: SUPER ADMIN APPROVAL
                          </span>
                          {hasApprovedBranch ? (
                            <span className="px-2 py-0.5 bg-emerald-950 text-emerald-400 border border-emerald-500/40 text-[9px] font-bold uppercase rounded">
                              APPROVED
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 bg-amber-950 text-amber-300 border border-amber-500/40 text-[9px] font-bold uppercase rounded">
                              UNDER REVIEW
                            </span>
                          )}
                        </div>
                        <h4 className="text-sm font-serif text-white">
                          Facility Dossier &amp; Open Territory Policy
                        </h4>
                        <p className="text-[11px] text-neutral-400 leading-relaxed font-light">
                          {hasApprovedBranch
                            ? 'Super Admin has verified your facility documents. No KM distance restrictions apply — launch branches anywhere.'
                            : 'Your gym documents are currently being audited by Super Admin luxury concierge.'}
                        </p>
                      </div>

                      {/* Prerequisite 2: SaaS Platform Subscription */}
                      <div className="p-4 bg-[#141414] border border-white/5 rounded space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] text-neutral-400 uppercase tracking-widest">
                            STEP 2: SAAS PLATFORM SUBSCRIPTION
                          </span>
                          {isOrgSubActive ? (
                            <span className="px-2 py-0.5 bg-emerald-950 text-emerald-400 border border-emerald-500/40 text-[9px] font-bold uppercase rounded">
                              ACTIVE LICENSE
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 bg-red-950 text-red-400 border border-red-500/40 text-[9px] font-bold uppercase rounded">
                              SUBSCRIPTION REQUIRED
                            </span>
                          )}
                        </div>
                        <h4 className="text-sm font-serif text-white">
                          {subscription?.planName || 'QNOX Platform License'}
                        </h4>
                        <p className="text-[11px] text-neutral-400 leading-relaxed font-light">
                          {isOrgSubActive
                            ? `Active subscription enables turnstile check-ins, member invoicing, and your custom visitor microsite.`
                            : 'Select a monthly/yearly SaaS plan to activate your public website, counter QR codes, and member management.'}
                        </p>
                        {!isOrgSubActive && (
                          <button
                            type="button"
                            onClick={() => setShowUpgradeModal(true)}
                            className="mt-2 px-3 py-1.5 bg-[#c5a880] hover:bg-white text-black text-[10px] font-bold uppercase tracking-wider rounded transition flex items-center space-x-1 cursor-pointer"
                          >
                            <Zap className="w-3 h-3" />
                            <span>ACTIVATE SAAS SUBSCRIPTION</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Dedicated Visitor Page & QR Showcase Banner */}
              {branches.length > 0 && (
                <div className="p-5 bg-gradient-to-r from-[#121212] via-[#171410] to-[#121212] border border-[#c5a880]/40 rounded-sm shadow-xl space-y-3 font-mono">
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                    <div className="space-y-1">
                      <div className="flex items-center space-x-2 text-[#c5a880]">
                        <QrCode className="w-4 h-4" />
                        <span className="text-xs uppercase font-bold tracking-wider">
                          YOUR DEDICATED GYM VISITOR PAGE & COUNTER QR CODES
                        </span>
                      </div>
                      <p className="text-[11px] text-neutral-300 font-light">
                        Customers scanning your QR code or opening your link will see <strong>ONLY your gym</strong>, without seeing any other gyms. All memberships bought go directly to your branch.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-white/10">
                    {branches.map((b) => {
                      const cleanSlug = b.subdomain || b.slug || b._id;
                      const subdomainDomain = b.websiteUrl || `https://${cleanSlug}.qnox.com`;
                      const publicUrl = `${APP_CONFIG.VISITOR_APP_URL}/gym/${cleanSlug}`;
                      const isBranchApproved = (b.verificationStatus === 'APPROVED' || b.verificationStatus === 'ACTIVE') && b.isActive !== false && b.operationalStatus !== 'SUSPENDED';
                      const isSubActive = subscription?.status === 'Active' || org?.subscriptionStatus === 'ACTIVE' || org?.status === 'Active';
                      const isPublished = b.publicationStatus === 'PUBLISHED';
                      const isSuspended = b.operationalStatus === 'SUSPENDED' || b.publicationStatus === 'SUSPENDED';
                      const isUnlocked = isBranchApproved && isSubActive && isPublished && !isSuspended && (b.readiness?.canPublish !== false);

                      return (
                        <div key={b._id} className="p-3 bg-[#0a0a0a] border border-white/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
                          <div className="truncate w-full sm:w-auto">
                            <div className="flex items-center space-x-2">
                              <span className="text-white font-bold block truncate">{b.name}</span>
                              <span className={`px-1.5 py-0.2 text-[9px] uppercase font-bold rounded ${
                                isSuspended
                                  ? 'bg-rose-950 text-rose-300 border border-rose-500/40'
                                  : isUnlocked
                                  ? 'bg-emerald-950 text-emerald-400 border border-emerald-500/40'
                                  : b.publicationStatus === 'READY_TO_PUBLISH'
                                  ? 'bg-sky-950 text-sky-300 border border-sky-500/40'
                                  : b.publicationStatus === 'UNPUBLISHED'
                                  ? 'bg-neutral-900 text-neutral-300 border border-neutral-600'
                                  : 'bg-amber-950 text-amber-300 border border-amber-500/40'
                              }`}>
                                {isSuspended
                                  ? 'SUSPENDED'
                                  : isUnlocked
                                  ? 'PUBLISHED LIVE'
                                  : b.publicationStatus === 'READY_TO_PUBLISH'
                                  ? 'READY TO PUBLISH'
                                  : b.publicationStatus === 'UNPUBLISHED'
                                  ? 'UNPUBLISHED'
                                  : isBranchApproved
                                  ? 'DRAFT'
                                  : b.verificationStatus === 'REJECTED'
                                  ? 'REJECTED'
                                  : 'PENDING VERIFICATION'}
                              </span>
                            </div>
                            <span className="text-[#c5a880] text-[10px] truncate block mt-0.5 font-semibold">{subdomainDomain}</span>
                            <span className="text-neutral-500 text-[10px] truncate block">{publicUrl}</span>
                            {!isUnlocked && (
                              <span className="text-[10px] text-amber-400/90 block mt-0.5">
                                {!isBranchApproved && !isSubActive
                                  ? 'Requires Super Admin Approval & Active SaaS Subscription'
                                  : !isBranchApproved
                                  ? 'Awaiting Super Admin Branch Approval'
                                  : 'Website Created! Customize details & click Publish in Website Studio'}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center space-x-1.5 shrink-0">
                            {isUnlocked ? (
                              <>
                                <button
                                  onClick={() => {
                                    navigator.clipboard?.writeText(publicUrl);
                                    showToast({ type: 'success', message: `Copied visitor link for ${b.name}!` });
                                  }}
                                  className="px-2.5 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-white rounded text-[10px] flex items-center space-x-1 cursor-pointer"
                                  title="Copy Visitor URL"
                                >
                                  <Copy className="w-3 h-3 text-[#c5a880]" />
                                  <span>Copy</span>
                                </button>
                                <a
                                  href={publicUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="px-2.5 py-1.5 bg-[#c5a880]/20 hover:bg-[#c5a880]/30 text-[#c5a880] rounded text-[10px] flex items-center space-x-1 font-bold cursor-pointer"
                                  title="Open Visitor Page"
                                >
                                  <ExternalLink className="w-3 h-3" />
                                  <span>Open</span>
                                </a>
                                <button
                                  onClick={() => setQrModalBranch(b)}
                                  className="px-2.5 py-1.5 bg-[#c5a880] hover:bg-white text-black rounded text-[10px] flex items-center space-x-1 font-bold cursor-pointer"
                                  title="Show QR Code"
                                >
                                  <QrCode className="w-3 h-3" />
                                  <span>QR</span>
                                </button>
                              </>
                            ) : (
                              <>
                                {isBranchApproved && (
                                  <button
                                    onClick={() => {
                                      handleSelectWebsiteBranch(b._id);
                                      setActiveTab('website');
                                    }}
                                    className="px-3 py-1.5 bg-[#c5a880] hover:bg-white text-black rounded text-[10px] flex items-center space-x-1 font-bold cursor-pointer"
                                  >
                                    <Sparkles className="w-3 h-3" />
                                    <span>Customize & Publish</span>
                                  </button>
                                )}
                                {!isBranchApproved && (
                                  <button
                                    onClick={() => {
                                      if (!isSubActive) setShowUpgradeModal(true);
                                      else showToast({ type: 'info', message: 'Facility is undergoing verification by Super Admin.' });
                                    }}
                                    className="px-3 py-1.5 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 rounded text-[10px] flex items-center space-x-1 font-bold cursor-pointer"
                                  >
                                    <Lock className="w-3 h-3" />
                                    <span>{!isSubActive ? 'Activate SaaS' : 'Under Review'}</span>
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Branches Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {branches.map((b) => {
                  const isSuspended = b.operationalStatus === 'SUSPENDED' || b.publicationStatus === 'SUSPENDED';
                  const isVerified = (b.verificationStatus === 'APPROVED' || b.verificationStatus === 'ACTIVE') && b.isActive !== false && !isSuspended;
                  const isPendingVerif = b.verificationStatus === 'PENDING_VERIFICATION' || b.verificationStatus === 'TERRITORY_REVIEW';
                  const isChangesRequested = b.verificationStatus === 'CHANGES_REQUESTED';
                  const isRejected = b.verificationStatus === 'REJECTED';
                  const isSetupComplete = b.setupChecklist?.completed;
                  const isPublished = isVerified && b.publicationStatus === 'PUBLISHED' && (b.readiness?.canPublish !== false);
                  const isReadyToPublish = isVerified && !isPublished && (b.publicationStatus === 'READY_TO_PUBLISH' || b.readiness?.canPublish);
                  const isLiveOpen = b.liveStatus === 'OPEN';

                  return (
                    <div key={b._id} className="bg-[#0b0b0b] border border-neutral-800 overflow-hidden flex flex-col justify-between group relative">
                      <div>
                        <div className="h-44 bg-neutral-900 relative overflow-hidden">
                          <img
                            src={resolveMediaUrl(b.heroImage, DEFAULT_GYM_HERO_FALLBACK)}
                            alt={b.name}
                            onError={(e) => handleMediaError(e, DEFAULT_GYM_HERO_FALLBACK)}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                          />
                          <div className="absolute top-3 left-3 px-2 py-0.5 bg-black/80 border border-neutral-700 text-[10px] font-mono text-[#c5a880] font-bold">
                            {b.branchCode || 'BR-MAIN'}
                          </div>
                          <div className="absolute top-3 right-3 flex items-center space-x-1.5">
                            {/* Live Dynamic Status Badge */}
                            <span className={`px-2 py-0.5 text-[10px] font-mono font-bold flex items-center space-x-1 ${
                              isLiveOpen && !isSuspended
                                ? 'bg-emerald-950/90 text-emerald-300 border border-emerald-500/50'
                                : 'bg-neutral-950/90 text-neutral-400 border border-neutral-700'
                            }`}>
                              <span className={`w-1.5 h-1.5 rounded-full ${isLiveOpen && !isSuspended ? 'bg-emerald-400 animate-pulse' : 'bg-neutral-500'}`} />
                              <span>{isLiveOpen && !isSuspended ? 'LIVE: OPEN' : 'LIVE: CLOSED'}</span>
                            </span>
                          </div>
                          <div className="absolute bottom-2 left-2 px-2 py-0.5 bg-black/80 border border-neutral-700 text-[9px] font-mono text-neutral-300 uppercase">
                            Type: {b.branchType || 'Standard'}
                          </div>
                        </div>

                        <div className="p-5 space-y-3 font-mono">
                          <div className="flex justify-between items-start">
                            <div>
                              <h4 className="font-serif text-lg text-white font-bold">{b.name}</h4>
                              <p className="text-[11px] text-neutral-400 flex items-center space-x-1 mt-0.5">
                                <MapPin className="w-3.5 h-3.5 text-[#c5a880] shrink-0" />
                                <span className="truncate max-w-[200px]">{b.address || b.location}</span>
                              </p>
                            </div>
                          </div>

                          {/* 3 Strictly Independent Lifecycle Statuses */}
                          <div className="p-2.5 bg-[#121212] border border-neutral-800 space-y-1.5 text-[10px]">
                            <div className="flex items-center justify-between">
                              <span className="text-neutral-500 uppercase">Verification:</span>
                              <span className={`px-1.5 py-0.2 rounded font-bold uppercase ${
                                isVerified
                                  ? 'bg-emerald-950 text-emerald-400 border border-emerald-800/60'
                                  : isPendingVerif
                                  ? 'bg-amber-950 text-amber-300 border border-amber-800/60'
                                  : isChangesRequested
                                  ? 'bg-orange-950 text-orange-400 border border-orange-800/60'
                                  : isRejected
                                  ? 'bg-rose-950 text-rose-400 border border-rose-800/60'
                                  : 'bg-neutral-800 text-neutral-400'
                              }`}>
                                {b.verificationStatus || 'DRAFT'}
                              </span>
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="text-neutral-500 uppercase">Operational:</span>
                              <span className={`px-1.5 py-0.2 rounded font-bold uppercase ${
                                isSuspended
                                  ? 'bg-rose-950 text-rose-300 border border-rose-700 font-bold'
                                  : b.operationalStatus === 'ACTIVE'
                                  ? 'bg-emerald-950 text-emerald-300 border border-emerald-800/60'
                                  : 'bg-neutral-800 text-neutral-400'
                              }`}>
                                {b.operationalStatus || 'INACTIVE'}
                              </span>
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="text-neutral-500 uppercase">Public Website:</span>
                              <span className={`px-1.5 py-0.2 rounded font-bold uppercase ${
                                isPublished
                                  ? 'bg-emerald-950 text-emerald-300 border border-emerald-500/50'
                                  : isReadyToPublish
                                  ? 'bg-sky-950 text-sky-300 border border-sky-500/50'
                                  : 'bg-neutral-800 text-neutral-400'
                              }`}>
                                {b.publicationStatus || 'DRAFT'}
                              </span>
                            </div>
                          </div>

                          {/* Changes Requested Warning Box */}
                          {isChangesRequested && b.changeRequestNotes && (
                            <div className="p-2.5 bg-orange-950/40 border border-orange-500/40 text-orange-200 text-[10px] space-y-1">
                              <span className="font-bold flex items-center space-x-1">
                                <AlertTriangle className="w-3.5 h-3.5 text-orange-400" />
                                <span>Super Admin Requested Corrections:</span>
                              </span>
                              <p className="leading-relaxed">{b.changeRequestNotes}</p>
                              <button
                                onClick={() => setEditingBranch({ ...b })}
                                className="mt-1 text-orange-300 underline font-bold"
                              >
                                Revise Branch Details &rarr;
                              </button>
                            </div>
                          )}

                          {/* Suspension Alert Box */}
                          {isSuspended && (
                            <div className="p-2.5 bg-rose-950/40 border border-rose-500/40 text-rose-200 text-[10px] space-y-1">
                              <span className="font-bold flex items-center space-x-1">
                                <AlertCircle className="w-3.5 h-3.5 text-rose-400" />
                                <span>Branch Suspended by Platform Admin</span>
                              </span>
                              <p className="leading-relaxed">{b.suspensionReason || 'Compliance review pending.'}</p>
                            </div>
                          )}

                          {/* Key Statistics Bar */}
                          <div className="grid grid-cols-2 gap-2 text-xs p-2 bg-[#101010] border border-neutral-800/60 rounded">
                            <div>
                              <span className="text-[10px] text-neutral-500 block">COACHES</span>
                              <span className="text-white font-bold">{b.trainersCount ?? 0}</span>
                            </div>
                            <div>
                              <span className="text-[10px] text-neutral-500 block">CLIENTELE</span>
                              <span className="text-white font-bold">{b.membersCount ?? 0}</span>
                            </div>
                          </div>

                          {/* Workflow Action Bar */}
                          <div className="pt-1">
                            {isVerified && !isSetupComplete && (
                              <button
                                onClick={() => handleOpenSetupWizard(b)}
                                className="w-full py-2 bg-gradient-to-r from-amber-600 to-amber-500 text-black font-bold uppercase text-[10px] tracking-wider rounded flex items-center justify-center space-x-1.5 shadow"
                              >
                                <span>CONFIGURE SETUP (STEP 5)</span>
                                <ChevronRight className="w-3.5 h-3.5" />
                              </button>
                            )}

                            {isSetupComplete && isReadyToPublish && (
                              <button
                                onClick={() => handleOpenPublishPreview(b)}
                                className="w-full py-2 bg-gradient-to-r from-sky-600 to-blue-600 hover:from-sky-500 hover:to-blue-500 text-white font-bold uppercase text-[10px] tracking-wider rounded flex items-center justify-center space-x-1.5 shadow"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>PREVIEW & PUBLISH TO WEBSITE</span>
                              </button>
                            )}

                            {isPublished && (
                              <div className="flex items-center space-x-2">
                                <a
                                  href={`${APP_CONFIG.VISITOR_APP_URL}/gym/${b.slug || b._id}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="flex-1 py-1.5 bg-emerald-950/80 hover:bg-emerald-900 border border-emerald-500/40 text-emerald-300 font-bold uppercase text-[10px] tracking-wider rounded text-center flex items-center justify-center space-x-1"
                                >
                                  <span>VIEW LIVE</span>
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                                <button
                                  onClick={() => handleUnpublishBranch(b._id)}
                                  className="px-2.5 py-1.5 bg-neutral-900 hover:bg-neutral-800 text-neutral-300 text-[10px] uppercase rounded border border-neutral-700"
                                  title="Hide from public listing"
                                >
                                  UNPUBLISH
                                </button>
                              </div>
                            )}

                            {b.publicationStatus === 'UNPUBLISHED' && (
                              <button
                                onClick={() => handlePublishBranch(b._id)}
                                className="w-full py-2 bg-emerald-700 hover:bg-emerald-600 text-white font-bold uppercase text-[10px] tracking-wider rounded"
                              >
                                REPUBLISH TO WEBSITE
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="p-3 bg-[#0e0e0e] border-t border-neutral-800/80 flex items-center justify-between text-xs font-mono">
                        <button
                          onClick={() => handleToggleBranchStatus(b._id)}
                          className="text-neutral-400 hover:text-white transition-colors text-[11px]"
                        >
                          {b.isActive !== false ? 'Deactivate Ops' : 'Activate Ops'}
                        </button>
                        <div className="flex items-center space-x-2">
                          <button
                            onClick={() => setEditingBranch({ ...b })}
                            className="p-1.5 text-[#c5a880] hover:text-white transition-colors"
                            title="Edit Branch Information"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteBranch(b._id)}
                            className="p-1.5 text-red-400 hover:text-red-300 transition-colors"
                            title="Decommission Branch"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 2.5: VISITOR WEBSITE CUSTOMIZATION STUDIO & PUBLICATION CHECKS */}
          {activeTab === 'website' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-neutral-800 pb-4">
                <div>
                  <span className="text-[10px] font-mono tracking-widest uppercase text-[#c5a880]">
                    STEP 6 - 8 • AUTO-CREATED VISITOR WEBSITE & PUBLICATION CHECKS
                  </span>
                  <h3 className="text-2xl font-serif text-white">Visitor Website Studio</h3>
                </div>
                {branches.length > 0 && (
                  <select
                    value={selectedWebsiteBranchId}
                    onChange={(e) => handleSelectWebsiteBranch(e.target.value)}
                    className="bg-[#121212] border border-[#c5a880]/40 px-4 py-2 text-xs font-mono text-white focus:outline-none"
                  >
                    {branches.map((b) => (
                      <option key={b._id} value={b._id}>
                        {b.name} ({b.subdomain || b.slug}.qnox.com)
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {branches.length === 0 ? (
                <div className="bg-[#0b0b0b] border border-dashed border-neutral-700 p-10 text-center space-y-3">
                  <Building2 className="w-10 h-10 text-[#c5a880] mx-auto" />
                  <h4 className="font-serif text-xl text-white">Submit Your Branch First</h4>
                  <p className="text-xs font-mono text-neutral-400 max-w-md mx-auto">
                    Complete Step 5 by submitting your gym details, location, photos &amp; documents in Branch Setup. Once submitted &amp; approved, your dedicated website (e.g. ironhouse.qnox.com) is automatically created!
                  </p>
                  <button
                    onClick={() => setActiveTab('branches')}
                    className="px-6 py-2.5 bg-[#c5a880] text-black text-xs font-mono font-bold uppercase tracking-wider"
                  >
                    Go to Branch Setup &rarr;
                  </button>
                </div>
              ) : (() => {
                const activeBranch = branches.find((b) => b._id === selectedWebsiteBranchId) || branches[0];
                const readiness = activeBranch?.readiness || { canPublish: false, completedCount: 0, totalCount: 6, checks: [] };
                const cleanSub = activeBranch?.subdomain || activeBranch?.slug || activeBranch?._id;
                const domainUrl = activeBranch?.websiteUrl || `https://${cleanSub}.qnox.com`;
                const previewQuery = activeBranch?.previewToken ? `preview=true&pt=${encodeURIComponent(activeBranch.previewToken)}` : 'preview=true';
                const previewUrl = `${APP_CONFIG.VISITOR_APP_URL}/gym/${cleanSub}?${previewQuery}`;
                const liveUrl = `${APP_CONFIG.VISITOR_APP_URL}/gym/${cleanSub}`;
                const isSuspended = activeBranch?.operationalStatus === 'SUSPENDED' || activeBranch?.publicationStatus === 'SUSPENDED';
                const isApproved = ['APPROVED', 'ACTIVE'].includes(activeBranch?.verificationStatus) && activeBranch?.isActive !== false && !isSuspended;
                const isStrictlyPublished = activeBranch?.publicationStatus === 'PUBLISHED' && readiness.canPublish && isApproved && !isSuspended;
                const canonicalStatus = isSuspended
                  ? 'SUSPENDED'
                  : isStrictlyPublished
                  ? 'PUBLISHED'
                  : ['PENDING_VERIFICATION', 'UNDER_REVIEW', 'TERRITORY_REVIEW', 'CHANGES_REQUESTED'].includes(activeBranch?.verificationStatus)
                  ? 'PENDING_VERIFICATION'
                  : activeBranch?.publicationStatus === 'UNPUBLISHED'
                  ? 'UNPUBLISHED'
                  : readiness.canPublish && isApproved
                  ? 'READY_TO_PUBLISH'
                  : 'DRAFT';

                const previewContainerWidth =
                  websitePreviewDevice === 'mobile'
                    ? 'max-w-[375px] mx-auto'
                    : websitePreviewDevice === 'tablet'
                    ? 'max-w-[680px] mx-auto'
                    : 'w-full';

                const activeFacilitiesList = [
                  websiteForm.cardioEquipment && 'Cardio Suite',
                  websiteForm.weightTraining && 'Weight Floor',
                  websiteForm.personalTraining && 'Personal Training',
                  websiteForm.swimmingPool && 'Lap Pool',
                  websiteForm.steamAndSauna && 'Steam & Sauna',
                  websiteForm.lockerRoom && 'Lockers',
                  websiteForm.showerFacilities && 'Rain Showers',
                  websiteForm.parking && 'Valet / Parking',
                ].filter(Boolean);

                return (
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* Left Column: Website Identity + Publication Checklist */}
                    <div className="space-y-6">
                      <div className="bg-[#0b0b0b] border border-[#c5a880]/40 p-5 space-y-4 font-mono">
                        <div>
                          <span className="text-[10px] uppercase tracking-widest text-emerald-400 font-bold">
                            WEBSITE AUTO-CREATED &bull; {websiteForm.websiteTemplate || 'luxury-obsidian'}
                          </span>
                          <p className="text-lg font-serif text-white mt-1 break-all">{domainUrl}</p>
                          <p className="text-[11px] text-neutral-400 mt-1 break-all">Public URL: {liveUrl}</p>
                          {activeBranch?.websiteDraftSavedAt && (
                            <p className="text-[10px] text-neutral-500 mt-1">
                              Last saved: {new Date(activeBranch.websiteDraftSavedAt).toLocaleString()}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <span className={`px-2.5 py-1 text-[10px] uppercase font-bold border ${
                            canonicalStatus === 'PUBLISHED'
                              ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-400'
                              : canonicalStatus === 'READY_TO_PUBLISH'
                              ? 'bg-sky-950/60 border-sky-500/40 text-sky-300'
                              : canonicalStatus === 'SUSPENDED'
                              ? 'bg-rose-950/60 border-rose-500/40 text-rose-400'
                              : canonicalStatus === 'UNPUBLISHED'
                              ? 'bg-neutral-900 border-neutral-600 text-neutral-300'
                              : 'bg-amber-950/60 border-amber-500/40 text-amber-300'
                          }`}>
                            {canonicalStatus === 'PUBLISHED' ? 'PUBLISHED LIVE' : canonicalStatus.replace(/_/g, ' ')}
                          </span>
                          {activeBranch?.hasUnpublishedDraft && (
                            <span className="px-2 py-1 text-[10px] uppercase font-bold border bg-purple-950/60 border-purple-500/40 text-purple-300">
                              UNPUBLISHED DRAFT CHANGES
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-2 pt-2">
                          <a
                            href={previewUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="py-2.5 bg-[#161616] hover:bg-neutral-800 border border-neutral-700 text-white text-[10px] uppercase font-bold text-center flex items-center justify-center space-x-1.5"
                          >
                            <Eye className="w-3.5 h-3.5 text-[#c5a880]" />
                            <span>Preview Draft</span>
                          </a>

                          {isStrictlyPublished ? (
                            <a
                              href={liveUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="py-2.5 bg-[#c5a880] hover:bg-white text-black text-[10px] uppercase font-bold text-center flex items-center justify-center space-x-1.5"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span>Open Live Site</span>
                            </a>
                          ) : (
                            <button
                              type="button"
                              disabled={!readiness.canPublish || actionLoading || isSuspended}
                              onClick={() => handlePublishBranch(activeBranch._id)}
                              className="py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:bg-neutral-800 disabled:text-neutral-500 text-white text-[10px] uppercase font-bold"
                            >
                              Publish Website
                            </button>
                          )}

                          {isStrictlyPublished && (
                            <button
                              type="button"
                              onClick={() => handleUnpublishBranch(activeBranch._id)}
                              className="col-span-2 py-2 bg-neutral-900 hover:bg-rose-950/50 border border-neutral-700 hover:border-rose-500/40 text-neutral-300 hover:text-rose-300 text-[10px] uppercase font-bold"
                            >
                              Unpublish Website
                            </button>
                          )}
                        </div>
                      </div>

                      {/* System & Super Admin Publication Checks */}
                      <div className="bg-[#0b0b0b] border border-neutral-800 p-5 space-y-4 font-mono">
                        <div className="flex justify-between items-center border-b border-neutral-800 pb-3">
                          <span className="text-xs uppercase font-bold text-white">6 Publication Checks</span>
                          <span className={`text-xs font-bold ${readiness.canPublish ? 'text-emerald-400' : 'text-[#c5a880]'}`}>
                            {readiness.completedCount}/{readiness.totalCount}
                          </span>
                        </div>
                        <div className="space-y-3 text-xs">
                          {(readiness.checks || []).map((chk) => (
                            <div key={chk.key} className="flex items-start space-x-2.5">
                              {chk.passed ? (
                                <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                              ) : (
                                <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                              )}
                              <div>
                                <p className={chk.passed ? 'text-white font-semibold' : 'text-amber-300 font-semibold'}>
                                  {chk.label}
                                </p>
                                <p className="text-[10px] text-neutral-500">{chk.detail}</p>
                              </div>
                            </div>
                          ))}
                        </div>
                        <div className="pt-3 border-t border-neutral-800 flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => setActiveTab('plans')}
                            className="px-2.5 py-1 bg-[#141414] hover:border-[#c5a880] border border-neutral-800 text-[10px] text-[#c5a880] uppercase"
                          >
                            Manage Plans &rarr;
                          </button>
                          <button
                            type="button"
                            onClick={() => setActiveTab('trainers')}
                            className="px-2.5 py-1 bg-[#141414] hover:border-[#c5a880] border border-neutral-800 text-[10px] text-[#c5a880] uppercase"
                          >
                            Manage Trainers &rarr;
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Right Column: Live Multi-Device Preview + Website Customization Form */}
                    <div className="lg:col-span-2 space-y-6">
                      {/* Responsive Live Website Preview */}
                      <div className="bg-[#0b0b0b] border border-neutral-800 p-5 space-y-4 font-mono">
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-800 pb-3">
                          <div>
                            <span className="text-[10px] uppercase tracking-widest text-[#c5a880] block">LIVE PREVIEW RENDERER</span>
                            <h4 className="text-base font-serif text-white">Interactive Website Preview</h4>
                          </div>
                          <div className="inline-flex bg-[#141414] border border-neutral-800 p-1 gap-1">
                            {[
                              { id: 'desktop', label: 'Desktop', Icon: Monitor },
                              { id: 'tablet', label: 'Tablet', Icon: Tablet },
                              { id: 'mobile', label: 'Mobile', Icon: Smartphone },
                            ].map(({ id, label, Icon }) => (
                              <button
                                key={id}
                                type="button"
                                onClick={() => setWebsitePreviewDevice(id)}
                                className={`px-2.5 py-1 text-[10px] uppercase flex items-center space-x-1 transition ${
                                  websitePreviewDevice === id
                                    ? 'bg-[#c5a880] text-black font-bold'
                                    : 'text-neutral-400 hover:text-white'
                                }`}
                              >
                                <Icon className="w-3 h-3" />
                                <span>{label}</span>
                              </button>
                            ))}
                          </div>
                        </div>

                        <div
                          className={`${previewContainerWidth} border border-neutral-700 overflow-hidden transition-all duration-300`}
                          style={{ backgroundColor: websiteForm.backgroundColor || '#050505' }}
                        >
                          <div className="relative h-44 bg-neutral-900 overflow-hidden">
                            {websiteForm.heroImage ? (
                              <img
                                src={resolveMediaUrl(websiteForm.heroImage, DEFAULT_GYM_HERO_FALLBACK)}
                                alt="Hero Preview"
                                onError={(e) => handleMediaError(e, DEFAULT_GYM_HERO_FALLBACK)}
                                className="w-full h-full object-cover opacity-55"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-neutral-600 text-[11px]">
                                Upload a Hero Banner to preview background visual
                              </div>
                            )}
                            <div className="absolute inset-0 bg-gradient-to-t from-black via-black/50 to-transparent" />
                            <div className="absolute bottom-4 left-4 right-4 flex items-end justify-between gap-3">
                              <div className="flex items-center space-x-3">
                                {websiteForm.logo && (
                                  <img
                                    src={resolveMediaUrl(websiteForm.logo)}
                                    alt="Logo"
                                    onError={(e) => handleMediaError(e)}
                                    className="w-11 h-11 object-contain bg-black/80 p-1 border"
                                    style={{ borderColor: websiteForm.accentColor || '#c5a880' }}
                                  />
                                )}
                                <div>
                                  <h5 className="font-serif text-xl text-white leading-tight">
                                    {websiteForm.displayName || activeBranch?.name}
                                  </h5>
                                  <p
                                    className="text-[10px] uppercase tracking-wider mt-0.5"
                                    style={{ color: websiteForm.accentColor || '#c5a880' }}
                                  >
                                    {websiteForm.tagline || 'Gym Headline / Tagline'}
                                  </p>
                                </div>
                              </div>
                              <span
                                className="px-3 py-1 text-[9px] font-bold uppercase text-black shrink-0"
                                style={{ backgroundColor: websiteForm.accentColor || '#c5a880' }}
                              >
                                Join Now
                              </span>
                            </div>
                          </div>

                          <div className="p-4 space-y-3 text-[11px] text-neutral-300">
                            <p className="line-clamp-2 text-neutral-400">
                              {websiteForm.description || 'Add your About Gym description to showcase your facilities and training philosophy.'}
                            </p>
                            <div className="flex flex-wrap gap-2 text-[10px]">
                              <span className="px-2 py-0.5 bg-white/5 border border-white/10">
                                Facilities: {activeFacilitiesList.length}
                              </span>
                              <span className="px-2 py-0.5 bg-white/5 border border-white/10">
                                Plans: {tenantPlans.filter((p) => p.isActive !== false).length}
                              </span>
                              <span className="px-2 py-0.5 bg-white/5 border border-white/10">
                                Trainers: {trainers.filter((t) => t.isActive !== false).length}
                              </span>
                              <span className="px-2 py-0.5 bg-white/5 border border-white/10">
                                Hours: {websiteForm.weekdaysHours}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>

                      <form
                        onSubmit={(e) => handleSaveWebsiteCustomization(e, false)}
                        className="bg-[#0b0b0b] border border-neutral-800 p-6 space-y-5 text-xs font-mono"
                      >
                        <h4 className="text-lg font-serif text-white border-b border-neutral-800 pb-3">
                          Customize Website Branding, Theme, Facilities &amp; Contact Details
                        </h4>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label className="block uppercase text-neutral-400 mb-1">Website Brand / Display Name</label>
                            <input
                              type="text"
                              value={websiteForm.displayName}
                              onChange={(e) => setWebsiteForm({ ...websiteForm, displayName: e.target.value })}
                              placeholder={activeBranch?.name || 'Your Gym Name'}
                              className="w-full bg-[#111111] border border-neutral-800 px-3 py-2 text-white focus:outline-none focus:border-[#c5a880]"
                            />
                          </div>
                          <div>
                            <label className="block uppercase text-neutral-400 mb-1">Website Template</label>
                            <select
                              value={websiteForm.websiteTemplate}
                              onChange={(e) => setWebsiteForm({ ...websiteForm, websiteTemplate: e.target.value })}
                              className="w-full bg-[#111111] border border-neutral-800 px-3 py-2 text-white focus:outline-none focus:border-[#c5a880]"
                            >
                              <option value="luxury-obsidian">Luxury Obsidian (Black &amp; Gold)</option>
                              <option value="minimal-editorial">Minimal Editorial</option>
                              <option value="kinetic-studio">Kinetic Performance Studio</option>
                            </select>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <ImageUploadField
                            label="Gym Logo"
                            value={websiteForm.logo}
                            onChange={(val) => setWebsiteForm({ ...websiteForm, logo: val })}
                            placeholder="https://.../logo.png"
                          />
                          <ImageUploadField
                            label="Hero Banner Image"
                            required
                            value={websiteForm.heroImage}
                            onChange={(val) => setWebsiteForm({ ...websiteForm, heroImage: val })}
                            placeholder="https://.../banner.jpg"
                          />
                        </div>

                        <MultiImageUploadField
                          label="Website Gallery Images"
                          value={websiteForm.galleryText}
                          onChange={(val) => setWebsiteForm({ ...websiteForm, galleryText: val })}
                          placeholder="Upload gallery photos or enter comma-separated URLs"
                        />

                        {/* Theme Colors & Visible Sections */}
                        <div className="p-4 bg-[#101010] border border-neutral-800 space-y-3">
                          <div className="flex items-center space-x-2 text-[#c5a880] uppercase text-[10px] font-bold">
                            <Palette className="w-3.5 h-3.5" />
                            <span>Theme Colors &amp; Section Visibility</span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                              <label className="block uppercase text-neutral-400 mb-1">Accent Color</label>
                              <div className="flex items-center space-x-2">
                                {['#c5a880', '#10b981', '#38bdf8', '#f59e0b', '#e11d48'].map((col) => (
                                  <button
                                    key={col}
                                    type="button"
                                    onClick={() => setWebsiteForm({ ...websiteForm, accentColor: col })}
                                    className={`w-6 h-6 rounded-full border-2 ${websiteForm.accentColor === col ? 'border-white scale-110' : 'border-transparent'}`}
                                    style={{ backgroundColor: col }}
                                  />
                                ))}
                                <input
                                  type="color"
                                  value={websiteForm.accentColor}
                                  onChange={(e) => setWebsiteForm({ ...websiteForm, accentColor: e.target.value })}
                                  className="w-8 h-7 bg-transparent border border-neutral-700 cursor-pointer"
                                />
                              </div>
                            </div>
                            <div>
                              <label className="block uppercase text-neutral-400 mb-1">Background Tone</label>
                              <select
                                value={websiteForm.backgroundColor}
                                onChange={(e) => setWebsiteForm({ ...websiteForm, backgroundColor: e.target.value })}
                                className="w-full bg-[#111111] border border-neutral-800 px-3 py-1.5 text-white focus:outline-none focus:border-[#c5a880]"
                              >
                                <option value="#050505">Obsidian Black (#050505)</option>
                                <option value="#0a0a0f">Midnight Slate (#0a0a0f)</option>
                                <option value="#090d0b">Deep Emerald Charcoal (#090d0b)</option>
                              </select>
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-3 pt-1">
                            {[
                              ['showFacilities', 'Facilities'],
                              ['showGallery', 'Gallery'],
                              ['showTrainers', 'Trainers'],
                              ['showTimetable', 'Timetable'],
                              ['showPlans', 'Membership Plans'],
                            ].map(([key, lbl]) => (
                              <label key={key} className="flex items-center space-x-1.5 text-[11px] text-neutral-300 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={Boolean(websiteForm[key])}
                                  onChange={(e) => setWebsiteForm({ ...websiteForm, [key]: e.target.checked })}
                                />
                                <span>{lbl}</span>
                              </label>
                            ))}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label className="block uppercase text-neutral-400 mb-1">Headline / Tagline *</label>
                            <input
                              type="text"
                              required
                              value={websiteForm.tagline}
                              onChange={(e) => setWebsiteForm({ ...websiteForm, tagline: e.target.value })}
                              className="w-full bg-[#111111] border border-neutral-800 px-3 py-2 text-white focus:outline-none focus:border-[#c5a880]"
                            />
                          </div>
                          <div>
                            <label className="block uppercase text-neutral-400 mb-1">Amenities (Comma-Separated)</label>
                            <input
                              type="text"
                              value={websiteForm.amenitiesText}
                              onChange={(e) => setWebsiteForm({ ...websiteForm, amenitiesText: e.target.value })}
                              placeholder="Strength Floor, Sauna, Locker Room"
                              className="w-full bg-[#111111] border border-neutral-800 px-3 py-2 text-white focus:outline-none focus:border-[#c5a880]"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block uppercase text-neutral-400 mb-1">About Sanctuary Description *</label>
                          <textarea
                            rows={3}
                            required
                            value={websiteForm.description}
                            onChange={(e) => setWebsiteForm({ ...websiteForm, description: e.target.value })}
                            className="w-full bg-[#111111] border border-neutral-800 px-3 py-2 text-white focus:outline-none focus:border-[#c5a880]"
                          />
                        </div>

                        <div>
                          <label className="block uppercase text-neutral-400 mb-2">Facilities Included</label>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {[
                              ['cardioEquipment', 'Cardio Suite'],
                              ['weightTraining', 'Weight Floor'],
                              ['personalTraining', 'Personal Training'],
                              ['swimmingPool', 'Lap Pool'],
                              ['steamAndSauna', 'Steam & Sauna'],
                              ['lockerRoom', 'Lockers'],
                              ['showerFacilities', 'Rain Showers'],
                              ['parking', 'Valet / Parking'],
                            ].map(([field, label]) => (
                              <label key={field} className="flex items-center space-x-2 p-2 bg-[#111111] border border-neutral-800 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={Boolean(websiteForm[field])}
                                  onChange={(e) => setWebsiteForm({ ...websiteForm, [field]: e.target.checked })}
                                />
                                <span className="text-[11px] text-neutral-200">{label}</span>
                              </label>
                            ))}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-neutral-800">
                          <div>
                            <label className="block uppercase text-neutral-400 mb-1">Public Phone *</label>
                            <input
                              type="text"
                              required
                              value={websiteForm.phone}
                              onChange={(e) => setWebsiteForm({ ...websiteForm, phone: e.target.value })}
                              className="w-full bg-[#111111] border border-neutral-800 px-3 py-2 text-white focus:outline-none focus:border-[#c5a880]"
                            />
                          </div>
                          <div>
                            <label className="block uppercase text-neutral-400 mb-1">Public Email *</label>
                            <input
                              type="email"
                              required
                              value={websiteForm.email}
                              onChange={(e) => setWebsiteForm({ ...websiteForm, email: e.target.value })}
                              className="w-full bg-[#111111] border border-neutral-800 px-3 py-2 text-white focus:outline-none focus:border-[#c5a880]"
                            />
                          </div>
                          <div>
                            <label className="block uppercase text-neutral-400 mb-1">Address *</label>
                            <input
                              type="text"
                              required
                              value={websiteForm.address}
                              onChange={(e) => setWebsiteForm({ ...websiteForm, address: e.target.value })}
                              className="w-full bg-[#111111] border border-neutral-800 px-3 py-2 text-white focus:outline-none focus:border-[#c5a880]"
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="block uppercase text-neutral-400 mb-1">Weekday Hours</label>
                              <input
                                type="text"
                                value={websiteForm.weekdaysHours}
                                onChange={(e) => setWebsiteForm({ ...websiteForm, weekdaysHours: e.target.value })}
                                className="w-full bg-[#111111] border border-neutral-800 px-3 py-2 text-white focus:outline-none focus:border-[#c5a880]"
                              />
                            </div>
                            <div>
                              <label className="block uppercase text-neutral-400 mb-1">Weekend Hours</label>
                              <input
                                type="text"
                                value={websiteForm.weekendsHours}
                                onChange={(e) => setWebsiteForm({ ...websiteForm, weekendsHours: e.target.value })}
                                className="w-full bg-[#111111] border border-neutral-800 px-3 py-2 text-white focus:outline-none focus:border-[#c5a880]"
                              />
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap justify-end gap-3 pt-2 border-t border-neutral-800">
                          <button
                            type="button"
                            disabled={actionLoading}
                            onClick={() => handleSaveWebsiteCustomization(null, true)}
                            className="px-5 py-3 bg-[#161616] hover:bg-neutral-800 border border-neutral-700 text-white font-bold uppercase tracking-wider transition flex items-center space-x-2 disabled:opacity-50"
                          >
                            <Save className="w-3.5 h-3.5 text-[#c5a880]" />
                            <span>Save as Draft</span>
                          </button>
                          <button
                            type="submit"
                            disabled={actionLoading}
                            className="px-7 py-3 bg-[#c5a880] hover:bg-white text-black font-bold uppercase tracking-wider transition disabled:opacity-50"
                          >
                            {actionLoading ? 'Saving...' : 'Save Changes'}
                          </button>
                        </div>
                      </form>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {/* TAB 2.8: CUSTOM GYM MEMBERSHIP PLANS */}
          {activeTab === 'plans' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-neutral-800 pb-4">
                <div>
                  <span className="text-[10px] font-mono tracking-widest uppercase text-[#c5a880]">
                    STEP 7 • VISITOR MEMBERSHIP TIERS
                  </span>
                  <h3 className="text-2xl font-serif text-white">Your Custom Membership Plans</h3>
                  <p className="text-xs font-mono text-neutral-400 mt-1">
                    Plans added here appear exclusively on your gym&apos;s dedicated visitor website ({branches[0]?.websiteUrl || 'yourgym.qnox.com'}).
                  </p>
                </div>
                <button
                  onClick={() => {
                    setEditingTenantPlan(null);
                    setPlanFormError('');
                    setTenantPlanForm({
                      name: '',
                      subtitle: '',
                      description: '',
                      monthlyPrice: '1500',
                      quarterlyPrice: '4000',
                      halfYearlyPrice: '7500',
                      yearlyPrice: '13000',
                      benefitsText: 'Full Strength & Cardio Access, Locker & Shower Suite, Biometric QR Check-in',
                      tag: '',
                      image: '',
                      branch: selectedWebsiteBranchId || branches[0]?._id || '',
                      isPopular: false,
                    });
                    setShowPlanModal(true);
                  }}
                  className="px-5 py-2.5 bg-[#c5a880] hover:bg-white text-black font-mono text-xs uppercase font-bold tracking-wider flex items-center space-x-2"
                >
                  <Plus className="w-4 h-4" />
                  <span>Create Membership Plan</span>
                </button>
              </div>

              {tenantPlans.length === 0 ? (
                <div className="bg-[#0b0b0b] border border-dashed border-neutral-700 p-10 text-center space-y-3">
                  <Award className="w-10 h-10 text-[#c5a880] mx-auto" />
                  <h4 className="font-serif text-xl text-white">No Custom Plans Configured Yet</h4>
                  <p className="text-xs font-mono text-neutral-400 max-w-md mx-auto">
                    Add your own gym membership tiers (Standard, VIP, Personal Coaching) with custom monthly &amp; yearly pricing for your visitor website.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {tenantPlans.map((tp) => (
                    <div key={tp._id} className="bg-[#0b0b0b] border border-neutral-800 p-6 flex flex-col justify-between space-y-4">
                      <div>
                        {tp.image && (
                          <div className="mb-4 h-32 w-full overflow-hidden border border-neutral-800 bg-black">
                            <img
                              src={resolveMediaUrl(tp.image)}
                              alt={tp.name}
                              onError={(e) => handleMediaError(e)}
                              className="w-full h-full object-cover"
                            />
                          </div>
                        )}
                        <div className="flex justify-between items-start gap-2">
                          <div>
                            <span className="text-[10px] font-mono uppercase tracking-widest text-[#c5a880]">
                              {tp.tag || 'GYM PLAN'}
                            </span>
                            <h4 className="text-xl font-serif text-white mt-0.5">{tp.name}</h4>
                            <p className="text-xs text-neutral-400 font-mono">{tp.subtitle}</p>
                          </div>
                          <span className={`px-2 py-0.5 text-[10px] font-mono uppercase font-bold ${tp.isActive ? 'bg-emerald-950 text-emerald-400 border border-emerald-500/40' : 'bg-neutral-900 text-neutral-500 border border-neutral-700'}`}>
                            {tp.isActive ? 'ACTIVE' : 'HIDDEN'}
                          </span>
                        </div>
                        <div className="mt-4 pt-3 border-t border-neutral-800 flex items-baseline gap-2">
                          <span className="text-2xl font-serif text-white">₹{tp.pricing?.monthly?.toLocaleString('en-IN')}</span>
                          <span className="text-xs font-mono text-neutral-500">/ month</span>
                        </div>
                        <div className="text-[11px] font-mono text-neutral-400 mt-1">
                          3 Mo: ₹{tp.pricing?.quarterly?.toLocaleString('en-IN')} • 12 Mo: ₹{tp.pricing?.yearly?.toLocaleString('en-IN')}
                        </div>
                        <ul className="mt-4 space-y-1.5 text-xs text-neutral-300">
                          {(tp.benefits || []).map((b, i) => (
                            <li key={i} className="flex items-center space-x-2">
                              <Check className="w-3.5 h-3.5 text-[#c5a880] shrink-0" />
                              <span>{b}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                      <div className="pt-4 border-t border-neutral-800 flex gap-2 font-mono text-[10px]">
                        <button
                          onClick={() => {
                            setEditingTenantPlan(tp);
                            setPlanFormError('');
                            setTenantPlanForm({
                              name: tp.name || '',
                              subtitle: tp.subtitle || '',
                              description: tp.description || '',
                              monthlyPrice: String(tp.pricing?.monthly || 1500),
                              quarterlyPrice: String(tp.pricing?.quarterly || 4000),
                              halfYearlyPrice: String(tp.pricing?.halfYearly || 7500),
                              yearlyPrice: String(tp.pricing?.yearly || 13000),
                              benefitsText: (tp.benefits || []).join(', '),
                              tag: tp.tag || '',
                              image: tp.image || '',
                              branch: tp.branch?._id || tp.branch || '',
                              isPopular: Boolean(tp.isPopular),
                            });
                            setShowPlanModal(true);
                          }}
                          className="flex-1 py-2 bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-white uppercase font-bold"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => handleToggleTenantPlan(tp)}
                          className="px-3 py-2 bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-[#c5a880] uppercase font-bold"
                        >
                          {tp.isActive ? 'Hide' : 'Show'}
                        </button>
                        <button
                          onClick={() => handleDeleteTenantPlan(tp._id)}
                          className="px-3 py-2 bg-rose-950/30 hover:bg-rose-900/50 border border-rose-500/30 text-rose-400 uppercase font-bold"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: COACH / TRAINER MANAGEMENT */}
          {activeTab === 'trainers' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-neutral-800 pb-4">
                <div>
                  <h3 className="text-xl font-serif text-white">Sanctuary Coaches & Instructors</h3>
                  <p className="text-xs font-mono text-neutral-400">
                    Using {quotas.trainers.current} of {quotas.trainers.max} permitted coach accounts.
                  </p>
                </div>
                <div className="flex items-center space-x-3">
                  {quotas.trainers.current >= quotas.trainers.max && (
                    <button
                      onClick={() => setShowUpgradeModal(true)}
                      className="px-3.5 py-2 bg-amber-500/10 border border-amber-500/40 text-amber-400 text-xs font-mono uppercase tracking-wider flex items-center space-x-1.5"
                    >
                      <Zap className="w-3.5 h-3.5" />
                      <span>UPGRADE TO EXPAND ROSTER</span>
                    </button>
                  )}
                  <button
                    onClick={() => setShowAddTrainerModal(true)}
                    disabled={quotas.trainers.current >= quotas.trainers.max}
                    className="px-4 py-2 bg-[#c5a880] hover:bg-[#d8be98] text-black font-mono text-xs uppercase tracking-widest font-semibold flex items-center space-x-1.5 transition-colors disabled:opacity-40"
                  >
                    <Plus className="w-4 h-4" />
                    <span>ONBOARD COACH</span>
                  </button>
                </div>
              </div>

              {/* Trainers Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {trainers.map((t) => (
                  <div key={t._id} className="bg-[#0b0b0b] border border-neutral-800 p-5 space-y-4 flex flex-col justify-between">
                    <div className="space-y-4">
                      <div className="flex items-start space-x-3.5">
                        <img
                          src={resolveMediaUrl(t.photo, 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80')}
                          alt={t.name}
                          onError={(e) => handleMediaError(e, 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80')}
                          className="w-14 h-14 rounded-full object-cover border border-[#c5a880]/30 shrink-0"
                        />
                        <div className="truncate">
                          <h4 className="font-serif text-base text-white truncate">{t.name}</h4>
                          <p className="text-xs text-[#c5a880] font-mono">{t.title || 'Master Coach'}</p>
                          <span
                            className={`inline-block px-2 py-0.2 mt-1 text-[9px] font-mono uppercase ${
                              t.isActive !== false ? 'bg-emerald-950/60 text-emerald-400' : 'bg-red-950/60 text-red-400'
                            }`}
                          >
                            {t.isActive !== false ? 'ACTIVE' : 'INACTIVE'}
                          </span>
                        </div>
                      </div>

                      <div className="p-3 bg-[#101010] border border-neutral-800/60 text-xs font-mono space-y-1.5 rounded">
                        <div className="flex justify-between text-neutral-400">
                          <span>Branch:</span>
                          <span className="text-white font-bold">{t.branch?.name || 'All Locations'}</span>
                        </div>
                        <div className="flex justify-between text-neutral-400">
                          <span>Contact:</span>
                          <span className="text-white">{t.phone || t.email || 'N/A'}</span>
                        </div>
                        <div className="flex justify-between text-neutral-400">
                          <span>Hours:</span>
                          <span className="text-white">{t.workingHours || '06:00 AM - 02:00 PM'}</span>
                        </div>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-neutral-800/80 flex items-center justify-between text-xs font-mono">
                      <button
                        onClick={() => handleToggleTrainerStatus(t._id)}
                        className="text-neutral-400 hover:text-white transition-colors"
                      >
                        {t.isActive !== false ? 'Deactivate' : 'Activate'}
                      </button>
                      <div className="flex items-center space-x-2">
                        <button
                          onClick={() => setEditingTrainer({ ...t })}
                          className="p-1.5 text-[#c5a880] hover:text-white transition-colors"
                          title="Edit Coach"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteTrainer(t._id)}
                          className="p-1.5 text-red-400 hover:text-red-300 transition-colors"
                          title="Remove Coach"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 4: MEMBER MANAGEMENT */}
          {activeTab === 'members' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-neutral-800 pb-4">
                <div>
                  <h3 className="text-xl font-serif text-white">Clientele Registry</h3>
                  <p className="text-xs font-mono text-neutral-400">
                    Using {quotas.members.current} of {quotas.members.max} permitted member records.
                  </p>
                </div>
                <div className="flex items-center space-x-3">
                  {quotas.members.current >= quotas.members.max && (
                    <button
                      onClick={() => setShowUpgradeModal(true)}
                      className="px-3.5 py-2 bg-amber-500/10 border border-amber-500/40 text-amber-400 text-xs font-mono uppercase tracking-wider flex items-center space-x-1.5"
                    >
                      <Zap className="w-3.5 h-3.5" />
                      <span>UPGRADE TO ADD MORE</span>
                    </button>
                  )}
                  <button
                    onClick={() => setShowAddMemberModal(true)}
                    disabled={quotas.members.current >= quotas.members.max}
                    className="px-4 py-2 bg-[#c5a880] hover:bg-[#d8be98] text-black font-mono text-xs uppercase tracking-widest font-semibold flex items-center space-x-1.5 transition-colors disabled:opacity-40"
                  >
                    <Plus className="w-4 h-4" />
                    <span>REGISTER MEMBER</span>
                  </button>
                </div>
              </div>

              {/* Search & Filter Toolbar */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="relative">
                  <Search className="w-4 h-4 absolute left-3 top-3 text-neutral-500" />
                  <input
                    type="text"
                    value={memberSearch}
                    onChange={(e) => setMemberSearch(e.target.value)}
                    placeholder="Search by name, email, pass ID..."
                    className="w-full bg-[#101010] border border-neutral-800 pl-9 pr-4 py-2 text-xs font-mono text-white focus:outline-none focus:border-[#c5a880]"
                  />
                </div>

                <div>
                  <select
                    value={memberBranchFilter}
                    onChange={(e) => setMemberBranchFilter(e.target.value)}
                    className="w-full bg-[#101010] border border-neutral-800 px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-[#c5a880]"
                  >
                    <option value="">All Branches</option>
                    {branches.map(b => (
                      <option key={b._id} value={b._id}>{b.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <select
                    value={memberStatusFilter}
                    onChange={(e) => setMemberStatusFilter(e.target.value)}
                    className="w-full bg-[#101010] border border-neutral-800 px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-[#c5a880]"
                  >
                    <option value="">All Membership Statuses</option>
                    <option value="Active">Active</option>
                    <option value="Suspended">Suspended</option>
                    <option value="Expired">Expired</option>
                  </select>
                </div>
              </div>

              {/* Mobile Clientele Card View */}
              <div className="md:hidden space-y-3">
                {members.length === 0 ? (
                  <div className="bg-[#0b0b0b] border border-neutral-800 py-8 px-4 text-center text-xs font-mono text-neutral-500">
                    No members matched your search or filter.
                  </div>
                ) : (
                  members.map((m) => (
                    <div key={m._id} className="bg-[#0b0b0b] border border-neutral-800 p-4 space-y-3 text-xs font-mono">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center space-x-2.5 min-w-0">
                          {m.avatar && (
                            <img src={m.avatar} alt={m.name} className="w-9 h-9 rounded object-cover border border-neutral-700 shrink-0" />
                          )}
                          <div className="min-w-0">
                            <span className="text-[#c5a880] font-bold block">{m.memberId || 'QNX-MEM'}</span>
                            <span className="text-white font-sans font-semibold text-sm block truncate">{m.name}</span>
                            <span className="text-neutral-400 text-[11px] block truncate">{m.email}</span>
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 text-[9px] uppercase font-bold shrink-0 ${
                            m.membership?.status === 'Active'
                              ? 'bg-emerald-950/60 text-emerald-400 border border-emerald-800/40'
                              : 'bg-amber-950/60 text-amber-400 border border-amber-800/40'
                          }`}
                        >
                          {m.membership?.status || 'Active'}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 pt-2 border-t border-neutral-900 text-[11px]">
                        <div>
                          <span className="text-[9px] text-neutral-500 block">BRANCH</span>
                          <span className="text-neutral-300 truncate block">{m.assignedBranch?.name || 'Primary Sanctuary'}</span>
                        </div>
                        <div>
                          <span className="text-[9px] text-neutral-500 block">RESIDENCY PLAN</span>
                          <span className="text-neutral-300 truncate block">{m.membership?.planName || 'Standard'}</span>
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-2 border-t border-neutral-900">
                        <button
                          onClick={() => handleViewDossier(m._id)}
                          className="px-3 py-1.5 border border-neutral-800 text-neutral-300 hover:text-[#c5a880] text-[10px] uppercase flex items-center gap-1"
                        >
                          <Eye className="w-3.5 h-3.5" /> Dossier
                        </button>
                        <button
                          onClick={() => setEditingMember({ ...m, branchId: m.assignedBranch?._id || '' })}
                          className="px-3 py-1.5 border border-[#c5a880]/40 text-[#c5a880] text-[10px] uppercase flex items-center gap-1"
                        >
                          <Edit3 className="w-3.5 h-3.5" /> Edit
                        </button>
                        <button
                          onClick={() => handleToggleMemberStatus(m._id)}
                          className="px-3 py-1.5 border border-neutral-700 text-neutral-300 text-[10px] uppercase"
                        >
                          {m.membership?.status === 'Active' ? 'Suspend' : 'Activate'}
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Desktop Members Table */}
              <div className="hidden md:block bg-[#0b0b0b] border border-neutral-800 overflow-x-auto w-full">
                <table className="w-full min-w-[780px] text-left text-xs font-mono">
                  <thead className="bg-[#121212] uppercase text-neutral-400 text-[10px] tracking-wider border-b border-neutral-800 whitespace-nowrap">
                    <tr>
                      <th className="py-3 px-4">Pass ID / Member Name</th>
                      <th className="py-3 px-4">Contact Info</th>
                      <th className="py-3 px-4">Assigned Branch</th>
                      <th className="py-3 px-4">Residency Plan</th>
                      <th className="py-3 px-4 text-center">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-900">
                    {members.length === 0 ? (
                      <tr>
                        <td colSpan="6" className="py-8 text-center text-neutral-500">
                          No members matched your search or filter.
                        </td>
                      </tr>
                    ) : (
                      members.map((m) => (
                        <tr key={m._id} className="hover:bg-neutral-900/40 transition-colors">
                          <td className="py-3 px-4">
                            <div className="flex items-center space-x-2.5">
                              {m.avatar && (
                                <img src={m.avatar} alt={m.name} className="w-8 h-8 rounded object-cover border border-neutral-700 shrink-0" />
                              )}
                              <div>
                                <span className="text-[#c5a880] font-bold block">{m.memberId || 'QNX-MEM'}</span>
                                <span className="text-white font-sans font-semibold">{m.name}</span>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-neutral-400">
                            <div>{m.email}</div>
                            <div className="text-[11px] text-neutral-500">{m.phone || 'No phone'}</div>
                          </td>
                          <td className="py-3 px-4 text-neutral-300">
                            {m.assignedBranch?.name || 'Primary Sanctuary'}
                          </td>
                          <td className="py-3 px-4 text-neutral-300">
                            {m.membership?.planName || 'Standard'}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span
                              className={`px-2 py-0.5 text-[9px] uppercase font-bold ${
                                m.membership?.status === 'Active'
                                  ? 'bg-emerald-950/60 text-emerald-400 border border-emerald-800/40'
                                  : 'bg-amber-950/60 text-amber-400 border border-amber-800/40'
                              }`}
                            >
                              {m.membership?.status || 'Active'}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                            <button
                              onClick={() => handleViewDossier(m._id)}
                              className="p-1.5 text-neutral-400 hover:text-[#c5a880] transition-colors"
                              title="View Dossier"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => setEditingMember({ ...m, branchId: m.assignedBranch?._id || '' })}
                              className="p-1.5 text-[#c5a880] hover:text-white transition-colors"
                              title="Edit Member"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleToggleMemberStatus(m._id)}
                              className="text-[10px] text-neutral-400 hover:text-white px-2 py-0.5 border border-neutral-800"
                            >
                              {m.membership?.status === 'Active' ? 'Suspend' : 'Activate'}
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 5: SUBSCRIPTION & BILLING */}
          {activeTab === 'billing' && (
            <div className="space-y-6">

              {/* Visible Banner when Development Mock Mode is Active */}
              {paymentModeInfo?.isMockEnabled && (
                <div className="p-4 bg-amber-500/10 border border-amber-500/40 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
                  <div className="flex items-center space-x-2 text-amber-300 text-xs font-mono font-bold uppercase tracking-wider">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>DEVELOPMENT MODE – MOCK PAYMENT ACTIVE</span>
                  </div>
                  <span className="text-[10px] font-mono text-amber-200 uppercase">
                    PAYMENTS SIMULATED (NO REAL MONEY CHARGED)
                  </span>
                </div>
              )}

              {/* Live Payment Success / Failure Feedback Banner */}
              {paymentStatusNotice && (
                <div
                  className={`p-4 border text-xs font-mono flex items-center justify-between gap-3 ${
                    paymentStatusNotice.type === 'success'
                      ? 'bg-emerald-950/30 border-emerald-500/40 text-emerald-300'
                      : 'bg-rose-950/30 border-rose-500/40 text-rose-300'
                  }`}
                >
                  <span>{paymentStatusNotice.message}</span>
                  <button
                    onClick={() => setPaymentStatusNotice(null)}
                    className="text-neutral-400 hover:text-white"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              {/* Expiry Alert Banner when SaaS Subscription Expired (Data Preserved) */}
              {isSubscriptionExpired && (
                <div className="p-5 bg-rose-950/30 border border-rose-500/50 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                  <div className="flex items-start space-x-3">
                    <AlertTriangle className="w-6 h-6 text-rose-400 shrink-0 mt-0.5" />
                    <div>
                      <h4 className="text-sm font-mono font-bold text-rose-300 uppercase tracking-wider">
                        SaaS Subscription Expired — Renewal Required
                      </h4>
                      <p className="text-xs text-neutral-300 mt-1">
                        Operational modules &amp; public sanctuary check-ins are paused. All your gym branches, trainers, members &amp; historical invoices remain safely preserved. Renew now to restore instant access.
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() =>
                      handleUpgradePlan(
                        subscription?.planCode || 'starter',
                        subscription?.billingCycle || 'monthly',
                        'Renewal'
                      )
                    }
                    disabled={actionLoading}
                    className="shrink-0 px-5 py-2.5 bg-rose-600 hover:bg-rose-500 text-white font-mono text-xs uppercase font-bold tracking-wider"
                  >
                    RENEW SUBSCRIPTION NOW
                  </button>
                </div>
              )}

              {/* Subscription Plan Status & Usage Summary */}
              <div className="bg-[#0b0b0b] border border-neutral-800 p-6 space-y-6">
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 border-b border-neutral-800 pb-6">
                  <div>
                    <span className="text-[10px] font-mono text-neutral-500 uppercase tracking-widest block mb-1">
                      CURRENT SAAS SUBSCRIPTION &amp; LICENSE CONTRACT
                    </span>
                    <h3 className="text-3xl font-serif text-[#c5a880] uppercase tracking-wide">
                      {subscription?.planName || 'STARTER'} PLAN
                    </h3>
                    <div className="flex flex-wrap items-center gap-3 mt-2 text-xs font-mono text-neutral-400">
                      <span>
                        Price:{' '}
                        <strong className="text-white">
                          ₹{(subscription?.amount || (subscription?.planCode === 'enterprise' ? 24999 : subscription?.planCode === 'professional' ? 11999 : 4999)).toLocaleString('en-IN')}
                        </strong>{' '}
                        ({subscription?.billingCycle || 'Monthly'})
                      </span>
                      <span>•</span>
                      <span>
                        Payment Status:{' '}
                        <strong
                          className={`uppercase ${
                            org.subscriptionStatus === 'ACTIVE' && !isSubscriptionExpired
                              ? 'text-emerald-400'
                              : isSubscriptionExpired
                              ? 'text-rose-400'
                              : 'text-amber-400'
                          }`}
                        >
                          {org.subscriptionStatus || org.status || 'PENDING_PAYMENT'}
                        </strong>
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      onClick={() =>
                        handleUpgradePlan(
                          subscription?.planCode || 'starter',
                          subscription?.billingCycle || 'monthly',
                          'Renewal'
                        )
                      }
                      disabled={actionLoading}
                      className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-mono text-xs uppercase tracking-widest font-semibold flex items-center space-x-2 transition-all"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>RENEW SUBSCRIPTION</span>
                    </button>
                    <button
                      onClick={() => setShowUpgradeModal(true)}
                      className="px-5 py-2.5 bg-[#c5a880] hover:bg-[#d8be98] text-black font-mono text-xs uppercase tracking-widest font-semibold flex items-center space-x-2 transition-all"
                    >
                      <Zap className="w-4 h-4" />
                      <span>UPGRADE / CHANGE PLAN</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 font-mono text-xs">
                  <div className="p-4 bg-[#121212] border border-neutral-800/80">
                    <span className="text-[10px] text-neutral-500 uppercase block">Branch Usage</span>
                    <span className="text-lg text-white font-bold mt-1 block">
                      {quotas.branches.current} / {quotas.branches.max >= 999 ? 'Unlimited' : quotas.branches.max} Branches
                    </span>
                  </div>
                  <div className="p-4 bg-[#121212] border border-neutral-800/80">
                    <span className="text-[10px] text-neutral-500 uppercase block">Subscription Start Date</span>
                    <span className="text-sm text-white font-bold mt-1 block">
                      {subscription?.currentPeriodStart
                        ? new Date(subscription.currentPeriodStart).toLocaleDateString('en-IN')
                        : '—'}
                    </span>
                  </div>
                  <div className="p-4 bg-[#121212] border border-neutral-800/80">
                    <span className="text-[10px] text-neutral-500 uppercase block">Subscription Expiry Date</span>
                    <span className={`text-sm font-bold mt-1 block ${isSubscriptionExpired ? 'text-rose-400' : 'text-emerald-400'}`}>
                      {subscription?.currentPeriodEnd
                        ? new Date(subscription.currentPeriodEnd).toLocaleDateString('en-IN')
                        : 'Pending'}
                    </span>
                  </div>
                  <div className="p-4 bg-[#121212] border border-neutral-800/80">
                    <span className="text-[10px] text-neutral-500 uppercase block">Auto-Renewal Reminders</span>
                    <span className="text-sm text-[#c5a880] font-bold mt-1 block">
                      7d / 3d / 1d Active
                    </span>
                  </div>
                </div>
              </div>

              {/* Available SaaS Subscription Plans with Direct Pay Now Action */}
              <div className="bg-[#0b0b0b] border border-neutral-800 p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-800 pb-4">
                  <div>
                    <h4 className="font-serif text-lg text-white">Available QNOX SaaS Subscription Plans</h4>
                    <p className="text-xs font-mono text-neutral-400">
                      Select a plan below to activate, upgrade, or renew via verified Razorpay Checkout.
                    </p>
                  </div>
                  <div className="inline-flex bg-[#121212] border border-neutral-800 p-1 text-[11px] font-mono">
                    <button
                      type="button"
                      onClick={() => setUpgradeBillingCycle('monthly')}
                      className={`px-3 py-1 transition ${
                        upgradeBillingCycle === 'monthly'
                          ? 'bg-[#c5a880] text-black font-bold'
                          : 'text-neutral-400 hover:text-white'
                      }`}
                    >
                      MONTHLY
                    </button>
                    <button
                      type="button"
                      onClick={() => setUpgradeBillingCycle('yearly')}
                      className={`px-3 py-1 transition ${
                        upgradeBillingCycle === 'yearly'
                          ? 'bg-[#c5a880] text-black font-bold'
                          : 'text-neutral-400 hover:text-white'
                      }`}
                    >
                      YEARLY (20% OFF)
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {(plans.length > 0
                    ? plans
                    : [
                        {
                          code: 'starter',
                          name: 'Starter',
                          monthlyPrice: 4999,
                          yearlyPrice: 47990,
                          maxBranches: 1,
                          featuresList: ['Maximum Branches: 1', 'Gym Owner Dashboard', 'Member, Trainer & Attendance Management', 'Public Visitor Website'],
                        },
                        {
                          code: 'professional',
                          name: 'Professional',
                          monthlyPrice: 11999,
                          yearlyPrice: 115190,
                          maxBranches: 3,
                          isPopular: true,
                          featuresList: ['Maximum Branches: 3', 'All Starter Features', 'Advanced Reports & Analytics', 'AI Fitness Features', 'Priority Support'],
                        },
                        {
                          code: 'enterprise',
                          name: 'Enterprise',
                          monthlyPrice: 24999,
                          yearlyPrice: 239990,
                          maxBranches: 999,
                          featuresList: ['Unlimited Branches', 'All Professional Features', 'Advanced Business Analytics', 'Dedicated Account Management'],
                        },
                      ]
                  ).map((pl) => {
                    const priceVal = upgradeBillingCycle === 'yearly' ? pl.yearlyPrice : pl.monthlyPrice;
                    const isCurrentPlan = (subscription?.planCode || '').toLowerCase() === (pl.code || '').toLowerCase() && !isSubscriptionExpired;
                    const btnAction = isSubscriptionExpired
                      ? 'Renewal'
                      : isCurrentPlan
                      ? 'Renewal'
                      : subscription?.planCode
                      ? 'Upgrade'
                      : 'Activation';
                    const cannotDowngrade = pl.maxBranches < 999 && quotas.branches.current > pl.maxBranches;

                    return (
                      <div
                        key={pl.code}
                        className={`p-5 border flex flex-col justify-between space-y-4 ${
                          pl.isPopular
                            ? 'bg-[#12100d] border-[#c5a880]/60'
                            : 'bg-[#111111] border-neutral-800'
                        }`}
                      >
                        <div className="space-y-3">
                          <div className="flex items-center justify-between">
                            <span className="font-serif text-lg text-white">{pl.name}</span>
                            {isCurrentPlan ? (
                              <span className="px-2 py-0.5 text-[9px] font-mono uppercase bg-emerald-950/60 text-emerald-400 border border-emerald-700/40">
                                CURRENT
                              </span>
                            ) : pl.isPopular ? (
                              <span className="px-2 py-0.5 text-[9px] font-mono uppercase bg-[#c5a880]/20 text-[#c5a880] border border-[#c5a880]/40">
                                POPULAR
                              </span>
                            ) : null}
                          </div>
                          <div className="font-mono text-2xl font-bold text-[#c5a880]">
                            ₹{Number(priceVal || 0).toLocaleString('en-IN')}
                            <span className="text-xs text-neutral-400 font-normal">/{upgradeBillingCycle === 'yearly' ? 'yr' : 'mo'}</span>
                          </div>
                          <ul className="space-y-1.5 text-[11px] font-mono text-neutral-300 border-t border-neutral-800 pt-3">
                            {(Array.isArray(pl.featuresList) && pl.featuresList.length > 0
                              ? pl.featuresList
                              : [`Max Branches: ${pl.maxBranches >= 999 ? 'Unlimited' : pl.maxBranches || 1}`]
                            ).map((feat, idx) => (
                              <li key={idx} className="flex items-start space-x-1.5">
                                <Check className="w-3.5 h-3.5 text-[#c5a880] shrink-0 mt-0.5" />
                                <span>{feat}</span>
                              </li>
                            ))}
                          </ul>
                        </div>

                        <button
                          type="button"
                          disabled={actionLoading || cannotDowngrade}
                          onClick={() => handleUpgradePlan(pl.code, upgradeBillingCycle, btnAction)}
                          className={`w-full py-2.5 text-xs font-mono font-bold uppercase tracking-wider flex items-center justify-center space-x-2 transition ${
                            cannotDowngrade
                              ? 'bg-neutral-800 text-neutral-500 cursor-not-allowed'
                              : 'bg-[#c5a880] hover:bg-white text-black'
                          }`}
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                          <span>
                            {cannotDowngrade
                              ? `MAX ${pl.maxBranches} BRANCH LIMIT`
                              : actionLoading
                              ? 'PROCESSING...'
                              : isSubscriptionExpired
                              ? `PAY NOW • RENEW ${pl.name.toUpperCase()}`
                              : isCurrentPlan
                              ? `PAY NOW • EXTEND ${pl.name.toUpperCase()}`
                              : `PAY NOW • ₹${Number(priceVal || 0).toLocaleString('en-IN')}`}
                          </span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* SaaS Payment History Ledger (Separated from Gym Customer Payments) */}
              <div className="space-y-4">
                <div className="flex justify-between items-center border-b border-neutral-800 pb-3">
                  <div>
                    <h4 className="font-serif text-lg text-white">SaaS Payment History</h4>
                    <p className="text-xs text-neutral-400 font-mono">Cryptographically verified Razorpay transactions</p>
                  </div>
                  <span className="text-xs font-mono text-neutral-400">{saasTransactions.length} Transactions</span>
                </div>

                <div className="bg-[#0b0b0b] border border-neutral-800 overflow-x-auto w-full">
                  <table className="w-full min-w-[720px] text-left text-xs font-mono">
                    <thead className="bg-[#121212] uppercase text-neutral-400 text-[10px] tracking-wider border-b border-neutral-800 whitespace-nowrap">
                      <tr>
                        <th className="py-3 px-4">Date</th>
                        <th className="py-3 px-4">Transaction / Order ID</th>
                        <th className="py-3 px-4">Plan &amp; Cycle</th>
                        <th className="py-3 px-4 text-right">Amount</th>
                        <th className="py-3 px-4 text-center">Payment Method</th>
                        <th className="py-3 px-4 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-900">
                      {saasTransactions.length === 0 ? (
                        <tr>
                          <td colSpan="6" className="py-6 text-center text-neutral-500">
                            No SaaS transactions logged yet.
                          </td>
                        </tr>
                      ) : (
                        saasTransactions.map((tx) => {
                          const isMock = tx.isMockPayment || tx.paymentMethod === 'MOCK' || tx.status === 'MOCK_SUCCESS';
                          const isPaid = tx.status === 'PAID' || tx.status === 'MOCK_SUCCESS';
                          return (
                            <tr key={tx._id} className="hover:bg-neutral-900/40">
                              <td className="py-3 px-4 text-neutral-400">
                                {new Date(tx.createdAt).toLocaleString('en-IN')}
                              </td>
                              <td className="py-3 px-4">
                                <div className="text-white">{tx.razorpayOrderId}</div>
                                <div className="text-[10px] text-neutral-500">
                                  {tx.razorpayPaymentId || 'Awaiting completion'}
                                </div>
                              </td>
                              <td className="py-3 px-4">
                                <span className="text-[#c5a880] font-bold uppercase">{tx.planName}</span>{' '}
                                <span className="text-neutral-400">({tx.actionType} • {tx.billingCycle})</span>
                              </td>
                              <td className="py-3 px-4 text-right text-white font-bold">
                                ₹{Number(tx.amount || 0).toLocaleString('en-IN')}
                              </td>
                              <td className="py-3 px-4 text-center">
                                {isMock ? (
                                  <div className="flex flex-col items-center gap-0.5">
                                    <span className="text-[10px] font-bold text-amber-300">MOCK</span>
                                    <span className="px-1.5 py-0.5 text-[8px] uppercase font-bold bg-amber-500/15 text-amber-300 border border-amber-500/40">
                                      TEST / MOCK PAYMENT
                                    </span>
                                  </div>
                                ) : (
                                  <span className="text-[10px] text-sky-400">
                                    {tx.webhookVerified ? 'RAZORPAY (WEBHOOK)' : 'RAZORPAY'}
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-4 text-center">
                                <span
                                  className={`px-2 py-0.5 text-[9px] uppercase font-bold ${
                                    isPaid
                                      ? 'bg-emerald-950/60 text-emerald-400 border border-emerald-800/40'
                                      : tx.status === 'FAILED'
                                      ? 'bg-rose-950/60 text-rose-400 border border-rose-800/40'
                                      : tx.status === 'CANCELLED'
                                      ? 'bg-neutral-800 text-neutral-300 border border-neutral-600'
                                      : 'bg-amber-950/60 text-amber-400 border border-amber-800/40'
                                  }`}
                                >
                                  {tx.status}
                                </span>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Official Tax Invoices Table */}
              <div className="space-y-4">
                <div className="flex justify-between items-center border-b border-neutral-800 pb-3">
                  <div>
                    <h4 className="font-serif text-lg text-white">Official Tax Invoices & Proformas</h4>
                    <p className="text-xs text-neutral-400 font-mono">Sequential GST billing records</p>
                  </div>
                  <span className="text-xs font-mono text-neutral-400">{invoices.length} Invoices</span>
                </div>

                <div className="bg-[#0b0b0b] border border-neutral-800 overflow-x-auto w-full">
                  <table className="w-full min-w-[820px] text-left text-xs font-mono">
                    <thead className="bg-[#121212] uppercase text-neutral-400 text-[10px] tracking-wider border-b border-neutral-800 whitespace-nowrap">
                      <tr>
                        <th className="py-3 px-4">Invoice #</th>
                        <th className="py-3 px-4">Date</th>
                        <th className="py-3 px-4">Subscription Plan</th>
                        <th className="py-3 px-4 text-right">Base Amount</th>
                        <th className="py-3 px-4 text-right">18% GST</th>
                        <th className="py-3 px-4 text-right">Total Payable</th>
                        <th className="py-3 px-4 text-center">Status</th>
                        <th className="py-3 px-4 text-center">Tax Receipt</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-900">
                      {invoices.length === 0 ? (
                        <tr>
                          <td colSpan="8" className="py-8 text-center text-neutral-500">
                            No billing invoices generated yet.
                          </td>
                        </tr>
                      ) : (
                        invoices.map((inv) => (
                          <tr key={inv._id} className="hover:bg-neutral-900/40 transition-colors">
                            <td className="py-3 px-4 text-[#c5a880] font-bold">
                              {inv.invoiceNumber}
                            </td>
                            <td className="py-3 px-4 text-neutral-400">
                              {new Date(inv.createdAt).toLocaleDateString()}
                            </td>
                            <td className="py-3 px-4 text-neutral-300 uppercase">
                              {inv.subscriptionDetails?.planName} ({inv.subscriptionDetails?.billingCycle})
                            </td>
                            <td className="py-3 px-4 text-right text-neutral-400">
                              ₹{inv.pricing?.baseAmount?.toLocaleString('en-IN')}
                            </td>
                            <td className="py-3 px-4 text-right text-neutral-400">
                              ₹{inv.pricing?.taxAmount?.toLocaleString('en-IN')}
                            </td>
                            <td className="py-3 px-4 text-right text-white font-bold">
                              ₹{inv.pricing?.totalPayable?.toLocaleString('en-IN')}
                            </td>
                            <td className="py-3 px-4 text-center">
                              <span
                                className={`px-2 py-0.5 text-[9px] uppercase font-bold ${
                                  inv.status === 'Paid'
                                    ? 'bg-emerald-950/60 text-emerald-400 border border-emerald-800/40'
                                    : 'bg-amber-950/60 text-amber-400 border border-amber-800/40'
                                }`}
                              >
                                {inv.status}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-center">
                              <button
                                onClick={() => setSelectedInvoice(inv)}
                                className="px-3 py-1 bg-neutral-900 hover:bg-[#c5a880]/10 border border-neutral-800 hover:border-[#c5a880]/40 text-[#c5a880] text-[11px] uppercase tracking-wider transition-colors inline-flex items-center space-x-1"
                              >
                                <FileText className="w-3.5 h-3.5" />
                                <span>VIEW INVOICE</span>
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

            </div>
          )}

          {/* TAB 6: GYM PROFILE & SETTINGS */}
          {activeTab === 'settings' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              
              {/* Gym Brand Profile Configuration */}
              <div className="bg-[#0b0b0b] border border-neutral-800 p-6 space-y-5">
                <div>
                  <h3 className="text-lg font-serif text-white">Gym Brand & Facility Details</h3>
                  <p className="text-xs font-mono text-neutral-400">Tenant brand parameters</p>
                </div>

                <form onSubmit={handleUpdateSettings} className="space-y-4 text-xs font-mono">
                  <div>
                    <label className="block uppercase text-neutral-400 mb-1">Gym / Sanctuary Brand Name</label>
                    <input
                      type="text"
                      required
                      value={settingsForm.name}
                      onChange={(e) => setSettingsForm({ ...settingsForm, name: e.target.value })}
                      className="w-full bg-[#111111] border border-neutral-800 px-3 py-2 text-white focus:outline-none focus:border-[#c5a880]"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block uppercase text-neutral-400 mb-1">Business Phone</label>
                      <input
                        type="text"
                        value={settingsForm.phone}
                        onChange={(e) => setSettingsForm({ ...settingsForm, phone: e.target.value })}
                        className="w-full bg-[#111111] border border-neutral-800 px-3 py-2 text-white focus:outline-none focus:border-[#c5a880]"
                      />
                    </div>
                    <div>
                      <label className="block uppercase text-neutral-400 mb-1">Contact Email</label>
                      <input
                        type="email"
                        value={settingsForm.contactEmail}
                        onChange={(e) => setSettingsForm({ ...settingsForm, contactEmail: e.target.value })}
                        className="w-full bg-[#111111] border border-neutral-800 px-3 py-2 text-white focus:outline-none focus:border-[#c5a880]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block uppercase text-neutral-400 mb-1">City</label>
                      <input
                        type="text"
                        value={settingsForm.city}
                        onChange={(e) => setSettingsForm({ ...settingsForm, city: e.target.value })}
                        className="w-full bg-[#111111] border border-neutral-800 px-3 py-2 text-white focus:outline-none focus:border-[#c5a880]"
                      />
                    </div>
                    <div>
                      <label className="block uppercase text-neutral-400 mb-1">State / Region</label>
                      <input
                        type="text"
                        value={settingsForm.state}
                        onChange={(e) => setSettingsForm({ ...settingsForm, state: e.target.value })}
                        className="w-full bg-[#111111] border border-neutral-800 px-3 py-2 text-white focus:outline-none focus:border-[#c5a880]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block uppercase text-neutral-400 mb-1">Street Address</label>
                    <textarea
                      rows="2"
                      value={settingsForm.address}
                      onChange={(e) => setSettingsForm({ ...settingsForm, address: e.target.value })}
                      className="w-full bg-[#111111] border border-neutral-800 px-3 py-2 text-white focus:outline-none focus:border-[#c5a880]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={actionLoading}
                    className="px-5 py-2 bg-[#c5a880] text-black font-semibold uppercase tracking-wider transition-colors disabled:opacity-50"
                  >
                    {actionLoading ? 'SAVING...' : 'SAVE BRAND PROFILE'}
                  </button>
                </form>
              </div>

              {/* Owner Profile & Security Column */}
              <div className="space-y-8">
                {/* Owner Account Details */}
                <div className="bg-[#0b0b0b] border border-neutral-800 p-6 space-y-4">
                  <h3 className="text-lg font-serif text-white">Owner Administrator Profile</h3>
                  <form onSubmit={handleUpdateOwnerProfile} className="space-y-3 text-xs font-mono">
                    <div>
                      <label className="block uppercase text-neutral-400 mb-1">Owner Full Name</label>
                      <input
                        type="text"
                        required
                        value={ownerProfileForm.name}
                        onChange={(e) => setOwnerProfileForm({ ...ownerProfileForm, name: e.target.value })}
                        className="w-full bg-[#111111] border border-neutral-800 px-3 py-2 text-white focus:outline-none focus:border-[#c5a880]"
                      />
                    </div>
                    <div>
                      <label className="block uppercase text-neutral-400 mb-1">Personal Phone</label>
                      <input
                        type="text"
                        value={ownerProfileForm.phone}
                        onChange={(e) => setOwnerProfileForm({ ...ownerProfileForm, phone: e.target.value })}
                        className="w-full bg-[#111111] border border-neutral-800 px-3 py-2 text-white focus:outline-none focus:border-[#c5a880]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={actionLoading}
                      className="px-4 py-2 border border-[#c5a880] text-[#c5a880] hover:bg-[#c5a880] hover:text-black font-semibold uppercase tracking-wider transition-colors disabled:opacity-50"
                    >
                      UPDATE OWNER INFO
                    </button>
                  </form>
                </div>

                {/* Secure Password Update */}
                <div className="bg-[#0b0b0b] border border-neutral-800 p-6 space-y-4">
                  <h3 className="text-lg font-serif text-white">Security & Password</h3>
                  <form onSubmit={handleChangePassword} className="space-y-3 text-xs font-mono">
                    <div>
                      <label className="block uppercase text-neutral-400 mb-1">Current Password</label>
                      <input
                        type="password"
                        required
                        value={passwordForm.currentPassword}
                        onChange={(e) => setPasswordForm({ ...passwordForm, currentPassword: e.target.value })}
                        placeholder="••••••••••••"
                        className="w-full bg-[#111111] border border-neutral-800 px-3 py-2 text-white focus:outline-none focus:border-[#c5a880]"
                      />
                    </div>
                    <div>
                      <label className="block uppercase text-neutral-400 mb-1">New Password</label>
                      <input
                        type="password"
                        required
                        value={passwordForm.newPassword}
                        onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })}
                        placeholder="At least 6 characters"
                        className="w-full bg-[#111111] border border-neutral-800 px-3 py-2 text-white focus:outline-none focus:border-[#c5a880]"
                      />
                    </div>
                    <div>
                      <label className="block uppercase text-neutral-400 mb-1">Confirm New Password</label>
                      <input
                        type="password"
                        required
                        value={passwordForm.confirmPassword}
                        onChange={(e) => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })}
                        placeholder="••••••••••••"
                        className="w-full bg-[#111111] border border-neutral-800 px-3 py-2 text-white focus:outline-none focus:border-[#c5a880]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={actionLoading}
                      className="px-4 py-2 bg-neutral-800 hover:bg-neutral-700 text-white font-semibold uppercase tracking-wider transition-colors disabled:opacity-50"
                    >
                      CHANGE PASSWORD
                    </button>
                  </form>
                </div>
              </div>

            </div>
          )}

        </main>
      </div>

      {/* MODAL 1: ADD NEW BRANCH (ENTERPRISE MULTI-SECTION WORKFLOW) */}
      {showAddBranchModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md overflow-y-auto">
          <div className="w-full max-w-3xl bg-[#0b0b0b] border border-[#c5a880]/30 p-6 space-y-5 my-8 max-h-[92vh] overflow-y-auto font-mono text-xs">
            <div className="flex justify-between items-center border-b border-neutral-800 pb-3">
              <div>
                <span className="text-[10px] tracking-widest uppercase text-[#c5a880] font-bold block">
                  MULTI-BRANCH EXPANSION PROTOCOL
                </span>
                <h3 className="text-xl font-serif text-white font-bold">Commission New Branch Facility</h3>
              </div>
              <button
                onClick={() => setShowAddBranchModal(false)}
                className="text-neutral-400 hover:text-white p-1"
              >
                ✕
              </button>
            </div>

            {/* Navigation Tabs for 6 Form Sections */}
            <div className="flex flex-wrap items-center gap-1.5 border-b border-neutral-800/80 pb-3">
              {[
                { id: 'basic', label: '1. Basic Info' },
                { id: 'location', label: '2. Location' },
                { id: 'docs', label: '3. Documents' },
                { id: 'facilities', label: '4. Facilities' },
                { id: 'operating', label: '5. Operating' },
                { id: 'media', label: '6. Media' },
              ].map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setActiveBranchFormSection(s.id)}
                  className={`px-3 py-1.5 uppercase font-bold text-[10px] tracking-wider rounded transition ${
                    activeBranchFormSection === s.id
                      ? 'bg-[#c5a880] text-black shadow'
                      : 'bg-[#141414] text-neutral-400 hover:text-white border border-neutral-800'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            <div className="space-y-4">
              {/* SECTION 1: BASIC INFORMATION */}
              {activeBranchFormSection === 'basic' && (
                <div className="space-y-3 animate-fadeIn">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block uppercase text-neutral-400 mb-1">Branch Name *</label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Bandra Luxury Sanctuary"
                        value={branchForm.name}
                        onChange={(e) => setBranchForm({ ...branchForm, name: e.target.value })}
                        className="w-full bg-[#141414] border border-neutral-800 px-3 py-2 text-white focus:border-[#c5a880] outline-none"
                      />
                    </div>
                    <div>
                      <label className="block uppercase text-neutral-400 mb-1">Branch Code (Auto / Custom)</label>
                      <input
                        type="text"
                        placeholder="e.g. BR-BANDRA"
                        value={branchForm.branchCode}
                        onChange={(e) => setBranchForm({ ...branchForm, branchCode: e.target.value })}
                        className="w-full bg-[#141414] border border-neutral-800 px-3 py-2 text-white focus:border-[#c5a880] outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block uppercase text-neutral-400 mb-1">Branch Type</label>
                      <select
                        value={branchForm.branchType}
                        onChange={(e) => setBranchForm({ ...branchForm, branchType: e.target.value })}
                        className="w-full bg-[#141414] border border-neutral-800 px-3 py-2 text-white focus:border-[#c5a880] outline-none"
                      >
                        <option value="Standard">Standard</option>
                        <option value="Premium">Premium</option>
                        <option value="Flagship">Flagship</option>
                      </select>
                    </div>
                    <div>
                      <label className="block uppercase text-neutral-400 mb-1">Branch Manager Name</label>
                      <input
                        type="text"
                        placeholder="e.g. Rohan Mehra"
                        value={branchForm.assignedManagerName}
                        onChange={(e) => setBranchForm({ ...branchForm, assignedManagerName: e.target.value })}
                        className="w-full bg-[#141414] border border-neutral-800 px-3 py-2 text-white focus:border-[#c5a880] outline-none"
                      />
                    </div>
                    <div>
                      <label className="block uppercase text-neutral-400 mb-1">Contact Phone</label>
                      <input
                        type="text"
                        placeholder="+91 98765 43210"
                        value={branchForm.phone}
                        onChange={(e) => setBranchForm({ ...branchForm, phone: e.target.value })}
                        className="w-full bg-[#141414] border border-neutral-800 px-3 py-2 text-white focus:border-[#c5a880] outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block uppercase text-neutral-400 mb-1">Branch Official Email</label>
                    <input
                      type="email"
                      placeholder="bandra@qnoxfit.com"
                      value={branchForm.email}
                      onChange={(e) => setBranchForm({ ...branchForm, email: e.target.value })}
                      className="w-full bg-[#141414] border border-neutral-800 px-3 py-2 text-white focus:border-[#c5a880] outline-none"
                    />
                  </div>
                </div>
              )}

              {/* SECTION 2: LOCATION INFORMATION */}
              {activeBranchFormSection === 'location' && (
                <div className="space-y-3 animate-fadeIn">
                  <div>
                    <label className="block uppercase text-neutral-400 mb-1">Street Address *</label>
                    <input
                      type="text"
                      required
                      placeholder="Plot 42, Turner Road, Bandra West"
                      value={branchForm.address}
                      onChange={(e) => setBranchForm({ ...branchForm, address: e.target.value })}
                      className="w-full bg-[#141414] border border-neutral-800 px-3 py-2 text-white focus:border-[#c5a880] outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block uppercase text-neutral-400 mb-1">Landmark</label>
                      <input
                        type="text"
                        placeholder="Near Linking Road Junction"
                        value={branchForm.landmark}
                        onChange={(e) => setBranchForm({ ...branchForm, landmark: e.target.value })}
                        className="w-full bg-[#141414] border border-neutral-800 px-3 py-2 text-white focus:border-[#c5a880] outline-none"
                      />
                    </div>
                    <div>
                      <label className="block uppercase text-neutral-400 mb-1">City *</label>
                      <input
                        type="text"
                        required
                        placeholder="Mumbai"
                        value={branchForm.city}
                        onChange={(e) => setBranchForm({ ...branchForm, city: e.target.value })}
                        className="w-full bg-[#141414] border border-neutral-800 px-3 py-2 text-white focus:border-[#c5a880] outline-none"
                      />
                    </div>
                    <div>
                      <label className="block uppercase text-neutral-400 mb-1">State / Region</label>
                      <input
                        type="text"
                        placeholder="Maharashtra"
                        value={branchForm.state}
                        onChange={(e) => setBranchForm({ ...branchForm, state: e.target.value })}
                        className="w-full bg-[#141414] border border-neutral-800 px-3 py-2 text-white focus:border-[#c5a880] outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block uppercase text-neutral-400 mb-1">PIN / Postal Code</label>
                    <input
                      type="text"
                      placeholder="400050"
                      value={branchForm.postalCode}
                      onChange={(e) => setBranchForm({ ...branchForm, postalCode: e.target.value })}
                      className="w-full bg-[#141414] border border-neutral-800 px-3 py-2 text-white focus:border-[#c5a880] outline-none"
                    />
                  </div>
                </div>
              )}

              {/* SECTION 3: BUSINESS VERIFICATION DOCUMENTS */}
              {activeBranchFormSection === 'docs' && (
                <div className="space-y-3 animate-fadeIn">
                  <div className="p-3 bg-amber-950/20 border border-amber-500/30 text-amber-200 text-[11px] leading-relaxed">
                    Super Admin verifies property lease deeds and operating licenses before granting approval. Provide public or cloud URLs for your verification dossiers.
                  </div>

                  <div>
                    <label className="block uppercase text-neutral-400 mb-1">Property Ownership / Lease Agreement URL</label>
                    <input
                      type="url"
                      placeholder="https://drive.google.com/lease-agreement.pdf"
                      value={branchForm.propertyLeaseDeedUrl}
                      onChange={(e) => setBranchForm({ ...branchForm, propertyLeaseDeedUrl: e.target.value })}
                      className="w-full bg-[#141414] border border-neutral-800 px-3 py-2 text-white focus:border-[#c5a880] outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block uppercase text-neutral-400 mb-1">Business Registration Certificate URL</label>
                      <input
                        type="url"
                        placeholder="https://cloud.qnox.com/business-reg.pdf"
                        value={branchForm.businessRegistrationUrl}
                        onChange={(e) => setBranchForm({ ...branchForm, businessRegistrationUrl: e.target.value })}
                        className="w-full bg-[#141414] border border-neutral-800 px-3 py-2 text-white focus:border-[#c5a880] outline-none"
                      />
                    </div>
                    <div>
                      <label className="block uppercase text-neutral-400 mb-1">Gym Operating License URL</label>
                      <input
                        type="url"
                        placeholder="https://cloud.qnox.com/operating-license.pdf"
                        value={branchForm.operatingLicenseUrl}
                        onChange={(e) => setBranchForm({ ...branchForm, operatingLicenseUrl: e.target.value })}
                        className="w-full bg-[#141414] border border-neutral-800 px-3 py-2 text-white focus:border-[#c5a880] outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 bg-[#111] border border-neutral-800">
                    <div>
                      <label className="block uppercase text-neutral-400 mb-1">Emergency Contact Name</label>
                      <input
                        type="text"
                        placeholder="Anil Gupta"
                        value={branchForm.emergencyContact.name}
                        onChange={(e) => setBranchForm({
                          ...branchForm,
                          emergencyContact: { ...branchForm.emergencyContact, name: e.target.value }
                        })}
                        className="w-full bg-[#141414] border border-neutral-800 px-3 py-2 text-white focus:border-[#c5a880] outline-none"
                      />
                    </div>
                    <div>
                      <label className="block uppercase text-neutral-400 mb-1">Emergency Phone</label>
                      <input
                        type="text"
                        placeholder="+91 98200 11223"
                        value={branchForm.emergencyContact.phone}
                        onChange={(e) => setBranchForm({
                          ...branchForm,
                          emergencyContact: { ...branchForm.emergencyContact, phone: e.target.value }
                        })}
                        className="w-full bg-[#141414] border border-neutral-800 px-3 py-2 text-white focus:border-[#c5a880] outline-none"
                      />
                    </div>
                    <div>
                      <label className="block uppercase text-neutral-400 mb-1">Relation / Role</label>
                      <input
                        type="text"
                        placeholder="General Manager"
                        value={branchForm.emergencyContact.relation}
                        onChange={(e) => setBranchForm({
                          ...branchForm,
                          emergencyContact: { ...branchForm.emergencyContact, relation: e.target.value }
                        })}
                        className="w-full bg-[#141414] border border-neutral-800 px-3 py-2 text-white focus:border-[#c5a880] outline-none"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* SECTION 4: FACILITIES & INFRASTRUCTURE */}
              {activeBranchFormSection === 'facilities' && (
                <div className="space-y-3 animate-fadeIn">
                  <span className="text-neutral-400 block uppercase tracking-wider text-[10px]">
                    Select All Amenities Available at this Physical Branch:
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {[
                      { key: 'cardioEquipment', label: 'Cardio Equipment' },
                      { key: 'weightTraining', label: 'Weight Training' },
                      { key: 'personalTraining', label: 'Personal Training' },
                      { key: 'swimmingPool', label: 'Swimming Pool' },
                      { key: 'steamAndSauna', label: 'Steam & Sauna' },
                      { key: 'lockerRoom', label: 'Locker Room' },
                      { key: 'showerFacilities', label: 'Shower Facilities' },
                      { key: 'parking', label: 'Dedicated Parking' },
                    ].map((amenity) => (
                      <label
                        key={amenity.key}
                        className={`p-3 border flex items-center space-x-2.5 cursor-pointer rounded transition ${
                          branchForm.facilitiesBreakdown[amenity.key]
                            ? 'bg-[#c5a880]/15 border-[#c5a880] text-white'
                            : 'bg-[#121212] border-neutral-800 text-neutral-500'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={branchForm.facilitiesBreakdown[amenity.key]}
                          onChange={(e) => setBranchForm({
                            ...branchForm,
                            facilitiesBreakdown: {
                              ...branchForm.facilitiesBreakdown,
                              [amenity.key]: e.target.checked,
                            },
                          })}
                          className="accent-[#c5a880]"
                        />
                        <span className="text-[11px] font-semibold">{amenity.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {/* SECTION 5: OPERATING INFO */}
              {activeBranchFormSection === 'operating' && (
                <div className="space-y-3 animate-fadeIn">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block uppercase text-neutral-400 mb-1">Weekday Operating Hours</label>
                      <input
                        type="text"
                        placeholder="06:00 - 22:30"
                        value={branchForm.openingHours.weekdays}
                        onChange={(e) => setBranchForm({
                          ...branchForm,
                          openingHours: { ...branchForm.openingHours, weekdays: e.target.value }
                        })}
                        className="w-full bg-[#141414] border border-neutral-800 px-3 py-2 text-white focus:border-[#c5a880] outline-none"
                      />
                    </div>
                    <div>
                      <label className="block uppercase text-neutral-400 mb-1">Weekend Operating Hours</label>
                      <input
                        type="text"
                        placeholder="07:30 - 20:00"
                        value={branchForm.openingHours.weekends}
                        onChange={(e) => setBranchForm({
                          ...branchForm,
                          openingHours: { ...branchForm.openingHours, weekends: e.target.value }
                        })}
                        className="w-full bg-[#141414] border border-neutral-800 px-3 py-2 text-white focus:border-[#c5a880] outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block uppercase text-neutral-400 mb-1">Maximum Member Capacity *</label>
                    <input
                      type="number"
                      min="10"
                      max="10000"
                      value={branchForm.capacity}
                      onChange={(e) => setBranchForm({ ...branchForm, capacity: Number(e.target.value) })}
                      className="w-full bg-[#141414] border border-neutral-800 px-3 py-2 text-white focus:border-[#c5a880] outline-none"
                    />
                  </div>

                  <div>
                    <label className="block uppercase text-neutral-400 mb-1">Branch Description</label>
                    <textarea
                      rows={3}
                      placeholder="Describe the aesthetic, elite facilities, and services available..."
                      value={branchForm.description}
                      onChange={(e) => setBranchForm({ ...branchForm, description: e.target.value })}
                      className="w-full bg-[#141414] border border-neutral-800 px-3 py-2 text-white focus:border-[#c5a880] outline-none"
                    />
                  </div>
                </div>
              )}

              {/* SECTION 6: MEDIA */}
              {activeBranchFormSection === 'media' && (
                <div className="space-y-3 animate-fadeIn">
                  <ImageUploadField
                    label="Hero Image"
                    placeholder="https://images.unsplash.com/photo-1540497077202-7c8a3999166f..."
                    value={branchForm.heroImage}
                    onChange={(val) => setBranchForm({ ...branchForm, heroImage: val })}
                  />

                  <MultiImageUploadField
                    label="Interior Gallery Images"
                    placeholder="https://example.com/interior1.jpg, https://example.com/interior2.jpg"
                    value={branchForm.interiorGallery}
                    onChange={(val) => setBranchForm({ ...branchForm, interiorGallery: val })}
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <MultiImageUploadField
                      label="Equipment Images"
                      placeholder="Comma-separated image URLs"
                      value={branchForm.equipmentImages}
                      onChange={(val) => setBranchForm({ ...branchForm, equipmentImages: val })}
                    />
                    <MultiImageUploadField
                      label="Exterior Facade Images"
                      placeholder="Comma-separated image URLs"
                      value={branchForm.exteriorImages}
                      onChange={(val) => setBranchForm({ ...branchForm, exteriorImages: val })}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Bottom Actions: Save as Draft vs Submit for Verification */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-neutral-800">
              <span className="text-[10px] text-neutral-500">
                * Submitted applications undergo Super Admin geofence & compliance verification.
              </span>
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={() => handleSaveBranch('DRAFT')}
                  className="px-4 py-2 border border-neutral-700 hover:border-neutral-500 text-neutral-300 uppercase font-bold text-[10px] tracking-wider rounded transition"
                >
                  SAVE AS DRAFT
                </button>
                <button
                  type="button"
                  disabled={actionLoading || !branchForm.name || !branchForm.address || !branchForm.city}
                  onClick={() => handleSaveBranch('SUBMIT')}
                  className="px-5 py-2 bg-[#c5a880] hover:bg-white text-black font-bold uppercase text-[10px] tracking-wider rounded transition disabled:opacity-40"
                >
                  {actionLoading ? 'SUBMITTING...' : 'SUBMIT FOR VERIFICATION'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: EDIT BRANCH */}
      {editingBranch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-lg bg-[#0c0c0c] border border-neutral-800 p-6 space-y-4">
            <div className="flex justify-between items-center border-b border-neutral-800 pb-3">
              <h3 className="text-xl font-serif text-white">Edit Branch Profile</h3>
              <button onClick={() => setEditingBranch(null)} className="text-neutral-400 hover:text-white">✕</button>
            </div>
            <form onSubmit={handleUpdateBranch} className="space-y-3 text-xs font-mono">
              <div>
                <label className="block uppercase text-neutral-400 mb-1">Branch Name</label>
                <input
                  type="text"
                  required
                  value={editingBranch.name}
                  onChange={(e) => setEditingBranch({ ...editingBranch, name: e.target.value })}
                  className="w-full bg-[#141414] border border-neutral-800 px-3 py-2 text-white focus:border-[#c5a880]"
                />
              </div>

              <div>
                <label className="block uppercase text-neutral-400 mb-1">Address</label>
                <input
                  type="text"
                  required
                  value={editingBranch.address || ''}
                  onChange={(e) => setEditingBranch({ ...editingBranch, address: e.target.value })}
                  className="w-full bg-[#141414] border border-neutral-800 px-3 py-2 text-white focus:border-[#c5a880]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block uppercase text-neutral-400 mb-1">Contact Phone</label>
                  <input
                    type="text"
                    value={editingBranch.phone || ''}
                    onChange={(e) => setEditingBranch({ ...editingBranch, phone: e.target.value })}
                    className="w-full bg-[#141414] border border-neutral-800 px-3 py-2 text-white focus:border-[#c5a880]"
                  />
                </div>
                <div>
                  <label className="block uppercase text-neutral-400 mb-1">Capacity</label>
                  <input
                    type="number"
                    value={editingBranch.capacity || 150}
                    onChange={(e) => setEditingBranch({ ...editingBranch, capacity: Number(e.target.value) })}
                    className="w-full bg-[#141414] border border-neutral-800 px-3 py-2 text-white focus:border-[#c5a880]"
                  />
                </div>
              </div>

              <div className="flex justify-end space-x-3 pt-3 border-t border-neutral-800">
                <button
                  type="button"
                  onClick={() => setEditingBranch(null)}
                  className="px-4 py-2 border border-neutral-800 text-neutral-400 uppercase"
                >
                  CANCEL
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-5 py-2 bg-[#c5a880] text-black font-semibold uppercase"
                >
                  {actionLoading ? 'SAVING...' : 'SAVE CHANGES'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2B: BRANCH OPERATIONAL SETUP WIZARD (STEP 5) */}
      {showSetupWizardModal && setupWizardBranch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md overflow-y-auto">
          <div className="w-full max-w-2xl bg-[#0b0b0b] border border-[#c5a880]/40 p-6 space-y-5 my-8 max-h-[92vh] overflow-y-auto font-mono text-xs">
            <div className="flex justify-between items-center border-b border-neutral-800 pb-3">
              <div>
                <span className="text-[10px] tracking-widest uppercase text-emerald-400 font-bold block flex items-center space-x-1">
                  <CheckCircle className="w-3.5 h-3.5" />
                  <span>SUPER ADMIN VERIFIED &bull; SETUP WIZARD (STEP 5)</span>
                </span>
                <h3 className="text-xl font-serif text-white font-bold">Configure Operations: {setupWizardBranch.name}</h3>
              </div>
              <button onClick={() => setShowSetupWizardModal(false)} className="text-neutral-400 hover:text-white p-1">✕</button>
            </div>

            <div className="p-3 bg-emerald-950/20 border border-emerald-500/30 text-emerald-200 text-[11px] leading-relaxed">
              Complete the operational setup checklist below to transition your branch from <strong>INACTIVE</strong> to <strong>ACTIVE</strong> and unlock public website publication.
            </div>

            <form onSubmit={handleCompleteSetup} className="space-y-4">
              {/* 1. Branch Manager Assignment */}
              <div className="p-3.5 bg-[#121212] border border-neutral-800 space-y-2.5">
                <span className="text-[#c5a880] font-bold uppercase text-[10px] block">1. ASSIGN BRANCH MANAGER</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block uppercase text-neutral-400 mb-1">Manager Full Name *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Vikram Sharma"
                      value={wizardForm.assignedManagerName}
                      onChange={(e) => setWizardForm({ ...wizardForm, assignedManagerName: e.target.value })}
                      className="w-full bg-[#181818] border border-neutral-800 px-3 py-2 text-white focus:border-[#c5a880] outline-none"
                    />
                  </div>
                  <div>
                    <label className="block uppercase text-neutral-400 mb-1">Manager Direct Email *</label>
                    <input
                      type="email"
                      required
                      placeholder="vikram@sanctuary.in"
                      value={wizardForm.assignedManagerEmail}
                      onChange={(e) => setWizardForm({ ...wizardForm, assignedManagerEmail: e.target.value })}
                      className="w-full bg-[#181818] border border-neutral-800 px-3 py-2 text-white focus:border-[#c5a880] outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* 2. Assign Coaches / Trainers */}
              <div className="p-3.5 bg-[#121212] border border-neutral-800 space-y-2.5">
                <span className="text-[#c5a880] font-bold uppercase text-[10px] block">2. ASSIGN SANCTUARY COACHES / TRAINERS</span>
                {trainers.length === 0 ? (
                  <p className="text-neutral-500 text-[11px]">No coaches on roster yet. You can onboard coaches anytime in Coaches tab.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {trainers.map((t) => {
                      const isAssigned = wizardForm.assignedTrainerIds.includes(t._id);
                      return (
                        <label
                          key={t._id}
                          className={`p-2.5 border rounded flex items-center space-x-2.5 cursor-pointer transition ${
                            isAssigned ? 'bg-[#c5a880]/15 border-[#c5a880] text-white' : 'bg-[#181818] border-neutral-800 text-neutral-400'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={isAssigned}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setWizardForm({
                                ...wizardForm,
                                assignedTrainerIds: checked
                                  ? [...wizardForm.assignedTrainerIds, t._id]
                                  : wizardForm.assignedTrainerIds.filter((id) => id !== t._id),
                              });
                            }}
                            className="accent-[#c5a880]"
                          />
                          <div>
                            <span className="font-bold text-white block">{t.name}</span>
                            <span className="text-[10px] text-neutral-400">{t.title}</span>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 3. Confirm Operating Hours */}
              <div className="p-3.5 bg-[#121212] border border-neutral-800 space-y-2.5">
                <span className="text-[#c5a880] font-bold uppercase text-[10px] block">3. CONFIRM OPERATING SCHEDULE</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block uppercase text-neutral-400 mb-1">Weekdays Hours</label>
                    <input
                      type="text"
                      value={wizardForm.openingHours.weekdays}
                      onChange={(e) => setWizardForm({
                        ...wizardForm,
                        openingHours: { ...wizardForm.openingHours, weekdays: e.target.value }
                      })}
                      className="w-full bg-[#181818] border border-neutral-800 px-3 py-2 text-white focus:border-[#c5a880] outline-none"
                    />
                  </div>
                  <div>
                    <label className="block uppercase text-neutral-400 mb-1">Weekends Hours</label>
                    <input
                      type="text"
                      value={wizardForm.openingHours.weekends}
                      onChange={(e) => setWizardForm({
                        ...wizardForm,
                        openingHours: { ...wizardForm.openingHours, weekends: e.target.value }
                      })}
                      className="w-full bg-[#181818] border border-neutral-800 px-3 py-2 text-white focus:border-[#c5a880] outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* 4. Pricing & Settlement Rate */}
              <div className="p-3.5 bg-[#121212] border border-neutral-800 space-y-2.5">
                <span className="text-[#c5a880] font-bold uppercase text-[10px] block">4. CAPACITY & CROSS-SANCTUARY REVENUE SETTLEMENT</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block uppercase text-neutral-400 mb-1">Member Capacity</label>
                    <input
                      type="number"
                      value={wizardForm.capacity}
                      onChange={(e) => setWizardForm({ ...wizardForm, capacity: Number(e.target.value) })}
                      className="w-full bg-[#181818] border border-neutral-800 px-3 py-2 text-white focus:border-[#c5a880] outline-none"
                    />
                  </div>
                  <div>
                    <label className="block uppercase text-neutral-400 mb-1">Settlement Rate per Visit (₹)</label>
                    <input
                      type="number"
                      value={wizardForm.settlementRatePerVisit}
                      onChange={(e) => setWizardForm({ ...wizardForm, settlementRatePerVisit: Number(e.target.value) })}
                      className="w-full bg-[#181818] border border-neutral-800 px-3 py-2 text-white focus:border-[#c5a880] outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end space-x-3 pt-3 border-t border-neutral-800">
                <button
                  type="button"
                  onClick={() => setShowSetupWizardModal(false)}
                  className="px-4 py-2 border border-neutral-800 text-neutral-400 uppercase font-bold text-[10px]"
                >
                  CANCEL
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-5 py-2 bg-[#c5a880] hover:bg-white text-black font-bold uppercase text-[10px] tracking-wider rounded transition"
                >
                  {actionLoading ? 'SAVING CONFIGURATION...' : 'COMPLETE SETUP & UNLOCK PUBLICATION'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2C: PREVIEW & PUBLISH TO PUBLIC WEBSITE (STEP 7) */}
      {showPublishPreviewModal && publishPreviewBranch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md overflow-y-auto">
          <div className="w-full max-w-xl bg-[#0b0b0b] border border-sky-500/40 p-6 space-y-5 my-8 font-mono text-xs">
            <div className="flex justify-between items-center border-b border-neutral-800 pb-3">
              <div>
                <span className="text-[10px] tracking-widest uppercase text-sky-400 font-bold block flex items-center space-x-1">
                  <Sparkles className="w-3.5 h-3.5 text-sky-400" />
                  <span>STEP 7 &bull; PUBLIC LISTING PREVIEW</span>
                </span>
                <h3 className="text-xl font-serif text-white font-bold">Publish {publishPreviewBranch.name} to Website</h3>
              </div>
              <button onClick={() => setShowPublishPreviewModal(false)} className="text-neutral-400 hover:text-white p-1">✕</button>
            </div>

            <p className="text-neutral-300 text-[11px] leading-relaxed">
              Below is an exact preview of how your verified branch will be presented to prospective luxury members on the QNOX public website discovery portal:
            </p>

            {/* Public Card Mockup */}
            <div className="bg-[#121212] border border-neutral-800 rounded overflow-hidden shadow-2xl">
              <div className="h-44 bg-neutral-900 relative">
                <img
                  src={publishPreviewBranch.heroImage || 'https://images.unsplash.com/photo-1540497077202-7c8a3999166f?auto=format&fit=crop&w=1200&q=80'}
                  alt={publishPreviewBranch.name}
                  className="w-full h-full object-cover"
                />
                <div className="absolute top-3 left-3 px-2 py-0.5 bg-black/80 border border-neutral-700 text-[10px] font-bold text-[#c5a880]">
                  {publishPreviewBranch.branchCode || 'BR-MAIN'}
                </div>
                <div className="absolute top-3 right-3 px-2 py-0.5 bg-emerald-950/90 border border-emerald-500/50 text-emerald-300 text-[10px] font-bold flex items-center space-x-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span>LIVE: OPEN</span>
                </div>
              </div>

              <div className="p-4 space-y-2">
                <div className="flex justify-between items-start">
                  <div>
                    <h4 className="font-serif text-lg text-white font-bold">{publishPreviewBranch.name}</h4>
                    <p className="text-[11px] text-neutral-400 flex items-center space-x-1">
                      <MapPin className="w-3.5 h-3.5 text-[#c5a880]" />
                      <span>{publishPreviewBranch.address || publishPreviewBranch.location}</span>
                    </p>
                  </div>
                  <span className="text-[10px] px-2 py-0.5 bg-[#c5a880]/15 text-[#c5a880] border border-[#c5a880]/30 font-bold uppercase rounded">
                    {publishPreviewBranch.branchType || 'Standard'}
                  </span>
                </div>

                <div className="text-[10px] text-neutral-400 pt-1">
                  Hours: {publishPreviewBranch.openingHours?.weekdays || '06:00 - 22:30'} &bull; Max Cap: {publishPreviewBranch.capacity || 150} Members
                </div>
              </div>
            </div>

            <div className="flex justify-end space-x-3 pt-3 border-t border-neutral-800">
              <button
                type="button"
                onClick={() => setShowPublishPreviewModal(false)}
                className="px-4 py-2 border border-neutral-800 text-neutral-400 uppercase font-bold text-[10px]"
              >
                CANCEL
              </button>
              <button
                type="button"
                disabled={actionLoading}
                onClick={() => handlePublishBranch(publishPreviewBranch._id)}
                className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold uppercase text-[10px] tracking-wider rounded transition flex items-center space-x-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>CONFIRM & PUBLISH TO WEBSITE</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: ONBOARD COACH */}
      {showAddTrainerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-lg bg-[#0c0c0c] border border-neutral-800 p-6 space-y-4">
            <div className="flex justify-between items-center border-b border-neutral-800 pb-3">
              <h3 className="text-xl font-serif text-white">Onboard Sanctuary Coach</h3>
              <button onClick={() => setShowAddTrainerModal(false)} className="text-neutral-400 hover:text-white">✕</button>
            </div>
            <form onSubmit={handleCreateTrainer} className="space-y-3 text-xs font-mono">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block uppercase text-neutral-400 mb-1">Coach Name</label>
                  <input
                    type="text"
                    required
                    placeholder="Marcus Vance"
                    value={trainerForm.name}
                    onChange={(e) => setTrainerForm({ ...trainerForm, name: e.target.value })}
                    className="w-full bg-[#141414] border border-neutral-800 px-3 py-2 text-white focus:border-[#c5a880]"
                  />
                </div>
                <div>
                  <label className="block uppercase text-neutral-400 mb-1">Title / Designation</label>
                  <input
                    type="text"
                    required
                    value={trainerForm.title}
                    onChange={(e) => setTrainerForm({ ...trainerForm, title: e.target.value })}
                    className="w-full bg-[#141414] border border-neutral-800 px-3 py-2 text-white focus:border-[#c5a880]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block uppercase text-neutral-400 mb-1">Email</label>
                  <input
                    type="email"
                    placeholder="coach@gym.com"
                    value={trainerForm.email}
                    onChange={(e) => setTrainerForm({ ...trainerForm, email: e.target.value })}
                    className="w-full bg-[#141414] border border-neutral-800 px-3 py-2 text-white focus:border-[#c5a880]"
                  />
                </div>
                <div>
                  <label className="block uppercase text-neutral-400 mb-1">Phone</label>
                  <input
                    type="text"
                    placeholder="+91 98765 43210"
                    value={trainerForm.phone}
                    onChange={(e) => setTrainerForm({ ...trainerForm, phone: e.target.value })}
                    className="w-full bg-[#141414] border border-neutral-800 px-3 py-2 text-white focus:border-[#c5a880]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block uppercase text-neutral-400 mb-1">Assigned Branch</label>
                  <select
                    value={trainerForm.branchId}
                    onChange={(e) => setTrainerForm({ ...trainerForm, branchId: e.target.value })}
                    className="w-full bg-[#141414] border border-neutral-800 px-3 py-2 text-white focus:border-[#c5a880]"
                  >
                    <option value="">All Branches</option>
                    {branches.map(b => (
                      <option key={b._id} value={b._id}>{b.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block uppercase text-neutral-400 mb-1">Working Hours</label>
                  <input
                    type="text"
                    value={trainerForm.workingHours}
                    onChange={(e) => setTrainerForm({ ...trainerForm, workingHours: e.target.value })}
                    className="w-full bg-[#141414] border border-neutral-800 px-3 py-2 text-white focus:border-[#c5a880]"
                  />
                </div>
              </div>

              <div className="flex justify-end space-x-3 pt-3 border-t border-neutral-800">
                <button
                  type="button"
                  onClick={() => setShowAddTrainerModal(false)}
                  className="px-4 py-2 border border-neutral-800 text-neutral-400 uppercase"
                >
                  CANCEL
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-5 py-2 bg-[#c5a880] text-black font-semibold uppercase"
                >
                  {actionLoading ? 'ONBOARDING...' : 'ONBOARD'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: EDIT COACH */}
      {editingTrainer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-lg bg-[#0c0c0c] border border-neutral-800 p-6 space-y-4">
            <div className="flex justify-between items-center border-b border-neutral-800 pb-3">
              <h3 className="text-xl font-serif text-white">Edit Coach Profile</h3>
              <button onClick={() => setEditingTrainer(null)} className="text-neutral-400 hover:text-white">✕</button>
            </div>
            <form onSubmit={handleUpdateTrainer} className="space-y-3 text-xs font-mono">
              <div>
                <label className="block uppercase text-neutral-400 mb-1">Coach Name</label>
                <input
                  type="text"
                  required
                  value={editingTrainer.name}
                  onChange={(e) => setEditingTrainer({ ...editingTrainer, name: e.target.value })}
                  className="w-full bg-[#141414] border border-neutral-800 px-3 py-2 text-white focus:border-[#c5a880]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block uppercase text-neutral-400 mb-1">Title</label>
                  <input
                    type="text"
                    required
                    value={editingTrainer.title || ''}
                    onChange={(e) => setEditingTrainer({ ...editingTrainer, title: e.target.value })}
                    className="w-full bg-[#141414] border border-neutral-800 px-3 py-2 text-white focus:border-[#c5a880]"
                  />
                </div>
                <div>
                  <label className="block uppercase text-neutral-400 mb-1">Phone</label>
                  <input
                    type="text"
                    value={editingTrainer.phone || ''}
                    onChange={(e) => setEditingTrainer({ ...editingTrainer, phone: e.target.value })}
                    className="w-full bg-[#141414] border border-neutral-800 px-3 py-2 text-white focus:border-[#c5a880]"
                  />
                </div>
              </div>

              <div className="flex justify-end space-x-3 pt-3 border-t border-neutral-800">
                <button
                  type="button"
                  onClick={() => setEditingTrainer(null)}
                  className="px-4 py-2 border border-neutral-800 text-neutral-400 uppercase"
                >
                  CANCEL
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-5 py-2 bg-[#c5a880] text-black font-semibold uppercase"
                >
                  {actionLoading ? 'SAVING...' : 'SAVE CHANGES'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 5: REGISTER MEMBER */}
      {showAddMemberModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm overflow-y-auto">
          <div className="w-full max-w-lg bg-[#0c0c0c] border border-neutral-800 p-6 space-y-4 my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-neutral-800 pb-3">
              <h3 className="text-xl font-serif text-white">Register Sanctuary Member</h3>
              <button onClick={() => setShowAddMemberModal(false)} className="text-neutral-400 hover:text-white">✕</button>
            </div>
            <form onSubmit={handleCreateMember} className="space-y-3 text-xs font-mono">
              <ImageUploadField
                label="Member Photo (Optional)"
                value={memberForm.avatar}
                onChange={(val) => setMemberForm({ ...memberForm, avatar: val })}
                placeholder="https://.../member-photo.jpg"
              />
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block uppercase text-neutral-400 mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    placeholder="Sophia Sterling"
                    value={memberForm.name}
                    onChange={(e) => setMemberForm({ ...memberForm, name: e.target.value })}
                    className="w-full bg-[#141414] border border-neutral-800 px-3 py-2 text-white focus:border-[#c5a880]"
                  />
                </div>
                <div>
                  <label className="block uppercase text-neutral-400 mb-1">Email</label>
                  <input
                    type="email"
                    required
                    placeholder="member@client.com"
                    value={memberForm.email}
                    onChange={(e) => setMemberForm({ ...memberForm, email: e.target.value })}
                    className="w-full bg-[#141414] border border-neutral-800 px-3 py-2 text-white focus:border-[#c5a880]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block uppercase text-neutral-400 mb-1">Phone</label>
                  <input
                    type="text"
                    placeholder="+91 98765 43210"
                    value={memberForm.phone}
                    onChange={(e) => setMemberForm({ ...memberForm, phone: e.target.value })}
                    className="w-full bg-[#141414] border border-neutral-800 px-3 py-2 text-white focus:border-[#c5a880]"
                  />
                </div>
                <div>
                  <label className="block uppercase text-neutral-400 mb-1">Primary Branch</label>
                  <select
                    value={memberForm.branchId}
                    onChange={(e) => setMemberForm({ ...memberForm, branchId: e.target.value })}
                    className="w-full bg-[#141414] border border-neutral-800 px-3 py-2 text-white focus:border-[#c5a880]"
                  >
                    <option value="">Primary Location</option>
                    {branches.map(b => (
                      <option key={b._id} value={b._id}>{b.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block uppercase text-neutral-400 mb-1">Residency Plan</label>
                  <input
                    type="text"
                    value={memberForm.planName}
                    onChange={(e) => setMemberForm({ ...memberForm, planName: e.target.value })}
                    className="w-full bg-[#141414] border border-neutral-800 px-3 py-2 text-white focus:border-[#c5a880]"
                  />
                </div>
                <div>
                  <label className="block uppercase text-neutral-400 mb-1">Duration (Months)</label>
                  <input
                    type="number"
                    min="1"
                    max="36"
                    value={memberForm.durationMonths}
                    onChange={(e) => setMemberForm({ ...memberForm, durationMonths: Number(e.target.value) })}
                    className="w-full bg-[#141414] border border-neutral-800 px-3 py-2 text-white focus:border-[#c5a880]"
                  />
                </div>
              </div>

              <div className="flex justify-end space-x-3 pt-3 border-t border-neutral-800">
                <button
                  type="button"
                  onClick={() => setShowAddMemberModal(false)}
                  className="px-4 py-2 border border-neutral-800 text-neutral-400 uppercase"
                >
                  CANCEL
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-5 py-2 bg-[#c5a880] text-black font-semibold uppercase"
                >
                  {actionLoading ? 'REGISTERING...' : 'REGISTER'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 6: MEMBER DOSSIER */}
      {viewingMemberDossier && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
          <div className="w-full max-w-md bg-[#0c0c0c] border border-[#c5a880]/40 p-6 space-y-4">
            <div className="flex justify-between items-center border-b border-neutral-800 pb-3">
              <div>
                <span className="text-[10px] font-mono text-[#c5a880] uppercase tracking-widest">MEMBER DOSSIER</span>
                <h3 className="text-xl font-serif text-white">{viewingMemberDossier.name}</h3>
              </div>
              <button onClick={() => setViewingMemberDossier(null)} className="text-neutral-400 hover:text-white">✕</button>
            </div>
            
            <div className="p-4 bg-[#111111] border border-neutral-800 text-xs font-mono space-y-2 rounded">
              <div className="flex justify-between text-neutral-400">
                <span>Pass ID:</span>
                <span className="text-[#c5a880] font-bold">{viewingMemberDossier.memberId}</span>
              </div>
              <div className="flex justify-between text-neutral-400">
                <span>Email:</span>
                <span className="text-white">{viewingMemberDossier.email}</span>
              </div>
              <div className="flex justify-between text-neutral-400">
                <span>Phone:</span>
                <span className="text-white">{viewingMemberDossier.phone || 'N/A'}</span>
              </div>
              <div className="flex justify-between text-neutral-400">
                <span>Branch:</span>
                <span className="text-white">{viewingMemberDossier.assignedBranch?.name || 'Primary Sanctuary'}</span>
              </div>
              <div className="flex justify-between text-neutral-400">
                <span>Plan:</span>
                <span className="text-white">{viewingMemberDossier.membership?.planName || 'Standard'}</span>
              </div>
              <div className="flex justify-between text-neutral-400">
                <span>Status:</span>
                <span className="text-emerald-400 font-bold uppercase">{viewingMemberDossier.membership?.status || 'Active'}</span>
              </div>
            </div>

            <button
              onClick={() => setViewingMemberDossier(null)}
              className="w-full py-2 bg-neutral-800 hover:bg-neutral-700 text-white font-mono text-xs uppercase"
            >
              CLOSE
            </button>
          </div>
        </div>
      )}

      {/* MODAL 7: UPGRADE / DOWNGRADE / RENEW SAAS PLAN */}
      {showUpgradeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md overflow-y-auto">
          <div className="w-full max-w-4xl bg-[#0c0c0c] border border-[#c5a880]/40 p-6 sm:p-8 space-y-6 my-8">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center border-b border-neutral-800 pb-4 gap-4">
              <div>
                <h3 className="text-2xl font-serif text-white">Manage SaaS Subscription Plan</h3>
                <p className="text-xs font-mono text-neutral-400">Upgrade, downgrade, or renew with Razorpay cryptographic verification</p>
              </div>
              <div className="flex items-center gap-3">
                <div className="inline-flex bg-[#161616] p-1 border border-neutral-800 text-xs font-mono">
                  <button
                    type="button"
                    onClick={() => setUpgradeBillingCycle('monthly')}
                    className={`px-3 py-1.5 uppercase font-bold ${upgradeBillingCycle === 'monthly' ? 'bg-[#c5a880] text-black' : 'text-neutral-400'}`}
                  >
                    Monthly
                  </button>
                  <button
                    type="button"
                    onClick={() => setUpgradeBillingCycle('yearly')}
                    className={`px-3 py-1.5 uppercase font-bold ${upgradeBillingCycle === 'yearly' ? 'bg-[#c5a880] text-black' : 'text-neutral-400'}`}
                  >
                    Yearly (-20%)
                  </button>
                </div>
                <button onClick={() => setShowUpgradeModal(false)} className="text-neutral-400 hover:text-white p-1">✕</button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {(plans.length > 0
                ? plans
                : [
                    { code: 'starter', name: 'Starter', monthlyPrice: 4999, yearlyPrice: 47990, maxBranches: 1, featuresList: ['Maximum Branches: 1', 'Gym Owner Dashboard', 'Member & Trainer Management', 'Attendance & Payments', 'Public Visitor Website'] },
                    { code: 'professional', name: 'Professional', monthlyPrice: 11999, yearlyPrice: 115190, maxBranches: 3, isPopular: true, featuresList: ['Maximum Branches: 3', 'All Starter Features', 'Advanced Reports & Analytics', 'AI Fitness Features', 'Priority Support'] },
                    { code: 'enterprise', name: 'Enterprise', monthlyPrice: 24999, yearlyPrice: 239990, maxBranches: 999, featuresList: ['Unlimited Branches', 'All Professional Features', 'Advanced Business Analytics', 'Advanced Staff Management', 'Dedicated Account Management'] },
                  ]
              ).map((p) => {
                const isCurrent = (subscription?.planCode || '').toLowerCase() === p.code;
                const price = upgradeBillingCycle === 'yearly' ? p.yearlyPrice : p.monthlyPrice;
                const currentTierPrice =
                  subscription?.planCode === 'enterprise' ? 24999 : subscription?.planCode === 'professional' ? 11999 : 4999;
                const actionLabel = isCurrent
                  ? 'RENEW CURRENT PLAN'
                  : p.monthlyPrice > currentTierPrice
                  ? 'UPGRADE PLAN'
                  : 'DOWNGRADE PLAN';
                const actionType = isCurrent ? 'Renewal' : p.monthlyPrice > currentTierPrice ? 'Upgrade' : 'Downgrade';
                const exceedsBranches = p.maxBranches < 999 && quotas.branches.current > p.maxBranches;

                return (
                  <div
                    key={p.code}
                    className={`p-5 space-y-4 flex flex-col justify-between relative ${
                      p.isPopular ? 'bg-[#121212] border-2 border-[#c5a880] shadow-xl shadow-[#c5a880]/5' : 'bg-[#101010] border border-neutral-800'
                    }`}
                  >
                    {p.isPopular && (
                      <div className="absolute -top-3 right-4 px-2 py-0.5 bg-[#c5a880] text-black text-[9px] font-mono uppercase font-bold tracking-widest">
                        POPULAR
                      </div>
                    )}
                    <div>
                      <span className="text-[10px] font-mono uppercase tracking-widest text-[#c5a880]">
                        {p.maxBranches >= 999 ? 'UNLIMITED BRANCHES' : `MAX ${p.maxBranches} BRANCH${p.maxBranches === 1 ? '' : 'ES'}`}
                      </span>
                      <h4 className="text-xl font-serif text-white mt-0.5">{p.name}</h4>
                      <p className="text-2xl font-mono font-bold text-white mt-2">
                        ₹{Number(price || 0).toLocaleString('en-IN')}
                        <span className="text-xs text-neutral-400">/{upgradeBillingCycle === 'yearly' ? 'yr' : 'mo'}</span>
                      </p>
                      <ul className="text-xs text-neutral-300 space-y-1.5 mt-4 font-mono">
                        {(p.featuresList || []).map((f, idx) => (
                          <li key={idx}>✓ {f}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="space-y-2">
                      {exceedsBranches && (
                        <p className="text-[10px] text-rose-400 font-mono">
                          Requires ≤ {p.maxBranches} active branch(es) (currently {quotas.branches.current}).
                        </p>
                      )}
                      <button
                        onClick={() => handleUpgradePlan(p.code, upgradeBillingCycle, actionType)}
                        disabled={actionLoading || exceedsBranches}
                        className={`w-full py-2.5 text-xs font-mono uppercase font-semibold transition-colors disabled:opacity-40 ${
                          p.isPopular ? 'bg-[#c5a880] hover:bg-[#d8be98] text-black' : 'bg-neutral-800 hover:bg-neutral-700 text-white'
                        }`}
                      >
                        {actionLoading ? 'PROCESSING...' : actionLabel}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* MODAL 8: VIEW TAX INVOICE */}
      <InvoiceModal
        isOpen={Boolean(selectedInvoice)}
        invoice={selectedInvoice}
        onClose={() => setSelectedInvoice(null)}
      />

      {/* MODAL 9: DEDICATED QR CODE MODAL FOR GYM COUNTER */}
      {qrModalBranch && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#111] border border-[#c5a880]/60 p-6 sm:p-8 max-w-sm w-full text-center relative shadow-2xl space-y-4 font-mono">
            <button
              onClick={() => setQrModalBranch(null)}
              className="absolute top-4 right-4 p-1 text-neutral-400 hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>

            <span className="text-[10px] tracking-widest text-[#c5a880] uppercase block font-bold">
              COUNTER SCAN & ONLINE JOINING QR
            </span>
            <h3 className="font-serif text-2xl text-white font-bold">{qrModalBranch.name}</h3>
            <p className="text-xs text-neutral-400">
              Print this QR code on your reception desk or share on social media. Visitors scanning it will directly open ONLY your gym page.
            </p>

            <div className="p-4 bg-white rounded-md inline-block my-2 shadow-inner">
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(
                  `${APP_CONFIG.VISITOR_APP_URL}/gym/${qrModalBranch.slug || qrModalBranch._id}`
                )}`}
                alt={`QR Code for ${qrModalBranch.name}`}
                className="w-48 h-48 object-contain"
              />
            </div>

            <div className="space-y-2">
              <button
                onClick={() => {
                  const url = `${APP_CONFIG.VISITOR_APP_URL}/gym/${qrModalBranch.slug || qrModalBranch._id}`;
                  navigator.clipboard?.writeText(url);
                  showToast({ type: 'success', message: 'Visitor page link copied!' });
                }}
                className="w-full py-2.5 bg-[#c5a880] hover:bg-white text-black text-xs font-bold uppercase tracking-wider transition flex items-center justify-center space-x-1.5"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>COPY VISITOR URL</span>
              </button>

              <a
                href={`${APP_CONFIG.VISITOR_APP_URL}/gym/${qrModalBranch.subdomain || qrModalBranch.slug || qrModalBranch._id}`}
                target="_blank"
                rel="noreferrer"
                className="w-full py-2 bg-neutral-900 hover:bg-neutral-800 text-neutral-300 text-xs uppercase tracking-wider transition flex items-center justify-center space-x-1.5 border border-neutral-700"
              >
                <ExternalLink className="w-3.5 h-3.5 text-[#c5a880]" />
                <span>PREVIEW LIVE PAGE</span>
              </a>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: CREATE / EDIT CUSTOM TENANT MEMBERSHIP PLAN */}
      {showPlanModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md overflow-y-auto">
          <div className="w-full max-w-lg bg-[#0b0b0b] border border-[#c5a880]/40 p-6 space-y-5 my-8 font-mono text-xs">
            <div className="flex justify-between items-center border-b border-neutral-800 pb-3">
              <h3 className="text-xl font-serif text-white">
                {editingTenantPlan ? 'Update Membership Plan' : 'Create Membership Plan'}
              </h3>
              <button onClick={() => setShowPlanModal(false)} className="text-neutral-400 hover:text-white p-1">✕</button>
            </div>
            <form onSubmit={handleSaveTenantPlan} className="space-y-4">
              {planFormError && (
                <div className="p-3 bg-rose-950/60 border border-rose-500/50 text-rose-300 text-xs font-mono">
                  {planFormError}
                </div>
              )}
              {branches.length > 0 && (
                <div>
                  <label className="block uppercase text-neutral-400 mb-1">Apply to Branch</label>
                  <select
                    value={tenantPlanForm.branch}
                    onChange={(e) => setTenantPlanForm({ ...tenantPlanForm, branch: e.target.value })}
                    className="w-full bg-[#111111] border border-neutral-800 px-3 py-2 text-white focus:outline-none focus:border-[#c5a880]"
                  >
                    <option value="">All Branches (Organization-Wide)</option>
                    {branches.map((b) => (
                      <option key={b._id} value={b._id}>
                        {b.name} ({b.subdomain || b.slug}.qnox.com)
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block uppercase text-neutral-400 mb-1">Plan Name *</label>
                  <input
                    type="text"
                    required
                    value={tenantPlanForm.name}
                    onChange={(e) => setTenantPlanForm({ ...tenantPlanForm, name: e.target.value })}
                    placeholder="IronHouse VIP Access"
                    className="w-full bg-[#111111] border border-neutral-800 px-3 py-2 text-white focus:outline-none focus:border-[#c5a880]"
                  />
                </div>
                <div>
                  <label className="block uppercase text-neutral-400 mb-1">Badge Tag</label>
                  <input
                    type="text"
                    value={tenantPlanForm.tag}
                    onChange={(e) => setTenantPlanForm({ ...tenantPlanForm, tag: e.target.value })}
                    placeholder="MOST POPULAR"
                    className="w-full bg-[#111111] border border-neutral-800 px-3 py-2 text-white focus:outline-none focus:border-[#c5a880]"
                  />
                </div>
              </div>
              <div>
                <label className="block uppercase text-neutral-400 mb-1">Subtitle</label>
                <input
                  type="text"
                  value={tenantPlanForm.subtitle}
                  onChange={(e) => setTenantPlanForm({ ...tenantPlanForm, subtitle: e.target.value })}
                  placeholder="All Equipment + Personal Coach"
                  className="w-full bg-[#111111] border border-neutral-800 px-3 py-2 text-white focus:outline-none focus:border-[#c5a880]"
                />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block uppercase text-neutral-400 mb-1">Monthly (₹) *</label>
                  <input
                    type="number"
                    required
                    value={tenantPlanForm.monthlyPrice}
                    onChange={(e) => setTenantPlanForm({ ...tenantPlanForm, monthlyPrice: e.target.value })}
                    className="w-full bg-[#111111] border border-neutral-800 px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block uppercase text-neutral-400 mb-1">3 Mo (₹)</label>
                  <input
                    type="number"
                    value={tenantPlanForm.quarterlyPrice}
                    onChange={(e) => setTenantPlanForm({ ...tenantPlanForm, quarterlyPrice: e.target.value })}
                    className="w-full bg-[#111111] border border-neutral-800 px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block uppercase text-neutral-400 mb-1">6 Mo (₹)</label>
                  <input
                    type="number"
                    value={tenantPlanForm.halfYearlyPrice}
                    onChange={(e) => setTenantPlanForm({ ...tenantPlanForm, halfYearlyPrice: e.target.value })}
                    className="w-full bg-[#111111] border border-neutral-800 px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block uppercase text-neutral-400 mb-1">12 Mo (₹)</label>
                  <input
                    type="number"
                    value={tenantPlanForm.yearlyPrice}
                    onChange={(e) => setTenantPlanForm({ ...tenantPlanForm, yearlyPrice: e.target.value })}
                    className="w-full bg-[#111111] border border-neutral-800 px-3 py-2 text-white"
                  />
                </div>
              </div>
              <div>
                <label className="block uppercase text-neutral-400 mb-1">Benefits (Comma-Separated)</label>
                <textarea
                  rows={2}
                  value={tenantPlanForm.benefitsText}
                  onChange={(e) => setTenantPlanForm({ ...tenantPlanForm, benefitsText: e.target.value })}
                  className="w-full bg-[#111111] border border-neutral-800 px-3 py-2 text-white focus:outline-none focus:border-[#c5a880]"
                />
              </div>
              <ImageUploadField
                label="Membership Plan Cover Image (Optional)"
                value={tenantPlanForm.image}
                onChange={(val) => setTenantPlanForm({ ...tenantPlanForm, image: val })}
                placeholder="https://.../plan-cover.jpg"
              />
              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => setShowPlanModal(false)} className="px-4 py-2 border border-neutral-700 text-neutral-400 uppercase">Cancel</button>
                <button type="submit" disabled={actionLoading} className="px-6 py-2 bg-[#c5a880] text-black font-bold uppercase">
                  {actionLoading ? 'Saving...' : 'Save Plan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Development-Only QNOX Mock Payment Checkout Modal */}
      {mockCheckoutData && (
        <QnoxMockCheckoutModal
          checkoutData={mockCheckoutData}
          organizationName={org.name}
          successCtaLabel="Unlock Gym Management Modules"
          onSuccess={async () => {
            const msg = 'TEST / MOCK PAYMENT succeeded! Subscription active — Members, Trainers & Plans unlocked.';
            setPaymentStatusNotice({ type: 'success', message: msg });
            showToast({ type: 'success', message: msg });
            setMockCheckoutData(null);
            setShowUpgradeModal(false);
            setActionLoading(false);
            await loadAllTenantData();
          }}
          onFailed={() => {
            setPaymentStatusNotice({
              type: 'error',
              message: 'Simulated payment failure recorded (status: FAILED). Subscription remains inactive.',
            });
            loadAllTenantData();
          }}
          onCancelled={() => {
            setMockCheckoutData(null);
            setActionLoading(false);
            setPaymentStatusNotice({
              type: 'error',
              message: 'Payment cancelled (status: CANCELLED). Select any plan below to try again.',
            });
            loadAllTenantData();
          }}
          onRetry={async () => {
            setMockCheckoutData(null);
            setActionLoading(false);
            if (pendingMockArgs) {
              await handleUpgradePlan(
                pendingMockArgs.planCode,
                pendingMockArgs.billingCycle,
                pendingMockArgs.actionType
              );
            }
          }}
        />
      )}

    </div>
  );
}
