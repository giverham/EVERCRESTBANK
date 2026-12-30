import { createBrowserRouter, RouterProvider, Outlet } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { CustomerAuthProvider, AdminAuthProvider } from './context/AuthContext';
import { PublicLayout } from './components/layout/PublicLayout';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { CustomerDashboardLayout } from './components/layout/CustomerDashboardLayout';
import { AdminDashboardLayout } from './components/layout/AdminDashboardLayout';

// Public pages
import { HomePage } from './pages/public/HomePage';
import { AboutPage } from './pages/public/AboutPage';
import { PersonalBankingPage } from './pages/public/PersonalBankingPage';
import { BusinessBankingPage } from './pages/public/BusinessBankingPage';
import { SavingsPage } from './pages/public/SavingsPage';
import { CheckingPage } from './pages/public/CheckingPage';
import { LoansPage } from './pages/public/LoansPage';
import { CreditCardsPage } from './pages/public/CreditCardsPage';
import { InvestmentsPage } from './pages/public/InvestmentsPage';
import { SecurityPage } from './pages/public/SecurityPage';
import { ContactPage } from './pages/public/ContactPage';
import { FAQPage } from './pages/public/FAQPage';
import { PrivacyPolicyPage } from './pages/public/PrivacyPolicyPage';
import { TermsPage } from './pages/public/TermsPage';
import { OpenAccountPage } from './pages/public/OpenAccountPage';

// Auth pages
import { LoginPage } from './pages/auth/LoginPage';
import { AdminLoginPage } from './pages/auth/AdminLoginPage';

// Customer dashboard pages
import { DashboardHome } from './pages/customer/DashboardHome';
import { AccountsPage } from './pages/customer/AccountsPage';
import { AccountDetailsPage } from './pages/customer/AccountDetailsPage';
import { TransactionsPage } from './pages/customer/TransactionsPage';
import { CardsPage } from './pages/customer/CardsPage';
import { StatementsPage } from './pages/customer/StatementsPage';
import { ProfilePage } from './pages/customer/ProfilePage';
import { SettingsPage } from './pages/customer/SettingsPage';
import { ExternalAccountsPage } from './pages/customer/ExternalAccountsPage';

// Admin dashboard pages
import { AdminDashboardHome } from './pages/admin/AdminDashboardHome';
import { AdminCustomersPage } from './pages/admin/AdminCustomersPage';
import { AdminExternalBanksPage } from './pages/admin/AdminExternalBanksPage';
import { AdminCMSPage } from './pages/admin/AdminCMSPage';
import { AdminSettingsWrapper } from './pages/admin/AdminSettingsWrapper';
import WebsiteSettings from './pages/admin/WebsiteSettings';

function CustomerAuthLayout() {
  return (
    <CustomerAuthProvider>
      <Outlet />
    </CustomerAuthProvider>
  );
}

function AdminAuthLayout() {
  return (
    <AdminAuthProvider>
      <Outlet />
    </AdminAuthProvider>
  );
}

const router = createBrowserRouter([
  {
    element: <PublicLayout />,
    children: [
      { path: '/', element: <HomePage /> },
      { path: '/about', element: <AboutPage /> },
      { path: '/personal-banking', element: <PersonalBankingPage /> },
      { path: '/business-banking', element: <BusinessBankingPage /> },
      { path: '/savings', element: <SavingsPage /> },
      { path: '/checking', element: <CheckingPage /> },
      { path: '/loans', element: <LoansPage /> },
      { path: '/credit-cards', element: <CreditCardsPage /> },
      { path: '/investments', element: <InvestmentsPage /> },
      { path: '/security', element: <SecurityPage /> },
      { path: '/contact', element: <ContactPage /> },
      { path: '/faq', element: <FAQPage /> },
      { path: '/privacy-policy', element: <PrivacyPolicyPage /> },
      { path: '/terms', element: <TermsPage /> },
      { path: '/open-account', element: <OpenAccountPage /> },
    ],
  },
  {
    element: <CustomerAuthLayout />,
    children: [
      { path: '/login', element: <LoginPage /> },
      {
        path: '/dashboard',
        element: (
          <ProtectedRoute allowedRole="customer">
            <CustomerDashboardLayout />
          </ProtectedRoute>
        ),
        children: [
          { index: true, element: <DashboardHome /> },
          { path: 'accounts', element: <AccountsPage /> },
          { path: 'accounts/:id', element: <AccountDetailsPage /> },
          { path: 'external-accounts', element: <ExternalAccountsPage /> },
          { path: 'transactions', element: <TransactionsPage /> },
          { path: 'cards', element: <CardsPage /> },
          { path: 'statements', element: <StatementsPage /> },
          { path: 'profile', element: <ProfilePage /> },
          { path: 'settings', element: <SettingsPage /> },
        ],
      },
    ],
  },
  {
    element: <AdminAuthLayout />,
    children: [
      { path: '/admin-giver', element: <AdminLoginPage /> },
      {
        path: '/admin-giver/dashboard',
        element: (
          <ProtectedRoute allowedRole="admin">
            <AdminDashboardLayout />
          </ProtectedRoute>
        ),
        children: [
          { index: true, element: <AdminDashboardHome /> },
          { path: 'customers', element: <AdminCustomersPage /> },
          { path: 'external-banks', element: <AdminExternalBanksPage /> },
          { path: 'cms', element: <AdminCMSPage /> },
          { path: 'website-settings', element: <WebsiteSettings /> },
          { path: 'settings', element: <AdminSettingsWrapper /> },
        ],
      },
    ],
  },
  { path: '*', element: <HomePage /> },
]);

import { WebsiteProvider } from './context/WebsiteContext';

export default function App() {
  return (
    <ThemeProvider>
      <WebsiteProvider>
        <RouterProvider router={router} />
      </WebsiteProvider>
    </ThemeProvider>
  );
}

