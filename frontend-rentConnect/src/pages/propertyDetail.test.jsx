import { afterEach, expect, test, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import axios from 'axios';
import { api } from '../api/client';
import { fakeHttp, ok, renderWithProviders } from '../test/utils';
import PropertyDetail from './shared/PropertyDetail';
import ErrorBoundary from '../components/ErrorBoundary';
import { RequireAuth } from '../components/layout/guards';

afterEach(() => vi.restoreAllMocks());

const prop = {
  _id: 'p1',
  title: 'Sunny Flat',
  address: '1 High St',
  description: 'Nice',
  propertyType: 'apartment',
  rentAmount: 1200,
  bedrooms: 2,
  bathrooms: 1,
  amenities: ['Parking'],
  images: [],
  status: 'occupied',
  landlord: { name: 'Olivia' },
  tenants: [{ _id: 't1', name: 'Tina Torres', email: 'tina@example.com' }],
  tenancyHistory: [],
  rentSettings: { autoGenerate: true, billingDay: 1, dueDaysAfterBilling: 7 },
};

// Regression: this page once crashed into the error boundary because of a leftover undefined identifier.
test.each([
  ['landlord', /Edit/],
  ['admin', /Deactivate property/],
])('PropertyDetail renders for %s without crashing', async (role, action) => {
  sessionStorage.setItem('rc.refresh', 'RT');
  vi.spyOn(axios, 'post').mockResolvedValue({ data: { data: { accessToken: 'AT', refreshToken: 'RT2' } } });
  fakeHttp(api, ({ url }) =>
    url === '/auth/me'
      ? ok({ user: { id: 'u', name: 'U', role, status: 'active' } })
      : url.startsWith('/properties/p1')
        ? ok(prop)
        : ok([])
  );
  renderWithProviders(
    <ErrorBoundary>
      <Routes>
        <Route element={<RequireAuth />}>
          <Route path="/app/properties/:id" element={<PropertyDetail />} />
        </Route>
      </Routes>
    </ErrorBoundary>,
    { route: '/app/properties/p1' }
  );
  expect(await screen.findByRole('heading', { name: 'Sunny Flat' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: action }) || screen.getByRole('link', { name: action })).toBeTruthy();
  expect(screen.queryByText(/something went wrong/i)).not.toBeInTheDocument();
});
