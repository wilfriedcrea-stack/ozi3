import React, { useState, useEffect, useRef } from 'react';
import { 
  X, 
  User, 
  Calendar, 
  ShieldCheck, 
  LogOut, 
  Edit3, 
  Check, 
  Loader2,
  BookOpen,
  Palette,
  Camera,
  Images
} from 'lucide-react';
import { useData } from '../../context/DataContext';
import { fetchUserArtbookPurchases } from '../../services/paystackClientService';
import { AVATAR_PRESETS, processAndUploadAvatar } from '../../services/avatarService';
import { resolveCommunitySpecialRole } from '../../services/discussionService';
import { PersonalGalleryTab } from './PersonalGalleryTab';
import { ArtbookPurchaseRecord } from '../../types';

export const UserProfileModal: React.FC = () => {
  const { 
    isProfileModalOpen, 
    profileModalInitialTab,
    closeProfileModal, 
    currentUser, 
    readerProfile, 
    users,
    adminAuth,
    logoutReader, 
    updateReaderProfileData,
    artbookPurchases: localArtbookPurchases
  } = useData();

  const userAccount = users?.find(u => u.id === currentUser?.uid || (currentUser?.email && u.email?.toLowerCase() === currentUser.email.toLowerCase()));

  const [activeTab, setActiveTab] = useState<'profile' | 'gallery' | 'artbooks'>('profile');
  const [isGalleryLightboxOpen, setIsGalleryLightboxOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editedName, setEditedName] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [showPresetPicker, setShowPresetPicker] = useState(false);
  const avatarFileInputRef = useRef<HTMLInputElement | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [artbooks, setArtbooks] = useState<ArtbookPurchaseRecord[]>([]);
  const [isLoadingArtbooks, setIsLoadingArtbooks] = useState(false);

  useEffect(() => {
    if (activeTab === 'artbooks' && currentUser?.uid) {
      setIsLoadingArtbooks(true);
      const completedLocal = (localArtbookPurchases || []).filter(
        (p) => p.status === 'completed' && p.downloadAuthorized
      );
      fetchUserArtbookPurchases(currentUser.uid)
        .then((res) => {
          const merged = [...completedLocal, ...(Array.isArray(res) ? res : [])];
          const seen = new Set<string>();
          const unique = merged.filter((item: any) => {
            const ref = item.paymentReference || item.paystackReference || item.id || item.purchaseId;
            if (!ref) return true;
            if (seen.has(ref)) return false;
            seen.add(ref);
            return true;
          });
          setArtbooks(unique);
        })
        .catch(() => setArtbooks(completedLocal))
        .finally(() => setIsLoadingArtbooks(false));
    }
  }, [activeTab, currentUser?.uid, localArtbookPurchases]);

  useEffect(() => {
    if (readerProfile?.displayName) {
      setEditedName(readerProfile.displayName);
    } else if (currentUser?.displayName) {
      setEditedName(currentUser.displayName);
    }
  }, [readerProfile, currentUser]);

  useEffect(() => {
    if (isProfileModalOpen) {
      setActiveTab(profileModalInitialTab || 'profile');
    }
  }, [isProfileModalOpen, profileModalInitialTab]);

  // Keyboard shortcut to close on Escape (yields if gallery lightbox is open)
  useEffect(() => {
    if (!isProfileModalOpen || isGalleryLightboxOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeProfileModal();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isProfileModalOpen, isGalleryLightboxOpen, closeProfileModal]);

  if (!isProfileModalOpen || !currentUser) return null;

  const displayName = readerProfile?.displayName || currentUser.displayName || currentUser.email?.split('@')[0] || 'Lecteur OZI';
  const email = currentUser.email || readerProfile?.email || 'Non renseigné';
  const photoURL = readerProfile?.photoURL || currentUser.photoURL;
  const profileSpecialRole = resolveCommunitySpecialRole({
    email,
    userRole: userAccount?.role,
    isStudioAdminAuthenticated: adminAuth?.isAuthenticated,
  });
  const isSpecialProfile = Boolean(profileSpecialRole);
  const createdAt = readerProfile?.createdAt 
    ? new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(readerProfile.createdAt))
    : 'Récemment';

  const handleSaveName = async () => {
    const clean = editedName.trim();
    if (!clean) return;

    setIsSaving(true);
    setFeedback(null);
    try {
      const res = await updateReaderProfileData({ displayName: clean });
      if (res.success) {
        setIsEditing(false);
        setFeedback('Pseudonyme mis à jour avec succès.');
        setTimeout(() => setFeedback(null), 3000);
      } else {
        setFeedback(res.error || 'Erreur lors de la mise à jour.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !currentUser) return;
    setIsUploadingPhoto(true);
    setFeedback(null);
    try {
      const { photoURL: nextPhotoUrl } = await processAndUploadAvatar(file, currentUser.uid);
      const res = await updateReaderProfileData({ photoURL: nextPhotoUrl });
      if (res.success) {
        setFeedback('Photo de profil mise à jour !');
        setShowPresetPicker(false);
        setTimeout(() => setFeedback(null), 3500);
      } else {
        setFeedback(res.error || 'Erreur lors de la mise à jour de la photo.');
      }
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Impossible de mettre à jour la photo.');
    } finally {
      setIsUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const handleSelectPresetAvatar = async (presetDataUrl: string) => {
    setIsUploadingPhoto(true);
    setFeedback(null);
    try {
      const res = await updateReaderProfileData({ photoURL: presetDataUrl });
      if (res.success) {
        setFeedback('Avatar mis à jour !');
        setShowPresetPicker(false);
        setTimeout(() => setFeedback(null), 3000);
      } else {
        setFeedback(res.error || 'Erreur lors de la mise à jour.');
      }
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  const handleLogout = async () => {
    await logoutReader();
    closeProfileModal();
  };

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeProfileModal();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
    >
      <div 
        className={`relative w-full max-h-[90vh] overflow-y-auto bg-[#141418] border border-[#242436] rounded-3xl p-5 sm:p-8 shadow-2xl text-white transition-[max-width] duration-200 ${
          activeTab === 'gallery' ? 'max-w-3xl' : 'max-w-md'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Subtle decorative glow */}
        <div className="absolute -top-20 -right-20 w-44 h-44 bg-[#ff8679]/15 rounded-full blur-3xl pointer-events-none" />

        {/* Close Button */}
        <button
          onClick={closeProfileModal}
          className="absolute top-5 right-5 p-2 rounded-xl text-zinc-400 hover:text-white bg-zinc-900/60 hover:bg-zinc-800 transition-colors cursor-pointer"
          aria-label="Fermer"
        >
          <X className="w-5 h-5" />
        </button>

        {/* User Card Top */}
        <div className="flex flex-col items-center text-center mb-6">
          <div className="relative mb-3">
            <div
              className={`relative w-20 h-20 rounded-full overflow-hidden shadow-xl ${
                isSpecialProfile
                  ? 'bg-gradient-to-tr from-yellow-300 via-amber-400 to-yellow-500 p-[2.5px] ring-2 ring-yellow-400/80 shadow-[0_0_16px_rgba(250,204,21,0.35)]'
                  : 'bg-gradient-to-tr from-[#ff8679] to-[#fb923c] p-0.5'
              }`}
            >
              {photoURL ? (
                <img 
                  src={photoURL} 
                  alt={displayName} 
                  className="w-full h-full object-cover rounded-full bg-zinc-900"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div
                  className={`w-full h-full rounded-full bg-zinc-900 flex items-center justify-center text-2xl font-black ${
                    isSpecialProfile ? 'text-yellow-300' : 'text-[#ff8679]'
                  }`}
                >
                  {displayName.charAt(0).toUpperCase()}
                </div>
              )}
            </div>
            <input
              ref={avatarFileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              onChange={handleAvatarFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => avatarFileInputRef.current?.click()}
              disabled={isUploadingPhoto}
              title="Changer ma photo de profil"
              aria-label="Changer ma photo de profil"
              className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-[#ff8679] hover:bg-[#eb6e60] text-white border-2 border-[#141418] flex items-center justify-center shadow-lg transition-transform hover:scale-105 cursor-pointer disabled:opacity-60"
            >
              {isUploadingPhoto ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Camera className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowPresetPicker((prev) => !prev)}
            className="text-[11px] font-semibold text-zinc-400 hover:text-[#ff8679] transition-colors mb-2 cursor-pointer"
          >
            {showPresetPicker ? 'Fermer les avatars' : 'Choisir un avatar ou importer une photo'}
          </button>

          {showPresetPicker && (
            <div className="w-full mb-3 p-3 rounded-2xl bg-zinc-950/90 border border-zinc-800 flex flex-col items-center gap-2.5 animate-in fade-in">
              <div className="flex items-center justify-center gap-2">
                {AVATAR_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectPresetAvatar(preset.dataUrl)}
                    disabled={isUploadingPhoto}
                    className={`w-9 h-9 rounded-full overflow-hidden border-2 transition-transform cursor-pointer ${
                      photoURL === preset.dataUrl
                        ? 'border-[#ff8679] scale-110'
                        : 'border-zinc-800 hover:border-zinc-500'
                    }`}
                    title={preset.label}
                  >
                    <img src={preset.dataUrl} alt={preset.label} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => avatarFileInputRef.current?.click()}
                disabled={isUploadingPhoto}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-[11px] font-bold text-white cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5 text-[#ff8679]" />
                <span>Importer depuis mon appareil</span>
              </button>
            </div>
          )}

          {/* Name & Edit Form */}
          {isEditing ? (
            <div className="flex items-center gap-2 mt-1 mb-1">
              <input
                type="text"
                value={editedName}
                onChange={(e) => setEditedName(e.target.value)}
                className="px-3 py-1.5 rounded-xl bg-zinc-950 border border-[#ff8679] text-white text-sm font-bold text-center focus:outline-none"
                autoFocus
              />
              <button
                onClick={handleSaveName}
                disabled={isSaving}
                className="p-2 rounded-xl bg-[#ff8679] hover:bg-[#eb6e60] text-white cursor-pointer disabled:opacity-50"
                title="Enregistrer"
              >
                {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-center gap-2">
              <h2
                id="profile-modal-title"
                className={`text-xl font-black tracking-tight ${
                  isSpecialProfile ? 'text-yellow-300' : 'text-white'
                }`}
              >
                {displayName}
              </h2>
              <button
                onClick={() => setIsEditing(true)}
                className="p-1 text-zinc-400 hover:text-[#ff8679] transition-colors cursor-pointer"
                title="Modifier le pseudonyme"
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <p className="text-xs text-zinc-400 mt-0.5">{email}</p>

          {profileSpecialRole ? (
            <div className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-yellow-400/10 border border-yellow-400/30 text-yellow-300 text-[11px] font-bold">
              <ShieldCheck className="w-3.5 h-3.5 text-yellow-400" />
              <span>
                {profileSpecialRole === 'w.s.k' ? 'Rôle unique : w.s.k' : 'Rôle : Admin'}
              </span>
            </div>
          ) : (
            <div className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[11px] font-bold">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Compte Lecteur Vérifié</span>
            </div>
          )}
        </div>

        {/* Tab Switcher */}
        <div className="flex items-center p-1 rounded-2xl bg-zinc-950/80 border border-zinc-800/80 mb-5 overflow-x-auto scrollbar-none gap-1">
          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            className={`flex-1 py-2 px-2 text-xs font-bold rounded-xl transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'profile' 
                ? 'bg-zinc-800 text-white shadow-sm' 
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Infos
          </button>
          <button
            id="profile-tab-gallery"
            type="button"
            onClick={() => setActiveTab('gallery')}
            className={`flex-1 py-2 px-2 text-xs font-bold rounded-xl transition-all cursor-pointer whitespace-nowrap inline-flex items-center justify-center gap-1.5 ${
              activeTab === 'gallery' 
                ? 'bg-[#ff8679] text-white shadow-sm font-black' 
                : 'text-zinc-300 hover:text-white'
            }`}
          >
            <Images className="w-3.5 h-3.5 shrink-0" />
            <span>Ma Galerie</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('artbooks')}
            className={`flex-1 py-2 px-2 text-xs font-bold rounded-xl transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'artbooks' 
                ? 'bg-zinc-800 text-white shadow-sm' 
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Artbooks
          </button>
        </div>

        {feedback && (
          <div className="mb-4 p-2.5 rounded-xl bg-zinc-900 border border-zinc-700 text-xs text-zinc-300 text-center animate-in fade-in">
            {feedback}
          </div>
        )}

        {/* TAB 1: Profile Information */}
        {activeTab === 'profile' && (
          <div className="space-y-3 mb-6">
            <div className="p-3.5 rounded-2xl bg-zinc-950/60 border border-zinc-800/80 flex items-center justify-between text-xs">
              <span className="text-zinc-400 flex items-center gap-2">
                <Calendar className="w-4 h-4 text-zinc-500" />
                <span>Membre depuis</span>
              </span>
              <strong className="text-zinc-200">{createdAt}</strong>
            </div>

            <div className="p-3.5 rounded-2xl bg-zinc-950/60 border border-zinc-800/80 flex items-center justify-between text-xs">
              <span className="text-zinc-400 flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-zinc-500" />
                <span>Statut plateforme</span>
              </span>
              <span
                className={`font-bold ${
                  isSpecialProfile ? 'text-yellow-400' : 'text-zinc-300 font-medium'
                }`}
              >
                {profileSpecialRole === 'w.s.k'
                  ? 'w.s.k'
                  : profileSpecialRole === 'admin'
                  ? 'Admin'
                  : 'Lecteur OZI'}
              </span>
            </div>

            <div className="p-3.5 rounded-2xl bg-zinc-950/60 border border-zinc-800/80 flex items-center justify-between text-xs">
              <span className="text-zinc-400 flex items-center gap-2">
                <User className="w-4 h-4 text-zinc-500" />
                <span>Identifiant unique (UID)</span>
              </span>
              <span className="text-zinc-400 font-mono text-[10px] truncate max-w-[140px]" title={currentUser.uid}>
                {currentUser.uid}
              </span>
            </div>
          </div>
        )}

        {/* TAB: Ma Galerie Personnelle */}
        {activeTab === 'gallery' && (
          <PersonalGalleryTab onLightboxChange={setIsGalleryLightboxOpen} />
        )}

        {/* TAB 3: Artbooks Achetés via Paystack */}
        {activeTab === 'artbooks' && (
          <div className="mb-6 space-y-3">
            {isLoadingArtbooks ? (
              <div className="p-8 rounded-2xl bg-zinc-950/80 border border-zinc-800/80 text-center text-zinc-400 text-xs flex flex-col items-center justify-center gap-2">
                <Loader2 className="w-5 h-5 animate-spin text-[#ff8679]" />
                <span>Chargement de vos artbooks débloqués...</span>
              </div>
            ) : artbooks.length > 0 ? (
              <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                {artbooks.map((art) => (
                  <div 
                    key={art.id} 
                    className="p-3.5 rounded-2xl border bg-zinc-950 border-purple-500/30 text-left flex items-center justify-between gap-3 shadow-sm"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <Palette className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                        <span className="text-xs font-bold text-white truncate">
                          {art.artbookTitle}
                        </span>
                      </div>
                      <div className="text-[10px] text-zinc-400 mt-0.5 truncate">
                        {art.artistName} • Réf : {(art.paymentReference || (art as any).paystackReference || '').slice(0, 16)}...
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-[10px] font-bold">
                        Payé & Actif
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-6 rounded-2xl bg-zinc-950/80 border border-zinc-800/80 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400 mx-auto">
                  <Palette className="w-6 h-6" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-white">Recueils & Artbooks OZI</h4>
                  <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                    Achetez les artbooks officiels de vos artistes favoris par Mobile Money ou Carte pour débloquer les galeries HD et le téléchargement PDF.
                  </p>
                </div>
                <div className="text-[11px] text-zinc-500 bg-zinc-900/60 p-2.5 rounded-xl border border-zinc-800/60">
                  Aucun artbook acheté pour le moment.
                </div>
              </div>
            )}
          </div>
        )}

        {/* Logout Action */}
        <button
          onClick={handleLogout}
          className="w-full py-3 px-4 rounded-2xl bg-zinc-900 hover:bg-rose-950/40 text-zinc-300 hover:text-rose-400 border border-zinc-800 hover:border-rose-500/30 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>Se déconnecter</span>
        </button>
      </div>
    </div>
  );
};
