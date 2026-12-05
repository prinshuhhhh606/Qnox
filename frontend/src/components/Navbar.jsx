import React, { useState, useEffect, useRef } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import {
  Menu, X, ArrowUpRight, User, Shield, LogOut, Bell,
  ChevronDown, Building2, UserCheck, Sparkles, Newspaper, Dumbbell,
  Home, Compass, Calendar, CreditCard, LayoutGrid, MapPin, Users
} from 'lucide-react';
import { fetchNotificationUnreadCount } from '../services/api';
import { getTenantSubdomain, navigateToOwnerPortal } from '../utils/tenantDomain';
import './Navbar.css';

export default function Navbar({
  onOpenTourModal,
  currentUser,
  onOpenAuth,
  onOpenMemberPortal,
  onOpenAdmin,
  onLogout,
  onOpenGymOwnerRegister
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const handleLaunchOwnerDashboard = () => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('qnox_auth_token') : '';
    navigateToOwnerPortal({
      targetPath: '/',
      ssoToken: token || '',
      fallbackNavigate: navigate,
      fallbackPath: '/gym-owner/dashboard',
    });
  };
  const isGymOwnerVisitorPage =
    location.pathname.startsWith('/gym/') ||
    location.pathname.startsWith('/club/') ||
    Boolean(getTenantSubdomain());
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  // Desktop Dropdown States
  const [moreDropdownOpen, setMoreDropdownOpen] = useState(false);
  const [ownerDropdownOpen, setOwnerDropdownOpen] = useState(false);

  // Mobile Collapsible States
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [mobileOwnerOpen, setMobileOwnerOpen] = useState(false);

  // Refs for click outside detection
  const moreDropdownRef = useRef(null);
  const ownerDropdownRef = useRef(null);

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 30);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    if (currentUser) {
      loadUnread();
      const interval = setInterval(loadUnread, 30000);
      return () => clearInterval(interval);
    } else {
      setUnreadCount(0);
    }
  }, [currentUser]);

  // Close dropdowns on route changes
  useEffect(() => {
    setMoreDropdownOpen(false);
    setOwnerDropdownOpen(false);
    setMobileMenuOpen(false);
  }, [location.pathname]);

  // Click outside listener
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (moreDropdownRef.current && !moreDropdownRef.current.contains(e.target)) {
        setMoreDropdownOpen(false);
      }
      if (ownerDropdownRef.current && !ownerDropdownRef.current.contains(e.target)) {
        setOwnerDropdownOpen(false);
      }
    };

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setMoreDropdownOpen(false);
        setOwnerDropdownOpen(false);
        setMobileMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const loadUnread = async () => {
    try {
      const count = await fetchNotificationUnreadCount();
      setUnreadCount(count);
    } catch (e) {
      // Non-blocking
    }
  };

  // Center primary navigation links
  const centerLinks = [
    { label: 'Clubs', path: '/clubs' },
    { label: 'Sanctuaries', path: '/sanctuaries' },
    { label: 'Membership', path: '/membership' },
    { label: 'Timetable', path: '/timetable' },
    { label: 'Trainers', path: '/trainers' },
  ];

  // Secondary "More" links
  const moreLinks = [
    { label: 'Join as Trainer', path: '/join-as-trainer', icon: Dumbbell, desc: 'Apply to join our elite master coach roster' },
    { label: 'Press', path: '/press', icon: Newspaper, desc: 'Global architecture, awards & editorials' },
  ];

  // Dedicated in-page anchor links for Gym Owner visitor page
  const gymVisitorLinks = [
    { label: 'Facilities', path: 'facilities' },
    { label: 'Memberships', path: 'membership' },
    { label: 'Timetable', path: 'timetable' },
    { label: 'Sanctuary', path: 'sanctuary' },
    { label: 'Trainers', path: 'trainers' },
    { label: 'Location & Hours', path: 'location' },
  ];
  const gymPathMatch = location.pathname.match(/^\/(gym|club)\/([^/]+)/);
  const gymVisitorBasePath = gymPathMatch ? `/${gymPathMatch[1]}/${gymPathMatch[2]}` : '';

  const isAdmin = currentUser && ['Admin', 'Super Admin'].includes(currentUser.role);
  const isTrainer = currentUser?.role === 'Trainer';
  const isGymOwner = currentUser && ['Gym Owner', 'Company Admin'].includes(currentUser.role);

  const isMoreActive = location.pathname === '/join-as-trainer' || location.pathname === '/press';

  const showVipTicker = !Capacitor.isNativePlatform();

  const sheetNavItems = isGymOwnerVisitorPage
    ? [
        { id: 'sanctuary', label: 'Sanctuary', icon: Home, onClick: () => navigate(`${gymVisitorBasePath}/sanctuary`), isActive: location.pathname === gymVisitorBasePath || location.pathname === `${gymVisitorBasePath}/` || location.pathname.endsWith('/sanctuary') },
        { id: 'facilities', label: 'Facilities', icon: Sparkles, onClick: () => navigate(`${gymVisitorBasePath}/facilities`), isActive: location.pathname.endsWith('/facilities') },
        { id: 'membership', label: 'Plans', icon: CreditCard, onClick: () => navigate(`${gymVisitorBasePath}/membership`), isActive: location.pathname.endsWith('/membership') },
        { id: 'timetable', label: 'Timetable', icon: Calendar, onClick: () => navigate(`${gymVisitorBasePath}/timetable`), isActive: location.pathname.endsWith('/timetable') },
        { id: 'trainers', label: 'Trainers', icon: Users, onClick: () => navigate(`${gymVisitorBasePath}/trainers`), isActive: location.pathname.endsWith('/trainers') },
        { id: 'location', label: 'Location', icon: MapPin, onClick: () => navigate(`${gymVisitorBasePath}/location`), isActive: location.pathname.endsWith('/location') },
      ]
    : [
        { id: 'home', label: 'Home', icon: Home, onClick: () => navigate('/'), isActive: location.pathname === '/' },
        { id: 'clubs', label: 'Clubs', icon: Compass, onClick: () => navigate('/clubs'), isActive: location.pathname.startsWith('/clubs') },
        { id: 'sanctuaries', label: 'Sanctuaries', icon: Sparkles, onClick: () => navigate('/sanctuaries'), isActive: location.pathname.startsWith('/sanctuaries') },
        { id: 'membership', label: 'Plans', icon: CreditCard, onClick: () => navigate('/membership'), isActive: location.pathname.startsWith('/membership') },
        { id: 'timetable', label: 'Timetable', icon: Calendar, onClick: () => navigate('/timetable'), isActive: location.pathname.startsWith('/timetable') },
        { id: 'trainers', label: 'Trainers', icon: Users, onClick: () => navigate('/trainers'), isActive: location.pathname.startsWith('/trainers') },
        { id: 'join-trainer', label: 'Join Coach', icon: Dumbbell, onClick: () => navigate('/join-as-trainer'), isActive: location.pathname.startsWith('/join-as-trainer') },
        { id: 'press', label: 'Press', icon: Newspaper, onClick: () => navigate('/press'), isActive: location.pathname.startsWith('/press') },
        { id: 'tour', label: 'Book Tour', icon: MapPin, onClick: () => onOpenTourModal && onOpenTourModal(), isActive: false },
      ];

  const isSecondarySheetRouteActive = isGymOwnerVisitorPage
    ? location.pathname.endsWith('/trainers') || location.pathname.endsWith('/location')
    : ['/sanctuaries', '/trainers', '/join-as-trainer', '/press'].some((p) => location.pathname.startsWith(p));

  const bottomNavItems = isGymOwnerVisitorPage
    ? [
        { id: 'sanctuary', label: 'Sanctuary', icon: Home, onClick: () => { setMobileMenuOpen(false); navigate(`${gymVisitorBasePath}/sanctuary`); }, isActive: !mobileMenuOpen && (location.pathname === gymVisitorBasePath || location.pathname === `${gymVisitorBasePath}/` || location.pathname.endsWith('/sanctuary')) },
        { id: 'facilities', label: 'Facilities', icon: Sparkles, onClick: () => { setMobileMenuOpen(false); navigate(`${gymVisitorBasePath}/facilities`); }, isActive: !mobileMenuOpen && location.pathname.endsWith('/facilities') },
        { id: 'membership', label: 'Plans', icon: CreditCard, onClick: () => { setMobileMenuOpen(false); navigate(`${gymVisitorBasePath}/membership`); }, isActive: !mobileMenuOpen && location.pathname.endsWith('/membership') },
        { id: 'timetable', label: 'Timetable', icon: Calendar, onClick: () => { setMobileMenuOpen(false); navigate(`${gymVisitorBasePath}/timetable`); }, isActive: !mobileMenuOpen && location.pathname.endsWith('/timetable') },
        { id: 'more', label: 'More', icon: LayoutGrid, onClick: () => setMobileMenuOpen((prev) => !prev), isActive: mobileMenuOpen || isSecondarySheetRouteActive, badge: unreadCount },
      ]
    : [
        { id: 'home', label: 'Home', icon: Home, onClick: () => { setMobileMenuOpen(false); navigate('/'); }, isActive: !mobileMenuOpen && location.pathname === '/' },
        { id: 'clubs', label: 'Clubs', icon: Compass, onClick: () => { setMobileMenuOpen(false); navigate('/clubs'); }, isActive: !mobileMenuOpen && location.pathname.startsWith('/clubs') },
        { id: 'membership', label: 'Plans', icon: CreditCard, onClick: () => { setMobileMenuOpen(false); navigate('/membership'); }, isActive: !mobileMenuOpen && location.pathname.startsWith('/membership') },
        { id: 'timetable', label: 'Timetable', icon: Calendar, onClick: () => { setMobileMenuOpen(false); navigate('/timetable'); }, isActive: !mobileMenuOpen && location.pathname.startsWith('/timetable') },
        { id: 'more', label: 'More', icon: LayoutGrid, onClick: () => setMobileMenuOpen((prev) => !prev), isActive: mobileMenuOpen || isSecondarySheetRouteActive, badge: unreadCount },
      ];

  return (
    <>
      {/* Top VIP Announcement Bar (Desktop Web Only - hidden inside mobile APKs & <=1024px) */}
      {showVipTicker && (
        <div className="qnox-vip-ticker hidden lg:flex">
          <span className="w-1.5 h-1.5 rounded-full bg-[#c5a880] animate-pulse"></span>
          {isGymOwnerVisitorPage ? (
            <span>EXCLUSIVE RESIDENCY: DEDICATED PARTNER SANCTUARY &bull; DIRECT CLIENTELE MEMBERSHIPS OPEN</span>
          ) : (
            <>
              <span>PRIVATE ACCESS: MAYFAIR & OBSIDIAN TOWER SLOTS NOW RESERVING &bull; 2026/2027 SANCTUARY RESIDENCY</span>
              <button
                onClick={() => onOpenTourModal && onOpenTourModal('QNOX Mayfair Sanctuary')}
                className="hidden sm:inline-flex items-center text-[#c5a880] hover:text-white underline underline-offset-4 ml-2 transition-colors cursor-pointer font-medium"
              >
                REQUEST TOUR <ArrowUpRight className="w-3 h-3 ml-0.5" />
              </button>
            </>
          )}
        </div>
      )}

      {/* Main Luxury Floating Glass Navbar */}
      <header
        className={`qnox-navbar ${scrolled ? 'scrolled' : 'unscrolled'} ${showVipTicker ? '' : 'no-ticker'}`}
      >
        <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-6">

          {/* ==================================================== */}
          {/* LEFT: Logo (Partner Residency on Gym Visitor Page)  */}
          {/* ==================================================== */}
          {isGymOwnerVisitorPage ? (
            <a href="#hero" className="qnox-brand-container group focus:outline-none cursor-pointer" aria-label="Gym Sanctuary Home">
              <span className="qnox-brand-mark text-xl sm:text-2xl font-serif text-white tracking-widest">
                RESIDENCY
              </span>
              <span className="qnox-brand-sub text-[#c5a880] text-[9px] font-mono tracking-widest">
                PARTNER PORTAL
              </span>
            </a>
          ) : (
            <Link to="/" className="qnox-brand-container group focus:outline-none" aria-label="QNOX Luxury Gym Home">
              <span className="qnox-brand-mark text-xl sm:text-2xl">
                QNOX
              </span>
              <span className="qnox-brand-sub">
                LUXURY GYM
              </span>
            </Link>
          )}

          {/* ==================================================== */}
          {/* CENTER: Dedicated Gym Links OR QNOX Official Links   */}
          {/* ==================================================== */}
          <nav className="hidden lg:flex items-center space-x-6 xl:space-x-8 flex-shrink-0" aria-label="Primary Navigation">
            {isGymOwnerVisitorPage ? (
              gymVisitorLinks.map((link) => (
                <Link
                  key={link.label}
                  to={`${gymVisitorBasePath}/${link.path}`}
                  className="qnox-nav-link text-[11px] xl:text-[12px] tracking-[0.16em] uppercase pb-1 border-b-2 border-transparent text-neutral-300 hover:text-[#c5a880] hover:border-[#c5a880]/50 transition-all font-medium cursor-pointer"
                >
                  {link.label}
                </Link>
              ))
            ) : (
              <>
                {centerLinks.map((link) => (
                  <NavLink
                    key={link.label}
                    to={link.path}
                    className={({ isActive }) =>
                      `qnox-nav-link text-[11px] xl:text-[12px] tracking-[0.16em] uppercase pb-1 border-b-2 transition-all font-medium ${
                        isActive
                          ? 'text-[#c5a880] border-[#c5a880] font-semibold'
                          : 'border-transparent text-neutral-300 hover:text-white hover:border-[#c5a880]/50'
                      }`
                    }
                  >
                    {link.label}
                  </NavLink>
                ))}

                {/* "More" Dropdown Menu */}
                <div className="relative" ref={moreDropdownRef}>
                  <button
                    type="button"
                    onClick={() => {
                      setMoreDropdownOpen(!moreDropdownOpen);
                      setOwnerDropdownOpen(false);
                    }}
                    className={`qnox-nav-link text-[11px] xl:text-[12px] tracking-[0.16em] uppercase pb-1 border-b-2 transition-all font-medium flex items-center space-x-1 cursor-pointer ${
                      moreDropdownOpen || isMoreActive
                        ? 'text-[#c5a880] border-[#c5a880] font-semibold'
                        : 'border-transparent text-neutral-300 hover:text-white hover:border-[#c5a880]/50'
                    }`}
                    aria-expanded={moreDropdownOpen}
                    aria-haspopup="true"
                  >
                    <span>More</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform duration-200 ${
                        moreDropdownOpen ? 'rotate-180 text-[#c5a880]' : 'text-neutral-400'
                      }`}
                    />
                  </button>

                  {/* More Dropdown Panel */}
                  {moreDropdownOpen && (
                    <div className="qnox-dropdown-menu absolute left-0 mt-3 w-64 bg-[#0a0a0a]/95 border border-[#c5a880]/30 backdrop-blur-2xl shadow-2xl p-2 z-50">
                      <div className="text-[9px] font-mono tracking-widest text-[#c5a880] uppercase px-3 py-1.5 border-b border-white/5 font-semibold">
                        DISCOVER & EXPAND
                      </div>
                      <div className="py-1">
                        {moreLinks.map((item) => (
                          <NavLink
                            key={item.label}
                            to={item.path}
                            onClick={() => setMoreDropdownOpen(false)}
                            className={({ isActive }) =>
                              `flex items-start space-x-3 px-3 py-2.5 transition-colors rounded ${
                                isActive
                                  ? 'bg-[#c5a880]/15 text-[#c5a880]'
                                  : 'text-neutral-300 hover:bg-white/[0.04] hover:text-white'
                              }`
                            }
                          >
                            <item.icon className="w-4 h-4 text-[#c5a880] mt-0.5 flex-shrink-0" />
                            <div>
                              <div className="text-xs font-serif font-medium tracking-wide">{item.label}</div>
                              <div className="text-[10px] text-neutral-500 font-mono leading-tight mt-0.5">{item.desc}</div>
                            </div>
                          </NavLink>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
          </nav>

          {/* ==================================================== */}
          {/* RIGHT: 1. FOR GYM OWNERS (Dropdown)               */}
          {/*        2. SIGN IN (Direct Link)                      */}
          {/* ==================================================== */}
          <div className="hidden sm:flex items-center space-x-3 flex-shrink-0">
            
            {/* Authenticated State Badges (if logged in) */}
            {currentUser ? (
              <div className="flex items-center space-x-2 flex-shrink-0">
                {isAdmin && (
                  <button
                    onClick={onOpenAdmin}
                    className="px-3 py-1.5 bg-[#121212] border border-[#c5a880] text-[#c5a880] hover:bg-[#c5a880] hover:text-black transition-all text-[11px] font-mono uppercase tracking-wider flex items-center space-x-1.5 shadow-sm"
                  >
                    <Shield className="w-3.5 h-3.5 text-[#c5a880] flex-shrink-0" />
                    <span>ADMIN SUITE</span>
                  </button>
                )}

                {isTrainer && (
                  <button
                    onClick={() => {
                      window.location.hash = '#trainer';
                      window.location.reload();
                    }}
                    className="px-3 py-1.5 bg-[#121212] border border-[#c5a880] text-[#c5a880] hover:bg-[#c5a880] hover:text-black transition-all text-[11px] font-mono uppercase tracking-wider flex items-center space-x-1.5 shadow-sm"
                  >
                    <Shield className="w-3.5 h-3.5 text-[#c5a880] flex-shrink-0" />
                    <span>COACH PORTAL</span>
                  </button>
                )}

                {isGymOwner && (
                  <button
                    type="button"
                    onClick={handleLaunchOwnerDashboard}
                    className="px-3 py-1.5 bg-[#121212] border border-[#c5a880] text-[#c5a880] hover:bg-[#c5a880] hover:text-black transition-all text-[11px] font-mono uppercase tracking-wider flex items-center space-x-1.5 shadow-[0_0_15px_rgba(197,168,128,0.2)] cursor-pointer"
                  >
                    <Shield className="w-3.5 h-3.5 text-[#c5a880] flex-shrink-0" />
                    <span>GYM COMMAND</span>
                  </button>
                )}

                {/* Notifications Bell */}
                <button
                  onClick={isAdmin ? onOpenAdmin : onOpenMemberPortal}
                  className="relative p-2 border border-white/20 hover:border-[#c5a880] text-neutral-300 hover:text-white transition-colors"
                  title="Notifications & Alerts"
                >
                  <Bell className="w-3.5 h-3.5 text-[#c5a880]" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 px-1.5 py-0.2 text-[8px] font-bold bg-rose-600 text-white rounded-full animate-pulse shadow">
                      {unreadCount}
                    </span>
                  )}
                </button>

                {/* User Name */}
                <button
                  onClick={isGymOwner ? handleLaunchOwnerDashboard : (isAdmin ? onOpenAdmin : onOpenMemberPortal)}
                  className="px-3.5 py-1.5 bg-transparent border border-white/20 hover:border-white text-white text-[11px] font-mono font-medium tracking-wider uppercase flex items-center space-x-1.5 transition-colors whitespace-nowrap"
                >
                  <User className="w-3.5 h-3.5 text-[#c5a880]" />
                  <span>{currentUser.name.split(' ')[0]}</span>
                </button>

                {/* Logout Button */}
                <button
                  onClick={onLogout}
                  className="p-2 border border-white/10 text-neutral-400 hover:text-rose-400 hover:border-rose-500/40 transition-colors"
                  title="Logout"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              /* Non-Logged In State (Follows EXACT requested structure) */
              <div className="flex items-center space-x-3 flex-shrink-0">
                
                {/* 1. FOR GYM OWNERS (Visible ONLY on Super Admin site, Hidden on Gym Owner Visitor Page) */}
                {!isGymOwnerVisitorPage && (
                  <div className="relative" ref={ownerDropdownRef}>
                    <button
                      type="button"
                      onClick={() => {
                        setOwnerDropdownOpen(!ownerDropdownOpen);
                        setMoreDropdownOpen(false);
                      }}
                      className="qnox-owner-signup-btn px-4 py-2 border border-[#c5a880]/70 bg-[#c5a880]/10 hover:bg-[#c5a880] hover:text-black text-[#c5a880] text-[11px] font-mono tracking-wider uppercase font-semibold flex items-center space-x-1.5 transition-all shadow-[0_0_15px_rgba(197,168,128,0.12)] cursor-pointer"
                      aria-expanded={ownerDropdownOpen}
                      aria-haspopup="true"
                    >
                      <Building2 className="w-3.5 h-3.5 flex-shrink-0" />
                      <span className="tracking-[0.12em]">FOR GYM OWNERS</span>
                      <ChevronDown
                        className={`w-3 h-3 transition-transform duration-200 ${
                          ownerDropdownOpen ? 'rotate-180 text-black' : 'text-[#c5a880]'
                        }`}
                      />
                    </button>

                    {/* Gym Owner Signup Dropdown Options */}
                    {ownerDropdownOpen && (
                      <div className="qnox-dropdown-menu absolute right-0 mt-3 w-72 bg-[#0a0a0a]/95 border border-[#c5a880]/40 backdrop-blur-2xl shadow-2xl p-2 z-50">
                        <div className="text-[9px] font-mono tracking-widest text-[#c5a880] uppercase px-3 py-1.5 border-b border-white/5 font-semibold">
                          B2B PARTNERSHIP PORTAL
                        </div>
                        <div className="py-1 space-y-1">
                          {/* Option 1: Register as Gym Owner */}
                          <button
                            type="button"
                            onClick={() => {
                              setOwnerDropdownOpen(false);
                              if (onOpenGymOwnerRegister) onOpenGymOwnerRegister();
                            }}
                            className="w-full text-left flex items-start space-x-3 px-3 py-2.5 hover:bg-white/[0.04] text-neutral-300 hover:text-white rounded transition-colors group cursor-pointer"
                          >
                            <Building2 className="w-4 h-4 text-[#c5a880] mt-0.5 flex-shrink-0 group-hover:scale-110 transition-transform" />
                            <div>
                              <div className="text-xs font-serif font-medium tracking-wide text-white group-hover:text-[#c5a880] transition-colors">
                                Register as Gym Owner
                              </div>
                              <div className="text-[10px] text-neutral-500 font-mono leading-tight mt-0.5">
                                Submit facility dossier for Super Admin pre-approval
                              </div>
                            </div>
                          </button>

                          {/* Option 2: Gym Owner Login */}
                          <button
                            type="button"
                            onClick={() => {
                              setOwnerDropdownOpen(false);
                              if (onOpenAuth) onOpenAuth('owner');
                            }}
                            className="w-full text-left flex items-start space-x-3 px-3 py-2.5 hover:bg-white/[0.04] text-neutral-300 hover:text-white rounded transition-colors group cursor-pointer border-t border-white/5"
                          >
                            <Shield className="w-4 h-4 text-[#c5a880] mt-0.5 flex-shrink-0 group-hover:scale-110 transition-transform" />
                            <div>
                              <div className="text-xs font-serif font-medium tracking-wide text-white group-hover:text-[#c5a880] transition-colors">
                                Gym Owner Login
                              </div>
                              <div className="text-[10px] text-neutral-500 font-mono leading-tight mt-0.5">
                                Access your multi-branch sanctuary command center
                              </div>
                            </div>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* 2. SIGN IN (Separate, Directly Accessible, No Dropdown) */}
                <button
                  type="button"
                  onClick={() => onOpenAuth && onOpenAuth('member')}
                  className="qnox-customer-signin-btn px-4 py-2 border border-white/20 hover:border-white text-neutral-200 hover:text-white text-[11px] font-mono tracking-wider uppercase transition-all whitespace-nowrap cursor-pointer flex items-center space-x-1.5"
                  title="Member Access"
                >
                  <User className="w-3.5 h-3.5 text-neutral-400" />
                  <span className="tracking-[0.12em]">SIGN IN</span>
                </button>
              </div>
            )}
          </div>

          {/* Mobile Hamburger Toggle Button */}
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="lg:hidden p-2 text-white hover:text-[#c5a880] transition-colors focus:outline-none"
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </header>

      {/* ==================================================== */}
      {/* MOBILE TOP SLIDE-DOWN SHEET (Matches Trainer App UI) */}
      {/* ==================================================== */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md lg:hidden flex flex-col justify-start"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="qnox-top-sheet w-full bg-[#0b0b0d] border-b border-[#c5a880]/35 rounded-b-2xl px-4 pb-4 shadow-[0_20px_50px_rgba(0,0,0,0.9)] max-h-[82vh] overflow-y-auto"
            style={{ paddingTop: 'calc(14px + env(safe-area-inset-top, 0px))' }}
          >
            {/* Header */}
            <div className="flex items-center justify-between mb-3.5 pb-3 border-b border-white/10">
              <div>
                <p className="text-[10px] font-mono text-[#c5a880] uppercase tracking-widest">
                  {isGymOwnerVisitorPage ? 'RESIDENCY • PARTNER SANCTUARY' : 'QNOX LUXURY GYM'}
                </p>
                <h3 className="text-lg font-serif text-white">
                  {isGymOwnerVisitorPage ? 'Sanctuary Modules' : 'Explore QNOX'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="w-8 h-8 rounded-full bg-white/[0.06] border border-white/10 flex items-center justify-center text-neutral-300 hover:text-white transition-colors"
                aria-label="Close navigation sheet"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 3-Column App Module Grid */}
            <div className="grid grid-cols-3 gap-2">
              {sheetNavItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      item.onClick();
                    }}
                    className={`flex flex-col items-start justify-between p-2.5 rounded-xl border text-left transition-all ${
                      item.isActive
                        ? 'bg-[#c5a880]/15 border-[#c5a880]/45 text-[#c5a880]'
                        : 'bg-white/[0.03] border-white/8 text-neutral-200 hover:border-white/20'
                    }`}
                  >
                    <Icon className={`w-4 h-4 mb-2 ${item.isActive ? 'text-[#c5a880]' : 'text-neutral-400'}`} />
                    <span className="text-[11px] font-medium leading-tight">{item.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Gym Owner Website Access (Web Portal) */}
            {!isGymOwnerVisitorPage && (
              <div className="mt-3 pt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setMobileOwnerOpen(!mobileOwnerOpen)}
                  className="w-full px-3 py-2 rounded-xl bg-white/[0.03] border border-[#c5a880]/25 flex items-center justify-between text-xs font-mono text-[#c5a880]"
                >
                  <span className="flex items-center gap-2 uppercase tracking-wider">
                    <Building2 className="w-3.5 h-3.5" />
                    <span>FOR GYM OWNERS</span>
                  </span>
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform ${mobileOwnerOpen ? 'rotate-180 text-white' : ''}`} />
                </button>

                {mobileOwnerOpen && (
                  <div className="mt-2 grid grid-cols-2 gap-2 font-mono text-[11px]">
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        if (onOpenGymOwnerRegister) onOpenGymOwnerRegister();
                      }}
                      className="px-3 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-neutral-200 hover:text-white text-center uppercase tracking-wider"
                    >
                      Register Gym
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        if (onOpenAuth) onOpenAuth('owner');
                      }}
                      className="px-3 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-neutral-200 hover:text-white text-center uppercase tracking-wider"
                    >
                      Owner Login
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Account / Action Buttons Footer */}
            <div className="mt-3 pt-3 border-t border-white/10 space-y-2 font-mono">
              {currentUser ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      if (isGymOwner) {
                        handleLaunchOwnerDashboard();
                      } else if (isAdmin) {
                        onOpenAdmin && onOpenAdmin();
                      } else if (isTrainer) {
                        navigate('/trainer/dashboard');
                      } else {
                        onOpenMemberPortal && onOpenMemberPortal();
                      }
                    }}
                    className="w-full py-2.5 rounded-xl bg-[#c5a880] text-black text-center text-xs font-bold tracking-[0.18em] uppercase hover:bg-white transition-colors flex items-center justify-center gap-2"
                  >
                    <span>
                      {isAdmin
                        ? 'EXECUTIVE ADMIN WEB'
                        : isGymOwner
                        ? 'GYM COMMAND WEB'
                        : isTrainer
                        ? 'COACH PORTAL'
                        : 'MY MEMBER PORTAL'}
                    </span>
                    {unreadCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-black text-[#c5a880] text-[10px]">
                        {unreadCount > 99 ? '99+' : unreadCount}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onLogout && onLogout();
                    }}
                    className="w-full py-2 rounded-xl border border-rose-500/30 text-rose-300 text-center text-xs font-bold tracking-[0.15em] uppercase hover:bg-rose-950/20 transition-colors"
                  >
                    LOGOUT
                  </button>
                </>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onOpenAuth && onOpenAuth('member');
                    }}
                    className="py-2.5 rounded-xl border border-white/25 hover:border-white text-white text-center text-xs font-bold tracking-[0.16em] uppercase transition-colors"
                  >
                    SIGN IN
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onOpenTourModal && onOpenTourModal();
                    }}
                    className="py-2.5 rounded-xl bg-[#c5a880] text-black text-center text-xs font-bold tracking-[0.14em] uppercase hover:bg-white transition-colors"
                  >
                    BOOK TOUR
                  </button>
                </div>
              )}
            </div>

            <div className="flex justify-center pt-3">
              <div className="w-10 h-1 rounded-full bg-white/15" />
            </div>
          </div>
        </div>
      )}

      {/* ==================================================== */}
      {/* MOBILE NATIVE BOTTOM TAB BAR (Matches Trainer App)   */}
      {/* ==================================================== */}
      <nav
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-[#08080a]/95 backdrop-blur-xl border-t border-white/10"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
        aria-label="Mobile Bottom Navigation"
      >
        <div className="grid grid-cols-5 h-16 max-w-lg mx-auto">
          {bottomNavItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                className={`relative flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                  item.isActive ? 'text-[#c5a880]' : 'text-neutral-500 hover:text-neutral-300'
                }`}
              >
                {item.isActive && (
                  <span className="w-6 h-0.5 rounded-full bg-[#c5a880] absolute top-0" />
                )}
                <div className="relative">
                  <Icon className="w-5 h-5" />
                  {item.badge > 0 && (
                    <span className="absolute -top-1.5 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-[#c5a880] text-black text-[9px] font-mono font-bold flex items-center justify-center">
                      {item.badge > 99 ? '99+' : item.badge}
                    </span>
                  )}
                </div>
                <span className="text-[10px] font-mono tracking-wider leading-none">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
