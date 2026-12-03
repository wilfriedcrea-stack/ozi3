import React, { useState } from 'react';
import { 
  Users, 
  Search, 
  ShieldCheck, 
  Coins, 
  Crown, 
  Ban, 
  CheckCircle2, 
  Filter, 
  UserPlus, 
  MoreVertical, 
  Edit, 
  PlusCircle, 
  MinusCircle,
  Globe,
  BookOpen,
  Calendar,
  AlertTriangle,
  KeyRound,
  Lock,
  X,
  ShieldBan,
  Unlock,
  Mail
} from 'lucide-react';
import { useData } from '../../context/DataContext';
import { isWilfriedEmail } from '../../services/discussionService';
import { UserAccount } from '../../types';

export const AdminUsersManager: React.FC = () => {
  const { 
    users, 
    blockedEmails,
    isEmailBlockedFn: isEmailBlocked,
    blockUserEmail,
    unblockUserEmail,
    updateUserRole, 
    adjustUserCoins, 
    toggleUserBan, 
    toggleUserVip,
    openPasswordModal
  } = useData();

  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | UserAccount['role']>('all');
  const [blockEmailInput, setBlockEmailInput] = useState('');
  const [blockReasonInput, setBlockReasonInput] = useState('');
  const [blockFeedback, setBlockFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isBlockingEmail, setIsBlockingEmail] = useState(false);
  
  // Coin Adjustment Modal
  const [adjustingUser, setAdjustingUser] = useState<UserAccount | null>(null);
  const [coinAmount, setCoinAmount] = useState<number>(100);
  const [coinReason, setCoinReason] = useState<string>('Bonus de bienvenue');

  const getEffectiveRole = (u: UserAccount): UserAccount['role'] =>
    isWilfriedEmail(u.email) ? 'w.s.k' : u.role;

  const filteredUsers = users.filter(u => {
    const matchesSearch = u.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
                          u.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          u.country.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesRole = roleFilter === 'all' || getEffectiveRole(u) === roleFilter;
    return matchesSearch && matchesRole;
  });

  const handleCoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustingUser) return;
    adjustUserCoins(adjustingUser.id, coinAmount, coinReason);
    setAdjustingUser(null);
    setCoinAmount(100);
    setCoinReason('Bonus d\'animation de communauté');
  };

  const handleManualBlockEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!blockEmailInput.trim()) return;
    setIsBlockingEmail(true);
    setBlockFeedback(null);
    const res = await blockUserEmail(blockEmailInput, blockReasonInput);
    setIsBlockingEmail(false);
    if (res.success) {
      setBlockFeedback({ type: 'success', text: `L'adresse ${blockEmailInput.trim().toLowerCase()} est désormais bloquée.` });
      setBlockEmailInput('');
      setBlockReasonInput('');
    } else {
      setBlockFeedback({ type: 'error', text: res.error || 'Impossible de bloquer cette adresse e-mail.' });
    }
  };

  const handleToggleUserEmailBlock = async (user: UserAccount) => {
    if (!user.email || isWilfriedEmail(user.email)) return;
    setBlockFeedback(null);
    if (isEmailBlocked(user.email)) {
      const res = await unblockUserEmail(user.email);
      setBlockFeedback({
        type: res.success ? 'success' : 'error',
        text: res.success
          ? `L'adresse ${user.email} a été débloquée.`
          : res.error || 'Impossible de débloquer cette adresse.',
      });
    } else {
      const res = await blockUserEmail(user.email, 'Bloqué depuis la gestion des utilisateurs');
      setBlockFeedback({
        type: res.success ? 'success' : 'error',
        text: res.success
          ? `L'adresse ${user.email} a été bloquée : cet utilisateur ne peut plus écrire sur le site.`
          : res.error || 'Impossible de bloquer cette adresse.',
      });
    }
  };

  return (
    <div className="p-6 sm:p-8 flex flex-col gap-8 max-w-7xl mx-auto w-full font-sans">
      
      {/* Top Banner */}
      <div className="rounded-3xl bg-gradient-to-r from-slate-900 via-slate-950 to-amber-950/40 border border-amber-500/30 p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 shadow-2xl relative overflow-hidden">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs font-bold uppercase tracking-wider mb-3">
            <Users className="w-3.5 h-3.5" />
            <span>Gestion des Utilisateurs & Auteurs OZI</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
            Comptes Lecteurs, Auteurs & Équipe Modération
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-2xl">
            Attribuez des rôles (Créateurs, Modérateurs, Admins), créditez des portefeuilles de Coins et activez les Pass VIP illimités.
          </p>
        </div>

        {/* Stats & Security Action */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="flex items-center gap-3">
            <div className="px-4 py-2.5 rounded-2xl bg-slate-900 border border-slate-800 text-center">
              <div className="text-[10px] text-slate-400 font-bold uppercase">Total Comptes</div>
              <div className="text-xl font-black text-white">{users.length}</div>
            </div>
            <div className="px-4 py-2.5 rounded-2xl bg-slate-900 border border-slate-800 text-center">
              <div className="text-[10px] text-slate-400 font-bold uppercase">Abonnés VIP</div>
              <div className="text-xl font-black text-amber-400">{users.filter(u => u.isVip).length}</div>
            </div>
            <div className="px-4 py-2.5 rounded-2xl bg-slate-900 border border-slate-800 text-center">
              <div className="text-[10px] text-slate-400 font-bold uppercase">Créateurs</div>
              <div className="text-xl font-black text-emerald-400">{users.filter(u => u.role === 'creator').length}</div>
            </div>
          </div>

          <button
            id="admin-users-change-pwd-btn"
            onClick={openPasswordModal}
            className="flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-gradient-to-r from-amber-500/20 to-orange-500/20 hover:from-amber-500/30 hover:to-orange-500/30 text-amber-300 border border-amber-500/40 text-xs font-bold transition-all shadow-md hover:scale-105 font-almodobar"
            title="Modifier le mot de passe du compte administrateur"
          >
            <KeyRound className="w-4 h-4 text-amber-400" />
            <span>Sécurité & Mot de Passe</span>
          </button>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-slate-900 p-4 rounded-2xl border border-slate-800">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Rechercher par nom, email ou pays..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-slate-950 border border-slate-700 rounded-xl pl-10 pr-4 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto w-full sm:w-auto">
          {(['all', 'w.s.k', 'super_admin', 'creator', 'moderator', 'reader'] as const).map((r) => (
            <button
              key={r}
              onClick={() => setRoleFilter(r)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                roleFilter === r
                  ? 'bg-amber-500 text-slate-950 font-black shadow-md shadow-amber-500/20'
                  : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-800'
              }`}
            >
              {r === 'all' && 'Tous'}
              {r === 'w.s.k' && 'w.s.k'}
              {r === 'super_admin' && 'Super Admins'}
              {r === 'creator' && 'Créateurs'}
              {r === 'moderator' && 'Modérateurs'}
              {r === 'reader' && 'Lecteurs'}
            </button>
          ))}
        </div>
      </div>

      {/* Quick Block Email Bar */}
      <form
        onSubmit={handleManualBlockEmail}
        className="bg-slate-900 p-4 rounded-2xl border border-slate-800 flex flex-col lg:flex-row items-stretch lg:items-center gap-3"
      >
        <div className="flex items-center gap-2 text-xs font-bold text-rose-300 shrink-0">
          <ShieldBan className="w-4 h-4 text-rose-400" />
          <span>Bloquer un e-mail :</span>
        </div>
        <div className="relative flex-1 min-w-0">
          <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="email"
            required
            value={blockEmailInput}
            onChange={(e) => setBlockEmailInput(e.target.value)}
            placeholder="Adresse e-mail à bloquer (ex: utilisateur@domaine.com)"
            className="w-full bg-slate-950 border border-slate-700 rounded-xl pl-9 pr-3 py-2 text-xs text-white focus:outline-none focus:border-rose-500"
          />
        </div>
        <input
          type="text"
          value={blockReasonInput}
          onChange={(e) => setBlockReasonInput(e.target.value)}
          placeholder="Motif (optionnel)"
          className="lg:w-64 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-rose-500"
        />
        <button
          type="submit"
          disabled={isBlockingEmail || !blockEmailInput.trim()}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-bold transition-colors cursor-pointer shrink-0"
        >
          <ShieldBan className="w-3.5 h-3.5" />
          <span>{isBlockingEmail ? 'Blocage...' : 'Bloquer'}</span>
        </button>
      </form>

      {blockFeedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-medium ${
            blockFeedback.type === 'success'
              ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200'
              : 'bg-rose-950/60 border-rose-500/40 text-rose-200'
          }`}
        >
          {blockFeedback.text}
        </div>
      )}

      {/* Users Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-300">
            <thead className="bg-slate-950 text-[11px] uppercase font-bold text-slate-400 border-b border-slate-800">
              <tr>
                <th className="px-5 py-4">Utilisateur / Profil</th>
                <th className="px-5 py-4">Rôle</th>
                <th className="px-5 py-4">Solde Coins</th>
                <th className="px-5 py-4">Statut VIP</th>
                <th className="px-5 py-4">Origine & Activité</th>
                <th className="px-5 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filteredUsers.map((user) => {
                const effectiveRole = getEffectiveRole(user);
                const isWskAccount = effectiveRole === 'w.s.k';
                const emailBlocked = isEmailBlocked(user.email);
                return (
                <tr key={user.id} className="hover:bg-slate-800/40 transition-colors">
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-3">
                      <img
                        src={user.avatarUrl}
                        alt={user.name}
                        className="w-10 h-10 rounded-full object-cover"
                      />
                      <div>
                        <div className={`font-bold flex items-center gap-2 ${isWskAccount ? 'text-yellow-300' : 'text-white'}`}>
                          <span>{user.name}</span>
                          {isWskAccount && (
                            <span className="text-[11px] font-black text-yellow-400">
                              w.s.k
                            </span>
                          )}
                          {user.isBanned && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-red-500/20 text-red-400 border border-red-500/40">
                              Banni
                            </span>
                          )}
                          {emailBlocked && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/40">
                              E-mail bloqué
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-400">{user.email}</div>
                      </div>
                    </div>
                  </td>

                  <td className="px-5 py-4">
                    <select
                      value={effectiveRole}
                      onChange={(e) => updateUserRole(user.id, e.target.value as UserAccount['role'])}
                      disabled={isWilfriedEmail(user.email)}
                      className={`bg-slate-950 border text-xs font-bold rounded-lg px-2.5 py-1.5 focus:border-amber-500 focus:outline-none ${
                        isWskAccount
                          ? 'border-yellow-400/60 text-yellow-300'
                          : 'border-slate-700 text-white'
                      }`}
                    >
                      <option value="w.s.k">w.s.k</option>
                      <option value="reader">Lecteur</option>
                      <option value="creator">Créateur / Auteur</option>
                      <option value="moderator">Modérateur</option>
                      <option value="super_admin">Super Admin</option>
                    </select>
                  </td>

                  <td className="px-5 py-4">
                    <div className="flex items-center gap-2">
                      <div className="font-bold text-amber-400 flex items-center gap-1">
                        <Coins className="w-4 h-4" />
                        <span>{user.coinsBalance.toLocaleString('fr-FR')}</span>
                      </div>
                      <button
                        onClick={() => setAdjustingUser(user)}
                        className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-bold"
                        title="Ajuster le solde"
                      >
                        ±
                      </button>
                    </div>
                  </td>

                  <td className="px-5 py-4">
                    <button
                      onClick={() => toggleUserVip(user.id)}
                      className={`px-3 py-1 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
                        user.isVip
                          ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
                          : 'bg-slate-800 text-slate-400 border border-slate-700 hover:text-white'
                      }`}
                    >
                      <Crown className={`w-3.5 h-3.5 ${user.isVip ? 'fill-amber-400' : ''}`} />
                      <span>{user.isVip ? 'Pass VIP Actif' : 'Standard'}</span>
                    </button>
                  </td>

                  <td className="px-5 py-4 text-xs text-slate-400">
                    <div className="flex items-center gap-1 font-medium text-slate-300">
                      <Globe className="w-3.5 h-3.5 text-slate-400" />
                      <span>{user.country}</span>
                    </div>
                    <div className="text-[11px] mt-0.5 text-slate-500">
                      {user.readChaptersCount} chapitres lus
                    </div>
                  </td>

                  <td className="px-5 py-4 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggleUserEmailBlock(user)}
                        disabled={isWilfriedEmail(user.email) || !user.email}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                          emailBlocked
                            ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 hover:bg-emerald-500/30'
                            : 'bg-rose-500/10 text-rose-400 border border-rose-500/30 hover:bg-rose-500/20'
                        } disabled:opacity-30 disabled:cursor-not-allowed`}
                        title={emailBlocked ? 'Débloquer cet e-mail' : 'Bloquer cet e-mail (interdire d\'écrire sur le site)'}
                      >
                        {emailBlocked ? <Unlock className="w-3.5 h-3.5" /> : <ShieldBan className="w-3.5 h-3.5" />}
                        <span className="hidden xl:inline">{emailBlocked ? 'Débloquer e-mail' : 'Bloquer e-mail'}</span>
                      </button>

                      <button
                        onClick={() => toggleUserBan(user.id)}
                        disabled={isWilfriedEmail(user.email)}
                        className={`p-2 rounded-xl text-xs font-bold transition-all ${
                          user.isBanned
                            ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 hover:bg-emerald-500/30'
                            : 'bg-red-500/10 text-red-400 border border-red-500/30 hover:bg-red-500/20'
                        } disabled:opacity-30`}
                        title={user.isBanned ? 'Débannir et débloquer' : 'Bannir et bloquer'}
                      >
                        <Ban className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Blocked Emails List */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldBan className="w-4 h-4 text-rose-400" />
            <h3 className="text-sm font-black text-white">
              Adresses e-mail bloquées ({blockedEmails.length})
            </h3>
          </div>
          <span className="text-[11px] text-slate-400">
            Ces adresses ne peuvent plus publier de commentaires, messages ni créations.
          </span>
        </div>

        {blockedEmails.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            Aucune adresse e-mail bloquée pour le moment.
          </div>
        ) : (
          <div className="divide-y divide-slate-800/60">
            {blockedEmails.map((rec) => (
              <div
                key={rec.id}
                className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-800/30 transition-colors"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="text-xs font-bold text-white flex items-center gap-2">
                    <span>{rec.email}</span>
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-500/15 text-rose-300 border border-rose-500/30">
                      Bloqué
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {rec.reason ? `Motif : ${rec.reason} · ` : ''}
                    Par {rec.blockedBy || 'Admin'} · {new Date(rec.blockedAt).toLocaleString('fr-FR')}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await unblockUserEmail(rec.email);
                    setBlockFeedback({
                      type: res.success ? 'success' : 'error',
                      text: res.success
                        ? `L'adresse ${rec.email} a été débloquée.`
                        : res.error || 'Impossible de débloquer cette adresse.',
                    });
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 text-xs font-bold transition-colors cursor-pointer self-end sm:self-center shrink-0"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  <span>Débloquer</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Adjust Coins Modal */}
      {adjustingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-amber-500/40 rounded-2xl max-w-md w-full p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="font-bold text-white text-base flex items-center gap-2">
                <Coins className="w-5 h-5 text-amber-400" />
                <span>Ajuster Solde Coins : {adjustingUser.name}</span>
              </h3>
              <button onClick={() => setAdjustingUser(null)} className="text-slate-400 hover:text-white">
                ✕
              </button>
            </div>

            <form onSubmit={handleCoinSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">
                  Montant en Coins (Positif pour créditer, Négatif pour déduire)
                </label>
                <input
                  type="number"
                  value={coinAmount}
                  onChange={(e) => setCoinAmount(parseInt(e.target.value) || 0)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-white font-bold text-lg focus:border-amber-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">Motif de l'opération</label>
                <input
                  type="text"
                  value={coinReason}
                  onChange={(e) => setCoinReason(e.target.value)}
                  placeholder="Ex: Récompense concours de fan-art, régularisation..."
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-sm text-white focus:border-amber-500 focus:outline-none"
                  required
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setAdjustingUser(null)}
                  className="px-4 py-2 text-xs font-bold text-slate-400 hover:text-white"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-slate-950 font-bold rounded-xl text-xs shadow-lg shadow-amber-500/20"
                >
                  Confirmer l'Ajustement
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};
