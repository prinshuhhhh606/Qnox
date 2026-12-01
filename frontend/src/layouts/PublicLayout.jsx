import React, { useState, useEffect } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import TourModal from '../components/TourModal';
import AuthModal from '../components/AuthModal';
import PaymentCheckoutModal from '../components/PaymentCheckoutModal';
import MemberPortalModal from '../components/MemberPortalModal';
import GymOwnerRegisterModal from '../components/GymOwnerRegisterModal';
import { useAuth } from '../hooks/useAuth';
import { useNotifications } from '../hooks/useNotifications';
import { getTenantSubdomain } from '../utils/tenantDomain';

const getOwnerPortalUrl = () => {
  if (import.meta.env.VITE_OWNER_APP_URL) {
    return import.meta.env.VITE_OWNER_APP_URL.replace(/\/+$/, '');
  }
  if (
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
  ) {
    return 'http://localhost:3003';
  }
  return 'https://owner.qnox.com';
};

export default function PublicLayout() {
  const { currentUser, setCurrentUser, logout } = useAuth();
  const { showToast } = useNotifications();
  const navigate = useNavigate();
  const location = useLocation();
  const tenantSubdomain = getTenantSubdomain();
  const isGymVisitor =
    location.pathname.startsWith('/gym/') ||
    location.pathname.startsWith('/club/') ||
    Boolean(tenantSubdomain);

  // Strict Tenant Isolation Guard: Gym visitor cannot access Super Admin visitor website
  useEffect(() => {
    if (tenantSubdomain) {
      if (location.pathname !== '/') {
        navigate('/', { replace: true });
      }
      return;
    }
    if (isGymVisitor) {
      const parts = location.pathname.split('/');
      const slug = parts[2];
      if (slug) {
        sessionStorage.setItem('qnox_visitor_active_gym', slug);
      }
    } else {
      if (location.search.includes('exit_gym=true')) {
        sessionStorage.removeItem('qnox_visitor_active_gym');
        return;
      }
      const activeGym = sessionStorage.getItem('qnox_visitor_active_gym');
      const isAdmin = currentUser && ['Admin', 'Super Admin'].includes(currentUser.role);
      if (activeGym && !isAdmin) {
        navigate(`/gym/${activeGym}`, { replace: true });
      }
    }
  }, [location.pathname, isGymVisitor, currentUser, navigate, location.search]);

  const [isTourModalOpen, setIsTourModalOpen] = useState(false);
  const [selectedClubForTour, setSelectedClubForTour] = useState('');
  const [selectedTierForTour, setSelectedTierForTour] = useState('');

  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authModalRole, setAuthModalRole] = useState('member');
  const [isMemberPortalOpen, setIsMemberPortalOpen] = useState(false);
  const [selectedPlanForCheckout, setSelectedPlanForCheckout] = useState(null);
  const [isGymOwnerRegisterOpen, setIsGymOwnerRegisterOpen] = useState(false);

  const handleOpenTourModal = (clubName = '', tierName = '') => {
    setSelectedClubForTour(clubName);
    setSelectedTierForTour(tierName);
    setIsTourModalOpen(true);
  };

  const handleOpenAuth = (role = 'member') => {
    setAuthModalRole(role);
    setIsAuthModalOpen(true);
  };

  const handleOpenAdmin = () => {
    sessionStorage.setItem('qnox_view_mode', 'admin');
    window.location.hash = '#admin';
    navigate('/admin');
  };

  const handleLogout = () => {
    logout();
    setIsMemberPortalOpen(false);
    showToast({ type: 'info', message: 'Signed out of QNOX Sanctuary network.' });
  };

  return (
    <div className="min-h-screen bg-[#050505] text-[#e5e5e5] selection:bg-[#c5a880] selection:text-black flex flex-col justify-between">
      <Navbar
        onOpenTourModal={handleOpenTourModal}
        currentUser={currentUser}
        onOpenAuth={handleOpenAuth}
        onOpenMemberPortal={() => setIsMemberPortalOpen(true)}
        onOpenAdmin={handleOpenAdmin}
        onLogout={handleLogout}
        onOpenGymOwnerRegister={() => {
          window.location.href = `${getOwnerPortalUrl()}/register`;
        }}
      />

      <main className="flex-grow">
        <Outlet
          context={{
            onOpenTourModal: handleOpenTourModal,
            onOpenAuth: handleOpenAuth,
            onOpenTrainerLogin: () => handleOpenAuth('trainer'),
            onSelectPlanForCheckout: (plan, duration = 'monthly') => {
              setSelectedPlanForCheckout({ ...plan, defaultDuration: duration });
            },
          }}
        />
      </main>

      {!isGymVisitor && (
        <Footer
          onOpenTourModal={handleOpenTourModal}
          onOpenAdmin={handleOpenAdmin}
          onOpenAuth={handleOpenAuth}
        />
      )}

      {/* Global Modals */}
      <TourModal
        isOpen={isTourModalOpen}
        onClose={() => setIsTourModalOpen(false)}
        defaultClub={selectedClubForTour}
        defaultTier={selectedTierForTour}
      />

      <AuthModal
        isOpen={isAuthModalOpen}
        initialRole={authModalRole}
        onClose={() => setIsAuthModalOpen(false)}
        onOpenGymOwnerRegister={() => {
          window.location.href = `${getOwnerPortalUrl()}/register`;
        }}
        onAuthSuccess={(user) => {
          if (setCurrentUser) {
            setCurrentUser(user);
          }
          if (['Admin', 'Super Admin'].includes(user?.role)) {
            sessionStorage.setItem('qnox_view_mode', 'admin');
            window.location.hash = '#admin';
            navigate('/admin');
            showToast({
              type: 'success',
              message: `Welcome to Executive Command Center, ${user.name}.`,
            });
          } else if (user?.role === 'Trainer') {
            sessionStorage.setItem('qnox_view_mode', 'trainer');
            window.location.hash = '#trainer';
            navigate('/trainer');
            showToast({
              type: 'success',
              message: `Welcome to Coach Command Center, ${user.name}.`,
            });
          } else if (['Gym Owner', 'Company Admin'].includes(user?.role)) {
            const token = localStorage.getItem('qnox_auth_token');
            const targetUrl = token
              ? `${getOwnerPortalUrl()}/#sso_token=${encodeURIComponent(token)}`
              : getOwnerPortalUrl();
            showToast({
              type: 'success',
              message: `Welcome to Partner Command Suite, ${user.name}. Launching owner portal...`,
            });
            window.location.href = targetUrl;
          } else {
            showToast({ type: 'success', message: `Welcome to QNOX, ${user?.name}.` });
          }
        }}
        onShowToast={showToast}
      />

      <MemberPortalModal
        isOpen={isMemberPortalOpen}
        onClose={() => setIsMemberPortalOpen(false)}
        user={currentUser}
        onRenewMembership={() => {
          setIsMemberPortalOpen(false);
          navigate('/membership');
        }}
        onShowToast={showToast}
      />

      {selectedPlanForCheckout && (
        <PaymentCheckoutModal
          isOpen={Boolean(selectedPlanForCheckout)}
          onClose={() => setSelectedPlanForCheckout(null)}
          plan={selectedPlanForCheckout}
          currentUser={currentUser}
          onOpenAuth={() => setIsAuthModalOpen(true)}
          onSuccess={() => {
            showToast({
              type: 'success',
              message: 'Sanctuary residency activated successfully.',
            });
          }}
          onShowToast={showToast}
        />
      )}

      {/* Gym Owner SaaS Onboarding & Registration Modal */}
      <GymOwnerRegisterModal
        isOpen={isGymOwnerRegisterOpen}
        onClose={() => setIsGymOwnerRegisterOpen(false)}
        onShowToast={showToast}
        onAuthSuccess={(user) => {
          if (setCurrentUser) setCurrentUser(user);
        }}
      />
    </div>
  );
}
