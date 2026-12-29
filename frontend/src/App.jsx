import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { BookingProvider } from './context/BookingContext';
import Layout from './components/Layout';
import HomePage from './pages/HomePage';
import CategoryListingPage from './pages/CategoryListingPage';
import PartnerDetailPage from './pages/PartnerDetailPage';
import BookingPage from './pages/BookingPage';
import BookingReviewPage from './pages/BookingReviewPage';
import BookingConfirmationPage from './pages/BookingConfirmationPage';
import ContactPage from './pages/ContactPage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import AccountPage from './pages/AccountPage';
import AdminDashboardPage from './pages/AdminDashboardPage';
import AdminRoute from './components/AdminRoute';

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <BookingProvider>
          <Routes>
            <Route element={<Layout />}>
              <Route path="/" element={<HomePage />} />

              {/* Category Listings */}
              <Route
                path="/restaurants"
                element={<CategoryListingPage categoryKey="restaurant" />}
              />
              <Route
                path="/spa"
                element={<CategoryListingPage categoryKey="spa" />}
              />
              <Route
                path="/rental"
                element={<CategoryListingPage categoryKey="rental" />}
              />

              {/* Partner Details */}
              <Route
                path="/restaurants/:id"
                element={<PartnerDetailPage categoryKey="restaurant" />}
              />
              <Route
                path="/spa/:id"
                element={<PartnerDetailPage categoryKey="spa" />}
              />
              <Route
                path="/rental/:id"
                element={<PartnerDetailPage categoryKey="rental" />}
              />

              {/* Booking + Payments Flow */}
              <Route path="/book" element={<BookingPage />} />
              <Route path="/book/review" element={<BookingReviewPage />} />
              <Route path="/book/confirmation" element={<BookingConfirmationPage />} />

              {/* Contact / Assistance */}
              <Route path="/contact" element={<ContactPage />} />

              {/* Auth & Account */}
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/account" element={<AccountPage />} />

              {/* Admin Control Panel (special admin account only) */}
              <Route
                path="/admin"
                element={
                  <AdminRoute>
                    <AdminDashboardPage />
                  </AdminRoute>
                }
              />

              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </BookingProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
