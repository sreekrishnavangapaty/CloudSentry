import { useCallback, useEffect, useState } from 'react';
import { api } from './api/client.js';
import { Layout } from './components/Layout.jsx';
import { DashboardPage } from './pages/DashboardPage.jsx';
import { FindingDetailPage } from './pages/FindingDetailPage.jsx';
import { FindingsPage } from './pages/FindingsPage.jsx';
import { HistoryPage } from './pages/HistoryPage.jsx';
import { ReviewDetailPage } from './pages/ReviewDetailPage.jsx';
import { ReviewPage } from './pages/ReviewPage.jsx';
import { RulesPage } from './pages/RulesPage.jsx';

function parseHashRoute(rawHash) {
  const cleaned = (rawHash || '#/dashboard').replace(/^#/, '');
  const [pathPart, queryString = ''] = cleaned.split('?');
  const segments = pathPart.split('/').filter(Boolean);

  const queryParams = {};
  const searchParams = new URLSearchParams(queryString);
  searchParams.forEach((value, key) => {
    queryParams[key] = value;
  });

  if (segments.length === 0 || segments[0] === 'dashboard') {
    return { view: 'dashboard', activeSection: 'dashboard', queryParams };
  }
  if (segments[0] === 'review') {
    return { view: 'review', activeSection: 'review', queryParams };
  }
  if (segments[0] === 'findings' && segments[1]) {
    return {
      view: 'finding-detail',
      activeSection: 'findings',
      id: segments[1],
      queryParams,
    };
  }
  if (segments[0] === 'findings') {
    return { view: 'findings', activeSection: 'findings', queryParams };
  }
  if (segments[0] === 'history' && segments[1]) {
    return {
      view: 'review-detail',
      activeSection: 'history',
      id: segments[1],
      queryParams,
    };
  }
  if (segments[0] === 'history') {
    return { view: 'history', activeSection: 'history', queryParams };
  }
  if (segments[0] === 'rules') {
    return { view: 'rules', activeSection: 'rules', queryParams };
  }
  return { view: 'dashboard', activeSection: 'dashboard', queryParams };
}

export default function App() {
  const [hash, setHash] = useState(window.location.hash || '#/dashboard');
  const [health, setHealth] = useState(null);

  const refreshHealth = useCallback(async () => {
    const result = await api.getHealth();
    setHealth(result);
  }, []);

  useEffect(() => {
    const handleHashChange = () => {
      setHash(window.location.hash || '#/dashboard');
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  useEffect(() => {
    refreshHealth();
  }, [refreshHealth]);

  const route = parseHashRoute(hash);

  let page;
  switch (route.view) {
    case 'review':
      page = <ReviewPage onRefreshHealth={refreshHealth} />;
      break;
    case 'findings':
      page = <FindingsPage queryParams={route.queryParams} />;
      break;
    case 'finding-detail':
      page = <FindingDetailPage findingId={route.id} />;
      break;
    case 'history':
      page = <HistoryPage />;
      break;
    case 'review-detail':
      page = <ReviewDetailPage reviewId={route.id} />;
      break;
    case 'rules':
      page = <RulesPage />;
      break;
    default:
      page = <DashboardPage onRefreshHealth={refreshHealth} />;
      break;
  }

  return (
    <Layout activeSection={route.activeSection} health={health}>
      {page}
    </Layout>
  );
}
