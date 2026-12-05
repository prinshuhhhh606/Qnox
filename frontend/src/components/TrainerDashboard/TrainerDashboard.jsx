import React, { useState, useEffect, useRef } from 'react';
import {
  Users, Calendar, CheckSquare, Dumbbell, Sparkles, Utensils, Ruler,
  Award, TrendingUp, UserCheck, BookOpen, MessageSquare,
  BarChart3, Bell, User, Settings, LogOut, ArrowUpRight, Shield, LayoutGrid, X
} from 'lucide-react';
import {
  getTrainerDashboardStats,
  getTrainerMembers,
  getTrainerMemberDetail,
  addTrainerMemberNote,
  getTrainerAttendance,
  markMemberCheckIn,
  markMemberCheckOut,
  getTrainerWorkoutPlans,
  createWorkoutPlan,
  assignWorkoutPlan,
  generateAiWorkoutPlan,
  getTrainerDietPlans,
  createDietPlan,
  deleteDietPlan,
  generateAiDietPlan,
  getTrainerAssessments,
  createFitnessAssessment,
  deleteFitnessAssessment,
  getTrainerPTSessions,
  schedulePTSession,
  updatePTSession,
  getTrainerExerciseLibrary,
  createCustomExercise,
  getTrainerChatMessages,
  sendTrainerChatMessage,
  getTrainerReports,
  getTrainerNotifications,
  markTrainerNotificationRead,
  getTrainerProfileData,
  updateTrainerProfileData
} from '../../services/api';

// Tabs
import OverviewTab from './tabs/OverviewTab';
import MembersTab from './tabs/MembersTab';
import AttendanceTab from './tabs/AttendanceTab';
import WorkoutsTab from './tabs/WorkoutsTab';
import AiWorkoutsTab from './tabs/AiWorkoutsTab';
import DietsTab from './tabs/DietsTab';
import BodyMeasurementsTab from './tabs/BodyMeasurementsTab';
import AssessmentsTab from './tabs/AssessmentsTab';
import ProgressTrackingTab from './tabs/ProgressTrackingTab';
import SessionsTab from './tabs/SessionsTab';
import TrainingCalendarTab from './tabs/TrainingCalendarTab';
import ExercisesTab from './tabs/ExercisesTab';
import MessagesTab from './tabs/MessagesTab';
import ReportsTab from './tabs/ReportsTab';
import NotificationsTab from './tabs/NotificationsTab';
import ProfileTab from './tabs/ProfileTab';

// Modals
import CheckInModal from './modals/CheckInModal';
import MemberDetailDrawer from './modals/MemberDetailDrawer';
import NewAssessmentModal from './modals/NewAssessmentModal';
import NewSessionModal from './modals/NewSessionModal';
import NewWorkoutModal from './modals/NewWorkoutModal';
import NewExerciseModal from './modals/NewExerciseModal';

import './TrainerDashboard.css';

export default function TrainerDashboard({ currentUser, onBackToSite, onLogout, onShowToast }) {
  // Navigation tabs
  const [activeTab, setActiveTab] = useState('dashboard');
  const [, setLoading] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const mainWorkspaceRef = useRef(null);

  // Stats state
  const [stats, setStats] = useState({
    totalAssignedMembers: 12,
    activeMembers: 10,
    todayPresent: 4,
    todayAbsent: 8,
    ptClients: 4,
    todaySessionsCount: 3,
    pendingAssessments: 2,
    unreadNotifications: 0
  });
  const [todaySessions, setTodaySessions] = useState([]);
  const [, setUpcomingSessions] = useState([]);
  const [, setRecentMembers] = useState([]);
  const [recentAttendance, setRecentAttendance] = useState([]);

  // Members & Dossier
  const [members, setMembers] = useState([]);
  const [memberDetailDrawer, setMemberDetailDrawer] = useState(null);
  const [memberSearch, setMemberSearch] = useState('');
  const [memberCategoryFilter, setMemberCategoryFilter] = useState('All');

  // Attendance
  const [attendanceRecords, setAttendanceRecords] = useState([]);
  const [checkInModal, setCheckInModal] = useState(false);
  const [selectedMemberForCheckIn, setSelectedMemberForCheckIn] = useState('');
  const [activityType, setActivityType] = useState('Workout');

  // Workout Plans
  const [workoutPlans, setWorkoutPlans] = useState([]);
  const [newWorkoutModal, setNewWorkoutModal] = useState(false);
  const [creatingWorkout, setCreatingWorkout] = useState(false);
  const [workoutCategoryFilter, setWorkoutCategoryFilter] = useState('All');
  const [workoutForm, setWorkoutForm] = useState({
    title: '',
    category: 'Chest Workout',
    difficulty: 'Intermediate',
    targetAudience: 'Intermediate',
    goal: 'Muscle Gain',
    durationWeeks: 4,
    description: '',
    member: '',
    exercises: [
      { exerciseName: 'Barbell Bench Press', targetMuscle: 'Chest', equipment: 'Barbells', sets: 4, reps: '8-10 reps', restTimeSec: 90, instructions: 'Arch upper back, retract scapulae.' }
    ]
  });

  // AI Workout Assistant
  const [aiWorkoutLoading, setAiWorkoutLoading] = useState(false);
  const [aiWorkoutForm, setAiWorkoutForm] = useState({
    memberId: '',
    goal: 'Muscle Gain',
    experienceLevel: 'Intermediate',
    daysPerWeek: 4,
    limitations: 'None',
    focus: 'Hypertrophy & Strength'
  });
  const [generatedAiWorkout, setGeneratedAiWorkout] = useState(null);
  const [savingAiWorkout, setSavingAiWorkout] = useState(false);

  // Diet Plans
  const [dietPlans, setDietPlans] = useState([]);
  const [aiDietLoading, setAiDietLoading] = useState(false);
  const [savingDiet, setSavingDiet] = useState(false);
  const [aiDietForm, setAiDietForm] = useState({
    memberId: '',
    dietaryPreference: 'Non-Vegetarian',
    goal: 'Muscle Gain',
    targetCalories: 2500,
    allergies: 'None'
  });
  const [generatedAiDiet, setGeneratedAiDiet] = useState(null);

  // Body Measurements & Assessments
  const [assessments, setAssessments] = useState([]);
  const [newAssessmentModal, setNewAssessmentModal] = useState(false);
  const [assessmentModalTab, setAssessmentModalTab] = useState('circumferences');

  const openMeasurementModal = () => {
    setAssessmentModalTab('circumferences');
    setNewAssessmentModal(true);
  };

  const openAssessmentModal = () => {
    setAssessmentModalTab('performance');
    setNewAssessmentModal(true);
  };

  const [assessmentForm, setAssessmentForm] = useState({
    member: '',
    assessmentType: 'Monthly',
    weightKg: 75,
    heightCm: 178,
    bodyFatPercentage: 15,
    circumferences: {
      chest: 102,
      waist: 82,
      hips: 96,
      leftArm: 37,
      rightArm: 37,
      leftThigh: 56,
      rightThigh: 56,
      shoulders: 118
    },
    notes: 'Good muscle symmetry, core stability improved.'
  });

  // Personal Training Sessions
  const [ptSessions, setPtSessions] = useState([]);
  const [newSessionModal, setNewSessionModal] = useState(false);
  const [ptSessionForm, setPtSessionForm] = useState({
    member: '',
    sessionDate: new Date().toISOString().split('T')[0],
    startTime: '10:00 AM',
    endTime: '11:00 AM',
    trainingType: 'Strength & Conditioning',
    focusArea: 'Chest & Back Hypertrophy',
    notes: 'Focus on eccentric control and mind-muscle connection.'
  });

  // Exercise Library
  const [exercises, setExercises] = useState([]);
  const [exerciseSearch, setExerciseSearch] = useState('');
  const [exerciseEquipmentFilter] = useState('All');
  const [newExerciseModal, setNewExerciseModal] = useState(false);
  const [exerciseForm, setExerciseForm] = useState({
    name: '',
    category: 'Chest Workout',
    targetMuscle: 'Upper Chest',
    equipment: 'Dumbbells',
    difficulty: 'Intermediate',
    defaultSets: 3,
    defaultReps: '10-12 reps',
    restTimeSec: 60,
    instructions: ''
  });

  // Chat & Messages
  const [activeChatMember, setActiveChatMember] = useState(null);
  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState('');

  // Performance Reports
  const [reports, setReports] = useState(null);

  // Notifications
  const [notifications, setNotifications] = useState([]);

  // Profile
  const [trainerProfile, setTrainerProfile] = useState({
    name: currentUser?.name || 'Marcus Vance',
    email: currentUser?.email || 'trainer@qnoxgym.com',
    phone: '+44 20 7946 0880',
    photo: currentUser?.avatar || '',
    bio: 'Elite Athletic Conditioning Specialist focused on biomechanical efficiency.',
    workingHours: '06:00 AM - 02:00 PM',
    availableDays: 'Mon, Tue, Wed, Thu, Fri, Sat',
    specialties: 'Hypertrophy, Strength Conditioning, Postural Restoration',
    certifications: 'CSCS, NASM-CPT, Precision Nutrition Level 2'
  });

  // Initial Load
  useEffect(() => {
    loadDashboardData();
    loadMembers();
    loadExerciseLibrary();
  }, []);

  // Sub-tab loading
  useEffect(() => {
    if (activeTab === 'dashboard') loadDashboardData();
    else if (activeTab === 'members') loadMembers();
    else if (activeTab === 'attendance') loadAttendance();
    else if (activeTab === 'workouts') loadWorkoutPlans();
    else if (activeTab === 'diets') loadDietPlans();
    else if (activeTab === 'assessments' || activeTab === 'measurements' || activeTab === 'progress') loadAssessments();
    else if (activeTab === 'pt-sessions' || activeTab === 'calendar') loadPTSessions();
    else if (activeTab === 'exercises') loadExerciseLibrary();
    else if (activeTab === 'messages' && activeChatMember) loadChat(activeChatMember._id);
    else if (activeTab === 'reports') loadReports();
    else if (activeTab === 'notifications') loadNotifications();
    else if (activeTab === 'profile' || activeTab === 'settings') loadProfile();

    if (mainWorkspaceRef.current) {
      mainWorkspaceRef.current.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      mainWorkspaceRef.current.scrollTop = 0;
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [activeTab]);

  const showToast = (msg, type = 'success') => {
    if (onShowToast) onShowToast(msg, type);
    else alert(msg);
  };

  const loadDashboardData = async () => {
    try {
      setLoading(true);
      const res = await getTrainerDashboardStats();
      if (res.success) {
        setStats(res.data.stats || {});
        setTodaySessions(res.data.todaySessions || []);
        setUpcomingSessions(res.data.upcomingSessions || []);
        setRecentMembers(res.data.recentMembers || []);
        setRecentAttendance(res.data.recentAttendance || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const loadMembers = async () => {
    try {
      const res = await getTrainerMembers({ search: memberSearch, category: memberCategoryFilter });
      if (res.success) setMembers(res.data || []);
    } catch (err) {
      console.error(err);
    }
  };

  const loadAttendance = async () => {
    try {
      const res = await getTrainerAttendance();
      if (res.success) setAttendanceRecords(res.data || []);
    } catch (err) {
      console.error(err);
    }
  };

  const loadWorkoutPlans = async () => {
    try {
      const res = await getTrainerWorkoutPlans();
      if (res.success) setWorkoutPlans(res.data || []);
    } catch (err) {
      console.error(err);
    }
  };

  const loadDietPlans = async () => {
    try {
      const res = await getTrainerDietPlans();
      if (res.success) setDietPlans(res.data || []);
    } catch (err) {
      console.error(err);
    }
  };

  const loadAssessments = async () => {
    try {
      const res = await getTrainerAssessments();
      if (res.success) setAssessments(res.data || []);
    } catch (err) {
      console.error(err);
    }
  };

  const loadPTSessions = async () => {
    try {
      const res = await getTrainerPTSessions();
      if (res.success) setPtSessions(res.data || []);
    } catch (err) {
      console.error(err);
    }
  };

  const loadExerciseLibrary = async () => {
    try {
      const res = await getTrainerExerciseLibrary({
        equipment: exerciseEquipmentFilter,
        search: exerciseSearch
      });
      if (res.success) setExercises(res.data || []);
    } catch (err) {
      console.error(err);
    }
  };

  const loadReports = async () => {
    try {
      const res = await getTrainerReports();
      if (res.success) setReports(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  const loadNotifications = async () => {
    try {
      const res = await getTrainerNotifications();
      if (res.success) setNotifications(res.data || []);
    } catch (err) {
      console.error(err);
    }
  };

  const loadProfile = async () => {
    try {
      const res = await getTrainerProfileData();
      if (res.success && res.data) {
        const u = res.data.user;
        const tp = res.data.trainerProfile;
        setTrainerProfile({
          name: u?.name || tp?.name || '',
          email: u?.email || tp?.email || '',
          phone: u?.phone || tp?.phone || '',
          photo: tp?.photo || u?.avatar || '',
          bio: tp?.bio || '',
          workingHours: tp?.workingHours || '06:00 AM - 02:00 PM',
          availableDays: tp?.availableDays?.join(', ') || 'Mon, Tue, Wed, Thu, Fri, Sat',
          specialties: tp?.specialties?.join(', ') || 'Strength, Hypertrophy',
          certifications: tp?.certifications?.join(', ') || 'Master Coach'
        });
      }
    } catch (err) {
      console.error(err);
    }
  };

  const loadChat = async (memberId) => {
    try {
      const res = await getTrainerChatMessages(memberId);
      if (res.success) setChatMessages(res.data || []);
    } catch (err) {
      console.error(err);
    }
  };

  // Actions
  const handleCheckInMember = async () => {
    if (!selectedMemberForCheckIn) {
      showToast('Please select a member', 'error');
      return;
    }
    try {
      await markMemberCheckIn({
        memberId: selectedMemberForCheckIn,
        activityType,
        clubName: 'Mayfair Sanctuary'
      });
      showToast('Member checked in successfully!');
      setCheckInModal(false);
      loadAttendance();
      loadDashboardData();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleCheckOutMember = async (id) => {
    try {
      await markMemberCheckOut(id);
      showToast('Member checked out!');
      loadAttendance();
      loadDashboardData();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleGenerateAiWorkout = async () => {
    try {
      setAiWorkoutLoading(true);
      const res = await generateAiWorkoutPlan(aiWorkoutForm);
      if (res.success) {
        setGeneratedAiWorkout(res.data);
        showToast('AI Workout Protocol Synthesized!');
      }
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setAiWorkoutLoading(false);
    }
  };

  const handleSaveAiWorkoutPlan = async () => {
    if (!generatedAiWorkout || savingAiWorkout) return;
    try {
      setSavingAiWorkout(true);
      const payload = {
        ...generatedAiWorkout,
      };
      if (aiWorkoutForm.memberId && aiWorkoutForm.memberId !== 'All') {
        payload.member = aiWorkoutForm.memberId;
      } else {
        delete payload.member;
      }
      await createWorkoutPlan(payload);
      showToast('AI Workout plan approved and added to library!');
      setGeneratedAiWorkout(null);
      loadWorkoutPlans();
      setActiveTab('workouts');
    } catch (err) {
      showToast(err.message || 'Failed to approve workout plan', 'error');
    } finally {
      setSavingAiWorkout(false);
    }
  };

  const handleCreateWorkout = async () => {
    if (!workoutForm.title || !workoutForm.title.trim()) {
      showToast('Please enter workout title', 'error');
      return;
    }
    setCreatingWorkout(true);
    try {
      const payload = {
        ...workoutForm,
        member: workoutForm.member || undefined,
        level: workoutForm.difficulty || 'Intermediate',
        targetAudience: workoutForm.difficulty || 'Intermediate',
      };
      await createWorkoutPlan(payload);
      showToast('Workout plan created successfully!');
      setNewWorkoutModal(false);
      setWorkoutForm({
        title: '',
        category: 'Chest Workout',
        difficulty: 'Intermediate',
        targetAudience: 'Intermediate',
        goal: 'Muscle Gain',
        durationWeeks: 4,
        description: '',
        member: '',
        exercises: [
          { exerciseName: 'Barbell Bench Press', targetMuscle: 'Chest', equipment: 'Barbells', sets: 4, reps: '8-10 reps', restTimeSec: 90, instructions: 'Arch upper back, retract scapulae.' }
        ]
      });
      loadWorkoutPlans();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setCreatingWorkout(false);
    }
  };

  const handleCreateExercise = async () => {
    if (!exerciseForm.name) {
      showToast('Please enter exercise name', 'error');
      return;
    }
    try {
      await createCustomExercise(exerciseForm);
      showToast('Exercise movement created successfully!');
      setNewExerciseModal(false);
      loadExerciseLibrary();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleGenerateAiDiet = async () => {
    try {
      setAiDietLoading(true);
      const res = await generateAiDietPlan(aiDietForm);
      if (res.success) {
        setGeneratedAiDiet(res.data);
        showToast('AI Macro Plan Generated!');
      }
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setAiDietLoading(false);
    }
  };

  const handleSaveAiDietPlan = async () => {
    if (!generatedAiDiet || savingDiet) return;
    try {
      setSavingDiet(true);
      const targetCalories = Number(generatedAiDiet.targetCalories || generatedAiDiet.dailyCalorieTarget) || 2400;
      const payload = {
        ...generatedAiDiet,
        dailyCalorieTarget: targetCalories,
        targetCalories: targetCalories,
      };
      if (aiDietForm.memberId && aiDietForm.memberId !== 'All') {
        payload.member = aiDietForm.memberId;
      } else {
        delete payload.member;
      }
      await createDietPlan(payload);
      showToast('AI Diet plan saved & assigned successfully!');
      setGeneratedAiDiet(null);
      loadDietPlans();
      setActiveTab('diets');
    } catch (err) {
      showToast(err.message || 'Failed to save diet plan', 'error');
    } finally {
      setSavingDiet(false);
    }
  };

  const handleDeleteDietPlan = async (id) => {
    if (!window.confirm('Are you sure you want to delete this diet plan?')) return;
    try {
      await deleteDietPlan(id);
      showToast('Diet plan deleted successfully');
      loadDietPlans();
    } catch (err) {
      showToast(err.message || 'Failed to delete plan', 'error');
    }
  };

  const handleCreateAssessment = async () => {
    if (!assessmentForm.member) {
      showToast('Select a member first', 'error');
      return;
    }
    try {
      await createFitnessAssessment(assessmentForm);
      showToast('Assessment recorded and metrics updated!');
      setNewAssessmentModal(false);
      loadAssessments();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleDeleteAssessment = async (id) => {
    if (!window.confirm('Are you sure you want to delete this fitness assessment?')) return;
    try {
      await deleteFitnessAssessment(id);
      showToast('Assessment record deleted');
      loadAssessments();
    } catch (err) {
      showToast(err.message || 'Failed to delete assessment', 'error');
    }
  };

  const handleSchedulePT = async () => {
    if (!ptSessionForm.member) {
      showToast('Select a member first', 'error');
      return;
    }
    try {
      await schedulePTSession(ptSessionForm);
      showToast('Personal Training session booked on master calendar!');
      setNewSessionModal(false);
      loadPTSessions();
      loadDashboardData();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleUpdatePTSessionStatus = async (id, status) => {
    try {
      await updatePTSession(id, { status });
      showToast(`Session marked as ${status}`);
      loadPTSessions();
      loadDashboardData();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleSendChat = async () => {
    if (!chatInput.trim() || !activeChatMember) return;
    try {
      await sendTrainerChatMessage({
        recipientId: activeChatMember._id,
        message: chatInput.trim()
      });
      setChatInput('');
      loadChat(activeChatMember._id);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    try {
      await updateTrainerProfileData({
        ...trainerProfile,
        availableDays: trainerProfile.availableDays.split(',').map(s => s.trim()),
        specialties: trainerProfile.specialties.split(',').map(s => s.trim())
      });
      showToast('Trainer profile & availability synchronized!');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const viewMemberDrawer = async (memberId) => {
    try {
      const res = await getTrainerMemberDetail(memberId);
      if (res.success) {
        setMemberDetailDrawer(res.data);
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  // Nav Items definition
  const navigationItems = [
    { id: 'dashboard', label: 'Dashboard', icon: BarChart3 },
    { id: 'members', label: 'My Members', icon: Users, badge: stats.totalAssignedMembers },
    { id: 'attendance', label: 'Member Attendance', icon: CheckSquare, badge: `${stats.todayPresent} In` },
    { id: 'workouts', label: 'Workout Plans', icon: Dumbbell },
    { id: 'ai-workouts', label: 'AI Workout Assistant', icon: Sparkles, highlight: true },
    { id: 'diets', label: 'Diet Plans & AI', icon: Utensils },
    { id: 'measurements', label: 'Body Measurements', icon: Ruler },
    { id: 'assessments', label: 'Fitness Assessment', icon: Award },
    { id: 'progress', label: 'Progress Tracking', icon: TrendingUp },
    { id: 'pt-sessions', label: 'Personal Training', icon: UserCheck, badge: stats.ptClients },
    { id: 'calendar', label: 'Training Calendar', icon: Calendar },
    { id: 'exercises', label: 'Exercise Library', icon: BookOpen },
    { id: 'messages', label: 'Messages', icon: MessageSquare },
    { id: 'reports', label: 'Reports & Analytics', icon: TrendingUp },
    { id: 'notifications', label: 'Notifications', icon: Bell, badge: stats.unreadNotifications || undefined },
    { id: 'profile', label: 'My Profile', icon: User },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <div className="trainer-portal-container flex flex-col min-h-screen text-neutral-200">
      {/* Top Luxury Header */}
      <header className="min-h-[4rem] py-2.5 pt-[calc(10px+env(safe-area-inset-top,0px))] border-b border-[#c5a880]/20 bg-[#080808]/95 backdrop-blur-md px-3 sm:px-6 flex items-center justify-between gap-2 sticky top-0 z-40">
        <div className="flex items-center gap-2 sm:gap-4 min-w-0">
          <button
            onClick={() => setMobileMoreOpen(!mobileMoreOpen)}
            className="lg:hidden text-[#c5a880] p-1.5 rounded hover:bg-[#151515] shrink-0"
            aria-label="Toggle Trainer Modules"
          >
            <Shield className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <span className="font-serif tracking-[0.22em] text-base sm:text-lg font-bold text-[#c5a880] shrink-0">QNOX</span>
            <div className="h-4 w-[1px] bg-neutral-700 hidden sm:block"></div>
            <span className="text-xs uppercase tracking-widest text-neutral-400 font-semibold hidden sm:inline truncate">
              COACH PERFORMANCE SYSTEM
            </span>
            <span className="trainer-badge trainer-badge-gold text-[9px] sm:text-[10px] shrink-0">PRO MASTER</span>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-4 shrink-0">
          <button
            onClick={onBackToSite}
            className="text-xs uppercase tracking-wider text-neutral-400 hover:text-[#c5a880] transition-colors flex items-center gap-1.5"
          >
            <ArrowUpRight className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sanctuary View</span>
          </button>

          <button
            onClick={() => setActiveTab('notifications')}
            className="relative p-2 text-neutral-400 hover:text-[#c5a880] rounded-full hover:bg-neutral-900 transition"
          >
            <Bell className="w-4 h-4" />
            {stats.unreadNotifications > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#c5a880] animate-pulse"></span>
            )}
          </button>

          <div className="flex items-center gap-3 pl-2 border-l border-neutral-800">
            <img
              src={currentUser?.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=200'}
              alt={currentUser?.name || 'Trainer'}
              className="w-8 h-8 rounded-full object-cover border border-[#c5a880]/40"
            />
            <div className="hidden md:block text-left">
              <p className="text-xs font-semibold text-neutral-200 leading-none">{currentUser?.name || 'Marcus Vance'}</p>
              <p className="text-[10px] text-[#c5a880] uppercase tracking-wider mt-1">Master Coach</p>
            </div>
            <button
              onClick={onLogout}
              title="Logout"
              className="p-1.5 text-neutral-500 hover:text-red-400 rounded transition ml-1"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <div className="flex flex-1 min-w-0 overflow-x-clip relative">
        {mobileMenuOpen && (
          <div
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 top-16 z-20 bg-black/75 backdrop-blur-sm lg:hidden"
          />
        )}
        {/* Sidebar Navigation */}
        <aside
          className={`fixed inset-y-0 left-0 top-16 z-30 w-64 bg-[#080808] border-r border-[#c5a880]/15 flex flex-col justify-between transform transition-transform duration-200 ease-in-out lg:static lg:translate-x-0 ${
            mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          {/* Scrollable Menu Items */}
          <div className="flex-1 overflow-y-auto p-4 space-y-1 custom-scrollbar">
            <div className="px-3 py-2 text-[10px] font-semibold text-neutral-500 uppercase tracking-widest">
              Performance Modules
            </div>

            {navigationItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full trainer-nav-item ${isActive ? 'active' : ''} ${
                    item.highlight ? 'text-[#e8d7be] border-[#c5a880]/30 bg-[#c5a880]/5' : ''
                  }`}
                >
                  <Icon className={`w-4 h-4 ${isActive || item.highlight ? 'text-[#c5a880]' : 'text-neutral-400'}`} />
                  <span className="flex-1 text-left truncate">{item.label}</span>
                  {item.badge !== undefined && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[#1a1a1a] text-[#c5a880] border border-[#c5a880]/30 font-semibold">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Fixed / Sticky Bottom Bar: Live Attendance Sync Online */}
          <div className="flex-shrink-0 p-4 border-t border-neutral-800/80 bg-[#060606] sticky bottom-0 z-10">
            <div className="flex items-center gap-3 p-2.5 rounded-lg bg-neutral-900/80 border border-neutral-800 shadow-lg">
              <div className="relative flex items-center justify-center">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
                <span className="absolute w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping opacity-75"></span>
              </div>
              <div className="text-[11px] text-neutral-400 select-none">
                Live Attendance Sync: <span className="text-emerald-400 font-semibold">Online</span>
              </div>
            </div>
          </div>
        </aside>

        {/* Main Workspace Area */}
        <main
          ref={mainWorkspaceRef}
          data-scrollable="true"
          className="flex-1 min-w-0 overflow-y-auto p-3.5 pb-24 lg:pb-8 md:p-8 custom-scrollbar bg-[#050505]"
        >
          {activeTab === 'dashboard' && (
            <OverviewTab
              currentUser={currentUser}
              stats={stats}
              todaySessions={todaySessions}
              recentAttendance={recentAttendance}
              setActiveTab={setActiveTab}
              setCheckInModal={setCheckInModal}
              setNewSessionModal={setNewSessionModal}
              handleUpdatePTSessionStatus={handleUpdatePTSessionStatus}
            />
          )}

          {activeTab === 'members' && (
            <MembersTab
              members={members}
              memberSearch={memberSearch}
              setMemberSearch={setMemberSearch}
              memberCategoryFilter={memberCategoryFilter}
              setMemberCategoryFilter={setMemberCategoryFilter}
              loadMembers={loadMembers}
              viewMemberDrawer={viewMemberDrawer}
              setActiveChatMember={setActiveChatMember}
              setActiveTab={setActiveTab}
            />
          )}

          {activeTab === 'attendance' && (
            <AttendanceTab
              attendanceRecords={attendanceRecords}
              setCheckInModal={setCheckInModal}
              handleCheckOutMember={handleCheckOutMember}
            />
          )}

          {activeTab === 'workouts' && (
            <WorkoutsTab
              workoutPlans={workoutPlans}
              setActiveTab={setActiveTab}
              setNewWorkoutModal={setNewWorkoutModal}
              assignWorkoutPlan={assignWorkoutPlan}
              showToast={showToast}
              workoutCategoryFilter={workoutCategoryFilter}
              setWorkoutCategoryFilter={setWorkoutCategoryFilter}
              loadWorkoutPlans={loadWorkoutPlans}
            />
          )}

          {activeTab === 'ai-workouts' && (
            <AiWorkoutsTab
              aiWorkoutForm={aiWorkoutForm}
              setAiWorkoutForm={setAiWorkoutForm}
              members={members}
              aiWorkoutLoading={aiWorkoutLoading}
              savingAiWorkout={savingAiWorkout}
              handleGenerateAiWorkout={handleGenerateAiWorkout}
              generatedAiWorkout={generatedAiWorkout}
              handleSaveAiWorkoutPlan={handleSaveAiWorkoutPlan}
            />
          )}

          {activeTab === 'diets' && (
            <DietsTab
              aiDietForm={aiDietForm}
              setAiDietForm={setAiDietForm}
              aiDietLoading={aiDietLoading}
              savingDiet={savingDiet}
              handleGenerateAiDiet={handleGenerateAiDiet}
              generatedAiDiet={generatedAiDiet}
              handleSaveAiDietPlan={handleSaveAiDietPlan}
              handleDeleteDietPlan={handleDeleteDietPlan}
              dietPlans={dietPlans}
              members={members}
            />
          )}

          {activeTab === 'measurements' && (
            <BodyMeasurementsTab
              assessments={assessments}
              members={members}
              setNewAssessmentModal={setNewAssessmentModal}
              handleDeleteAssessment={handleDeleteAssessment}
              openMeasurementModal={openMeasurementModal}
            />
          )}

          {activeTab === 'assessments' && (
            <AssessmentsTab
              assessments={assessments}
              members={members}
              setNewAssessmentModal={setNewAssessmentModal}
              handleDeleteAssessment={handleDeleteAssessment}
              openAssessmentModal={openAssessmentModal}
            />
          )}

          {activeTab === 'progress' && (
            <ProgressTrackingTab
              members={members}
              assessments={assessments}
              workoutPlans={workoutPlans}
              showToast={showToast}
            />
          )}

          {activeTab === 'pt-sessions' && (
            <SessionsTab
              ptSessions={ptSessions}
              setNewSessionModal={setNewSessionModal}
              handleUpdatePTSessionStatus={handleUpdatePTSessionStatus}
            />
          )}

          {activeTab === 'calendar' && (
            <TrainingCalendarTab
              ptSessions={ptSessions}
              members={members}
              setNewSessionModal={setNewSessionModal}
              handleUpdatePTSessionStatus={handleUpdatePTSessionStatus}
            />
          )}

          {activeTab === 'exercises' && (
            <ExercisesTab
              exercises={exercises}
              exerciseSearch={exerciseSearch}
              setExerciseSearch={setExerciseSearch}
              loadExerciseLibrary={loadExerciseLibrary}
              setNewExerciseModal={setNewExerciseModal}
            />
          )}

          {activeTab === 'messages' && (
            <MessagesTab
              members={members}
              activeChatMember={activeChatMember}
              setActiveChatMember={setActiveChatMember}
              loadChat={loadChat}
              chatMessages={chatMessages}
              chatInput={chatInput}
              setChatInput={setChatInput}
              handleSendChat={handleSendChat}
              currentUser={currentUser}
            />
          )}

          {activeTab === 'reports' && (
            <ReportsTab reports={reports} />
          )}

          {activeTab === 'notifications' && (
            <NotificationsTab
              notifications={notifications}
              markTrainerNotificationRead={markTrainerNotificationRead}
              loadNotifications={loadNotifications}
            />
          )}

          {(activeTab === 'profile' || activeTab === 'settings') && (
            <ProfileTab
              trainerProfile={trainerProfile}
              setTrainerProfile={setTrainerProfile}
              handleSaveProfile={handleSaveProfile}
            />
          )}
        </main>
      </div>

      {/* Modals & Drawers */}
      <CheckInModal
        isOpen={checkInModal}
        onClose={() => setCheckInModal(false)}
        members={members}
        selectedMemberForCheckIn={selectedMemberForCheckIn}
        setSelectedMemberForCheckIn={setSelectedMemberForCheckIn}
        activityType={activityType}
        setActivityType={setActivityType}
        handleCheckInMember={handleCheckInMember}
      />

      <MemberDetailDrawer
        memberDetailDrawer={memberDetailDrawer}
        onClose={() => setMemberDetailDrawer(null)}
        addTrainerMemberNote={addTrainerMemberNote}
        showToast={showToast}
        viewMemberDrawer={viewMemberDrawer}
      />

      <NewAssessmentModal
        isOpen={newAssessmentModal}
        onClose={() => setNewAssessmentModal(false)}
        members={members}
        assessmentForm={assessmentForm}
        setAssessmentForm={setAssessmentForm}
        handleCreateAssessment={handleCreateAssessment}
        initialTab={assessmentModalTab}
      />

      <NewSessionModal
        isOpen={newSessionModal}
        onClose={() => setNewSessionModal(false)}
        members={members}
        ptSessionForm={ptSessionForm}
        setPtSessionForm={setPtSessionForm}
        handleSchedulePT={handleSchedulePT}
      />

      <NewWorkoutModal
        isOpen={newWorkoutModal}
        onClose={() => setNewWorkoutModal(false)}
        workoutForm={workoutForm}
        setWorkoutForm={setWorkoutForm}
        handleCreateWorkout={handleCreateWorkout}
        members={members}
        creatingWorkout={creatingWorkout}
      />

      <NewExerciseModal
        isOpen={newExerciseModal}
        onClose={() => setNewExerciseModal(false)}
        exerciseForm={exerciseForm}
        setExerciseForm={setExerciseForm}
        handleCreateExercise={handleCreateExercise}
      />

      {/* Mobile Native App "Coaching Modules" Top Sheet (Drops from Top) */}
      {mobileMoreOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex flex-col justify-start bg-black/75 backdrop-blur-sm">
          <div className="qnox-top-sheet bg-[#0b0b0b] border-b border-[#c5a880]/35 rounded-b-2xl px-3.5 pb-3 pt-[calc(12px+env(safe-area-inset-top,0px))] max-h-[72vh] overflow-y-auto space-y-3 shadow-[0_20px_50px_rgba(0,0,0,0.92)]">
            <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
              <div>
                <p className="text-[10px] font-mono tracking-[0.22em] uppercase text-[#c5a880]">QNOX TRAINER</p>
                <h3 className="font-serif text-base text-white">Coaching Modules</h3>
              </div>
              <button
                type="button"
                onClick={() => setMobileMoreOpen(false)}
                className="p-1.5 border border-white/10 rounded-full text-neutral-400 hover:text-white"
                aria-label="Close modules sheet"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
              {navigationItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMoreOpen(false);
                    }}
                    className={`p-2 rounded-xl border text-left flex flex-col justify-between gap-1.5 transition ${
                      isActive
                        ? 'bg-[#c5a880]/15 border-[#c5a880] text-white'
                        : 'bg-[#121212] border-white/10 text-neutral-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive || item.highlight ? 'text-[#c5a880]' : 'text-neutral-400'}`} />
                      {item.badge !== undefined && (
                        <span className="text-[8px] px-1 py-0.5 rounded-full bg-black/70 text-[#c5a880] border border-[#c5a880]/30 font-mono truncate">
                          {item.badge}
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] font-medium leading-tight line-clamp-2">{item.label}</span>
                  </button>
                );
              })}
            </div>
            <div className="w-12 h-1 bg-white/20 rounded-full mx-auto mt-1" />
          </div>
          <div
            className="flex-1"
            onClick={() => setMobileMoreOpen(false)}
          />
        </div>
      )}

      {/* Mobile Native Bottom Navigation Tab Bar */}
      <nav
        aria-label="Trainer Mobile Navigation"
        className="fixed bottom-0 inset-x-0 z-40 lg:hidden bg-[#090909]/95 backdrop-blur-xl border-t border-[#c5a880]/25 px-1.5 pt-1.5 pb-[calc(6px+env(safe-area-inset-bottom,0px))] grid grid-cols-5 gap-1 shadow-[0_-10px_30px_rgba(0,0,0,0.85)]"
      >
        {[
          { id: 'dashboard', label: 'Home', icon: BarChart3 },
          { id: 'members', label: 'Members', icon: Users, badge: stats.totalAssignedMembers },
          { id: 'attendance', label: 'Attendance', icon: CheckSquare, badge: stats.todayPresent },
          { id: 'workouts', label: 'Workouts', icon: Dumbbell },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                setMobileMoreOpen(false);
              }}
              className={`relative flex flex-col items-center justify-center py-1.5 rounded-lg transition-colors ${
                isActive ? 'text-[#c5a880] bg-[#c5a880]/10' : 'text-neutral-400 hover:text-neutral-200'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="text-[10px] font-medium mt-1 truncate max-w-full px-1">{tab.label}</span>
              {tab.badge > 0 && (
                <span className="absolute top-1 right-2.5 px-1 min-w-[14px] h-[14px] rounded-full bg-[#c5a880] text-black text-[8px] font-bold flex items-center justify-center">
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => setMobileMoreOpen(true)}
          className={`relative flex flex-col items-center justify-center py-1.5 rounded-lg transition-colors ${
            mobileMoreOpen || !['dashboard', 'members', 'attendance', 'workouts'].includes(activeTab)
              ? 'text-[#c5a880] bg-[#c5a880]/10'
              : 'text-neutral-400 hover:text-neutral-200'
          }`}
        >
          <LayoutGrid className="w-4 h-4" />
          <span className="text-[10px] font-medium mt-1">More</span>
          {stats.unreadNotifications > 0 && (
            <span className="absolute top-1.5 right-3.5 w-2 h-2 rounded-full bg-[#c5a880] animate-pulse" />
          )}
        </button>
      </nav>
    </div>
  );
}
