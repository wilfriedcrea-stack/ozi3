import React, { useState } from 'react';
import { Series } from '../../types';
import { AdminHeader } from './AdminHeader';
import { AdminSidebar } from './AdminSidebar';
import { AdminDashboard } from './AdminDashboard';
import { AdminSeriesManager } from './AdminSeriesManager';
import { AdminTeasersManager } from './AdminTeasersManager';
import { AdminPressManager } from './AdminPressManager';
import { AdminVersionManager } from './AdminVersionManager';
import { AdminSubmissionsManager } from './AdminSubmissionsManager';
import { AdminFirebaseSync } from './AdminFirebaseSync';
import { AdminSeriesModal } from './AdminSeriesModal';
import { AdminModerationManager } from './AdminModerationManager';
import { AdminMonetizationManager } from './AdminMonetizationManager';
import { AdminUsersManager } from './AdminUsersManager';
import { AdminAdsManager } from './AdminAdsManager';
import { AdminStorageManager } from './AdminStorageManager';
import { AdminArticlesManager } from './AdminArticlesManager';
import { AdminArtistsManager } from './AdminArtistsManager';
import { AdminHeroSlidesManager } from './AdminHeroSlidesManager';
import { AdminPasswordModal } from './AdminPasswordModal';
import { AdminPaystackManager } from './AdminPaystackManager';
import { AdminAdminsManager } from './AdminAdminsManager';
import { AdminMyRevenueManager } from './AdminMyRevenueManager';
import { AdminFutureRevenueManager } from './AdminFutureRevenueManager';
import { useData } from '../../context/DataContext';

export const AdminStudio: React.FC = () => {
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [newSeriesModalOpen, setNewSeriesModalOpen] = useState<boolean>(false);
  const [editingSeries, setEditingSeries] = useState<Series | null>(null);
  const { addSeries, updateSeries, adminAuth } = useData();

  // Defense-in-depth: Never render studio content if not authenticated
  if (!adminAuth.isAuthenticated) {
    return null;
  }

  const handleSaveNewSeries = async (data: any) => {
    await addSeries(data);
    setNewSeriesModalOpen(false);
    setActiveTab('series');
  };

  const handleSaveEditSeries = async (data: any) => {
    if (editingSeries) {
      await updateSeries(editingSeries.id, data);
      setEditingSeries(null);
    }
  };

  return (
    <div className="flex h-screen bg-slate-950 text-slate-100 overflow-hidden font-sans">
      {/* Fixed Left Sidebar */}
      <AdminSidebar activeTab={activeTab} setActiveTab={setActiveTab} />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Sticky Header */}
        <AdminHeader 
          activeTab={activeTab} 
          onNewSeriesClick={() => setNewSeriesModalOpen(true)} 
        />

        {/* Scrollable View Content */}
        <main className="flex-1 overflow-y-auto overflow-x-hidden bg-slate-950/90 scrollbar-thin">
          {activeTab === 'dashboard' && (
            <AdminDashboard 
              onNavigate={setActiveTab} 
              onNewSeriesClick={() => setNewSeriesModalOpen(true)}
              onEditSeries={(s) => setEditingSeries(s)}
            />
          )}

          {activeTab === 'my-revenues' && (
            <AdminMyRevenueManager onNavigate={setActiveTab} />
          )}

          {activeTab === 'future-revenues' && <AdminFutureRevenueManager />}

          {activeTab === 'hero-slides' && <AdminHeroSlidesManager />}

          {activeTab === 'series' && <AdminSeriesManager />}

          {activeTab === 'artists' && <AdminArtistsManager />}

          {activeTab === 'articles' && <AdminArticlesManager />}

          {activeTab === 'paystack' && (
            <div className="p-6 sm:p-8 max-w-7xl mx-auto w-full font-sans">
              <AdminPaystackManager />
            </div>
          )}

          {activeTab === 'monetization' && <AdminMonetizationManager />}

          {activeTab === 'users' && <AdminUsersManager />}

          {activeTab === 'admins' && <AdminAdminsManager />}

          {activeTab === 'moderation' && <AdminModerationManager />}

          {activeTab === 'ads' && <AdminAdsManager />}

          {activeTab === 'storage' && <AdminStorageManager />}

          {activeTab === 'submissions' && <AdminSubmissionsManager />}

          {activeTab === 'teasers' && <AdminTeasersManager />}

          {activeTab === 'press' && <AdminPressManager />}

          {activeTab === 'version' && <AdminVersionManager />}

          {activeTab === 'firebase' && <AdminFirebaseSync />}
        </main>
      </div>

      {/* Global Modals */}
      {newSeriesModalOpen && (
        <AdminSeriesModal
          series={null}
          onClose={() => setNewSeriesModalOpen(false)}
          onSave={handleSaveNewSeries}
        />
      )}

      {editingSeries && (
        <AdminSeriesModal
          series={editingSeries}
          onClose={() => setEditingSeries(null)}
          onSave={handleSaveEditSeries}
        />
      )}

      <AdminPasswordModal />
    </div>
  );
};


