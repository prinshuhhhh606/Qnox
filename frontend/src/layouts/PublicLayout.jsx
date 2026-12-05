import React, { useState, useEffect } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import TourModal from '../components/TourModal';
import AuthModal from '../components/AuthModal';
import PaymentCheckoutModal from '../components/PaymentCheckoutModal';
import MemberPortalModal from '../components/MemberPortalModal';
import { useAuth } from '../hooks/useAuth';
import { useNotifications } from '../hooks/useNotifications';
import { Capacitor } from '@capacitor/core';
import { getTenantSubdomain, navigateToAdminWebsite, navigateToOwnerPortal } from '../utils/tenantDomain';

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
      const tenantPagePaths = ['/facilities', '/gallery', '/membership', '/timetable', '/trainers', '/sanctuary', '/location'];
      if (location.pathname !== '/' && !tenantPagePaths.includes(location.pathname)) {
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
  const [pendingCheckoutPlan, setPendingCheckoutPlan] = useState(null);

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
    if (Capacitor.isNativePlatform()) {
      showToast({
        type: 'info',
        message: 'Opening Super Admin Web Portal in browser...',
      });
      navigateToAdminWebsite();
      return;
    }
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
    <div className="min-h-screen bg-[#050505] text-[#e5e5e5] selection:bg-[#c5a880] selection:text-black flex flex-col justify-between pb-20 lg:pb-0">
      <Navbar
        onOpenTourModal={handleOpenTourModal}
        currentUser={currentUser}
        onOpenAuth={handleOpenAuth}
        onOpenMemberPortal={() => setIsMemberPortalOpen(true)}
        onOpenAdmin={handleOpenAdmin}
        onLogout={handleLogout}
        onOpenGymOwnerRegister={!isGymVisitor ? () => {
          navigateToOwnerPortal({
            targetPath: '/register',
            fallbackNavigate: navigate,
            fallbackPath: '/gym-owner/register',
          });
        } : undefined}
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
        onOpenGymOwnerRegister={!isGymVisitor ? () => {
          navigateToOwnerPortal({
            targetPath: '/register',
            fallbackNavigate: navigate,
            fallbackPath: '/gym-owner/register',
          });
        } : undefined}
        onAuthSuccess={(user) => {
          if (setCurrentUser) {
            setCurrentUser(user);
          }
          if (['Admin', 'Super Admin'].includes(user?.role)) {
            if (Capacitor.isNativePlatform()) {
              showToast({
                type: 'info',
                message: 'Super Admin runs on QNOX Website. Opening web portal...',
              });
              navigateToAdminWebsite();
              return;
            }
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
            showToast({
              type: 'success',
              message: `Welcome to Partner Command Suite, ${user.name}. Launching owner portal...`,
            });
            navigateToOwnerPortal({
              targetPath: '/',
              ssoToken: token || '',
              fallbackNavigate: navigate,
              fallbackPath: '/gym-owner/dashboard',
            });
          } else {
            showToast({ type: 'success', message: `Welcome to QNOX, ${user?.name}.` });
            if (pendingCheckoutPlan) {
              setSelectedPlanForCheckout(pendingCheckoutPlan);
              setPendingCheckoutPlan(null);
            }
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
          onClose={(keepPending = false) => {
            if (keepPending === true) {
              setPendingCheckoutPlan(selectedPlanForCheckout);
            } else {
              setPendingCheckoutPlan(null);
            }
            setSelectedPlanForCheckout(null);
          }}
          plan={selectedPlanForCheckout}
          currentUser={currentUser}
          onOpenAuth={() => setIsAuthModalOpen(true)}
          onOpenMemberPortal={() => setIsMemberPortalOpen(true)}
          onSuccess={(verData) => {
            if (setCurrentUser && currentUser) {
              setCurrentUser({
                ...currentUser,
                membership: verData?.membership || currentUser.membership,
                memberId: verData?.memberId || currentUser.memberId,
                assignedBranch: verData?.payment?.branch || currentUser.assignedBranch,
                assignedBranchName: verData?.payment?.branchName || currentUser.assignedBranchName,
                homeClubName: verData?.payment?.branchName || currentUser.homeClubName,
              });
            }
            showToast({
              type: 'success',
              message: 'Test membership payment successful! Membership activated.',
            });
          }}
          onShowToast={showToast}
        />
      )}
    </div>
  );
}
