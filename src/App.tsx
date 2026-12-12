import React, { useState, lazy, Suspense } from 'react';
import { ViewId } from './types';
import { confirmLeave } from './lib/unsavedChanges';
import { SupplierProvider } from './context/SupplierContext';
import { AuthProvider } from './context/AuthContext';
import { ModuleProvider } from './context/ModuleContext';
import { Sidebar } from './components/layout/Sidebar';
import { Header } from './components/layout/Header';
const Dashboard = lazy(() => import('./components/dashboard/Dashboard').then((m) => ({ default: m.Dashboard })));
const SupplierProfileManager = lazy(() => import('./components/suppliers/SupplierProfileManager').then((m) => ({ default: m.SupplierProfileManager })));
const SettingsManager = lazy(() => import('./components/settings/SettingsManager').then((m) => ({ default: m.SettingsManager })));
const CustomersView = lazy(() => import('./components/masters/CustomersView').then((m) => ({ default: m.CustomersView })));
const ReferrersView = lazy(() => import('./components/referrals/ReferrersView').then((m) => ({ default: m.ReferrersView })));
const FleetView = lazy(() => import('./components/masters/FleetView').then((m) => ({ default: m.FleetView })));
const TemplateBuilder = lazy(() => import('./components/templates/TemplateBuilder').then((m) => ({ default: m.TemplateBuilder })));
const DailyTripsView = lazy(() => import('./components/ledger/DailyTripsView').then((m) => ({ default: m.DailyTripsView })));
const OfficeLedgerGrid = lazy(() => import('./components/ledger/OfficeLedgerGrid').then((m) => ({ default: m.OfficeLedgerGrid })));
const DriverMobileView = lazy(() => import('./components/ledger/DriverMobileView').then((m) => ({ default: m.DriverMobileView })));
const CustomerApprovalPortal = lazy(() => import('./components/ledger/CustomerApprovalPortal').then((m) => ({ default: m.CustomerApprovalPortal })));
const MonthCloseWizard = lazy(() => import('./components/billing/MonthCloseWizard').then((m) => ({ default: m.MonthCloseWizard })));
const ReceivablesDashboard = lazy(() => import('./components/billing/ReceivablesDashboard').then((m) => ({ default: m.ReceivablesDashboard })));
const AccountsHub = lazy(() => import('./components/accounts/AccountsHub').then((m) => ({ default: m.AccountsHub })));
const FinancialReportsDashboard = lazy(() => import('./components/reports/FinancialReportsDashboard').then((m) => ({ default: m.FinancialReportsDashboard })));
const FuelExpensesReviewQueue = lazy(() => import('./components/expenses/FuelExpensesReviewQueue').then((m) => ({ default: m.FuelExpensesReviewQueue })));
const FleetComplianceDashboard = lazy(() => import('./components/fleet/FleetComplianceDashboard').then((m) => ({ default: m.FleetComplianceDashboard })));
const InternalFlagsManager = lazy(() => import('./components/flags/InternalFlagsManager').then((m) => ({ default: m.InternalFlagsManager })));
const CommandPalette = lazy(() => import('./components/common/CommandPalette').then((m) => ({ default: m.CommandPalette })));
const StaffAttendanceView = lazy(() => import('./components/staff/StaffAttendanceView').then((m) => ({ default: m.StaffAttendanceView })));
import { ErrorBoundary } from './components/common/ErrorBoundary';
const FirstRunSetupWizard = lazy(() => import('./components/setup/FirstRunSetupWizard').then((m) => ({ default: m.FirstRunSetupWizard })));
const EnquiriesView = lazy(() => import('./components/dispatch/EnquiriesView').then((m) => ({ default: m.EnquiriesView })));
const ItineraryWizard = lazy(() => import('./components/itinerary/ItineraryWizard').then((m) => ({ default: m.ItineraryWizard })));
const QuoteBuilderView = lazy(() => import('./components/dispatch/QuoteBuilderView').then((m) => ({ default: m.QuoteBuilderView })));
const BookingsView = lazy(() => import('./components/dispatch/BookingsView').then((m) => ({ default: m.BookingsView })));
const TripPlanningView = lazy(() => import('./components/dispatch/TripPlanningView').then((m) => ({ default: m.TripPlanningView })));
import { useAuth } from './context/AuthContext';
import { LoginView } from './components/auth/LoginView';
import { HelpProvider } from './help/HelpContext';
import { HelpPanel } from './components/help/HelpPanel';
import { PageGuide } from './components/help/PageGuide';
import { GuideTour } from './components/help/GuideTour';

const PageLoading: React.FC = () => (
  <div role="status" className="flex items-center justify-center gap-2 py-16 text-xs text-ink-soft">
    <span className="w-4 h-4 border-2 border-brand/30 border-t-brand rounded-full animate-spin" aria-hidden="true" />
    Loading…
  </div>
);

const AppContent: React.FC = () => {
  const { currentUser, loading, accountIssue, logout } = useAuth();
  const getInitialView = (): ViewId => {
    const rawHash = window.location.hash.replace('#', '');
    const hash = rawHash.split('?')[0] as ViewId;
    const validViews: ViewId[] = [
      'dashboard', 'ledger', 'dailytrips', 'invoices', 'receivables', 'customers', 'fleet',
      'settings', 'suppliers', 'templates', 'driver', 'approvals', 'enquiries', 'referrers', 'quotes', 'itineraries', 'bookings', 'tripplanning', 'accounts', 'expenses', 'compliance', 'flags', 'reports', 'staff'
    ];
    if (validViews.includes(hash)) return hash;
    return 'dashboard';
  };

  const [currentView, setCurrentView] = useState<ViewId>(getInitialView);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [isSetupWizardOpen, setIsSetupWizardOpen] = useState(false);

  // The setup wizard no longer opens by itself; open it from Settings or the sign-in screen.

  React.useEffect(() => {
    const handleHashChange = () => {
      // Strip "?token=…" style parameters, same as on first load
      const hash = window.location.hash.replace('#', '').split('?')[0] as ViewId;
      if (hash && hash !== currentView) {
        // Leaving with unsaved itinerary edits: ask first, and put the address back if they stay
        if (!confirmLeave()) {
          history.replaceState(null, '', `#${currentView}`);
          return;
        }
        setCurrentView(hash);
      }
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [currentView]);

  const handleNavigate = (view: ViewId): boolean => {
    if (view !== currentView && !confirmLeave()) return false;
    window.location.hash = view;
    setCurrentView(view);
    return true;
  };

  const renderView = () => {
    switch (currentView) {
      case 'dashboard':
        return <Dashboard onNavigate={handleNavigate} />;

      case 'settings':
        return <SettingsManager onOpenSetupWizard={() => setIsSetupWizardOpen(true)} />;

      case 'suppliers':
        return <SupplierProfileManager />;

      case 'templates':
        return <TemplateBuilder />;

      case 'dailytrips':
        return <DailyTripsView />;

      case 'ledger':
        return (
          <OfficeLedgerGrid
            onOpenDriverView={() => handleNavigate('driver')}
            onOpenCustomerApproval={() => handleNavigate('approvals')}
            onOpenMonthClose={() => handleNavigate('invoices')}
          />
        );

      case 'driver':
        // Office users can preview the driver app and go back; drivers never leave it
        return <DriverMobileView onBackToOffice={currentUser?.role === 'driver' ? undefined : () => handleNavigate('ledger')} />;

      case 'invoices':
        return <MonthCloseWizard />;

      case 'receivables':
        return <ReceivablesDashboard />;

      case 'customers':
        return <CustomersView />;

      case 'fleet':
        return <FleetView />;

      case 'referrers':
        return <ReferrersView />;

      case 'enquiries':
        return (
          <EnquiriesView
            onNavigateToQuote={(t) => {
              // Carry the enquiry (or quote) into the Quote Builder via the URL
              const q = t?.enquiryId ? `?enquiry=${t.enquiryId}` : t?.quoteId ? `?quote=${t.quoteId}` : '';
              window.location.hash = `quotes${q}`;
              setCurrentView('quotes');
            }}
          />
        );

      case 'quotes':
        return (
          <QuoteBuilderView
            onNavigateToBooking={() => handleNavigate('bookings')}
          />
        );

      case 'itineraries':
        return <ItineraryWizard />;

      case 'bookings':
        return (
          <BookingsView
            onNavigateToInvoice={() => handleNavigate('invoices')}
            onNavigateToTripPlanning={() => handleNavigate('tripplanning')}
          />
        );

      case 'tripplanning':
        return <TripPlanningView />;

      case 'compliance':
        return <FleetComplianceDashboard />;

      case 'staff':
        return <StaffAttendanceView />;

      case 'expenses':
        return <FuelExpensesReviewQueue />;

      case 'flags':
        return <InternalFlagsManager />;

      case 'accounts':
        return <AccountsHub />;

      case 'reports':
        return <FinancialReportsDashboard />;

      case 'approvals':
        return <CustomerApprovalPortal onBackToDesk={() => handleNavigate('ledger')} />;

      default:
        return <Dashboard onNavigate={handleNavigate} />;
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-paper flex items-center justify-center text-ink-soft">
        <div className="flex items-center gap-2.5 text-xs">
          <span className="w-4 h-4 border-2 border-brand/30 border-t-brand rounded-full animate-spin" />
          <span>Verifying Supabase Auth session...</span>
        </div>
      </div>
    );
  }

  // Customer WhatsApp sign-off works from its link without signing in
  if (currentView === 'approvals') {
    return (
      <div className="min-h-screen bg-gray-50 text-ink">
        <Suspense fallback={<PageLoading />}>{renderView()}</Suspense>
      </div>
    );
  }

  // Signed in, but no user record (or switched off): nothing would load or save
  if (!currentUser && accountIssue) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-6">
        <div role="alert" className="max-w-md w-full bg-white border border-amber-200 rounded-2xl shadow-sm p-6 space-y-3 text-ink">
          <h1 className="text-lg font-bold">
            {accountIssue.reason === 'inactive' ? 'This account is switched off' : 'Your account is not set up yet'}
          </h1>
          <p className="text-sm text-gray-700">
            You signed in as <strong>{accountIssue.email}</strong>, but
            {accountIssue.reason === 'inactive'
              ? ' an administrator has switched this account off.'
              : ' there is no user record for this sign-in, so the app cannot show or save any data.'}
          </p>
          <p className="text-sm text-gray-700">
            Ask an administrator to {accountIssue.reason === 'inactive' ? 'switch it back on' : 'add you'} in Settings → Users, then sign in again.
          </p>
          <button onClick={() => logout()} className="w-full py-2.5 bg-brand text-white rounded-lg font-semibold">
            Sign out
          </button>
        </div>
      </div>
    );
  }

  // Real Supabase Auth Guard: Show LoginView if no active session
  if (!currentUser) {
    return (
      <>
        <LoginView
          onLoginSuccess={() => setCurrentView(currentView === 'driver' ? 'driver' : 'dashboard')}
          onOpenSetupWizard={() => setIsSetupWizardOpen(true)}
        />
        {isSetupWizardOpen && <FirstRunSetupWizard
          isOpen={isSetupWizardOpen}
          onClose={() => setIsSetupWizardOpen(false)}
          onComplete={() => setIsSetupWizardOpen(false)}
        />}
      </>
    );
  }

  // Drivers only ever see the driver app, whatever link they open
  if (currentUser.role === 'driver' || currentView === 'driver') {
    return (
      <div className="min-h-screen bg-gray-50 text-ink">
        <Suspense fallback={<PageLoading />}>
          <DriverMobileView onBackToOffice={currentUser.role === 'driver' ? undefined : () => handleNavigate('ledger')} />
        </Suspense>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-paper overflow-hidden text-ink">
      {/* Apple-Simple Sidebar Navigation */}
      <Sidebar
        currentView={currentView}
        onSelectView={handleNavigate}
        onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <Header
          currentView={currentView}
          onOpenQuickLog={() => handleNavigate('ledger')}
          onOpenMonthClose={() => handleNavigate('invoices')}
          onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
          onNavigate={handleNavigate}
        />

        <main className="flex-1 overflow-y-auto">
          <PageGuide view={currentView} />
          <Suspense fallback={<PageLoading />}>{renderView()}</Suspense>
        </main>
      </div>

      {/* Help: side panel, guided tour */}
      <HelpPanel currentView={currentView} onNavigate={handleNavigate} />
      <GuideTour view={currentView} />

      {/* Command Palette */}
      {isCommandPaletteOpen && <CommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        onNavigate={handleNavigate}
      />}

      {/* First-Run Setup Wizard */}
      {isSetupWizardOpen && <FirstRunSetupWizard
        isOpen={isSetupWizardOpen}
        onClose={() => setIsSetupWizardOpen(false)}
        onComplete={() => setIsSetupWizardOpen(false)}
      />}
    </div>
  );
};

export function App() {
  return (
    <ErrorBoundary>
      <SupplierProvider>
        <AuthProvider>
          <ModuleProvider>
            <HelpProvider>
              <Suspense fallback={<PageLoading />}>
                <AppContent />
              </Suspense>
            </HelpProvider>
          </ModuleProvider>
        </AuthProvider>
      </SupplierProvider>
    </ErrorBoundary>
  );
}

export default App;
