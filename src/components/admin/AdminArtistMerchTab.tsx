import React, { useState } from 'react';
import {
  ShoppingBag,
  Plus,
  Edit3,
  Trash2,
  Upload,
  Loader2,
  X,
  Check,
  ExternalLink,
  Package,
  ArrowUp,
  ArrowDown,
} from 'lucide-react';
import { Artist, ArtistMerchItem } from '../../types';
import { compressImageToWebP, uploadToLWS } from '../../services/lwsUploadService';
import { convertXofToEur } from '../../utils/currency';
import { normalizeImageUrl } from '../../utils/imageUtils';
import { showAppToast } from '../common/AppToast';

interface AdminArtistMerchTabProps {
  artist: Artist;
  onSaveArtist: (artistId: string, updates: Partial<Artist>) => Promise<boolean>;
  onAddLwsFile?: (file: any) => void;
}

const DEFAULT_MERCH_IMAGE = '/assets/aistudio/Fichier_5_43ec6081.png';
const SIZE_PRESETS = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'Unique'];
const CATEGORY_PRESETS = ['T-shirt', 'Hoodie', 'Casquette', 'Poster', 'Sticker', 'Tote bag', 'Accessoire', 'Collector'];

export const AdminArtistMerchTab: React.FC<AdminArtistMerchTabProps> = ({
  artist,
  onSaveArtist,
  onAddLwsFile,
}) => {
  const merchList: ArtistMerchItem[] = [...(artist.merchItems || [])].sort(
    (a, b) => (a.order ?? 999) - (b.order ?? 999)
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ArtistMerchItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);

  const [form, setForm] = useState<{
    title: string;
    description: string;
    image: string;
    priceCfa: number;
    priceEur: string;
    category: string;
    sizes: string[];
    stock: string;
    badge: string;
    isAvailable: boolean;
    linkUrl: string;
  }>({
    title: '',
    description: '',
    image: DEFAULT_MERCH_IMAGE,
    priceCfa: 15000,
    priceEur: '',
    category: 'T-shirt',
    sizes: ['S', 'M', 'L', 'XL'],
    stock: '',
    badge: '',
    isAvailable: true,
    linkUrl: '',
  });

  const openAdd = () => {
    setEditingItem(null);
    setForm({
      title: '',
      description: '',
      image: DEFAULT_MERCH_IMAGE,
      priceCfa: 15000,
      priceEur: '',
      category: 'T-shirt',
      sizes: ['S', 'M', 'L', 'XL'],
      stock: '',
      badge: '',
      isAvailable: true,
      linkUrl: '',
    });
    setModalOpen(true);
  };

  const openEdit = (item: ArtistMerchItem) => {
    setEditingItem(item);
    setForm({
      title: item.title || '',
      description: item.description || '',
      image: item.image || DEFAULT_MERCH_IMAGE,
      priceCfa: item.priceCfa || 0,
      priceEur: typeof item.priceEur === 'number' && item.priceEur > 0 ? String(item.priceEur) : '',
      category: item.category || 'T-shirt',
      sizes: Array.isArray(item.sizes) ? item.sizes : [],
      stock: item.stock === null || item.stock === undefined ? '' : String(item.stock),
      badge: item.badge || '',
      isAvailable: item.isAvailable !== false,
      linkUrl: item.linkUrl || '',
    });
    setModalOpen(true);
  };

  const toggleSize = (size: string) => {
    setForm((prev) => ({
      ...prev,
      sizes: prev.sizes.includes(size)
        ? prev.sizes.filter((s) => s !== size)
        : [...prev.sizes, size],
    }));
  };

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    try {
      const compressed = await compressImageToWebP(file, 1200, 0.88);
      const uploaded = await uploadToLWS(
        compressed.file,
        `merch_${artist.slug || 'artist'}_${Date.now()}.webp`,
        'covers'
      );
      const finalUrl = uploaded.url || compressed.dataUrl;
      setForm((prev) => ({ ...prev, image: finalUrl }));
      if (uploaded.fileInfo && onAddLwsFile) {
        onAddLwsFile(uploaded.fileInfo);
      }
      showAppToast('Image Merch importée avec succès.', 'success');
    } catch {
      showAppToast("Impossible d'importer l'image Merch.", 'error');
    } finally {
      setUploadingImage(false);
      e.target.value = '';
    }
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      showAppToast("Veuillez saisir le nom de l'article Merch.", 'error');
      return;
    }
    if (!Number.isFinite(form.priceCfa) || form.priceCfa <= 0) {
      showAppToast('Veuillez indiquer un prix valide en FCFA.', 'error');
      return;
    }

    setSaving(true);
    try {
      const parsedEur = parseFloat(form.priceEur.replace(',', '.'));
      const priceEur = Number.isFinite(parsedEur) && parsedEur > 0 ? Number(parsedEur.toFixed(2)) : Number(convertXofToEur(form.priceCfa).toFixed(2));
      const parsedStock = form.stock.trim() === '' ? null : Math.max(0, Math.floor(Number(form.stock)));
      const now = new Date().toISOString();

      const itemPayload: ArtistMerchItem = {
        id: editingItem?.id || `merch_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: form.title.trim(),
        description: form.description.trim(),
        image: form.image.trim() || DEFAULT_MERCH_IMAGE,
        priceCfa: Math.round(form.priceCfa),
        priceEur,
        category: form.category.trim() || 'T-shirt',
        sizes: form.sizes,
        stock: Number.isFinite(parsedStock as number) ? parsedStock : null,
        badge: form.badge.trim() || undefined,
        isAvailable: form.isAvailable,
        linkUrl: form.linkUrl.trim() || undefined,
        order: editingItem?.order ?? merchList.length,
        createdAt: editingItem?.createdAt || now,
        updatedAt: now,
      };

      const nextList = editingItem
        ? merchList.map((m) => (m.id === editingItem.id ? itemPayload : m))
        : [...merchList, itemPayload];

      const ok = await onSaveArtist(artist.id, { merchItems: nextList });
      if (ok) {
        showAppToast(
          editingItem ? 'Article Merch mis à jour !' : 'Article Merch ajouté sur votre page artiste !',
          'success'
        );
        setModalOpen(false);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    const nextList = merchList.filter((m) => m.id !== id).map((m, idx) => ({ ...m, order: idx }));
    const ok = await onSaveArtist(artist.id, { merchItems: nextList });
    if (ok) {
      showAppToast('Article Merch supprimé.', 'success');
    }
  };

  const handleToggleAvailable = async (item: ArtistMerchItem) => {
    const nextList = merchList.map((m) =>
      m.id === item.id ? { ...m, isAvailable: !m.isAvailable, updatedAt: new Date().toISOString() } : m
    );
    await onSaveArtist(artist.id, { merchItems: nextList });
  };

  const handleMove = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= merchList.length) return;
    const copy = [...merchList];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    const reordered = copy.map((m, idx) => ({ ...m, order: idx }));
    await onSaveArtist(artist.id, { merchItems: reordered });
  };

  const previewEur =
    form.priceEur.trim() !== '' && Number.isFinite(parseFloat(form.priceEur.replace(',', '.')))
      ? parseFloat(form.priceEur.replace(',', '.'))
      : convertXofToEur(form.priceCfa || 0);

  return (
    <div className="space-y-6">
      {/* Header Card */}
      <div className="p-5 sm:p-6 rounded-2xl bg-[#11121c] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-lg font-black text-white font-almodobar flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-emerald-400" />
            <span>Boutique Merch · {artist.name}</span>
          </h3>
          <p className="text-xs text-slate-400 mt-1">
            Ajoutez vos t-shirts, hoodies, posters et accessoires. Ils apparaissent directement dans
            la section <strong>MERCH</strong> de votre page artiste avec paiement Paystack.
          </p>
        </div>

        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Ajouter un article Merch</span>
        </button>
      </div>

      {/* Items Grid */}
      {merchList.length === 0 ? (
        <div className="p-12 rounded-2xl bg-[#11121c] text-center space-y-3">
          <Package className="w-10 h-10 text-slate-600 mx-auto" />
          <div className="text-sm font-bold text-slate-200">
            Aucun article Merch configuré pour le moment
          </div>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            Cliquez sur <strong>Ajouter un article Merch</strong> pour créer votre premier produit
            (avec photo, prix EUR/FCFA, tailles et stock).
          </p>
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Créer mon premier Merch</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {merchList.map((item, idx) => {
            const eur =
              typeof item.priceEur === 'number' && item.priceEur > 0
                ? item.priceEur
                : convertXofToEur(item.priceCfa || 0);

            return (
              <div
                key={item.id}
                className="rounded-2xl bg-[#11121c] overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <div className="relative w-full aspect-square max-h-56 bg-white flex items-center justify-center p-4">
                    <img
                      src={normalizeImageUrl(item.image, DEFAULT_MERCH_IMAGE)}
                      alt={item.title}
                      className="w-full h-full object-contain"
                    />
                    {item.badge && (
                      <span className="absolute top-3 left-3 px-2 py-0.5 bg-black text-white text-[10px] font-bold uppercase tracking-wider">
                        {item.badge}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => handleToggleAvailable(item)}
                      className={`absolute top-3 right-3 px-2.5 py-0.5 rounded-full text-[10px] font-bold cursor-pointer ${
                        item.isAvailable
                          ? 'bg-emerald-500/90 text-white'
                          : 'bg-zinc-800 text-zinc-300'
                      }`}
                    >
                      {item.isAvailable ? 'Disponible' : 'Masqué / Rupture'}
                    </button>
                  </div>

                  <div className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          {item.category || 'Merch'}
                        </span>
                        <h4 className="text-sm font-bold text-white leading-snug">{item.title}</h4>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-sm font-black text-emerald-400 tabular-nums">
                          {eur.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €
                        </div>
                        <div className="text-[10px] text-slate-400 tabular-nums">
                          ({(item.priceCfa || 0).toLocaleString('fr-FR')} FCFA)
                        </div>
                      </div>
                    </div>

                    {item.description && (
                      <p className="text-xs text-slate-400 line-clamp-2">{item.description}</p>
                    )}

                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      {(item.sizes || []).map((s) => (
                        <span
                          key={s}
                          className="px-2 py-0.5 rounded bg-slate-900 text-[10px] font-bold text-slate-300"
                        >
                          {s}
                        </span>
                      ))}
                      {typeof item.stock === 'number' && (
                        <span className="ml-auto text-[10px] font-semibold text-amber-300">
                          Stock : {item.stock}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="px-4 py-3 bg-slate-900/60 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleMove(idx, -1)}
                      disabled={idx === 0}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 disabled:opacity-30 cursor-pointer"
                      title="Monter"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMove(idx, 1)}
                      disabled={idx === merchList.length - 1}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 disabled:opacity-30 cursor-pointer"
                      title="Descendre"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    {item.linkUrl && (
                      <a
                        href={item.linkUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
                        title="Lien externe"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEdit(item)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Modifier</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id)}
                      className="p-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900 text-rose-300 cursor-pointer"
                      title="Supprimer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Merch Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setModalOpen(false)}
        >
          <form
            onSubmit={handleSaveItem}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-[#0f111a] rounded-2xl p-6 space-y-5 text-white shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black font-almodobar">
                {editingItem ? "Modifier l'article Merch" : 'Nouvel article Merch'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Image Preview + Upload */}
            <div className="grid grid-cols-1 sm:grid-cols-[120px_1fr] gap-4 items-center">
              <div className="w-28 h-28 bg-white rounded-xl flex items-center justify-center p-2 mx-auto sm:mx-0">
                <img
                  src={normalizeImageUrl(form.image, DEFAULT_MERCH_IMAGE)}
                  alt="Aperçu Merch"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-300 block">
                  Image du produit (URL ou upload)
                </label>
                <input
                  type="text"
                  value={form.image}
                  onChange={(e) => setForm((prev) => ({ ...prev, image: e.target.value }))}
                  placeholder="https://... ou /assets/..."
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 text-xs text-white focus:outline-none"
                />
                <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 text-xs font-bold cursor-pointer transition-colors">
                  {uploadingImage ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  <span>{uploadingImage ? 'Import...' : 'Importer une image (WebP)'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleUploadImage}
                    className="hidden"
                    disabled={uploadingImage}
                  />
                </label>
              </div>
            </div>

            {/* Title & Category */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-300">Nom du produit *</label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
                  placeholder="Ex: T-shirt 50 REVENGE"
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 text-xs text-white focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-300">Catégorie</label>
                <select
                  value={form.category}
                  onChange={(e) => setForm((prev) => ({ ...prev, category: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 text-xs text-white focus:outline-none cursor-pointer"
                >
                  {CATEGORY_PRESETS.map((c) => (
                    <option key={c} value={c} className="bg-slate-900">
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Prices */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-300">Prix (FCFA) *</label>
                <input
                  type="number"
                  min={100}
                  required
                  value={form.priceCfa}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, priceCfa: Number(e.target.value) || 0 }))
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 text-xs text-white focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-300">
                  Prix Euro (auto : {previewEur.toFixed(2)} €)
                </label>
                <input
                  type="text"
                  value={form.priceEur}
                  onChange={(e) => setForm((prev) => ({ ...prev, priceEur: e.target.value }))}
                  placeholder={`Laisser vide pour ${previewEur.toFixed(2)} €`}
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 text-xs text-white focus:outline-none"
                />
              </div>
            </div>

            {/* Sizes */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-300 block">Tailles disponibles</label>
              <div className="flex flex-wrap gap-2">
                {SIZE_PRESETS.map((size) => {
                  const active = form.sizes.includes(size);
                  return (
                    <button
                      key={size}
                      type="button"
                      onClick={() => toggleSize(size)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                        active ? 'bg-emerald-600 text-white' : 'bg-slate-900 text-slate-400 hover:text-white'
                      }`}
                    >
                      {size}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Stock, Badge, Availability */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-300">Stock (vide = illimité)</label>
                <input
                  type="number"
                  min={0}
                  value={form.stock}
                  onChange={(e) => setForm((prev) => ({ ...prev, stock: e.target.value }))}
                  placeholder="Illimité"
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 text-xs text-white focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-300">Badge (optionnel)</label>
                <input
                  type="text"
                  value={form.badge}
                  onChange={(e) => setForm((prev) => ({ ...prev, badge: e.target.value }))}
                  placeholder="Ex: Limité, Nouveau"
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 text-xs text-white focus:outline-none"
                />
              </div>

              <label className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-900 text-xs font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isAvailable}
                  onChange={(e) => setForm((prev) => ({ ...prev, isAvailable: e.target.checked }))}
                  className="accent-emerald-500"
                />
                <span>En vente sur le site</span>
              </label>
            </div>

            {/* Description */}
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-300">Description</label>
              <textarea
                rows={3}
                value={form.description}
                onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
                placeholder="Matière, coupe, impression, délai d'expédition..."
                className="w-full px-3 py-2 rounded-xl bg-slate-900 text-xs text-white focus:outline-none resize-none"
              />
            </div>

            {/* Optional external link */}
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-300">
                Lien boutique externe (optionnel)
              </label>
              <input
                type="url"
                value={form.linkUrl}
                onChange={(e) => setForm((prev) => ({ ...prev, linkUrl: e.target.value }))}
                placeholder="https://... (si vide, paiement direct Paystack)"
                className="w-full px-3 py-2 rounded-xl bg-slate-900 text-xs text-white focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                <span>{editingItem ? 'Enregistrer' : 'Ajouter le Merch'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
