import React, { useEffect, useState } from 'react';
import {
  Sparkles,
  Upload,
  Loader2,
  Save,
  Eye,
  EyeOff,
  Link as LinkIcon,
  RotateCcw,
} from 'lucide-react';
import { Artist, ArtistPremiumConfig, ArtistPremiumPerk } from '../../types';
import { compressImageToWebP, uploadToLWS } from '../../services/lwsUploadService';
import { convertXofToEur } from '../../utils/currency';
import { showAppToast } from '../common/AppToast';

export const DEFAULT_WIL_PREMIUM_PERKS: ArtistPremiumPerk[] = [
  {
    id: 'histoire-inedite',
    title: 'Histoire inédite',
    image: '/assets/aistudio/Fichier_3_5f527663.png',
    imageFit: 'contain',
    bgClass: 'bg-white',
    description:
      "Accédez à des récits courts, spin-offs et planches exclusives introuvables ailleurs, publiés en avant-première pour les abonnés Premium +.",
    enabled: true,
    order: 0,
  },
  {
    id: 'communaute-privee',
    title: 'Communauté Privée',
    image: '/assets/aistudio/Fichier_4_fad285f4.png',
    imageFit: 'contain',
    bgClass: 'bg-white',
    description:
      "Rejoignez le cercle privé de l'artiste pour échanger directement, voter sur les prochains projets et participer aux sessions questions-réponses.",
    enabled: true,
    order: 1,
  },
  {
    id: 'galerie-privee',
    title: 'Galerie Privée',
    image: '/assets/aistudio/Fichier_2_e364b1a0.png',
    imageFit: 'cover',
    bgClass: 'bg-[#e6e6e6]',
    description:
      "Explorez les croquis préparatoires, encrages haute résolution, recherches de personnages et illustrations inédites directement issus des carnets de l'artiste.",
    enabled: true,
    order: 2,
  },
  {
    id: 'videos-exclu',
    title: 'Vidéos exclu',
    image: '/assets/aistudio/Fichier_1_0120993c.png',
    imageFit: 'cover',
    bgClass: 'bg-white',
    description:
      "Découvrez les coulisses de création en vidéo : speed-drawing, démonstrations d'encrage, commentaires de planches et vlogs d'atelier.",
    enabled: true,
    order: 3,
  },
];

export const DEFAULT_PREMIUM_CHARACTER_IMAGE = '/assets/aistudio/wsk5_1569b75f.png';

interface AdminArtistPremiumTabProps {
  artist: Artist;
  onSaveArtist: (artistId: string, updates: Partial<Artist>) => Promise<boolean>;
  onAddLwsFile?: (file: any) => void;
}

export const AdminArtistPremiumTab: React.FC<AdminArtistPremiumTabProps> = ({
  artist,
  onSaveArtist,
  onAddLwsFile,
}) => {
  const buildInitialConfig = (a: Artist): ArtistPremiumConfig => ({
    enabled: a.premiumConfig?.enabled ?? true,
    priceCfa: a.premiumConfig?.priceCfa ?? 2000,
    priceEur: a.premiumConfig?.priceEur ?? 3.05,
    characterImageUrl: a.premiumConfig?.characterImageUrl || DEFAULT_PREMIUM_CHARACTER_IMAGE,
    perks:
      Array.isArray(a.premiumConfig?.perks) && a.premiumConfig.perks.length > 0
        ? a.premiumConfig.perks.map((p, idx) => ({ ...p, order: p.order ?? idx }))
        : DEFAULT_WIL_PREMIUM_PERKS,
  });

  const [config, setConfig] = useState<ArtistPremiumConfig>(() => buildInitialConfig(artist));
  const [saving, setSaving] = useState(false);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);

  useEffect(() => {
    setConfig(buildInitialConfig(artist));
  }, [artist.id]);

  const handlePriceCfaChange = (val: number) => {
    const safe = Number.isFinite(val) ? Math.max(0, Math.round(val)) : 0;
    setConfig((prev) => ({
      ...prev,
      priceCfa: safe,
      priceEur: Number(convertXofToEur(safe).toFixed(2)),
    }));
  };

  const updatePerk = (perkId: string, patch: Partial<ArtistPremiumPerk>) => {
    setConfig((prev) => ({
      ...prev,
      perks: prev.perks.map((p) => (p.id === perkId ? { ...p, ...patch } : p)),
    }));
  };

  const handleUploadAsset = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'character' | string
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingKey(target);
    try {
      const compressed = await compressImageToWebP(file, 1200, 0.9);
      const uploaded = await uploadToLWS(
        compressed.file,
        `premium_${target}_${Date.now()}.webp`,
        'covers'
      );
      const finalUrl = uploaded.url || compressed.dataUrl;
      if (target === 'character') {
        setConfig((prev) => ({ ...prev, characterImageUrl: finalUrl }));
      } else {
        updatePerk(target, { image: finalUrl });
      }
      if (uploaded.fileInfo && onAddLwsFile) {
        onAddLwsFile(uploaded.fileInfo);
      }
      showAppToast('Image importée avec succès.', 'success');
    } catch {
      showAppToast("Impossible d'importer l'image.", 'error');
    } finally {
      setUploadingKey(null);
      e.target.value = '';
    }
  };

  const handleResetDefaults = () => {
    setConfig({
      enabled: true,
      priceCfa: 2000,
      priceEur: 3.05,
      characterImageUrl: DEFAULT_PREMIUM_CHARACTER_IMAGE,
      perks: DEFAULT_WIL_PREMIUM_PERKS,
    });
    showAppToast('Modèle Wil Soleil K restauré. Cliquez sur Enregistrer pour publier.', 'info');
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const ok = await onSaveArtist(artist.id, { premiumConfig: config });
      if (ok) {
        showAppToast('Section Exclu Premium + mise à jour sur votre page artiste !', 'success');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="p-5 sm:p-6 rounded-2xl bg-[#11121c] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h3 className="text-lg font-black text-white font-almodobar flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[#8c89ff]" />
            <span>Exclu Premium + · {artist.name}</span>
          </h3>
          <p className="text-xs text-slate-400 mt-1">
            Configurez exactement les 4 cartes <strong>EXCLU PREMIUM +</strong>, le tarif mensuel
            (EUR / FCFA) et l&apos;illustration du personnage affichés sur votre page artiste.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Défaut Wil Soleil K</span>
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#4f4be6] hover:bg-[#403cd1] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>Enregistrer &amp; Publier</span>
          </button>
        </div>
      </div>

      {/* Pricing & Modal Character */}
      <div className="p-6 rounded-2xl bg-[#11121c] grid grid-cols-1 lg:grid-cols-[1.2fr_1fr] gap-6 items-center">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-black uppercase tracking-wider text-[#b7b5ff]">
              Tarif mensuel &amp; Fenêtre S&apos;abonner
            </h4>
            <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={config.enabled}
                onChange={(e) => setConfig((prev) => ({ ...prev, enabled: e.target.checked }))}
                className="accent-[#4f4be6]"
              />
              <span>Section active sur le site</span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-300">Prix mensuel (FCFA)</label>
              <input
                type="number"
                min={100}
                value={config.priceCfa}
                onChange={(e) => handlePriceCfaChange(Number(e.target.value))}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-900 text-sm font-bold text-white focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-300">Prix affiché (EUR €)</label>
              <input
                type="number"
                step="0.01"
                min={0.1}
                value={config.priceEur}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, priceEur: Number(e.target.value) || 0 }))
                }
                className="w-full px-3 py-2.5 rounded-xl bg-slate-900 text-sm font-bold text-white focus:outline-none"
              />
            </div>
          </div>

          <div className="p-3 rounded-xl bg-[#4f4be6]/15 text-xs text-slate-200">
            Affichage public :{' '}
            <strong className="text-white text-sm">
              {config.priceEur.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €
            </strong>{' '}
            / mois{' '}
            <span className="text-slate-400">
              ({config.priceCfa.toLocaleString('fr-FR')} FCFA)
            </span>
          </div>
        </div>

        {/* Character transparent image */}
        <div className="flex flex-col sm:flex-row items-center gap-4">
          <div className="w-28 h-28 bg-white rounded-xl flex items-center justify-center p-1 shrink-0">
            <img
              src={config.characterImageUrl || DEFAULT_PREMIUM_CHARACTER_IMAGE}
              alt="Personnage Premium +"
              className="w-full h-full object-contain"
            />
          </div>
          <div className="space-y-2 w-full">
            <label className="text-xs font-bold text-slate-300 block">
              Illustration personnage (fond transparent PNG/WebP)
            </label>
            <input
              type="text"
              value={config.characterImageUrl || ''}
              onChange={(e) => setConfig((prev) => ({ ...prev, characterImageUrl: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl bg-slate-900 text-xs text-white focus:outline-none"
            />
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#4f4be6]/25 hover:bg-[#4f4be6]/35 text-[#b7b5ff] text-xs font-bold cursor-pointer">
              {uploadingKey === 'character' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )}
              <span>Importer une illustration</span>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => handleUploadAsset(e, 'character')}
                className="hidden"
                disabled={uploadingKey === 'character'}
              />
            </label>
          </div>
        </div>
      </div>

      {/* The 4 Wil Soleil K Exclu Premium + Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {config.perks.map((perk) => (
          <div key={perk.id} className="p-5 rounded-2xl bg-[#11121c] space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className={`w-16 h-16 shrink-0 overflow-hidden ${perk.bgClass || 'bg-white'}`}>
                  <img
                    src={perk.image}
                    alt={perk.title}
                    className={`w-full h-full ${perk.imageFit === 'contain' ? 'object-contain p-1' : 'object-cover'}`}
                  />
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#8c89ff]">
                    Carte Exclu Premium +
                  </div>
                  <h4 className="text-sm font-black text-white">{perk.title}</h4>
                </div>
              </div>

              <button
                type="button"
                onClick={() => updatePerk(perk.id, { enabled: !perk.enabled })}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold cursor-pointer ${
                  perk.enabled ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-800 text-slate-400'
                }`}
              >
                {perk.enabled ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                <span>{perk.enabled ? 'Visible' : 'Masquée'}</span>
              </button>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-400">Titre</label>
                <input
                  type="text"
                  value={perk.title}
                  onChange={(e) => updatePerk(perk.id, { title: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 text-xs text-white focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-400">Description (fenêtre Aperçu)</label>
                <textarea
                  rows={2}
                  value={perk.description}
                  onChange={(e) => updatePerk(perk.id, { description: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 text-xs text-white focus:outline-none resize-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-400">Cadrage image</label>
                  <select
                    value={perk.imageFit}
                    onChange={(e) => updatePerk(perk.id, { imageFit: e.target.value as 'contain' | 'cover' })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 text-xs text-white focus:outline-none cursor-pointer"
                  >
                    <option value="contain" className="bg-slate-900">Entière (contain)</option>
                    <option value="cover" className="bg-slate-900">Remplir (cover)</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-400">Fond de carte</label>
                  <select
                    value={perk.bgClass}
                    onChange={(e) => updatePerk(perk.id, { bgClass: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 text-xs text-white focus:outline-none cursor-pointer"
                  >
                    <option value="bg-white" className="bg-slate-900">Blanc</option>
                    <option value="bg-[#e6e6e6]" className="bg-slate-900">Gris clair</option>
                    <option value="bg-black" className="bg-slate-900">Noir</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-400">Image (URL ou upload)</label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={perk.image}
                    onChange={(e) => updatePerk(perk.id, { image: e.target.value })}
                    className="flex-1 px-3 py-2 rounded-xl bg-slate-900 text-xs text-white focus:outline-none"
                  />
                  <label className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold cursor-pointer shrink-0 inline-flex items-center gap-1">
                    {uploadingKey === perk.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleUploadAsset(e, perk.id)}
                      className="hidden"
                      disabled={uploadingKey === perk.id}
                    />
                  </label>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-400 flex items-center gap-1">
                  <LinkIcon className="w-3 h-3" />
                  <span>Lien privé réservé aux abonnés (optionnel)</span>
                </label>
                <input
                  type="url"
                  value={perk.actionUrl || ''}
                  onChange={(e) => updatePerk(perk.id, { actionUrl: e.target.value })}
                  placeholder="https://discord.gg/... ou lien galerie/vidéo"
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 text-xs text-white focus:outline-none"
                />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
