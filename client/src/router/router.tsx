import { createBrowserRouter } from 'react-router';
import type { TFunction } from 'i18next';

import App from '@/App';
import { ErrorElement } from '@/components/errors/ErrorElement';
import { AuthLayout } from '@/layouts/AuthLayout';
import { PageLayout } from '@/layouts/PageLayout';

import * as Pages from './pages';

import spinnerStyles from '@/components/UI/Spinner/Spinner.module.css';

/**
 * Shown while a lazy route chunk is on its way (without it React Router
 * warns "No HydrateFallback element provided" and renders nothing).
 * Deliberately tiny: one spinner on the game's dark background.
 */
const RouteHydrateFallback = () => (
  <div
    role="status"
    aria-label="Loading"
    style={{
      minHeight: '100dvh',
      display: 'grid',
      placeItems: 'center',
      backgroundColor: 'var(--clr-bg, #020617)',
    }}
  >
    <div
      className={`${spinnerStyles.spinner} ${spinnerStyles.lg}`}
      aria-hidden="true"
    />
  </div>
);

export const router = createBrowserRouter([
  {
    path: '/server-unavailable',
    HydrateFallback: RouteHydrateFallback,
    lazy: Pages.ServerUnavailablePage,
    handle: {
      title: (t: TFunction) => `Fishoria | ${t('serverUnavailable.title')}`,
      description: (t: TFunction) => t('serverUnavailable.description'),
      noindex: true,
    },
  },
  {
    path: '/',
    HydrateFallback: RouteHydrateFallback,
    element: <AuthLayout />,
    errorElement: <ErrorElement />,
    children: [
      {
        path: '/welcome',
        HydrateFallback: RouteHydrateFallback,
        lazy: Pages.LandingPage,
        handle: {
          title: (t: TFunction) => t('landing.title'),
          description: (t: TFunction) => t('meta.landing'),
        },
      },
      {
        path: '/reset-password',
        HydrateFallback: RouteHydrateFallback,
        lazy: Pages.ResetPasswordPage,
        handle: {
          title: (t: TFunction) =>
            `Fishoria | ${t('landing.resetPassword.title')}`,
          description: (t: TFunction) => t('meta.resetPassword'),
          noindex: true,
        },
      },
      {
        path: '/privacy',
        HydrateFallback: RouteHydrateFallback,
        lazy: Pages.PrivacyPage,
        handle: {
          title: (t: TFunction) => `Fishoria | ${t('privacy.title')}`,
          description: (t: TFunction) => t('meta.privacy'),
          noindex: true,
        },
      },
      {
        path: '/terms',
        HydrateFallback: RouteHydrateFallback,
        lazy: Pages.TermsPage,
        handle: {
          title: (t: TFunction) => `Fishoria | ${t('terms.title')}`,
          description: (t: TFunction) => t('meta.terms'),
          noindex: true,
        },
      },
      {
        path: '*',
        HydrateFallback: RouteHydrateFallback,
        lazy: Pages.NotFoundPage,
        handle: {
          title: (t: TFunction) => `Fishoria | ${t('notFound.title')}`,
          description: (t: TFunction) => t('notFound.description'),
          noindex: true,
        },
      },
      {
        path: '/',
        HydrateFallback: RouteHydrateFallback,
        element: <App />,
        children: [
          {
            index: true,
            HydrateFallback: RouteHydrateFallback,
            lazy: Pages.GamePage,
            handle: {
              title: 'Fishoria',
              description: (t: TFunction) => t('meta.home'),
            },
          },
          {
            element: <PageLayout />,
            HydrateFallback: RouteHydrateFallback,
            children: [
              {
                path: 'marketplace',
                HydrateFallback: RouteHydrateFallback,
                lazy: Pages.ShopPage,
                handle: {
                  title: (t: TFunction) => `Fishoria | ${t('shop.title')}`,
                  description: (t: TFunction) => t('meta.shop'),
                },
              },
              {
                path: 'keepnet',
                HydrateFallback: RouteHydrateFallback,
                lazy: Pages.InventoryPage,
                handle: {
                  title: (t: TFunction) => `Fishoria | ${t('inventory.title')}`,
                  description: (t: TFunction) => t('meta.inventory'),
                },
              },
              {
                path: 'equipment',
                HydrateFallback: RouteHydrateFallback,
                lazy: Pages.GearPage,
                handle: {
                  title: (t: TFunction) => `Fishoria | ${t('gear.title')}`,
                  description: (t: TFunction) => t('meta.gear'),
                },
              },
              {
                path: 'statistics',
                HydrateFallback: RouteHydrateFallback,
                lazy: Pages.StatsPage,
                handle: {
                  title: (t: TFunction) =>
                    `Fishoria | ${t('statistics.title')}`,
                  description: (t: TFunction) => t('meta.statistics'),
                },
              },
              {
                path: 'settings',
                HydrateFallback: RouteHydrateFallback,
                lazy: Pages.SettingsPage,
                handle: {
                  title: (t: TFunction) => `Fishoria | ${t('settings.title')}`,
                  description: (t: TFunction) => t('meta.settings'),
                },
              },
              {
                path: 'guide',
                HydrateFallback: RouteHydrateFallback,
                lazy: Pages.GuidePage,
                handle: {
                  title: (t: TFunction) => `Fishoria | ${t('guide.title')}`,
                  description: (t: TFunction) => t('meta.guide'),
                },
              },
              {
                path: 'quests',
                HydrateFallback: RouteHydrateFallback,
                lazy: Pages.QuestsPage,
                handle: {
                  title: (t: TFunction) => `Fishoria | ${t('quests.title')}`,
                  description: (t: TFunction) => t('meta.quests'),
                },
              },
              {
                path: 'help',
                HydrateFallback: RouteHydrateFallback,
                lazy: Pages.HelpPage,
                handle: {
                  title: (t: TFunction) => `Fishoria | ${t('help.title')}`,
                  description: (t: TFunction) => t('meta.help'),
                },
              },
              {
                path: 'news',
                HydrateFallback: RouteHydrateFallback,
                lazy: Pages.NewsPage,
                handle: {
                  title: (t: TFunction) => `Fishoria | ${t('news.title')}`,
                  description: (t: TFunction) => t('meta.news'),
                },
              },
              {
                path: 'achievements',
                HydrateFallback: RouteHydrateFallback,
                lazy: Pages.AchievementsPage,
                handle: {
                  title: (t: TFunction) =>
                    `Fishoria | ${t('achievements.title')}`,
                  description: (t: TFunction) => t('meta.achievements'),
                },
              },
            ],
          },
        ],
      },
    ],
  },
]);
