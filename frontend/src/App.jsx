import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw, ServerCrash } from 'lucide-react';
import {
  API_BASE_URL,
  DEMO_MODE_ENABLED,
  demoLogin,
  extractErrorMessage,
  fetchDashboard,
  fetchItems,
  fetchUsers,
  getStoredToken,
  setStoredToken,
} from './api';
import AuthModal from './components/AuthModal';
import BorrowRequestModal from './components/BorrowRequestModal';
import ComplaintModal from './components/ComplaintModal';
import Dashboard from './components/Dashboard';
import ListItemModal from './components/ListItemModal';
import Marketplace from './components/Marketplace';
import Navbar from './components/Navbar';
import ProfileSettingsModal from './components/ProfileSettingsModal';
import Toast from './components/Toast';

export default function App() {
  const [activeTab, setActiveTab] = useState('marketplace');
  const [users, setUsers] = useState([]);
  const [currentUser, setCurrentUser] = useState(null);
  const [items, setItems] = useState([]);
  const [allItems, setAllItems] = useState([]);
  const [dashboardData, setDashboardData] = useState(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedStatus, setSelectedStatus] = useState('All');

  const [loadingItems, setLoadingItems] = useState(false);
  const [loadingDashboard, setLoadingDashboard] = useState(false);
  const [switchingUserId, setSwitchingUserId] = useState(null);
  const [backendOfflineMsg, setBackendOfflineMsg] = useState('');

  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isListModalOpen, setIsListModalOpen] = useState(false);
  const [borrowTargetItem, setBorrowTargetItem] = useState(null);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isComplaintOpen, setIsComplaintOpen] = useState(false);
  const [complaintTargetUsername, setComplaintTargetUsername] = useState('');
  const [complaintsRefreshKey, setComplaintsRefreshKey] = useState(0);

  const [toasts, setToasts] = useState([]);
  const itemsReqCounter = useRef(0);
  const initializedRef = useRef(false);
  const prevSearchRef = useRef('');
  const filtersRef = useRef({
    search: '',
    category: 'All',
    status: 'All',
  });

  useEffect(() => {
    filtersRef.current = {
      search: searchQuery,
      category: selectedCategory,
      status: selectedStatus,
    };
  }, [searchQuery, selectedCategory, selectedStatus]);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback((type, message, title) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, message, title }]);
    const duration = type === 'error' ? 8000 : 5000;
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, duration);
  }, []);

  const showError = useCallback(
    (msg) => addToast('error', msg, 'Request Blocked'),
    [addToast]
  );

  const showSuccess = useCallback(
    (msg) => addToast('success', msg, 'Success'),
    [addToast]
  );

  const showToast = useCallback(
    (type, message, title) => addToast(type, message, title),
    [addToast]
  );

  const loadUsersList = useCallback(async () => {
    const data = await fetchUsers();
    const list = Array.isArray(data) ? data : [];
    setUsers(list);
    return list;
  }, []);

  const loadItems = useCallback(
    async (opts) => {
      const activeFilters = opts || filtersRef.current;
      const search = activeFilters.search ?? '';
      const category = activeFilters.category ?? 'All';
      const status = activeFilters.status ?? 'All';
      const reqId = ++itemsReqCounter.current;
      setLoadingItems(true);
      try {
        const data = await fetchItems({ search, category, status });
        if (reqId === itemsReqCounter.current) {
          const list = Array.isArray(data) ? data : [];
          setItems(list);
          if (!search && category === 'All' && status === 'All') {
            setAllItems(list);
          }
          setBackendOfflineMsg('');
        }
      } catch (err) {
        if (!err.response) {
          setBackendOfflineMsg(
            `Cannot reach BorrowLoop backend at ${API_BASE_URL}. Make sure the FastAPI server is running.`
          );
        } else {
          showError(extractErrorMessage(err, 'Failed to load marketplace items'));
        }
      } finally {
        if (reqId === itemsReqCounter.current) {
          setLoadingItems(false);
        }
      }
    },
    [showError]
  );

  const loadDashboard = useCallback(async () => {
    if (!getStoredToken()) {
      setDashboardData(null);
      return null;
    }
    setLoadingDashboard(true);
    try {
      const data = await fetchDashboard();
      setDashboardData(data);
      if (data?.user) {
        setCurrentUser(data.user);
      }
      return data;
    } catch (err) {
      if (err.response?.status === 401) {
        setStoredToken(null);
        setCurrentUser(null);
        setDashboardData(null);
      } else if (err.response) {
        showError(extractErrorMessage(err, 'Failed to load dashboard'));
      }
      return null;
    } finally {
      setLoadingDashboard(false);
    }
  }, [showError]);

  const syncAll = useCallback(async () => {
    await Promise.allSettled([loadUsersList(), loadItems(), loadDashboard()]);
  }, [loadUsersList, loadItems, loadDashboard]);

  const bootstrap = useCallback(async () => {
    setBackendOfflineMsg('');
    try {
      const userList = await loadUsersList();
      const existingToken = getStoredToken();

      if (existingToken) {
        const dash = await loadDashboard();
        if (!dash && DEMO_MODE_ENABLED && userList.length > 0) {
          // Stale or invalid token -> fall back to Aarav demo login
          const targetId = userList.find((u) => u.id === 1)?.id ?? userList[0]?.id ?? 1;
          const auth = await demoLogin(targetId);
          setStoredToken(auth.access_token);
          setCurrentUser(auth.user);
          await loadDashboard();
        }
      } else if (
        DEMO_MODE_ENABLED &&
        userList.length > 0 &&
        !sessionStorage.getItem('borrowloop_logged_out')
      ) {
        const targetId = userList.find((u) => u.id === 1)?.id ?? userList[0]?.id ?? 1;
        const auth = await demoLogin(targetId);
        setStoredToken(auth.access_token);
        setCurrentUser(auth.user);
        await loadDashboard();
      }

      await loadItems({ search: '', category: 'All', status: 'All' });
      initializedRef.current = true;
    } catch (err) {
      if (!err.response) {
        setBackendOfflineMsg(
          `Cannot reach BorrowLoop backend at ${API_BASE_URL}. Start the FastAPI server and click Retry.`
        );
      } else {
        showError(extractErrorMessage(err, 'Failed to initialize BorrowLoop'));
      }
      initializedRef.current = true;
    }
  }, [loadDashboard, loadItems, loadUsersList, showError]);

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  // Refetch marketplace items when search/category/status change after initial mount
  useEffect(() => {
    if (!initializedRef.current) return;
    const searchChanged = prevSearchRef.current !== searchQuery;
    prevSearchRef.current = searchQuery;
    const delay = searchChanged ? 250 : 0;
    const timer = window.setTimeout(() => {
      loadItems({
        search: searchQuery,
        category: selectedCategory,
        status: selectedStatus,
      });
    }, delay);
    return () => window.clearTimeout(timer);
  }, [searchQuery, selectedCategory, selectedStatus, loadItems]);

  const handleDemoSwitch = async (userId) => {
    setSwitchingUserId(userId);
    try {
      sessionStorage.removeItem('borrowloop_logged_out');
      const data = await demoLogin(userId);
      setStoredToken(data.access_token);
      setCurrentUser(data.user);
      setBackendOfflineMsg('');
      await Promise.all([loadDashboard(), loadItems(), loadUsersList()]);
      addToast(
        'info',
        `Switched to ${data.user?.name} (${data.user?.hostel_block}, ${data.user?.karma_score} Karma)`,
        'Active User Changed'
      );
    } catch (err) {
      showError(extractErrorMessage(err, 'Demo login failed'));
    } finally {
      setSwitchingUserId(null);
    }
  };

  const handleAuthSuccess = async (data, message) => {
    sessionStorage.removeItem('borrowloop_logged_out');
    setStoredToken(data.access_token);
    setCurrentUser(data.user);
    setBackendOfflineMsg('');
    await Promise.all([loadUsersList(), loadDashboard(), loadItems()]);
    showSuccess(message);
  };

  const handleLogout = useCallback(() => {
    sessionStorage.setItem('borrowloop_logged_out', '1');
    setStoredToken(null);
    setCurrentUser(null);
    setDashboardData(null);
    setIsProfileOpen(false);
    setIsComplaintOpen(false);
    setIsListModalOpen(false);
    setBorrowTargetItem(null);
    setActiveTab('marketplace');
    addToast(
      'info',
      DEMO_MODE_ENABLED
        ? 'Signed out cleanly. Click Login or choose a Demo Persona anytime.'
        : 'Signed out cleanly. Click Login anytime to sign back in.',
      'Signed Out'
    );
  }, [addToast]);

  const handleItemCreated = async (created) => {
    await syncAll();
    if (created?.karma_awarded > 0) {
      showSuccess(`Listed "${created.title}"! +${created.karma_awarded} Karma earned.`);
    } else if (created?.karma_awarded === 0) {
      showSuccess(`Listed "${created.title}"! (3-item listing Karma bonus cap reached)`);
    } else {
      showSuccess(`Listed "${created.title}" on the marketplace.`);
    }
  };

  const handleBorrowSuccess = async (_created, item) => {
    await Promise.all([loadDashboard(), loadItems()]);
    showSuccess(
      `Borrow request sent for "${item.title}". Track approval & your 4-digit OTP in My Dashboard.`
    );
  };

  const handleDashboardActionSuccess = async (message) => {
    await syncAll();
    if (message) showSuccess(message);
  };

  const handleOpenListModal = useCallback(() => {
    if (!currentUser) {
      setIsAuthModalOpen(true);
      addToast('info', 'Please sign in to continue', 'Sign In Required');
      return;
    }
    setIsListModalOpen(true);
  }, [currentUser, addToast]);

  const handleOpenProfile = useCallback(() => {
    setIsProfileOpen(true);
  }, []);

  const handleOpenComplaint = useCallback(
    (username = '') => {
      if (!currentUser) {
        setIsAuthModalOpen(true);
        addToast('info', 'Please sign in to continue', 'Sign In Required');
        return;
      }
      setComplaintTargetUsername(typeof username === 'string' ? username : '');
      setIsComplaintOpen(true);
    },
    [currentUser, addToast]
  );

  const handleProfileUpdated = async (updatedUser) => {
    if (updatedUser) {
      setCurrentUser(updatedUser);
    }
    await syncAll();
    showSuccess('Profile updated');
  };

  const handleComplaintCreated = async () => {
    setComplaintsRefreshKey((k) => k + 1);
    await syncAll();
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedCategory('All');
    setSelectedStatus('All');
  };

  const dashboardBadgeCount = useMemo(() => {
    if (!dashboardData) return 0;
    const incomingActionable = (dashboardData.incoming_requests || []).filter((r) =>
      ['PENDING', 'APPROVED'].includes(String(r.status).toUpperCase())
    ).length;
    const readyPickups = (dashboardData.my_requests || []).filter(
      (r) => String(r.status).toUpperCase() === 'APPROVED'
    ).length;
    return incomingActionable + readyPickups;
  }, [dashboardData]);

  return (
    <div className="min-h-screen flex flex-col overflow-x-hidden bg-slate-50 text-slate-900">
      <Toast toasts={toasts} onDismiss={dismissToast} />

      <Navbar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        currentUser={currentUser}
        users={users}
        switchingUserId={switchingUserId}
        onDemoSwitch={handleDemoSwitch}
        onOpenListModal={handleOpenListModal}
        onOpenAuthModal={() => setIsAuthModalOpen(true)}
        onLogout={handleLogout}
        onOpenProfile={handleOpenProfile}
        onOpenComplaint={handleOpenComplaint}
        dashboardBadgeCount={dashboardBadgeCount}
      />

      <main className="mx-auto w-full max-w-[1680px] flex-1 px-4 pt-4 pb-28 sm:px-6 sm:pt-5 md:pb-12 lg:px-8">
        {backendOfflineMsg && (
          <div className="mb-6 flex flex-col items-start justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-950 shadow-sm sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <ServerCrash className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
              <div>
                <p className="text-sm font-bold">Backend API Unavailable</p>
                <p className="text-xs text-amber-800">{backendOfflineMsg}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={bootstrap}
              className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-600/25"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Retry Connection</span>
            </button>
          </div>
        )}

        {activeTab === 'marketplace' ? (
          <Marketplace
            items={items}
            loading={loadingItems}
            currentUser={currentUser}
            myRequests={dashboardData?.my_requests || []}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            selectedCategory={selectedCategory}
            onCategoryChange={setSelectedCategory}
            selectedStatus={selectedStatus}
            onStatusChange={setSelectedStatus}
            onResetFilters={handleResetFilters}
            onSelectBorrowItem={(item) => {
              if (!currentUser) {
                setIsAuthModalOpen(true);
                addToast('info', 'Please sign in to continue', 'Sign In Required');
                return;
              }
              setBorrowTargetItem(item);
            }}
            onOpenListModal={handleOpenListModal}
            onOpenAuthModal={() => setIsAuthModalOpen(true)}
            onOpenComplaint={handleOpenComplaint}
          />
        ) : (
          <Dashboard
            dashboardData={dashboardData}
            loading={loadingDashboard}
            users={users}
            allItems={allItems.length > 0 ? allItems : items}
            onRefresh={syncAll}
            onActionSuccess={handleDashboardActionSuccess}
            onError={showError}
            onOpenListModal={handleOpenListModal}
            onOpenAuthModal={() => setIsAuthModalOpen(true)}
            onOpenProfile={handleOpenProfile}
            onOpenComplaint={handleOpenComplaint}
            complaintsRefreshKey={complaintsRefreshKey}
          />
        )}
      </main>

      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        onAuthSuccess={handleAuthSuccess}
        onError={showError}
      />

      <ListItemModal
        isOpen={isListModalOpen}
        onClose={() => setIsListModalOpen(false)}
        onCreated={handleItemCreated}
        onError={showError}
      />

      <BorrowRequestModal
        item={borrowTargetItem}
        currentUser={currentUser}
        onClose={() => setBorrowTargetItem(null)}
        onSuccess={handleBorrowSuccess}
        onError={showError}
      />

      <ProfileSettingsModal
        isOpen={isProfileOpen}
        onClose={() => setIsProfileOpen(false)}
        currentUser={currentUser}
        onUpdated={handleProfileUpdated}
        onError={showError}
      />

      <ComplaintModal
        isOpen={isComplaintOpen}
        onClose={() => {
          setIsComplaintOpen(false);
          setComplaintTargetUsername('');
        }}
        users={users}
        currentUser={currentUser}
        defaultTargetUsername={complaintTargetUsername}
        onSuccess={handleComplaintCreated}
        onNotify={showToast}
      />
    </div>
  );
}
